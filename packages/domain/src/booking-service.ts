import {
  bookableDays,
  CANCELLATION_FEE_CENTS,
  isBookableSlot,
  isOfferExpired,
  isOpenBooking,
  isProviderFree,
  offerExpiry,
  rankForArku,
  ratingSummary,
  type AssignmentMode,
  type Booking,
  type Provider,
  type RatingSummary,
  type Review,
  type ServiceWindow,
  type Slot,
} from './booking';
import { NotFoundError } from './garden-service';
import { StorageRepository, type KeyValueStorage, type Repository } from './repositories';
import type { Address, Garden, Quote } from './types';

export interface BookingRepositories {
  providers: Repository<Provider>;
  reviews: Repository<Review>;
  bookings: Repository<Booking>;
}

const PREFIX = 'arku.dev.v1';

/** MOCK de desarrollo, igual que los jardines: se reemplaza por Supabase sin tocar pantallas. */
export function createDevBookingRepositories(storage: KeyValueStorage): BookingRepositories {
  return {
    providers: new StorageRepository<Provider>(storage, `${PREFIX}.providers`),
    reviews: new StorageRepository<Review>(storage, `${PREFIX}.reviews`),
    bookings: new StorageRepository<Booking>(storage, `${PREFIX}.bookings`),
  };
}

/** Lo que la reserva necesita leer de jardines y cotizaciones (GardenService o la API remota). */
export interface GardenReader {
  getQuote(customerId: string, quoteId: string): Promise<Quote>;
  getGarden(customerId: string, gardenId: string): Promise<{ garden: Garden; address: Address }>;
}

export interface BookingDeps {
  repos: BookingRepositories;
  gardens: GardenReader;
  newId: () => string;
  now: () => Date;
}

/** Tarjeta de profesional para listas y perfil. */
export interface ProviderCard {
  provider: Provider;
  rating: RatingSummary;
  /** Ya hizo un servicio en la dirección de este jardín. */
  servedHere: boolean;
  /** Fecha de su última visita terminada para este cliente. */
  lastVisitDate?: string;
}

export interface ProviderProfile extends ProviderCard {
  /** Más recientes primero. */
  reviews: Review[];
}

export interface DayAvailability {
  date: string;
  windows: { window: ServiceWindow; available: boolean }[];
}

export interface CreateBookingInput {
  quoteId: string;
  date: string;
  window: ServiceWindow;
  mode: AssignmentMode;
  /** Obligatorio cuando el cliente elige. */
  providerId?: string;
}

export class NoProvidersError extends Error {
  constructor() {
    super('No hay profesionales disponibles en ese horario. Prueba con otro día o franja.');
    this.name = 'NoProvidersError';
  }
}

export class ProviderUnavailableError extends Error {
  constructor() {
    super('Ese profesional ya no está libre en ese horario. Elige otro o deja que Arku elija.');
    this.name = 'ProviderUnavailableError';
  }
}

/** C09–C14 y C33: fecha, elegir profesional o «Arku elige», reservar, aceptación y reasignación. */
export class BookingService {
  constructor(private readonly deps: BookingDeps) {}

  /** C09: días y franjas; con `providerId`, solo las que ese profesional tiene libres («Volver a pedir»). */
  async availability(customerId: string, quoteId: string, providerId?: string): Promise<DayAvailability[]> {
    const { address } = await this.quoteContext(customerId, quoteId);
    const [providers, bookings] = await Promise.all([this.deps.repos.providers.list(), this.deps.repos.bookings.list()]);
    const pool = providerId ? providers.filter((p) => p.id === providerId) : providers;
    return bookableDays(this.deps.now()).map((day) => ({
      date: day.date,
      windows: day.windows.map((window) => ({
        window,
        available: pool.some((p) => isProviderFree(p, { date: day.date, window, coverageZoneId: address.coverageZoneId }, bookings)),
      })),
    }));
  }

  /** C11: profesionales libres para ese jardín, día y franja. Primero los que ya fueron a esa casa. */
  async listCandidates(customerId: string, quoteId: string, date: string, window: ServiceWindow, exclude: string[] = []): Promise<ProviderCard[]> {
    const { address } = await this.quoteContext(customerId, quoteId);
    const cards = await this.freeCards(customerId, address, { date, window, coverageZoneId: address.coverageZoneId }, exclude);
    return cards.sort(
      (a, b) =>
        Number(b.servedHere) - Number(a.servedHere) ||
        (b.rating.showStars ? b.rating.average : 0) - (a.rating.showStars ? a.rating.average : 0) ||
        b.provider.jobsCompleted - a.provider.jobsCompleted,
    );
  }

  /** C12: perfil con reseñas. */
  async getProvider(customerId: string, providerId: string, addressId?: string): Promise<ProviderProfile> {
    const provider = await this.deps.repos.providers.get(providerId);
    if (!provider || !provider.active) throw new NotFoundError('Profesional');
    const [reviews, mine] = await Promise.all([this.deps.repos.reviews.list({ providerId }), this.customerBookings(customerId)]);
    const visits = mine.filter((b) => b.status === 'completed' && b.providerId === providerId);
    return {
      provider,
      rating: ratingSummary(reviews),
      reviews: reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      servedHere: !!addressId && visits.some((b) => b.addressId === addressId),
      lastVisitDate: lastDate(visits),
    };
  }

  /** «Tus profesionales»: quienes ya hicieron un servicio para el cliente, el más reciente primero. */
  async myProviders(customerId: string): Promise<ProviderCard[]> {
    const visits = (await this.customerBookings(customerId)).filter((b) => b.status === 'completed' && b.providerId);
    const ids = [...new Set(visits.map((b) => b.providerId!))];
    const cards = await Promise.all(ids.map((id) => this.getProvider(customerId, id).catch(() => undefined)));
    return cards
      .filter((c): c is ProviderProfile => !!c)
      .map(({ reviews: _reviews, ...card }) => card)
      .sort((a, b) => (b.lastVisitDate ?? '').localeCompare(a.lastVisitDate ?? ''));
  }

  /** C13 → C14: crea la reserva y ofrece el trabajo a un profesional. No cobra nada. */
  async createBooking(customerId: string, input: CreateBookingInput): Promise<Booking> {
    const { quote, garden, address } = await this.quoteContext(customerId, input.quoteId);
    if (quote.status !== 'accepted' || !quote.price) throw new Error('Acepta el precio de la cotización antes de reservar.');
    const now = this.deps.now();
    if (!isBookableSlot(now, input.date, input.window)) throw new Error('Ese horario ya no está disponible. Elige otro.');
    const existing = (await this.customerBookings(customerId)).find((b) => b.quoteId === quote.id && isOpenBooking(b));
    if (existing) throw new Error('Esta cotización ya tiene una reserva en curso.');
    if (input.mode === 'chosen' && !input.providerId) throw new Error('Elige un profesional o deja que Arku elija.');

    const booking: Booking = {
      id: this.deps.newId(),
      customerId,
      quoteId: quote.id,
      gardenId: garden.id,
      addressId: address.id,
      coverageZoneId: address.coverageZoneId,
      snapshot: quote.snapshot,
      priceCents: quote.price.baseCents,
      isDemoPrice: quote.price.isDemo,
      date: input.date,
      window: input.window,
      mode: input.mode,
      declinedProviderIds: [],
      status: 'awaiting_acceptance',
      createdAt: now.toISOString(),
    };
    const providerId = await this.pickProvider(customerId, address, booking, input.mode === 'chosen' ? input.providerId : undefined);
    return this.deps.repos.bookings.save({ ...booking, providerId, offerExpiresAt: offerExpiry(now) });
  }

  /** La reserva, aplicando el vencimiento de la oferta de 10 minutos. */
  async getBooking(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.customerId !== customerId) throw new NotFoundError('Reserva');
    if (isOfferExpired(booking, this.deps.now())) return this.notAccepted(booking, 'timeout');
    return booking;
  }

  /** Reservas del cliente: abiertas primero (por fecha), luego el historial. */
  async listBookings(customerId: string): Promise<Booking[]> {
    const all = await this.customerBookings(customerId);
    const fresh = await Promise.all(all.map((b) => (isOfferExpired(b, this.deps.now()) ? this.notAccepted(b, 'timeout') : b)));
    const open = fresh.filter(isOpenBooking).sort((a, b) => `${a.date}${a.window}`.localeCompare(`${b.date}${b.window}`));
    const past = fresh.filter((b) => !isOpenBooking(b)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return [...open, ...past];
  }

  /** La reserva abierta de una cotización, si la hay. */
  async openBookingForQuote(customerId: string, quoteId: string): Promise<Booking | undefined> {
    return (await this.listBookings(customerId)).find((b) => b.quoteId === quoteId && isOpenBooking(b));
  }

  /**
   * El profesional acepta o rechaza la oferta. Lo usará la app del profesional;
   * mientras no exista, la app del cliente lo simula en modo demostración.
   */
  async respondToOffer(bookingId: string, answer: 'accept' | 'decline'): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking) throw new NotFoundError('Reserva');
    if (isOfferExpired(booking, this.deps.now())) return this.notAccepted(booking, 'timeout');
    if (booking.status !== 'awaiting_acceptance') throw new Error('Esta reserva ya no espera respuesta.');
    if (answer === 'decline') return this.notAccepted(booking, 'declined');
    return this.deps.repos.bookings.save({
      ...booking,
      status: 'confirmed',
      offerExpiresAt: undefined,
      lastIssue: undefined,
      confirmedAt: this.deps.now().toISOString(),
    });
  }

  /** C33: el profesional no aceptó y el cliente elige a otro o deja que Arku elija. Mismo precio. */
  async reassign(customerId: string, bookingId: string, choice: { mode: AssignmentMode; providerId?: string }): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'reassignment_pending') throw new Error('Esta reserva no necesita otro profesional.');
    if (choice.mode === 'chosen' && !choice.providerId) throw new Error('Elige un profesional o deja que Arku elija.');
    const { address } = await this.deps.gardens.getGarden(customerId, booking.gardenId);
    const next = { ...booking, mode: choice.mode };
    const providerId = await this.pickProvider(customerId, address, next, choice.mode === 'chosen' ? choice.providerId : undefined);
    return this.deps.repos.bookings.save({
      ...next,
      providerId,
      status: 'awaiting_acceptance',
      offerExpiresAt: offerExpiry(this.deps.now()),
      lastIssue: undefined,
    });
  }

  /** Cancelar es gratis mientras el servicio no haya terminado (decisión del 2026-11-30). */
  async cancel(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (!isOpenBooking(booking)) throw new Error('Esta reserva ya no se puede cancelar.');
    return this.deps.repos.bookings.save({
      ...booking,
      status: 'cancelled',
      offerExpiresAt: undefined,
      cancelledAt: this.deps.now().toISOString(),
      cancellationFeeCents: CANCELLATION_FEE_CENTS,
    });
  }

  /** El profesional no aceptó: Arku ofrece al siguiente; si el cliente lo eligió, decide el cliente. */
  private async notAccepted(booking: Booking, issue: 'declined' | 'timeout'): Promise<Booking> {
    const declined = booking.providerId ? [...booking.declinedProviderIds, booking.providerId] : booking.declinedProviderIds;
    const base: Booking = { ...booking, declinedProviderIds: declined, providerId: undefined, offerExpiresAt: undefined, lastIssue: issue };
    if (booking.mode === 'arku') {
      const { address } = await this.deps.gardens.getGarden(booking.customerId, booking.gardenId);
      try {
        const providerId = await this.pickProvider(booking.customerId, address, base);
        return this.deps.repos.bookings.save({ ...base, providerId, offerExpiresAt: offerExpiry(this.deps.now()) });
      } catch (e) {
        if (!(e instanceof NoProvidersError)) throw e;
        return this.deps.repos.bookings.save({ ...base, status: 'reassignment_pending', lastIssue: 'no_providers' });
      }
    }
    return this.deps.repos.bookings.save({ ...base, status: 'reassignment_pending' });
  }

  /** Con `chosen`, comprueba que siga libre; si no, Arku elige al mejor candidato. */
  private async pickProvider(customerId: string, address: Address, booking: Booking, chosen?: string): Promise<string> {
    const slot = { date: booking.date, window: booking.window, coverageZoneId: address.coverageZoneId };
    const exclude = [...booking.declinedProviderIds];
    const cards = await this.freeCards(customerId, address, slot, exclude, booking.id);
    if (chosen) {
      if (!cards.some((c) => c.provider.id === chosen)) throw new ProviderUnavailableError();
      return chosen;
    }
    const best = rankForArku(cards)[0];
    if (!best) throw new NoProvidersError();
    return best.provider.id;
  }

  private async freeCards(customerId: string, address: Address, slot: Slot, exclude: string[], ignoreBookingId?: string): Promise<ProviderCard[]> {
    const [providers, all, reviews] = await Promise.all([
      this.deps.repos.providers.list(),
      this.deps.repos.bookings.list(),
      this.deps.repos.reviews.list(),
    ]);
    const bookings = all.filter((b) => b.id !== ignoreBookingId);
    const visits = bookings.filter((b) => b.customerId === customerId && b.status === 'completed');
    return providers
      .filter((p) => !exclude.includes(p.id) && isProviderFree(p, slot, bookings))
      .map((provider) => {
        const theirs = visits.filter((b) => b.providerId === provider.id);
        return {
          provider,
          rating: ratingSummary(reviews.filter((r) => r.providerId === provider.id)),
          servedHere: theirs.some((b) => b.addressId === address.id),
          lastVisitDate: lastDate(theirs),
        };
      });
  }

  private async quoteContext(customerId: string, quoteId: string) {
    const quote = await this.deps.gardens.getQuote(customerId, quoteId);
    const { garden, address } = await this.deps.gardens.getGarden(customerId, quote.gardenId);
    return { quote, garden, address };
  }

  private customerBookings(customerId: string) {
    return this.deps.repos.bookings.list({ customerId });
  }
}

function lastDate(bookings: Booking[]): string | undefined {
  return bookings.map((b) => b.date).sort().at(-1);
}
