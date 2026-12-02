import { describe, expect, it } from 'vitest';
import {
  DEMO_PROVIDERS,
  FIXTURE_COVERAGE_ZONES,
  matchesSearch,
  normalizeSearch,
  providerCalendar,
  searchAdmin,
  shortDayLabel,
  zoneCalendar,
  type Booking,
  type Customer,
  type ProviderApplication,
} from '../src';

// Calendario por profesional y por zona, y búsqueda rápida de Arku Admin.
const START = '2026-12-01'; // martes
const byName = (name: string) => DEMO_PROVIDERS.find((p) => p.firstName === name)!;
const CARLOS = byName('Carlos'), ROSA = byName('Rosa'), LUIS = byName('Luis');

let n = 0;
function booking(extra: Partial<Booking>): Booking {
  return {
    id: `b${++n}`, customerId: 'c', quoteId: 'q', gardenId: 'g', addressId: 'a', coverageZoneId: 'zone-cumbaya',
    snapshot: { gardenName: 'Jardín frontal', addressLine: 'Av. Interoceánica', sizeBand: 'M', photoCount: 0, accessNotes: '', arrivalInstructions: '' },
    priceCents: 6500, providerPriceCents: 6000, isDemoPrice: false, date: START, window: 'manana', mode: 'chosen',
    declinedProviderIds: [], status: 'confirmed', createdAt: '2026-11-29T15:00:00.000Z', ...extra,
  };
}

describe('calendario del panel', () => {
  it('muestra la semana con fechas cortas', () => {
    expect(shortDayLabel('2026-12-03')).toBe('jue 3 dic');
  });

  it('por profesional: reserva, libre, bloqueado o no trabaja en cada franja', () => {
    const rosa = { ...ROSA, blocked: [{ date: '2026-12-02' }] };
    const bookings = [
      booking({ providerId: CARLOS.id }),
      booking({ providerId: CARLOS.id, window: 'tarde', status: 'cancelled' }),
      booking({ providerId: CARLOS.id, date: '2026-12-02', status: 'awaiting_acceptance' }),
    ];
    const rows = providerCalendar([rosa, CARLOS, LUIS, { ...byName('Diego'), active: false }], bookings, START);
    expect(rows.map((r) => r.provider.firstName)).toEqual(['Carlos', 'Luis', 'Rosa']); // sin inactivos, por nombre
    const [carlos, luis, rosaRow] = rows as [(typeof rows)[number], (typeof rows)[number], (typeof rows)[number]];
    expect(carlos.slots).toHaveLength(14);
    expect(carlos.slots[0]).toMatchObject({ date: START, window: 'manana', state: 'reserva' });
    expect(carlos.slots[1]!.state).toBe('libre'); // la cancelada no ocupa la franja
    expect(carlos.slots[2]!.state).toBe('reserva'); // oferta esperando respuesta
    expect(carlos.jobs).toBe(1); // la oferta sin aceptar no cuenta como trabajo
    expect(luis.slots[1]!.state).toBe('no_trabaja'); // Luis solo trabaja en la mañana
    expect(rosaRow.slots.find((s) => s.date === '2026-12-02')!.state).toBe('bloqueado');
    expect(rosaRow.slots.find((s) => s.date === '2026-12-06')!.state).toBe('no_trabaja'); // domingo
  });

  it('por zona: reservas, cuántas no tienen profesional y cuántos profesionales quedan libres', () => {
    const bookings = [booking({ providerId: CARLOS.id }), booking({ status: 'reassignment_pending', providerId: undefined })];
    const cumbaya = zoneCalendar(FIXTURE_COVERAGE_ZONES, [CARLOS, ROSA, LUIS], bookings, START).find((z) => z.zone.id === 'zone-cumbaya')!;
    expect(cumbaya.bookings).toBe(2);
    expect(cumbaya.slots[0]).toMatchObject({ unassigned: 1, freeProviders: 2 }); // Rosa y Luis; Carlos ya está ocupado
  });
});

describe('búsqueda rápida', () => {
  const customers: Customer[] = [{ id: 'c', firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675', phone: '0991234567', createdAt: '' }];
  const applications = [{ id: 'ap1', firstName: 'Andrea', lastName: 'Lema', phone: '0987776655', coverageZoneIds: ['zone-tumbaco'] }] as ProviderApplication[];
  const zoneName = (id: string) => FIXTURE_COVERAGE_ZONES.find((z) => z.id === id)?.name ?? '';
  const sources = {
    bookings: [{ booking: booking({ providerId: ROSA.id }), customerName: 'Ana Pérez', customerPhone: '0991234567', providerName: 'Rosa Quishpe', zoneName: 'Cumbayá', when: 'mar 1 dic · mañana' }],
    providers: [CARLOS, ROSA], customers, applications, zoneName,
  };

  it('ignora mayúsculas y tildes, y pide todas las palabras', () => {
    expect(normalizeSearch('  Pérez   QUISHPE ')).toBe('perez quishpe');
    expect(matchesSearch('perez ana', ['Ana Pérez'])).toBe(true);
    expect(matchesSearch('ana lopez', ['Ana Pérez'])).toBe(false);
    expect(matchesSearch('a', ['Ana'])).toBe(false); // desde 2 letras
  });

  it('con números busca en los celulares', () => {
    expect(matchesSearch('4567', ['Ana'], ['0991234567'])).toBe(true);
    expect(matchesSearch('099 123', ['Ana'], ['0991234567'])).toBe(true);
    expect(matchesSearch('9999', ['Ana 9999'], ['0991234567'])).toBe(false);
  });

  it('agrupa reservas, profesionales, clientes y postulaciones', () => {
    const groups = searchAdmin('pérez', sources);
    expect(groups.map((g) => g.label)).toEqual(['Reservas', 'Clientes']);
    expect(groups[0]!.results[0]).toMatchObject({ kind: 'reserva', title: 'Jardín frontal · Ana Pérez', detail: 'mar 1 dic · mañana · Cumbayá · Rosa Quishpe' });
    expect(searchAdmin('rosa', sources).map((g) => g.label)).toEqual(['Reservas', 'Profesionales']);
    expect(searchAdmin('tumbaco', sources).map((g) => g.kind)).toEqual(['profesional', 'postulacion']);
    expect(searchAdmin('0987', sources)[0]!.results[0]).toMatchObject({ kind: 'postulacion', title: 'Andrea Lema' });
  });
});
