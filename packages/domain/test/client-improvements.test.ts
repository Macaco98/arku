import { describe, expect, it } from 'vitest';
import { canRepeatVisit, DEFAULT_SERVICE_SETTINGS, lastRepeatableVisit, startingPriceCents, type Booking } from '../src';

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
