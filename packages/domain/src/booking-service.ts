import {
  bookableDays,
  ecuadorClock,
  canCancel,
  CANCELLATION_FEE_CENTS,
  DEFAULT_ETA_MINUTES,
  finalPriceCents,
  isChatOpen,
  isValidArrivalCode,
  MAX_COMMENT_LENGTH,
  MAX_EVIDENCE_PHOTOS,
  MAX_TIP_CENTS,
  reviewerName,
  type IssueCategory,
  type Rating,
  maskContactInfo,
  MAX_MESSAGE_LENGTH,
  pendingExtra,
  type BookingMessage,
  type ExtraRequest,
  type VisitStage,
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
import { assertCents } from './money';
import { StorageRepository, type KeyValueStorage, type Repository } from './repositories';
import type { Address, Customer, Garden, Quote } from './types';

export interface BookingRepositories {
  providers: Repository<Provider>;
  reviews: Repository<Review>;
  bookings: Repository<Booking>;
  messages: Repository<BookingMessage>;
}

const PREFIX = 'arku.dev.v1';

/** MOCK de desarrollo, igual que los jardines: se reemplaza por Supabase sin tocar pantallas. */
export function createDevBookingRepositories(storage: KeyValueStorage): BookingRepositories {
  return {
    providers: new StorageRepository<Provider>(storage, `${PREFIX}.providers`),
    reviews: new StorageRepository<Review>(storage, `${PREFIX}.reviews`),
    bookings: new StorageRepository<Booking>(storage, `${PREFIX}.bookings`),
    messages: new StorageRepository<BookingMessage>(storage, `${PREFIX}.messages`),
  };
}

/** Lo que la reserva necesita leer de jardines y cotizaciones (GardenService o la API remota). */
export interface GardenReader {
  getQuote(customerId: string, quoteId: string): Promise<Quote>;
  getGarden(customerId: string, gardenId: string): Promise<{ garden: Garden; address: Address }>;
  getCustomer(customerId: string): Promise<Customer | undefined>;
}

export interface BookingDeps {
  repos: BookingRepositories;
  gardens: GardenReader;
  newId: () => string;
  now: () => Date;
  /** Código de llegada de 4 dígitos; aleatorio si no se indica. */
  newArrivalCode?: () => string;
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

export class ArrivalCodeError extends Error {
  constructor() {
    super('El código no coincide. Pídele al cliente el código de 4 dígitos que ve en su app.');
    this.name = 'ArrivalCodeError';
  }
}

export class NotActivatedError extends Error {
  constructor() {
    super('Este número no está activado en Arku Pro. Arku activa a cada profesional después de verificarlo en persona.');
    this.name = 'NotActivatedError';
  }
}

/** Lo que ve el profesional de un trabajo: sin teléfono ni apellido completo del cliente. */
export interface ProviderJob {
  booking: Booking;
  /** «Ana P.» */
  customerName: string;
  address: { line: string; reference?: string; arrivalInstructions?: string };
  garden: { name: string; accessNotes: string; photoCount: number };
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
    return this.withVisit(booking);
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
      stage: 'scheduled',
      arrivalCode: this.newArrivalCode(),
      extras: [],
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

  /** Cancelar es gratis (decisión del 2026-11-30) hasta que el profesional llega. */
  async cancel(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (!canCancel(booking)) {
      throw new Error(isOpenBooking(booking) ? 'El profesional ya llegó. Si algo salió mal, escríbele por el chat o repórtalo a Arku.' : 'Esta reserva ya no se puede cancelar.');
    }
    return this.deps.repos.bookings.save({
      ...booking,
      status: 'cancelled',
      offerExpiresAt: undefined,
      cancelledAt: this.deps.now().toISOString(),
      cancellationFeeCents: CANCELLATION_FEE_CENTS,
    });
  }

  // ── Arku Pro: lo que ve y hace el profesional ──

  /** P02 · Entrar: solo profesionales activos que Arku verificó y dio de alta. */
  async signInProvider(phone: string): Promise<Provider> {
    const normalized = phone.replace(/\D/g, '');
    const provider = (await this.deps.repos.providers.list()).find((p) => p.phone === normalized);
    if (!provider || !provider.active || !provider.verifiedAt) throw new NotActivatedError();
    return provider;
  }

  async getMe(providerId: string): Promise<ProviderProfile> {
    const provider = await this.deps.repos.providers.get(providerId);
    if (!provider || !provider.active) throw new NotFoundError('Profesional');
    const reviews = await this.deps.repos.reviews.list({ providerId });
    return { provider, rating: ratingSummary(reviews), reviews: reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), servedHere: false };
  }

  /** P05 · Ofertas que esperan su respuesta. Las vencidas pasan al siguiente o al cliente. */
  async listOffers(providerId: string): Promise<ProviderJob[]> {
    const mine = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId);
    const now = this.deps.now();
    const fresh = await Promise.all(mine.map((b) => (isOfferExpired(b, now) ? this.notAccepted(b, 'timeout') : b)));
    const offers = fresh.filter((b) => b.status === 'awaiting_acceptance' && b.providerId === providerId);
    return Promise.all(offers.sort((a, b) => (a.offerExpiresAt ?? '').localeCompare(b.offerExpiresAt ?? '')).map((b) => this.toJob(b)));
  }

  /** P04 · Agenda: trabajos confirmados desde hoy, en orden de fecha y franja. */
  async agenda(providerId: string): Promise<ProviderJob[]> {
    const today = ecuadorClock(this.deps.now()).date;
    const jobs = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId).filter((b) => b.status === 'confirmed' && b.date >= today);
    const order = (b: Booking) => `${b.date}${b.window === 'manana' ? 0 : 1}`;
    return Promise.all(jobs.sort((a, b) => order(a).localeCompare(order(b))).map((b) => this.toJob(b)));
  }

  /** P14 · Historial: terminados, el más reciente primero. */
  async providerHistory(providerId: string): Promise<ProviderJob[]> {
    const done = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId).filter((b) => b.status === 'completed');
    return Promise.all(done.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).map((b) => this.toJob(b)));
  }

  /** P06 · Detalle de una oferta o trabajo; solo del profesional al que se le ofreció. */
  async getJob(providerId: string, bookingId: string): Promise<ProviderJob> {
    let booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Trabajo');
    if (isOfferExpired(booking, this.deps.now())) booking = await this.notAccepted(booking, 'timeout');
    if (booking.providerId !== providerId) throw new Error('Esta oferta venció y se le ofreció a otro profesional.');
    return this.toJob(await this.withVisit(booking));
  }

  /** P07 · Aceptar o rechazar desde Arku Pro: comprueba que la oferta sea suya. */
  async respondAsProvider(providerId: string, bookingId: string, answer: 'accept' | 'decline'): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Oferta');
    return this.respondToOffer(bookingId, answer);
  }

  private async toJob(booking: Booking): Promise<ProviderJob> {
    const [customer, place] = await Promise.all([
      this.deps.gardens.getCustomer(booking.customerId),
      this.deps.gardens.getGarden(booking.customerId, booking.gardenId).catch(() => undefined),
    ]);
    return {
      booking,
      customerName: customer ? reviewerName(customer.firstName, customer.lastName) : 'Cliente',
      address: place
        ? { line: place.address.line, reference: place.address.reference, arrivalInstructions: place.address.arrivalInstructions }
        : { line: booking.snapshot.addressLine },
      garden: { name: booking.snapshot.gardenName, accessNotes: place?.garden.accessNotes ?? '', photoCount: place?.garden.photos.length ?? 0 },
    };
  }

  // ── C17 · Seguimiento. Lo marcará la app del profesional; mientras no exista, se simula. ──

  /** El profesional sale hacia la casa e indica en cuántos minutos llega. */
  async startRoute(bookingId: string, etaMinutes = DEFAULT_ETA_MINUTES): Promise<Booking> {
    const booking = await this.visit(bookingId, 'scheduled', 'El profesional ya salió.');
    if (!Number.isInteger(etaMinutes) || etaMinutes < 1 || etaMinutes > 180) throw new Error('La hora estimada debe estar entre 1 y 180 minutos.');
    const now = this.deps.now();
    return this.deps.repos.bookings.save({
      ...booking,
      stage: 'en_route',
      enRouteAt: now.toISOString(),
      etaAt: new Date(now.getTime() + etaMinutes * 60_000).toISOString(),
    });
  }

  /** El profesional llegó a la dirección. */
  async arrive(bookingId: string): Promise<Booking> {
    const booking = await this.visit(bookingId, 'en_route', 'El profesional todavía no ha salido o ya llegó.');
    return this.deps.repos.bookings.save({ ...booking, stage: 'arrived', arrivedAt: this.deps.now().toISOString() });
  }

  /** Empieza el trabajo solo con el código que el cliente le da: así el cliente sabe que es la persona correcta. */
  async startWork(bookingId: string, code: string): Promise<Booking> {
    const booking = await this.visit(bookingId, 'arrived', 'El profesional tiene que llegar antes de empezar.');
    if (!isValidArrivalCode(code.trim()) || code.trim() !== booking.arrivalCode) throw new ArrivalCodeError();
    return this.deps.repos.bookings.save({ ...booking, stage: 'in_progress', startedAt: this.deps.now().toISOString() });
  }

  /** C18 · El profesional propone un extra. No se hace ni se cobra sin la aprobación del cliente. */
  async proposeExtra(bookingId: string, input: { description: string; priceCents: number; isDemoPrice: boolean }): Promise<Booking> {
    const booking = await this.visit(bookingId, 'in_progress', 'Los extras se proponen durante el trabajo.');
    if (pendingExtra(booking)) throw new Error('Ya hay un extra esperando la respuesta del cliente.');
    const description = input.description.trim();
    if (description.length < 3 || description.length > 120) throw new Error('Describe el extra en 3 a 120 caracteres.');
    assertCents(input.priceCents);
    if (input.priceCents === 0) throw new Error('El extra necesita un precio.');
    const extra: ExtraRequest = {
      id: this.deps.newId(),
      description,
      priceCents: input.priceCents,
      isDemoPrice: input.isDemoPrice,
      status: 'proposed',
      proposedAt: this.deps.now().toISOString(),
    };
    return this.deps.repos.bookings.save({ ...booking, extras: [...(booking.extras ?? []), extra] });
  }

  /** C32 · El cliente aprueba o rechaza el extra. Rechazar no cambia el precio garantizado. */
  async decideExtra(customerId: string, bookingId: string, extraId: string, answer: 'approve' | 'reject'): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    const extra = booking.extras?.find((e) => e.id === extraId);
    if (!extra) throw new NotFoundError('Extra');
    if (extra.status !== 'proposed') throw new Error('Ya respondiste a este extra.');
    if (booking.status !== 'confirmed') throw new Error('Esta reserva ya no acepta extras.');
    const decided: ExtraRequest = { ...extra, status: answer === 'approve' ? 'approved' : 'rejected', decidedAt: this.deps.now().toISOString() };
    return this.deps.repos.bookings.save({ ...booking, extras: booking.extras!.map((e) => (e.id === extraId ? decided : e)) });
  }

  /**
   * C19 · El profesional marca el trabajo como terminado con fotos de antes y después;
   * el cliente no confirma (Bernardo, 2026-11-30).
   */
  async finish(bookingId: string, evidence: { before: string[]; after: string[] }): Promise<Booking> {
    const booking = await this.visit(bookingId, 'in_progress', 'El trabajo todavía no ha empezado.');
    if (pendingExtra(booking)) throw new Error('Espera a que el cliente responda el extra antes de terminar.');
    if (!evidence.after.length) throw new Error('Sube al menos una foto de cómo quedó el jardín.');
    if (evidence.before.length > MAX_EVIDENCE_PHOTOS || evidence.after.length > MAX_EVIDENCE_PHOTOS) throw new Error(`Hasta ${MAX_EVIDENCE_PHOTOS} fotos de antes y ${MAX_EVIDENCE_PHOTOS} de después.`);
    if ([...evidence.before, ...evidence.after].some((k) => /^https?:/i.test(k) || !k.trim())) throw new Error('Las fotos se guardan como archivos privados, no como enlaces.');
    return this.deps.repos.bookings.save({
      ...booking,
      status: 'completed',
      completedAt: this.deps.now().toISOString(),
      finalPriceCents: finalPriceCents(booking),
      evidence: { before: [...evidence.before], after: [...evidence.after] },
    });
  }

  // ── C23 · Calificación, propina y problemas. Solo quien recibió el servicio. ──

  /** Califica una vez, con comentario opcional y propina opcional (100 % para el profesional). */
  async rate(customerId: string, bookingId: string, input: { rating: number; comment?: string; tipCents?: number }): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'completed' || !booking.providerId) throw new Error('Solo puedes calificar un servicio terminado.');
    if (booking.reviewId) throw new Error('Ya calificaste este servicio.');
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) throw new Error('Elige de 1 a 5 estrellas.');
    const comment = (input.comment ?? '').trim();
    if (comment.length > MAX_COMMENT_LENGTH) throw new Error(`El comentario puede tener hasta ${MAX_COMMENT_LENGTH} caracteres.`);
    const tip = input.tipCents ?? 0;
    assertCents(tip);
    if (tip > MAX_TIP_CENTS) throw new Error('La propina máxima es de $50,00.');
    const customer = await this.deps.gardens.getCustomer(customerId);
    if (!customer) throw new NotFoundError('Cliente');
    const now = this.deps.now().toISOString();
    const review = await this.deps.repos.reviews.save({
      id: this.deps.newId(),
      providerId: booking.providerId,
      bookingId: booking.id,
      customerId,
      authorName: reviewerName(customer.firstName, customer.lastName),
      rating: input.rating as Rating,
      comment: maskContactInfo(comment).text,
      createdAt: now,
    });
    return this.deps.repos.bookings.save({ ...booking, reviewId: review.id, tipCents: tip || undefined, ratingDismissedAt: undefined });
  }

  /** «Ahora no»: deja de pedir la calificación, pero se puede calificar después desde la reserva. */
  async dismissRating(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'completed') throw new Error('Este servicio todavía no termina.');
    return this.deps.repos.bookings.save({ ...booking, ratingDismissedAt: this.deps.now().toISOString() });
  }

  async getReview(customerId: string, bookingId: string): Promise<Review | undefined> {
    const booking = await this.getBooking(customerId, bookingId);
    return booking.reviewId ? this.deps.repos.reviews.get(booking.reviewId) : undefined;
  }

  /** C22 · El cliente reporta un problema con un servicio terminado; lo revisa el equipo de Arku. */
  async reportIssue(customerId: string, bookingId: string, input: { category: IssueCategory; detail: string }): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'completed') throw new Error('Puedes reportar un problema cuando el servicio termina. Antes, escríbele al profesional por el chat.');
    if (booking.issueReport?.status === 'open') throw new Error('Ya reportaste un problema con este servicio. Arku lo está revisando.');
    const detail = input.detail.trim();
    if (detail.length < 10) throw new Error('Cuéntanos qué pasó en al menos 10 caracteres.');
    if (detail.length > MAX_COMMENT_LENGTH) throw new Error(`El detalle puede tener hasta ${MAX_COMMENT_LENGTH} caracteres.`);
    return this.deps.repos.bookings.save({
      ...booking,
      issueReport: { category: input.category, detail: maskContactInfo(detail).text, createdAt: this.deps.now().toISOString(), status: 'open' },
    });
  }

  // ── Chat dentro de Arku ──

  async listMessages(customerId: string, bookingId: string): Promise<BookingMessage[]> {
    await this.getBooking(customerId, bookingId);
    return (await this.deps.repos.messages.list({ bookingId })).sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id));
  }

  async sendMessage(customerId: string, bookingId: string, text: string): Promise<BookingMessage> {
    return this.postMessage(await this.getBooking(customerId, bookingId), 'customer', text);
  }

  /** Lo usará la app del profesional; en el prototipo se simula. */
  async sendProviderMessage(bookingId: string, text: string): Promise<BookingMessage> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking) throw new NotFoundError('Reserva');
    return this.postMessage(booking, 'provider', text);
  }

  private async postMessage(booking: Booking, from: BookingMessage['from'], raw: string): Promise<BookingMessage> {
    if (!isChatOpen(booking)) throw new Error('El chat se abre cuando el profesional acepta y se cierra al terminar el servicio.');
    const trimmed = raw.trim();
    if (!trimmed) throw new Error('Escribe un mensaje.');
    if (trimmed.length > MAX_MESSAGE_LENGTH) throw new Error(`El mensaje puede tener hasta ${MAX_MESSAGE_LENGTH} caracteres.`);
    return this.deps.repos.messages.save({
      id: this.deps.newId(),
      bookingId: booking.id,
      from,
      text: maskContactInfo(trimmed).text,
      sentAt: this.deps.now().toISOString(),
    });
  }

  private async visit(bookingId: string, stage: VisitStage, wrongStage: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking) throw new NotFoundError('Reserva');
    if (booking.status !== 'confirmed') throw new Error('Esta reserva no está confirmada.');
    const current = await this.withVisit(booking);
    if (current.stage !== stage) throw new Error(wrongStage);
    return current;
  }

  /** Reservas confirmadas antes del seguimiento (datos de prueba guardados): reciben etapa y código. */
  private async withVisit(booking: Booking): Promise<Booking> {
    if (booking.status !== 'confirmed' || booking.stage) return booking;
    return this.deps.repos.bookings.save({ ...booking, stage: 'scheduled', arrivalCode: this.newArrivalCode(), extras: booking.extras ?? [] });
  }

  private newArrivalCode(): string {
    const code = this.deps.newArrivalCode?.() ?? String(Math.floor(Math.random() * 10_000)).padStart(4, '0');
    if (!isValidArrivalCode(code)) throw new Error('Código de llegada inválido.');
    return code;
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
