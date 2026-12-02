import { describe, expect, it } from 'vitest';
import {
  AdminService,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  DEMO_TEAM,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  seedDemoProviders,
  VERIFICATION_ORDER,
} from '../src';

// Lunes 30 de noviembre de 2026, 9:00 en Ecuador.
const START = '2026-11-30T14:00:00.000Z';
const TOMORROW = '2026-12-01';
const PHOTOS = { before: ['evidencia/antes.jpg'], after: ['evidencia/despues.jpg'] };

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, newArrivalCode: () => '1234', ...deps });
  const admin = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, actor: DEMO_TEAM[0], ...deps });
  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: { lat: -0.2, lng: -78.43 } });
  const garden = await gardens.createGarden(customer.id, { name: 'Casa Cumbayá', addressId: address.id, sizeBand: 'M' });
  const quote = await gardens.requestQuote(customer.id, garden.id);
  await gardens.respondToQuote(customer.id, quote.id, 'accepted');
  const book = (providerId = 'demo-pro-carlos') => bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId });
  return { admin, bookings, repos, customer, book, advance: (ms: number) => (clock += ms) };
}

describe('panel de Arku', () => {
  it('lista reservas con nombres y muestra en el resumen las que no tienen profesional', async () => {
    const { admin, bookings, book } = await setup();
    const b = await book();
    const [row] = await admin.listBookings();
    expect(row).toMatchObject({ customerName: 'Ana Pérez', providerName: 'Carlos Mendoza', zoneName: 'Cumbayá' });
    await bookings.respondAsProvider('demo-pro-carlos', b.id, 'decline');
    const o = await admin.overview();
    expect(o.unassigned.map((r) => r.booking.id)).toEqual([b.id]);
    expect(o.awaitingCount).toBe(0);
  });

  it('reasigna a un profesional libre de la zona y avisa al cliente', async () => {
    const { admin, bookings, customer, book } = await setup();
    const b = await book();
    const free = await bookings.freeProvidersFor(b.id);
    expect(free.map((p) => p.id)).not.toContain('demo-pro-carlos');
    await expect(bookings.assignByArku(b.id, 'demo-pro-carlos')).rejects.toThrow('ya la tiene');
    const other = free[0]!.id;
    const moved = await bookings.assignByArku(b.id, other);
    expect(moved).toMatchObject({ status: 'awaiting_acceptance', providerId: other, mode: 'arku' });
    const [note] = await bookings.listNotifications({ kind: 'customer', id: customer.id });
    expect(note).toMatchObject({ kind: 'assigned_by_arku' });
    expect((await bookings.listNotifications({ kind: 'provider', id: 'demo-pro-carlos' }))[0]).toMatchObject({ title: 'La oferta ya no está disponible' });
    expect((await admin.getBooking(b.id)).providerName).toBeDefined();
  });

  it('cancela con motivo, sin cobro, y no permite cancelar un trabajo empezado', async () => {
    const { bookings, customer, book } = await setup();
    const b = await book();
    await expect(bookings.cancelByArku(b.id, 'no')).rejects.toThrow('motivo');
    const c = await bookings.cancelByArku(b.id, 'El profesional se enfermó y no hay otro libre.');
    expect(c).toMatchObject({ status: 'cancelled', cancelledBy: 'arku', cancellationFeeCents: 0 });
    expect((await bookings.listNotifications({ kind: 'customer', id: customer.id }))[0]).toMatchObject({ kind: 'cancelled_by_arku' });
    await expect(bookings.cancelByArku(b.id, 'Otra vez por error')).rejects.toThrow('ya no está abierta');

    const started = await book('demo-pro-rosa');
    await bookings.respondAsProvider('demo-pro-rosa', started.id, 'accept');
    await bookings.startRoute('demo-pro-rosa', started.id);
    await bookings.arrive('demo-pro-rosa', started.id);
    await bookings.startWork('demo-pro-rosa', started.id, '1234');
    await expect(bookings.cancelByArku(started.id, 'Cancelar a mitad del trabajo')).rejects.toThrow('ya empezó');
  });

  it('resuelve un problema reportado y suma los números del mes', async () => {
    const { admin, bookings, customer, book, advance } = await setup();
    const b = await book();
    await bookings.respondAsProvider('demo-pro-carlos', b.id, 'accept');
    advance(24 * 3_600_000);
    await bookings.startRoute('demo-pro-carlos', b.id);
    await bookings.arrive('demo-pro-carlos', b.id);
    await bookings.startWork('demo-pro-carlos', b.id, '1234');
    await bookings.finish('demo-pro-carlos', b.id, PHOTOS);
    await bookings.rate(customer.id, b.id, { rating: 3, tipCents: 200 });
    await bookings.reportIssue(customer.id, b.id, { category: 'quality', detail: 'Quedó pasto sin cortar en el fondo.' });
    expect((await admin.overview()).openIssues).toBe(1);
    expect((await admin.listIssues())[0]!.booking.id).toBe(b.id);
    const done = await bookings.resolveIssue(b.id, 'Carlos vuelve el jueves a terminar sin costo.');
    expect(done.issueReport).toMatchObject({ status: 'resolved', resolution: 'Carlos vuelve el jueves a terminar sin costo.' });
    await expect(bookings.resolveIssue(b.id, 'Otra vez')).rejects.toThrow('ya está resuelto');
    const { month } = await admin.overview();
    expect(month).toMatchObject({ completed: 1, clientCents: 6500, providerCents: 6000, arkuCents: 500, tipsCents: 200 });
  });

  it('da de alta y desactiva profesionales con validaciones', async () => {
    const { admin, book } = await setup();
    const base = { firstName: 'Pedro', lastName: 'Lema', phone: '099 888 7766', bio: '', yearsExperience: 3, coverageZoneIds: ['zone-cumbaya'], workDays: [1, 2, 3], windows: ['manana' as const], verified: true, active: true, verification: [...VERIFICATION_ORDER], idLast4: '1234', vehicle: 'Moto negra' };
    await expect(admin.saveProvider({ ...base, verification: ['identity', 'tools'] })).rejects.toThrow('cinco comprobaciones');
    await expect(admin.saveProvider({ ...base, idLast4: '12' })).rejects.toThrow('últimos 4 dígitos');
    await expect(admin.saveProvider({ ...base, phone: '12345' })).rejects.toThrow('10 dígitos');
    await expect(admin.saveProvider({ ...base, coverageZoneIds: [] })).rejects.toThrow('zona');
    const pedro = await admin.saveProvider(base);
    expect(pedro).toMatchObject({ phone: '0998887766', active: true, idLast4: '1234', vehicle: 'Moto negra' });
    expect(pedro.verifiedAt).toBeDefined();
    await expect(admin.saveProvider({ ...base, firstName: 'Otro' })).rejects.toThrow('Ya hay un profesional con ese celular');
    await book();
    await expect(admin.setProviderActive('demo-pro-carlos', false)).rejects.toThrow('Reasígnalos');
    expect((await admin.setProviderActive(pedro.id, false)).active).toBe(false);
    const rows = await admin.listProviders();
    expect(rows.at(-1)!.provider.active).toBe(false);
  });

  it('muestra clientes con sus jardines y reservas', async () => {
    const { admin, customer, book } = await setup();
    await book();
    const [row] = await admin.listCustomers();
    expect(row).toMatchObject({ gardens: 1, bookings: 1, lastBookingDate: TOMORROW });
    const detail = await admin.getCustomer(customer.id);
    expect(detail.gardens).toHaveLength(1);
    expect(detail.bookings).toHaveLength(1);
  });
});
