import { describe, expect, it } from 'vitest';
import {
  bookableDays,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  ecuadorClock,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  NoProvidersError,
  ProviderUnavailableError,
  rankForArku,
  ratingSummary,
  reviewerName,
  seedDemoProviders,
  type Booking,
  type Provider,
} from '../src';

// Lunes 30 de noviembre de 2026, 9:00 en Ecuador (14:00 UTC).
const START = '2026-11-30T14:00:00.000Z';
const CUMBAYA = { lat: -0.2, lng: -78.43 };

async function setup(start = START) {
  let counter = 0;
  let clock = new Date(start).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardens = new GardenService({ repos: createDevRepositories(storage), coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });

  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: CUMBAYA });
  const garden = await gardens.createGarden(customer.id, { name: 'Casa Cumbayá', addressId: address.id, sizeBand: 'M' });
  const quote = await gardens.requestQuote(customer.id, garden.id);
  await gardens.respondToQuote(customer.id, quote.id, 'accepted');
  return { gardens, bookings, repos, customer, address, garden, quote, advance: (ms: number) => (clock += ms) };
}

const TOMORROW = '2026-12-01'; // martes

describe('reglas de reserva', () => {
  it('usa la hora de Ecuador y no ofrece franjas de hoy que ya no alcanzan', () => {
    expect(ecuadorClock(new Date(START))).toMatchObject({ date: '2026-11-30', hour: 9, weekday: 1 });
    const at9 = bookableDays(new Date(START));
    expect(at9).toHaveLength(7);
    expect(at9[0]).toEqual({ date: '2026-11-30', windows: ['manana', 'tarde'] });
    // 11:00 en Ecuador: la mañana (hasta 12:00) ya no alcanza.
    expect(bookableDays(new Date('2026-11-30T16:00:00.000Z'))[0]!.windows).toEqual(['tarde']);
    // 23:30 del domingo en Ecuador es lunes en UTC: hoy sigue siendo domingo y no tiene franjas.
    expect(bookableDays(new Date('2026-11-30T04:30:00.000Z'))[0]).toEqual({ date: '2026-11-29', windows: [] });
  });

  it('muestra estrellas solo desde 3 reseñas y nombres con inicial', () => {
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }])).toEqual({ count: 2, average: 4.5, showStars: false });
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({ count: 3, average: 4.3, showStars: true });
    expect(ratingSummary([])).toEqual({ count: 0, average: 0, showStars: false });
    expect(reviewerName('María', 'González')).toBe('María G.');
  });

  it('Arku prioriza a quien ya vino a la casa, luego la calificación', () => {
    const p = (id: string, jobs = 1) => ({ id, jobsCompleted: jobs }) as Provider;
    const ranked = rankForArku([
      { provider: p('a'), rating: { count: 5, average: 4.9, showStars: true }, servedHere: false },
      { provider: p('b'), rating: { count: 3, average: 4.2, showStars: true }, servedHere: true },
      { provider: p('c'), rating: { count: 1, average: 5, showStars: false }, servedHere: false },
    ]);
    expect(ranked.map((c) => c.provider.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('elegir profesional y reservar', () => {
  it('lista solo a quienes cubren la zona y trabajan ese día y franja', async () => {
    const { bookings, customer, quote } = await setup();
    const tarde = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'tarde');
    // Luis solo trabaja en la mañana.
    expect(tarde.map((c) => c.provider.id)).not.toContain('demo-pro-luis');
    const domingo = await bookings.listCandidates(customer.id, quote.id, '2026-12-06', 'manana');
    expect(domingo).toHaveLength(0);
    const days = await bookings.availability(customer.id, quote.id);
    expect(days.find((d) => d.date === '2026-12-06')!.windows.every((w) => !w.available)).toBe(true);
  });

  it('reserva con el profesional elegido al precio estándar de la cotización', async () => {
    const { bookings, customer, quote } = await setup();
    const booking = await bookings.createBooking(customer.id, {
      quoteId: quote.id,
      date: TOMORROW,
      window: 'manana',
      mode: 'chosen',
      providerId: 'demo-pro-rosa',
    });
    expect(booking).toMatchObject({ status: 'awaiting_acceptance', providerId: 'demo-pro-rosa', priceCents: 3500, offerExpiresAt: '2026-11-30T14:10:00.000Z' });

    // Rosa ya no aparece libre en ese horario para otra reserva.
    const others = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(others.map((c) => c.provider.id)).not.toContain('demo-pro-rosa');

    const confirmed = await bookings.respondToOffer(booking.id, 'accept');
    expect(confirmed.status).toBe('confirmed');
    await expect(
      bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'arku' }),
    ).rejects.toThrow('ya tiene una reserva');
  });

  it('no reserva sin precio aceptado ni con un profesional ocupado', async () => {
    const { gardens, bookings, customer, garden, quote } = await setup();
    const fresh = await gardens.requestQuote(customer.id, garden.id);
    await expect(bookings.createBooking(customer.id, { quoteId: fresh.id, date: TOMORROW, window: 'manana', mode: 'arku' })).rejects.toThrow(
      'Acepta el precio',
    );
    await expect(
      bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-06', window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);
    await expect(bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-06', window: 'manana', mode: 'arku' })).rejects.toBeInstanceOf(
      NoProvidersError,
    );
  });

  it('si el elegido rechaza, el cliente decide; si Arku elige, ofrece al siguiente', async () => {
    const { bookings, customer, quote } = await setup();
    const chosen = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'chosen', providerId: 'demo-pro-jorge' });
    const declined = await bookings.respondToOffer(chosen.id, 'decline');
    expect(declined).toMatchObject({ status: 'reassignment_pending', lastIssue: 'declined', declinedProviderIds: ['demo-pro-jorge'] });
    expect(declined.providerId).toBeUndefined();

    const viaArku = await bookings.reassign(customer.id, chosen.id, { mode: 'arku' });
    expect(viaArku.status).toBe('awaiting_acceptance');
    expect(viaArku.providerId).not.toBe('demo-pro-jorge');
    expect(viaArku.priceCents).toBe(3500);

    const again = await bookings.respondToOffer(viaArku.id, 'decline');
    expect(again.status).toBe('awaiting_acceptance');
    expect(again.declinedProviderIds).toHaveLength(2);
    expect(again.providerId).toBeDefined();
  });

  it('la oferta vence a los 10 minutos sin respuesta', async () => {
    const { bookings, customer, quote, advance } = await setup();
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-luis' });
    advance(9 * 60_000);
    expect((await bookings.getBooking(customer.id, booking.id)).status).toBe('awaiting_acceptance');
    advance(60_000);
    expect(await bookings.getBooking(customer.id, booking.id)).toMatchObject({ status: 'reassignment_pending', lastIssue: 'timeout' });
    await expect(bookings.respondToOffer(booking.id, 'accept')).rejects.toThrow('ya no espera');
  });

  it('cuando Arku se queda sin candidatos, pasa la decisión al cliente', async () => {
    const { bookings, customer, quote, repos } = await setup();
    // Solo Luis trabaja el sábado en la mañana en Cumbayá si los demás están ocupados.
    for (const id of ['demo-pro-carlos', 'demo-pro-rosa', 'demo-pro-diego']) {
      await repos.bookings.save({ id: `busy-${id}`, customerId: 'otro', providerId: id, date: TOMORROW, window: 'manana', status: 'confirmed' } as Booking);
    }
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'arku' });
    expect(booking.providerId).toBe('demo-pro-luis');
    const result = await bookings.respondToOffer(booking.id, 'decline');
    expect(result).toMatchObject({ status: 'reassignment_pending', lastIssue: 'no_providers' });
  });

  it('cancelar es gratis y libera al profesional', async () => {
    const { bookings, customer, quote } = await setup();
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    const cancelled = await bookings.cancel(customer.id, booking.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', cancellationFeeCents: 0 });
    const free = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(free.map((c) => c.provider.id)).toContain('demo-pro-carlos');
    await expect(bookings.cancel(customer.id, booking.id)).rejects.toThrow('ya no se puede cancelar');
  });
});

describe('volver a pedir', () => {
  it('marca a quien ya vino a la casa, lo pone primero y lo muestra en Tus profesionales', async () => {
    const { bookings, customer, quote, garden, address, repos } = await setup();
    await repos.bookings.save({
      id: 'visita-1',
      customerId: customer.id,
      quoteId: 'q-vieja',
      gardenId: garden.id,
      addressId: address.id,
      coverageZoneId: address.coverageZoneId,
      snapshot: quote.snapshot,
      priceCents: 3500,
      isDemoPrice: true,
      date: '2026-11-10',
      window: 'manana',
      mode: 'chosen',
      providerId: 'demo-pro-jorge',
      declinedProviderIds: [],
      status: 'completed',
      createdAt: '2026-11-09T12:00:00.000Z',
    });
    const list = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'tarde');
    expect(list[0]).toMatchObject({ provider: { id: 'demo-pro-jorge' }, servedHere: true, lastVisitDate: '2026-11-10' });

    const mine = await bookings.myProviders(customer.id);
    expect(mine.map((c) => c.provider.id)).toEqual(['demo-pro-jorge']);

    // Jorge solo trabaja en la tarde: la disponibilidad de «Volver a pedir» lo respeta.
    const days = await bookings.availability(customer.id, quote.id, 'demo-pro-jorge');
    const tomorrow = days.find((d) => d.date === TOMORROW)!;
    expect(tomorrow.windows).toEqual([
      { window: 'manana', available: false },
      { window: 'tarde', available: true },
    ]);

    const arku = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'arku' });
    expect(arku.providerId).toBe('demo-pro-jorge');
  });

  it('el perfil trae las reseñas más recientes primero', async () => {
    const { bookings, customer } = await setup();
    const profile = await bookings.getProvider(customer.id, 'demo-pro-carlos');
    expect(profile.rating).toEqual({ count: 5, average: 4.8, showStars: true });
    expect(profile.reviews[0]!.authorName).toBe('María G.');
    const nuevo = await bookings.getProvider(customer.id, 'demo-pro-diego');
    expect(nuevo.rating.showStars).toBe(false);
  });
});
