import { describe, expect, it } from 'vitest';
import {
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PROVIDERS,
  GardenService,
  MemoryStorage,
  providerQuality,
  seedDemoProviders,
  settingsSources,
  weeklyReport,
  weekOf,
  type Booking,
  type OfferEvent,
  type Review,
} from '../src';

// Reportes y calidad de Arku Admin (A17).
const NOW = new Date('2026-12-01T21:00:00.000Z'); // martes 1 dic, 16:00 en Ecuador
const [CARLOS, ROSA] = DEMO_PROVIDERS as [(typeof DEMO_PROVIDERS)[number], (typeof DEMO_PROVIDERS)[number]];

let n = 0;
function booking(extra: Partial<Booking>): Booking {
  return {
    id: `b${++n}`, customerId: 'c', quoteId: 'q', gardenId: 'g', addressId: 'a', coverageZoneId: 'zone-cumbaya',
    snapshot: { gardenName: 'Jardín', addressLine: 'Calle', sizeBand: 'M', photoCount: 0, accessNotes: '', arrivalInstructions: '' },
    priceCents: 6500, providerPriceCents: 6000, isDemoPrice: false, date: '2026-11-30', window: 'manana', mode: 'chosen',
    declinedProviderIds: [], status: 'completed', createdAt: '2026-11-29T15:00:00.000Z', ...extra,
  };
}
const ev = (providerId: string, kind: OfferEvent['kind'], at: string): OfferEvent => ({ providerId, kind, at });
const review = (providerId: string, rating: 1 | 2 | 3 | 4 | 5, createdAt: string): Review => ({ id: `r${++n}`, providerId, bookingId: 'x', customerId: 'c', authorName: 'Ana P.', rating, comment: '', createdAt });

describe('reportes y calidad', () => {
  it('la semana empieza el lunes, en hora de Ecuador', () => {
    expect(weekOf('2026-12-01T21:00:00.000Z')).toBe('2026-11-30');
    expect(weekOf('2026-11-30T04:00:00.000Z')).toBe('2026-11-23'); // domingo 29, 23:00 en Ecuador
  });

  it('cuenta reservas, cobros, cancelaciones y tiempo para aceptar por semana', () => {
    const bookings = [
      booking({ createdAt: '2026-11-30T14:00:00.000Z', completedAt: '2026-12-01T16:00:00.000Z', finalPriceCents: 7500, providerId: CARLOS.id, offerLog: [ev(CARLOS.id, 'offered', '2026-11-30T14:00:00.000Z'), ev(CARLOS.id, 'accepted', '2026-11-30T14:20:00.000Z')] }),
      booking({ createdAt: '2026-11-30T15:00:00.000Z', status: 'cancelled', cancelledAt: '2026-12-01T12:00:00.000Z', offerLog: [ev(ROSA.id, 'offered', '2026-11-30T15:00:00.000Z'), ev(ROSA.id, 'timeout', '2026-11-30T16:00:00.000Z')] }),
      booking({ createdAt: '2026-11-24T15:00:00.000Z', completedAt: '2026-11-25T16:00:00.000Z', issueReport: { category: 'quality', detail: 'Quedó mal', createdAt: '2026-11-26T15:00:00.000Z', status: 'open', redo: { preference: 'same' } } as Booking['issueReport'] }),
      booking({ redoOf: 'b0', createdAt: '2026-12-01T15:00:00.000Z', status: 'confirmed', priceCents: 0 }),
    ];
    const reviews = [review(CARLOS.id, 5, '2026-12-01T17:00:00.000Z'), review(CARLOS.id, 4, '2026-12-01T18:00:00.000Z')];
    const [now, before] = weeklyReport(bookings, reviews, NOW, 4);
    expect(now).toMatchObject({ week: '2026-11-30', booked: 2, completed: 1, clientCents: 7500, cancelled: 1, timeouts: 1, medianAcceptMinutes: 20, rating: 4.5, reviews: 2, issues: 0 });
    expect(before).toMatchObject({ week: '2026-11-23', booked: 1, completed: 1, issues: 1, redos: 1 });
  });

  it('avisa de profesionales con malas calificaciones, cancelaciones u ofertas sin responder', () => {
    const recent = '2026-11-25T15:00:00.000Z';
    const bookings = [
      booking({ offerLog: [ev(CARLOS.id, 'offered', recent), ev(CARLOS.id, 'cancelled', recent), ev(CARLOS.id, 'cancelled', recent)] }),
      booking({ offerLog: [ev(ROSA.id, 'timeout', recent), ev(ROSA.id, 'timeout', recent), ev(ROSA.id, 'timeout', '2026-10-01T15:00:00.000Z'), ev(ROSA.id, 'accepted', recent)] }),
    ];
    const reviews = [review(CARLOS.id, 3, recent), review(CARLOS.id, 4, recent), review(CARLOS.id, 3, recent), review(ROSA.id, 5, recent)];
    const [carlos, rosa] = providerQuality([ROSA, CARLOS], bookings, reviews, NOW);
    expect(carlos!.provider.id).toBe(CARLOS.id);
    expect(carlos!.alerts.map((a) => a.text)).toEqual(['Calificación de 3,3 en 3 reseñas', '2 cancelaciones después de aceptar']);
    expect(rosa).toMatchObject({ timeouts: 2, acceptRate: 33, alerts: [] });
  });

  it('cada oferta queda registrada con lo que hizo el profesional', async () => {
    const storage = new MemoryStorage();
    let i = 0;
    let clock = NOW.getTime();
    const deps = { newId: () => `id-${++i}`, now: () => new Date((clock += 60_000)) };
    const repos = createDevBookingRepositories(storage);
    await seedDemoProviders(repos);
    const gardens = new GardenService({ repos: createDevRepositories(storage), ...settingsSources(repos.settings), ...deps });
    const bookings = new BookingService({ repos, gardens, ...deps });
    const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
    const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Calle', coordinates: { lat: -0.2, lng: -78.43 } });
    const garden = await gardens.createGarden(customer.id, { name: 'Casa', addressId: address.id, sizeBand: 'M' });
    const quote = await gardens.requestQuote(customer.id, garden.id);
    await gardens.respondToQuote(customer.id, quote.id, 'accepted');
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-03', window: 'manana', mode: 'chosen', providerId: CARLOS.id });
    await bookings.respondAsProvider(CARLOS.id, b.id, 'accept');
    const after = await bookings.cancelByProvider(CARLOS.id, b.id);
    expect(after.offerLog?.map((e) => `${e.providerId}:${e.kind}`)).toEqual([`${CARLOS.id}:offered`, `${CARLOS.id}:accepted`, `${CARLOS.id}:cancelled`]);
  });
});
