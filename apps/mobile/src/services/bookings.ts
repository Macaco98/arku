import type { GardenApi } from '@arku/api';
import { BookingService, createDevBookingRepositories, seedDemoProviders, type BookingRepositories } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Reservas y profesionales. Por ahora es un MOCK en el dispositivo, también con Supabase:
 * los profesionales los crea Arku desde su panel, que todavía no existe. Las tablas de
 * reservas llegan con ese panel; las pantallas no cambian porque usan BookingService.
 */
export function createBookings(gardens: GardenApi): { bookings: BookingService; bookingRepos: BookingRepositories } {
  let seq = 0;
  const bookingRepos = createDevBookingRepositories(AsyncStorage);
  const ready = seedDemoProviders(bookingRepos);
  // Cada lectura espera a que los profesionales de ejemplo estén cargados.
  const waitFor = <T extends object>(repo: T): T =>
    new Proxy(repo, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? async (...args: unknown[]) => (await ready, value.apply(target, args)) : value;
      },
    });
  const repos = { providers: waitFor(bookingRepos.providers), reviews: waitFor(bookingRepos.reviews), bookings: waitFor(bookingRepos.bookings), messages: waitFor(bookingRepos.messages), notifications: waitFor(bookingRepos.notifications) };
  const bookings = new BookingService({
    repos,
    gardens,
    newId: () => `${Date.now().toString(36)}-b${(seq++).toString(36)}`,
    now: () => new Date(),
  });
  return { bookings, bookingRepos: repos };
}
