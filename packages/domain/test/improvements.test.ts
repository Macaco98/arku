import { describe, expect, it } from 'vitest';
import {
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  guaranteeEndsAt,
  isFullyVerified,
  MemoryStorage,
  needsPriceAgreement,
  providerPayCents,
  rankForArku,
  seedDemoProviders,
} from '../src';

// Mejoras del 2026-12-01: garantía, bitácora, verificación, favoritos, recordatorio, lluvia y enlace.

// Lunes 30 de noviembre de 2026, 9:00 en Ecuador (14:00 UTC).
const START = '2026-11-30T14:00:00.000Z';
const TOMORROW = '2026-12-01';
const DAY = 86_400_000;
const PHOTOS = {
  before: ['evidencia/antes-1.jpg'],
  after: ['evidencia/despues-1.jpg'],
};

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardens = new GardenService({
    repos: createDevRepositories(storage),
    coverage: new FixtureCoverageService(),
    pricing: DEMO_PRICING,
    ...deps,
  });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const customer = await gardens.registerCustomer('0991234567', {
    firstName: 'Ana',
    lastName: 'Pérez',
    idNumber: '1712345675',
  });
  const address = await gardens.addAddress(customer.id, {
    label: 'Casa',
    line: 'Av. Interoceánica km 12',
    coordinates: { lat: -0.2, lng: -78.43 },
  });
  const garden = await gardens.createGarden(customer.id, {
    name: 'Casa Cumbayá',
    addressId: address.id,
    sizeBand: 'M',
  });
  const quote = await gardens.requestQuote(customer.id, garden.id);
  await gardens.respondToQuote(customer.id, quote.id, 'accepted');
  const me = { kind: 'customer' as const, id: customer.id };

  /** Reserva con Carlos mañana en la mañana, aceptada. */
  const confirmed = async (providerId = 'demo-pro-carlos') => {
    const b = await bookings.createBooking(customer.id, {
      quoteId: quote.id,
      date: TOMORROW,
      window: 'manana',
      mode: 'chosen',
      providerId,
    });
    return bookings.respondAsProvider(providerId, b.id, 'accept');
  };
  /** Visita terminada con nota del profesional. */
  const completed = async (note = 'El limonero necesita abono el próximo mes.') => {
    const b = await confirmed();
    const pro = b.providerId!;
    await bookings.startRoute(pro, b.id);
    await bookings.arrive(pro, b.id);
    await bookings.startWork(pro, b.id, b.arrivalCode!);
    return bookings.finish(pro, b.id, PHOTOS, note);
  };
  return {
    gardens,
    bookings,
    repos,
    customer,
    garden,
    quote,
    me,
    confirmed,
    completed,
    advance: (ms: number) => (clock += ms),
  };
}

describe('garantía «Bien hecho o lo volvemos a hacer»', () => {
  it('se reporta hasta 5 días después de la visita', async () => {
    const { bookings, customer, completed, advance } = await setup();
    const done = await completed();
    expect(guaranteeEndsAt(done)!.getTime() - new Date(done.completedAt!).getTime()).toBe(5 * DAY);
    advance(5 * DAY + 1);
    await expect(
      bookings.reportIssue(customer.id, done.id, {
        category: 'quality',
        detail: 'Quedaron hojas en el patio.',
      }),
    ).rejects.toThrow('5 días');
  });

  it('solo pide volver a hacer el trabajo si no quedó bien o faltó algo', async () => {
    const { bookings, customer, completed } = await setup();
    const done = await completed();
    const redo = {
      preference: 'same' as const,
      date: '2026-12-02',
      window: 'tarde' as const,
    };
    await expect(
      bookings.reportIssue(customer.id, done.id, {
        category: 'damage',
        detail: 'Se rompió una maceta.',
        redo,
      }),
    ).rejects.toThrow('La garantía cubre');
    const reported = await bookings.reportIssue(customer.id, done.id, {
      category: 'quality',
      detail: 'Quedaron hojas en el patio.',
      redo,
    });
    expect(reported.issueReport).toMatchObject({
      status: 'open',
      redo: { preference: 'same', date: '2026-12-02', window: 'tarde' },
    });
    await expect(
      bookings.reportIssue(customer.id, done.id, {
        category: 'quality',
        detail: 'Otra vez lo mismo.',
      }),
    ).rejects.toThrow('Ya reportaste');
  });

  it('Arku asigna otro profesional: visita confirmada sin costo, sin extras, y el cliente recibe el aviso', async () => {
    const { bookings, customer, me, completed } = await setup();
    const done = await completed();
    await bookings.reportIssue(customer.id, done.id, {
      category: 'scope',
      detail: 'Faltó cortar el césped de atrás.',
      redo: { preference: 'other', date: '2026-12-02', window: 'manana' },
    });
    const free = await bookings.freeProvidersForRedo(done.id, {
      date: '2026-12-02',
      window: 'manana',
    });
    expect(free.map((p) => p.id)).toContain('demo-pro-rosa');
    const redo = await bookings.assignRedo(done.id, {
      providerId: 'demo-pro-rosa',
      date: '2026-12-02',
      window: 'manana',
    });
    expect(redo).toMatchObject({
      status: 'confirmed',
      stage: 'scheduled',
      priceCents: 0,
      // Bernardo, 2026-12-01: Arku le paga al profesional la visita de garantía.
      providerPriceCents: done.providerPriceCents,
      redoOf: done.id,
      providerId: 'demo-pro-rosa',
    });
    expect(redo.payment).toBeUndefined();
    const original = await bookings.getBooking(customer.id, done.id);
    expect(original.issueReport).toMatchObject({
      status: 'resolved',
      redo: { bookingId: redo.id },
    });
    expect(original.issueReport!.resolution).toContain('No tiene costo');
    const notes = await bookings.listNotifications(me);
    expect(notes.some((n) => n.kind === 'redo_assigned' && n.bookingId === redo.id)).toBe(true);
    await expect(
      bookings.assignRedo(done.id, {
        providerId: 'demo-pro-rosa',
        date: '2026-12-02',
        window: 'manana',
      }),
    ).rejects.toThrow('no pide volver');

    await bookings.startRoute('demo-pro-rosa', redo.id);
    await bookings.arrive('demo-pro-rosa', redo.id);
    await bookings.startWork('demo-pro-rosa', redo.id, redo.arrivalCode!);
    await expect(
      bookings.proposeExtra('demo-pro-rosa', redo.id, {
        description: 'Poda',
        priceCents: 1000,
        isDemoPrice: true,
      }),
    ).rejects.toThrow('garantía');
    const fixed = await bookings.finish('demo-pro-rosa', redo.id, PHOTOS);
    expect(fixed.finalPriceCents).toBe(0);
    expect(providerPayCents(fixed)).toBe(done.providerPriceCents); // la paga Arku, no el cliente
  });

  it('una visita de garantía de un jardín XL no pide acordar precio', () => {
    const snapshot = { sizeBand: 'XL' } as never;
    expect(needsPriceAgreement({ snapshot, redoOf: undefined })).toBe(true);
    expect(needsPriceAgreement({ snapshot, redoOf: 'b1' })).toBe(false);
  });
});

describe('bitácora del jardín', () => {
  it('guarda fecha, profesional y nota de cada visita, sin datos de contacto', async () => {
    const { bookings, customer, garden, completed } = await setup();
    await completed('Para dudas escríbeme al 0991112233.');
    const [entry] = await bookings.gardenLog(customer.id, garden.id);
    expect(entry).toMatchObject({
      date: TOMORROW,
      providerName: 'Carlos M.',
      afterPhotos: PHOTOS.after,
      isRedo: false,
    });
    expect(entry!.note).toBe('Para dudas escríbeme al [número oculto].');
  });

  it('la nota tiene un tope de 300 caracteres', async () => {
    const { completed } = await setup();
    await expect(completed('a'.repeat(301))).rejects.toThrow('300');
  });
});

describe('verificación y favoritos', () => {
  it('los profesionales de ejemplo tienen las cinco comprobaciones', async () => {
    const { repos } = await setup();
    const all = await repos.providers.list();
    expect(all.every(isFullyVerified)).toBe(true);
    expect(isFullyVerified({ verification: ['identity'] })).toBe(false);
  });

  it('los favoritos salen primero y Arku los prefiere al elegir', async () => {
    const { bookings, customer, quote } = await setup();
    await bookings.setFavorite(customer.id, 'demo-pro-diego', true);
    const list = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(list[0]).toMatchObject({
      favorite: true,
      provider: { id: 'demo-pro-diego' },
    });
    expect(rankForArku(list)[0]!.provider.id).toBe('demo-pro-diego');
    expect((await bookings.getProvider(customer.id, 'demo-pro-diego')).favorite).toBe(true);
    expect((await bookings.myProviders(customer.id)).map((c) => c.provider.id)).toEqual(['demo-pro-diego']);
    await bookings.setFavorite(customer.id, 'demo-pro-diego', false);
    expect((await bookings.getProvider(customer.id, 'demo-pro-diego')).favorite).toBe(false);
  });
});

describe('recordatorio y lluvia', () => {
  it('avisa cuando toca el próximo mantenimiento, una sola vez', async () => {
    const { bookings, customer, me, completed, advance } = await setup();
    const done = await completed();
    await expect(bookings.remindMe(customer.id, done.id, 5)).rejects.toThrow('semanas');
    await bookings.remindMe(customer.id, done.id, 2);
    expect((await bookings.listNotifications(me)).some((n) => n.kind === 'maintenance_reminder')).toBe(false);
    advance(14 * DAY);
    await bookings.listNotifications(me);
    const notes = await bookings.listNotifications(me);
    expect(notes.filter((n) => n.kind === 'maintenance_reminder')).toHaveLength(1);
  });

  it('el profesional propone otro horario por lluvia, sin costo', async () => {
    const { bookings, me, confirmed } = await setup();
    const b = await confirmed();
    const moved = await bookings.proposeReschedule({ kind: 'provider', id: b.providerId! }, b.id, { date: '2026-12-02', window: 'manana', reason: 'rain' });
    expect(moved.reschedule).toMatchObject({ by: 'provider', reason: 'rain' });
    const [note] = await bookings.listNotifications(me);
    expect(note!.title).toContain('por lluvia');
    const accepted = await bookings.acceptReschedule(me, b.id);
    expect(accepted).toMatchObject({
      date: '2026-12-02',
      priceCents: b.priceCents,
    });
  });
});

describe('enlace para quien abre la puerta', () => {
  it('muestra lo mínimo y deja de funcionar cuando termina la visita', async () => {
    const { bookings, customer, confirmed } = await setup();
    const b = await confirmed();
    const token = await bookings.shareVisit(customer.id, b.id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await bookings.shareVisit(customer.id, b.id)).toBe(token);
    const pass = await bookings.visitPass(token);
    expect(pass).toEqual({
      providerName: 'Carlos M.',
      idLast4: '4521',
      vehicle: 'Camioneta blanca · PBX-1234',
      verified: true,
      date: TOMORROW,
      window: 'manana',
      stage: 'scheduled',
      arrivalCode: b.arrivalCode,
    });
    await expect(bookings.visitPass('corto')).rejects.toThrow();
    await bookings.startRoute(b.providerId!, b.id);
    await bookings.arrive(b.providerId!, b.id);
    await bookings.startWork(b.providerId!, b.id, b.arrivalCode!);
    await bookings.finish(b.providerId!, b.id, PHOTOS);
    await expect(bookings.visitPass(token)).rejects.toThrow();
  });

  it('no se comparte antes de que un profesional confirme', async () => {
    const { bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, {
      quoteId: quote.id,
      date: TOMORROW,
      window: 'manana',
      mode: 'arku',
    });
    await expect(bookings.shareVisit(customer.id, b.id)).rejects.toThrow('confirmó');
  });
});
