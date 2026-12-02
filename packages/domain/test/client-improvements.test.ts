import { describe, expect, it } from 'vitest';
import { canRepeatVisit, DEFAULT_SERVICE_SETTINGS, lastRepeatableVisit, startingPriceCents, waitlistSummary, type Booking } from '../src';

// Mejoras de la app de clientes (tanda 1, 2026-12-02).
let n = 0;
function booking(extra: Partial<Booking>): Booking {
  return {
    id: `b${++n}`, customerId: 'c', quoteId: 'q', gardenId: 'g', addressId: 'a', coverageZoneId: 'zone-cumbaya',
    snapshot: { gardenName: 'Jardín frontal', addressLine: 'Av. Interoceánica', sizeBand: 'M', photoCount: 0, accessNotes: '', arrivalInstructions: '' },
    priceCents: 6500, providerPriceCents: 6000, isDemoPrice: false, date: '2026-11-20', window: 'manana', mode: 'chosen',
    providerId: 'p1', declinedProviderIds: [], status: 'completed', createdAt: '2026-11-19T15:00:00.000Z', ...extra,
  };
}

describe('repetir una visita', () => {
  it('solo visitas terminadas, con profesional y que no fueron de garantía', () => {
    expect(canRepeatVisit(booking({}))).toBe(true);
    expect(canRepeatVisit(booking({ status: 'confirmed' }))).toBe(false);
    expect(canRepeatVisit(booking({ status: 'cancelled' }))).toBe(false);
    expect(canRepeatVisit(booking({ providerId: undefined }))).toBe(false);
    expect(canRepeatVisit(booking({ redoOf: 'b0' }))).toBe(false);
  });

  it('ofrece la que terminó más reciente', () => {
    const old = booking({ completedAt: '2026-11-10T20:00:00.000Z' });
    const recent = booking({ completedAt: '2026-11-25T20:00:00.000Z' });
    const redo = booking({ completedAt: '2026-11-28T20:00:00.000Z', redoOf: recent.id });
    expect(lastRepeatableVisit([old, redo, recent])?.id).toBe(recent.id);
    expect(lastRepeatableVisit([booking({ status: 'confirmed' })])).toBeUndefined();
  });
});

describe('precio «desde» de la bienvenida', () => {
  it('es el precio al cliente del tamaño más barato: $40 del profesional → $45', () => {
    expect(startingPriceCents()).toBe(4500);
    expect(startingPriceCents({ ...DEFAULT_SERVICE_SETTINGS, providerTariffsCents: { S: 5000, M: 6000, L: 8000 } })).toBe(5500);
  });
});

describe('avísame cuando lleguen', () => {
  async function service() {
    const { BookingService, createDevBookingRepositories, MemoryStorage } = await import('../src');
    const repos = createDevBookingRepositories(new MemoryStorage());
    let id = 0;
    const gardens = { getQuote: async () => { throw new Error('no'); }, getGarden: async () => { throw new Error('no'); }, getCustomer: async () => undefined };
    return { repos, svc: new BookingService({ repos, gardens, newId: () => `w${++id}`, now: () => new Date('2026-12-02T15:00:00.000Z') }) };
  }

  it('guarda la dirección una sola vez por cliente y la resume para el panel', async () => {
    const { svc, repos } = await service();
    const point = { lat: -0.25, lng: -78.3 };
    const a = await svc.joinWaitlist('c1', 'Av. Simón Bolívar y Calle A', point);
    const again = await svc.joinWaitlist('c1', '  av. simón bolívar  y calle a ', point);
    expect(again.id).toBe(a.id);
    await svc.joinWaitlist('c2', 'Av. Simón Bolívar y Calle A', point);
    const summary = waitlistSummary(await repos.waitlist.list());
    expect(summary).toMatchObject({ requests: 2, customers: 2 });
    await expect(svc.joinWaitlist('c3', '   ', point)).rejects.toThrow('Escribe la dirección');
  });
});

describe('¿algo más para esta visita?', () => {
  it('guarda solo opciones conocidas y oculta teléfonos en la nota', async () => {
    const { normalizeExtraWish } = await import('../src');
    expect(normalizeExtraWish({ items: [], note: '  ' })).toBeUndefined();
    expect(normalizeExtraWish({ items: ['Recoger hojas', 'Cortar setos', 'Cortar setos'] })).toEqual({ items: ['Cortar setos', 'Recoger hojas'] });
    expect(normalizeExtraWish({ items: [], note: 'Llámame al 099 123 4567' })?.note).toBe('Llámame al [número oculto]');
    expect(() => normalizeExtraWish({ items: ['Talar el árbol'] })).toThrow('opciones');
  });
});

describe('consejos de temporada', () => {
  it('cambian con las lluvias de la sierra', async () => {
    const { seasonTip } = await import('../src');
    expect(seasonTip('2026-07-15').id).toBe('verano');
    expect(seasonTip('2026-10-01').id).toBe('inicio-lluvias');
    expect(seasonTip('2026-12-02').id).toBe('lluvias-suaves');
    expect(seasonTip('2027-01-20').id).toBe('lluvias-suaves');
    expect(seasonTip('2027-04-10').id).toBe('lluvias-fuertes');
  });
});

describe('importes cortos', () => {
  it('quita ,00 solo en dólares enteros', async () => {
    const { formatUSDShort } = await import('../src');
    expect(formatUSDShort(4500)).toBe('$45');
    expect(formatUSDShort(4550)).toBe('$45,50');
  });
});
