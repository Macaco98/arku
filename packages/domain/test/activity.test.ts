import { describe, expect, it } from 'vitest';
import {
  AdminService,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  DEMO_TEAM,
  DEMO_TEAM_PASSWORD,
  filterActivity,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  PermissionError,
  seedDemoProviders,
  seedDemoTeam,
  StorageRepository,
  TeamAuthService,
  type ActivityEntry,
  type PasswordHasher,
  type TeamCredential,
} from '../src';

// Registro de actividad de Arku Admin: quién hizo qué y cuándo.
const START = '2026-12-01T21:00:00.000Z';
const [ADMIN, OPERATOR] = DEMO_TEAM as [(typeof DEMO_TEAM)[number], (typeof DEMO_TEAM)[number]];

function fakeHasher(): PasswordHasher {
  let n = 0;
  return { hash: async (p, salt) => `${salt}:${[...p].reverse().join('')}`, newSalt: () => `sal${++n}`, temporaryPassword: () => `temp${++n}x` };
}

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${String(++counter).padStart(4, '0')}`, now: () => new Date((clock += 1000)) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const credentials = new StorageRepository<TeamCredential>(storage, 'test.credentials');
  const auth = new TeamAuthService({ team: repos.team, credentials, hasher: fakeHasher(), now: deps.now, activity: repos.activity, newId: deps.newId });
  await seedDemoTeam(repos, auth);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const panel = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, teamAuth: auth, ...deps });
  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: { lat: -0.2, lng: -78.43 } });
  const garden = await gardens.createGarden(customer.id, { name: 'Casa Cumbayá', addressId: address.id, sizeBand: 'M' });
  const quote = await gardens.requestQuote(customer.id, garden.id);
  await gardens.respondToQuote(customer.id, quote.id, 'accepted');
  return { repos, auth, bookings, panel, customer, quote, admin: panel.withActor(ADMIN), operator: panel.withActor(OPERATOR) };
}

describe('registro de actividad', () => {
  it('filtra por área, persona y ficha; lo más reciente primero', () => {
    const e = (id: string, at: string, extra: Partial<ActivityEntry> = {}): ActivityEntry => ({ id, at, area: 'bookings', actorName: 'Daniela R.', summary: id, ...extra });
    const all = [e('a', '2026-12-01T10:00:00Z'), e('b', '2026-12-01T12:00:00Z', { area: 'payouts', actorId: 'x' }), e('c', '2026-12-01T11:00:00Z', { target: { kind: 'booking', id: 'r1' } })];
    expect(filterActivity(all).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(filterActivity(all, { area: 'payouts' }).map((x) => x.id)).toEqual(['b']);
    expect(filterActivity(all, { actorId: 'x' }).map((x) => x.id)).toEqual(['b']);
    expect(filterActivity(all, { target: { kind: 'booking', id: 'r1' } }).map((x) => x.id)).toEqual(['c']);
    expect(filterActivity(all, { limit: 1 })).toHaveLength(1);
  });

  it('registra equipo y accesos sin guardar contraseñas', async () => {
    const { admin, auth, repos } = await setup();
    const { member, temporaryPassword } = await admin.saveTeamMember({ firstName: 'Pablo', lastName: 'Mora', email: 'pablo@arku.ec', role: 'operator' });
    await auth.signIn('pablo@arku.ec', temporaryPassword!);
    await auth.changePassword(member.id, temporaryPassword!, 'jardines2026');
    await admin.saveTeamMember({ ...member, role: 'admin' });
    const temp = await admin.resetTeamPassword(member.id);
    await admin.setTeamMemberActive(member.id, false);
    for (let i = 0; i < 5; i++) await auth.signIn('lucia@arku.ec', 'mala1234').catch(() => undefined);

    const log = await admin.listActivity({ area: 'access' });
    expect(log.map((e) => e.summary)).toEqual([
      'Bloqueó la cuenta de Lucía Andrade por 15 minutos después de 5 intentos fallidos',
      'Le quitó el acceso al panel a Pablo Mora',
      'Restableció la contraseña de Pablo Mora',
      'Cambió el rol de Pablo Mora a Administrador',
      'Cambió su contraseña',
      'Entró al panel con una contraseña temporal',
      'Registró a Pablo Mora como Operación',
    ]);
    expect(log[0]).toMatchObject({ actorName: 'Arku' });
    expect(log[0]!.actorId).toBeUndefined();
    expect(log[1]).toMatchObject({ actorName: 'Daniela R.', actorId: ADMIN.id, target: { kind: 'team', id: member.id } });
    expect(log[4]).toMatchObject({ actorName: 'Pablo M.', actorId: member.id });
    const saved = JSON.stringify(await repos.activity.list());
    for (const secret of [temporaryPassword!, temp, 'jardines2026', DEMO_TEAM_PASSWORD, 'mala1234']) expect(saved).not.toContain(secret);
  });

  it('registra reservas, profesionales y pagos con quién lo hizo', async () => {
    const { operator, admin, bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-02', window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    await bookings.respondAsProvider('demo-pro-carlos', b.id, 'decline');
    const other = (await operator.listProviders()).find((r) => r.provider.id !== 'demo-pro-carlos' && r.provider.active)!.provider;
    await operator.offerBooking(b.id, other.id);
    await operator.cancelBooking(b.id, 'El cliente pidió cancelar por teléfono.');
    await operator.setProviderActive(other.id, false);
    await admin.savePayoutAccount('demo-pro-carlos', { bank: 'Banco Pichincha', type: 'ahorros', number: '2200123456', holderName: 'Carlos Mendoza', holderIdType: 'cedula' as const, holderId: '1710014521' });

    const mine = await operator.listActivity({ actorId: OPERATOR.id });
    expect(mine.map((e) => e.summary)).toEqual([
      `Desactivó a ${other.firstName} ${other.lastName}`,
      'Canceló la reserva de Casa Cumbayá de Ana Pérez',
      `Le ofreció la reserva de Casa Cumbayá de Ana Pérez a ${other.firstName} ${other.lastName}`,
    ]);
    expect(mine[1]).toMatchObject({ area: 'bookings', detail: 'Motivo: El cliente pidió cancelar por teléfono.', target: { kind: 'booking', id: b.id } });
    expect((await admin.listActivity({ target: { kind: 'booking', id: b.id } })).length).toBe(2);
    const [account] = await admin.listActivity({ area: 'payouts' });
    expect(account).toMatchObject({ summary: 'Agregó la cuenta bancaria de Carlos Mendoza', detail: 'Banco Pichincha · Ahorros •••• 3456' });
    expect(JSON.stringify(account)).not.toContain('2200123456');
  });

  it('las acciones sobre reservas piden haber entrado con una cuenta', async () => {
    const { panel, bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-02', window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    await expect(panel.cancelBooking(b.id, 'Motivo de prueba')).rejects.toBeInstanceOf(PermissionError);
  });
});
