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
} from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * MOCK de desarrollo: el panel lee y escribe las mismas claves del dispositivo que Arku y Arku Pro
 * (prefijo arku.dev.v1). En la vista previa, lo que hace el equipo de Arku se ve en las dos apps.
 * En el piloto, el panel llama al servidor con una cuenta de administrador; nunca a la base directo.
 */
export function createAdmin() {
  let seq = 0;
  const newId = () => `${Date.now().toString(36)}-a${(seq++).toString(36)}`;
  const now = () => new Date();
  const gardenRepos = createDevRepositories(AsyncStorage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, newId, now });
  const repos = createDevBookingRepositories(AsyncStorage);
  const ready = Promise.all([seedDemoProviders(repos), seedDemoTeam(repos)]);
  const waitFor = <T extends object>(repo: T): T =>
    new Proxy(repo, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? async (...args: unknown[]) => (await ready, value.apply(target, args)) : value;
      },
    });
  const bookingRepos = { ...repos, providers: waitFor(repos.providers), team: waitFor(repos.team) };
  const bookings = new BookingService({ repos: bookingRepos, gardens, newId, now });
  return { admin: new AdminService({ gardens: gardenRepos, bookingRepos, bookings, newId, now }), bookings };
}
