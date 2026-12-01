import { describe, expect, it } from 'vitest';
import {
  AdminService,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  DEMO_TEAM,
  DEMO_TEAM_PASSWORD,
  emailError,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  passwordError,
  PermissionError,
  seedDemoTeam,
  StorageRepository,
  TeamAuthService,
  type PasswordHasher,
  type TeamCredential,
} from '../src';

// Cuentas del equipo en Arku Admin (Bernardo, 2026-12-01): correo y contraseña.
const START = '2026-12-01T21:00:00.000Z';
const MIN = 60_000;
const [ADMIN, OPERATOR] = DEMO_TEAM as [(typeof DEMO_TEAM)[number], (typeof DEMO_TEAM)[number]];

/** Huella falsa para las pruebas: no es segura, solo determinista. */
function fakeHasher(): PasswordHasher {
  let n = 0;
  return { hash: async (p, salt) => `${salt}:${[...p].reverse().join('')}`, newSalt: () => `sal${++n}`, temporaryPassword: () => `temp${++n}x`};
}

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  const credentials = new StorageRepository<TeamCredential>(storage, 'test.credentials');
  const auth = new TeamAuthService({ team: repos.team, credentials, hasher: fakeHasher(), now: deps.now });
  await seedDemoTeam(repos, auth);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const panel = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, teamAuth: auth, ...deps });
  return { auth, credentials, admin: panel.withActor(ADMIN), operator: panel.withActor(OPERATOR), advance: (ms: number) => (clock += ms) };
}

describe('ingreso al panel con correo y contraseña', () => {
  it('valida correo y contraseña', () => {
    expect(emailError('daniela@arku.ec')).toBeUndefined();
    expect(emailError('daniela@arku')).toContain('correo válido');
    expect(passwordError('corta1')).toContain('8 caracteres');
    expect(passwordError('solamenteletras')).toContain('letras y números');
    expect(passwordError('daniela1@arku.ec', 'Daniela1@arku.ec')).toContain('correo');
    expect(passwordError('jardin2026')).toBeUndefined();
  });

  it('entra con correo y contraseña; si falla no dice cuál está mal', async () => {
    const { auth } = await setup();
    expect((await auth.signIn(' Daniela@Arku.ec ', DEMO_TEAM_PASSWORD)).member.id).toBe(ADMIN.id);
    await expect(auth.signIn('daniela@arku.ec', 'otra2026')).rejects.toThrow('Correo o contraseña incorrectos.');
    await expect(auth.signIn('nadie@arku.ec', DEMO_TEAM_PASSWORD)).rejects.toThrow('Correo o contraseña incorrectos.');
  });

  it('después de 5 intentos fallidos espera 15 minutos', async () => {
    const { auth, advance } = await setup();
    for (let i = 0; i < 4; i++) await expect(auth.signIn('lucia@arku.ec', 'mala1234')).rejects.toThrow('incorrectos');
    await expect(auth.signIn('lucia@arku.ec', 'mala1234')).rejects.toThrow('15 minutos');
    await expect(auth.signIn('lucia@arku.ec', DEMO_TEAM_PASSWORD)).rejects.toThrow('Demasiados intentos');
    advance(15 * MIN + 1);
    expect((await auth.signIn('lucia@arku.ec', DEMO_TEAM_PASSWORD)).member.id).toBe(OPERATOR.id);
  });

  it('no guarda la contraseña, solo su huella', async () => {
    const { credentials } = await setup();
    const saved = JSON.stringify(await credentials.list());
    expect(saved).not.toContain(DEMO_TEAM_PASSWORD);
  });
});

describe('equipo de Arku en el panel', () => {
  it('un administrador registra a una persona con contraseña temporal; ella crea la suya al entrar', async () => {
    const { admin, operator, auth } = await setup();
    await expect(operator.saveTeamMember({ firstName: 'Pablo', lastName: 'Mora', email: 'pablo@arku.ec', role: 'operator' })).rejects.toBeInstanceOf(PermissionError);
    const { member, temporaryPassword } = await admin.saveTeamMember({ firstName: ' Pablo ', lastName: 'Mora', email: 'Pablo@Arku.ec', role: 'operator' });
    expect(member).toMatchObject({ firstName: 'Pablo', email: 'pablo@arku.ec', active: true });
    expect(temporaryPassword).toBeTruthy();
    const first = await auth.signIn('pablo@arku.ec', temporaryPassword!);
    expect(first.mustChange).toBe(true);
    await expect(auth.changePassword(member.id, 'equivocada1', 'jardines2026')).rejects.toThrow('actual no es correcta');
    await expect(auth.changePassword(member.id, temporaryPassword!, 'corta')).rejects.toThrow('8 caracteres');
    await auth.changePassword(member.id, temporaryPassword!, 'jardines2026');
    expect((await auth.signIn('pablo@arku.ec', 'jardines2026')).mustChange).toBe(false);
    await expect(auth.signIn('pablo@arku.ec', temporaryPassword!)).rejects.toThrow('incorrectos');
  });

  it('restablecer contraseña y quitar acceso', async () => {
    const { admin, operator, auth } = await setup();
    await expect(operator.resetTeamPassword(OPERATOR.id)).rejects.toBeInstanceOf(PermissionError);
    const temp = await admin.resetTeamPassword(OPERATOR.id);
    expect((await auth.signIn('lucia@arku.ec', temp)).mustChange).toBe(true);
    await admin.setTeamMemberActive(OPERATOR.id, false);
    await expect(auth.signIn('lucia@arku.ec', temp)).rejects.toThrow('no tiene acceso');
  });

  it('correo único y siempre queda un administrador activo', async () => {
    const { admin } = await setup();
    await expect(admin.saveTeamMember({ firstName: 'Otra', lastName: 'Persona', email: 'lucia@arku.ec', role: 'operator' })).rejects.toThrow('ese correo');
    await expect(admin.saveTeamMember({ firstName: 'Otra', lastName: 'Persona', email: 'otra@', role: 'operator' })).rejects.toThrow('correo válido');
    await expect(admin.setTeamMemberActive(ADMIN.id, false)).rejects.toThrow('a ti mismo');
    await expect(admin.saveTeamMember({ ...ADMIN, role: 'operator' })).rejects.toThrow('al menos un administrador');
    await admin.saveTeamMember({ ...OPERATOR, role: 'admin' });
    expect((await admin.saveTeamMember({ ...ADMIN, role: 'operator' })).member.role).toBe('operator');
  });
});
