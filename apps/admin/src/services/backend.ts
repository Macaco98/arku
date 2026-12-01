import {
  AdminService,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  seedDemoProviders,
  seedDemoTeam,
  StorageRepository,
  TeamAuthService,
  type PasswordHasher,
  type TeamCredential,
} from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * MOCK de desarrollo: el panel lee y escribe las mismas claves del dispositivo que Arku y Arku Pro
 * (prefijo arku.dev.v1). En la vista previa, lo que hace el equipo de Arku se ve en las dos apps.
 * En el piloto, el panel llama al servidor con una cuenta de administrador; nunca a la base directo.
 */
const toHex = (bytes: ArrayBuffer | Uint8Array) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/**
 * MOCK: huella de contraseñas en el navegador (PBKDF2-SHA-256, 100.000 vueltas, con sal). Solo para
 * la vista previa. En el piloto las contraseñas las maneja Supabase Auth en el servidor.
 */
const browserHasher: PasswordHasher = {
  async hash(password, salt) {
    const subtle = globalThis.crypto.subtle;
    const key = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
    return toHex(bits);
  },
  newSalt: () => toHex(randomBytes(16)),
  // Sin letras que se confunden (l, I, O, 0): se dicta o se copia sin errores.
  temporaryPassword() {
    const letters = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const b = randomBytes(10);
    const pick = (set: string, i: number) => set[b[i]! % set.length]!;
    return `${[0, 1, 2, 3, 4].map((i) => pick(letters, i)).join('')}-${[5, 6, 7, 8].map((i) => pick(digits, i)).join('')}`;
  },
};

export function createAdmin() {
  let seq = 0;
  const newId = () => `${Date.now().toString(36)}-a${(seq++).toString(36)}`;
  const now = () => new Date();
  const gardenRepos = createDevRepositories(AsyncStorage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, newId, now });
  const repos = createDevBookingRepositories(AsyncStorage);
  const credentials = new StorageRepository<TeamCredential>(AsyncStorage, 'arku.dev.v1.teamCredentials');
  const auth = new TeamAuthService({ team: repos.team, credentials, hasher: browserHasher, now });
  const ready = Promise.all([seedDemoProviders(repos), seedDemoTeam(repos, auth)]);
  const waitFor = <T extends object>(repo: T): T =>
    new Proxy(repo, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? async (...args: unknown[]) => (await ready, value.apply(target, args)) : value;
      },
    });
  const bookingRepos = { ...repos, providers: waitFor(repos.providers), team: waitFor(repos.team) };
  const bookings = new BookingService({ repos: bookingRepos, gardens, newId, now });
  const teamAuth = new TeamAuthService({ team: bookingRepos.team, credentials: waitFor(credentials), hasher: browserHasher, now, activity: bookingRepos.activity, newId });
  return { admin: new AdminService({ gardens: gardenRepos, bookingRepos, bookings, teamAuth, newId, now }), bookings, auth: teamAuth };
}
