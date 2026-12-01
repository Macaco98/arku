import {
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  seedDemoProviders,
} from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * MOCK de desarrollo: Arku Pro lee y escribe las mismas claves del dispositivo que la app
 * de clientes (prefijo arku.dev.v1). Así, en la vista previa, una oferta creada en Arku
 * aparece en Arku Pro y lo que hace el profesional se ve en la reserva del cliente.
 * Con el panel de Arku y las tablas de reservas en Supabase, esto pasa al servidor.
 */
export function createProBookings(): BookingService {
  let seq = 0;
  const newId = () => `${Date.now().toString(36)}-p${(seq++).toString(36)}`;
  const now = () => new Date();
  const gardens = new GardenService({
    repos: createDevRepositories(AsyncStorage),
    coverage: new FixtureCoverageService(),
    pricing: DEMO_PRICING,
    newId,
    now,
  });
  const repos = createDevBookingRepositories(AsyncStorage);
  const ready = seedDemoProviders(repos);
  // Cada lectura espera a que los profesionales de ejemplo estén cargados.
  const waitFor = <T extends object>(repo: T): T =>
    new Proxy(repo, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? async (...args: unknown[]) => (await ready, value.apply(target, args)) : value;
      },
    });
  return new BookingService({
    repos: { providers: waitFor(repos.providers), reviews: waitFor(repos.reviews), bookings: waitFor(repos.bookings), messages: waitFor(repos.messages), notifications: waitFor(repos.notifications), paymentCards: repos.paymentCards, favorites: repos.favorites, applications: repos.applications, team: repos.team },
    gardens,
    newId,
    now,
  });
}
