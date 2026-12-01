import type { GardenApi } from '@arku/api';
import { BookingService, createDevBookingRepositories, DemoPaymentGateway, PaymentService, seedDemoProviders, type BookingRepositories } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Reservas y profesionales. Por ahora es un MOCK en el dispositivo, también con Supabase:
 * los profesionales los crea Arku desde su panel, que todavía no existe. Las tablas de
 * reservas llegan con ese panel; las pantallas no cambian porque usan BookingService.
 */
export function createBookings(gardens: GardenApi): { bookings: BookingService; payments: PaymentService; bookingRepos: BookingRepositories } {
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
  const repos = { providers: waitFor(bookingRepos.providers), reviews: waitFor(bookingRepos.reviews), bookings: waitFor(bookingRepos.bookings), messages: waitFor(bookingRepos.messages), notifications: waitFor(bookingRepos.notifications), paymentCards: bookingRepos.paymentCards, favorites: bookingRepos.favorites, applications: bookingRepos.applications, team: bookingRepos.team };
  const newId = () => `${Date.now().toString(36)}-b${(seq++).toString(36)}`;
  const now = () => new Date();
  // MOCK: procesador de prueba hasta que Arku elija uno. Nunca se guarda el número completo ni el CVV.
  let bookings: BookingService;
  const payments = new PaymentService({
    cards: repos.paymentCards,
    gateway: new DemoPaymentGateway(newId),
    newId,
    now,
    hasOpenBookings: (customerId) => bookings.hasOpenBookings(customerId),
  });
  bookings = new BookingService({ repos, gardens, newId, now, payments });
  return { bookings, payments, bookingRepos: repos };
}
