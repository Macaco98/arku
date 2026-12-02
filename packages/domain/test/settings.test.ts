import { describe, expect, it } from 'vitest';
import {
  AdminService,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEFAULT_SERVICE_SETTINGS,
  DEMO_TEAM,
  FIXTURE_COVERAGE_ZONES,
  GardenService,
  MemoryStorage,
  OutOfCoverageError,
  PermissionError,
  pricingFromSettings,
  providerTariffErrors,
  seedDemoProviders,
  settingsSources,
  zoneAt,
  type ApplicationInput,
} from '../src';

// Precios y zonas que el equipo cambia en Arku Admin (A16).
const START = '2026-12-01T21:00:00.000Z';
const [ADMIN, OPERATOR] = DEMO_TEAM as [(typeof DEMO_TEAM)[number], (typeof DEMO_TEAM)[number]];
const CUMBAYA = { lat: -0.2, lng: -78.43 };
const MIRAVALLE = { lat: -0.215, lng: -78.442 };
const PUEMBO = { lat: -0.18, lng: -78.35 };

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${String(++counter).padStart(4, '0')}`, now: () => new Date((clock += 1000)) };
  const gardenRepos = createDevRepositories(storage);
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const gardens = new GardenService({ repos: gardenRepos, ...settingsSources(repos.settings), ...deps });
  const bookings = new BookingService({ repos, gardens, ...deps });
  const panel = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, ...deps });
  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const gardenAt = async (point: { lat: number; lng: number }, size: 'S' | 'M' = 'M') => {
    const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Calle de prueba', coordinates: point });
    return gardens.createGarden(customer.id, { name: 'Jardín', addressId: address.id, sizeBand: size });
  };
  return { repos, gardens, bookings, customer, gardenAt, admin: panel.withActor(ADMIN), operator: panel.withActor(OPERATOR) };
}

describe('precios y zonas', () => {
  it('Miravalle y Puembo son zonas; un barrio dentro de una parroquia gana', () => {
    expect(FIXTURE_COVERAGE_ZONES.map((z) => z.name)).toEqual(['Cumbayá', 'Miravalle', 'Tumbaco', 'Puembo']);
    expect(zoneAt(MIRAVALLE, FIXTURE_COVERAGE_ZONES)?.id).toBe('zone-miravalle');
    expect(zoneAt(CUMBAYA, FIXTURE_COVERAGE_ZONES)?.id).toBe('zone-cumbaya');
    expect(zoneAt(PUEMBO, FIXTURE_COVERAGE_ZONES)?.id).toBe('zone-puembo');
    expect(zoneAt({ lat: -0.1, lng: -78.5 }, FIXTURE_COVERAGE_ZONES)).toBeUndefined();
  });

  it('el cliente paga lo del profesional más 10 %, redondeado; XL desde L', () => {
    const p = pricingFromSettings(DEFAULT_SERVICE_SETTINGS);
    expect(p.tariffs.map((t) => t.amountCents)).toEqual([4500, 6500, 9000, 9000]);
    expect(p.providerTariffs).toEqual({ S: 4000, M: 6000, L: 8000, XL: 8000 });
    expect(providerTariffErrors({ S: 4000, M: 6000, L: 8000 })).toEqual({});
    expect(providerTariffErrors({ S: 4050, M: 500, L: 60000 })).toEqual({ S: 'Escribe un valor en dólares enteros.', M: 'Debe estar entre $10 y $500.', L: 'Debe estar entre $10 y $500.' });
    expect(providerTariffErrors({ S: 6000, M: 5000, L: 8000 }).M).toBe('Un jardín M no puede pagar menos que uno S.');
  });

  it('un cambio de precio vale para las cotizaciones nuevas y queda en la actividad', async () => {
    const { admin, operator, gardens, bookings, customer, gardenAt } = await setup();
    const garden = await gardenAt(CUMBAYA);
    const before = await gardens.requestQuote(customer.id, garden.id);
    expect(before.price).toMatchObject({ baseCents: 6500, providerCents: 6000 });

    // Bernardo, 2026-12-01: Operación también cambia precios y zonas.
    expect((await operator.saveProviderTariffs({ S: 4000, M: 6000, L: 8000 })).providerTariffsCents.S).toBe(4000);
    await admin.saveProviderTariffs({ S: 4000, M: 7000, L: 8000 });
    const after = await gardens.requestQuote(customer.id, garden.id);
    expect(after.price).toMatchObject({ baseCents: 7500, providerCents: 7000 });
    expect((await gardens.getQuote(customer.id, before.id)).price?.baseCents).toBe(6500);

    await gardens.respondToQuote(customer.id, after.id, 'accepted');
    const b = await bookings.createBooking(customer.id, { quoteId: after.id, date: '2026-12-02', window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    expect(b).toMatchObject({ priceCents: 7500, providerPriceCents: 7000 });

    const [entry] = await admin.listActivity({ area: 'settings' });
    expect(entry).toMatchObject({ summary: 'Cambió lo que recibe el profesional por jardín', detail: 'M: $60,00 → $70,00 (cliente $75,00)', actorName: 'Daniela R.' });
    expect((await admin.getSettings()).prices.map((p) => p.clientCents)).toEqual([4500, 7500, 9000]);
  });

  it('una zona apagada no acepta direcciones ni postulaciones nuevas', async () => {
    const { admin, operator, bookings, gardenAt } = await setup();
    const puembo = await gardenAt(PUEMBO);
    expect(puembo).toBeDefined();

    expect((await operator.setZoneActive('zone-puembo', true)).inactiveZoneIds).not.toContain('zone-puembo');
    await admin.setZoneActive('zone-puembo', false);
    await expect(gardenAt(PUEMBO)).rejects.toBeInstanceOf(OutOfCoverageError);
    expect((await bookings.activeZones()).map((z) => z.id)).toEqual(['zone-cumbaya', 'zone-miravalle', 'zone-tumbaco']);
    const zones = (await admin.getSettings()).zones;
    expect(zones.find((z) => z.zone.id === 'zone-puembo')).toMatchObject({ active: false, providers: 2 });

    const input: ApplicationInput = {
      firstName: 'Mateo', lastName: 'Guerrero', cedula: '1712345675', phone: '0998887766', coverageZoneIds: ['zone-puembo'], yearsExperience: 4, skills: ['Poda'], tools: 'all', transport: 'motorcycle', about: '', consent: true,
      documents: { cedulaFront: 'p/a.jpg', cedulaBack: 'p/b.jpg', selfie: 'p/c.jpg', background: 'p/d.jpg' },
      references: [{ name: 'Rosa Herrera', phone: '0991112233', relation: 'client' }, { name: 'Jorge Salazar', phone: '0994445566', relation: 'employer' }],
    };
    await expect(bookings.applyToWork(input)).rejects.toThrow('Elige al menos un sector.');

    await admin.setZoneActive('zone-puembo', true);
    expect(await gardenAt(PUEMBO)).toBeDefined();
    expect((await admin.listActivity({ area: 'settings' })).map((e) => e.summary)).toEqual(['Encendió la zona Puembo', 'Apagó la zona Puembo']);

    for (const id of ['zone-cumbaya', 'zone-miravalle', 'zone-tumbaco']) await admin.setZoneActive(id, false);
    await expect(admin.setZoneActive('zone-puembo', false)).rejects.toThrow('al menos una zona encendida');
  });
});
