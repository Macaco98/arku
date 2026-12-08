import {
  bookableDays,
  ecuadorClock,
  canCancel,
  canReschedule,
  isRescheduleExpired,
  MAX_EXTRA_PRICE_CENTS,
  MAX_RESCHEDULE_PROPOSALS,
  MIN_EXTRA_PRICE_CENTS,
  splitExtraPrice,
  CANCELLATION_FEE_CENTS,
  DEFAULT_ETA_MINUTES,
  finalPriceCents,
  serviceChargeCents,
  isChatOpen,
  isValidArrivalCode,
  MAX_AGREED_PRICE_CENTS,
  needsPriceAgreement,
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
  addDays,
  isBlocked,
  weekdayOf,
  MAX_BLOCK_DAYS_AHEAD,
  providerPayCents,
  providerPayBreakdown,
  clientPriceFromProvider,
  providerPriceFromClient,
  ecuadorMonth,
  SERVICE_WINDOWS,
  WINDOW_INFO,
  type AppNotification,
  type NotificationKind,
  type Recipient,
  type TimeBlock,
  GUARANTEE_DAYS,
  isUnderGuarantee,
  isFullyVerified,
  isVisitPassValid,
  MAX_PROVIDER_NOTE_LENGTH,
  MONTH_NAMES,
  REDO_CATEGORIES,
  REMINDER_WEEKS,
  type GardenLogEntry,
  type RedoPreference,
  type VisitPass,
  withOfferEvent,
  normalizeExtraWish,
  type ExtraWish,
} from './booking';
import { NotFoundError } from './garden-service';
import { applicationErrors, INTERVIEW_PLACES, isOpenApplication, MAX_APPLICATION_ABOUT, REAPPLY_DAYS, type ApplicationInput, type ProviderApplication } from './applications';
import { activeZones, loadSettings, type ServiceSettings } from './settings';
import type { TeamMember } from './team';
import { providerPriceForQuote } from './pricing-demo';
import { cardLabel, type PaymentCard, type PaymentService } from './payments';
import { accessKey, billingErrors, invoiceAmounts, invoiceNumber, numericCodeFor, ARKU_ISSUER, IVA_PERCENT, type BillingInput, type BillingProfile, type Invoice } from './invoices';
import type { ActivityEntry } from './activity';
import type { NotificationTone } from './notifications';
import { accountLabel, chargeId, chargesForBooking, chargeStatus, jobPayoutStatus, type ChargeStatus, type PayoutAccount, type ProviderCharge, type ProviderPayout, type ProviderPayoutSummary } from './payouts';
import { assertCents, formatUSD } from './money';
import { StorageRepository, type KeyValueStorage, type Repository } from './repositories';
import type { Address, Cents, Coordinates, CoverageZone, Customer, Garden, Quote } from './types';
import { MAX_WAITLIST_LINE, sameWaitlistRequest, type WaitlistEntry } from './waitlist';
import {
  availableCredits,
  discountFor,
  isReferralCodeFormat,
  makeReferralCode,
  normalizeReferralCode,
  REFERRAL_DISCOUNT_CENTS,
  REFERRAL_VISITS,
  type ReferralAccount,
  type ReferralCredit,
  type ReferralFriend,
} from './referrals';


/** Un cobro a la tarjeta del cliente: el del trabajo terminado o el de la propina, cada uno aparte. */
export interface CustomerCharge {
  part: 'service' | 'tip';
  cents: Cents;
  chargedAt: string;
}

export interface BookingRepositories {
  providers: Repository<Provider>;
  reviews: Repository<Review>;
  bookings: Repository<Booking>;
  messages: Repository<BookingMessage>;
  notifications: Repository<AppNotification>;
  /** MOCK hasta elegir procesador: tarjetas tokenizadas (sin número completo ni CVV). */
  paymentCards: Repository<PaymentCard>;
  /** Profesionales favoritos de cada cliente. */
  favorites: Repository<FavoriteProvider>;
  /** Postulaciones a Arku Pro. En el piloto viven en el servidor; solo el equipo de Arku las lee. */
  applications: Repository<ProviderApplication>;
  /** Personas del equipo de Arku que entran a Arku Admin. */
  team: Repository<TeamMember>;
  /** Cobros de cada trabajo terminado y si el procesador ya los acreditó. */
  charges: Repository<ProviderCharge>;
  /** Transferencias de Arku a los profesionales. */
  payouts: Repository<ProviderPayout>;
  /** Cuenta bancaria de cada profesional (id = id del profesional). En el piloto solo la lee el equipo de Arku. */
  payoutAccounts: Repository<PayoutAccount>;
  /** Registro de lo que hizo el equipo en Arku Admin. En el piloto solo lo escribe el servidor. */
  activity: Repository<ActivityEntry>;
  /** Precios y zonas que el equipo cambia en Arku Admin (un solo registro, id «current»). */
  settings: Repository<ServiceSettings>;
  /** «Avísame cuando lleguen»: direcciones fuera de cobertura. */
  waitlist: Repository<WaitlistEntry>;
  /** «Invita a un vecino»: código y descuentos de cada cliente (id = id del cliente). */
  referrals: Repository<ReferralAccount>;
  /** Facturas electrónicas de cada visita cobrada (id = id de la reserva). */
  invoices: Repository<Invoice>;
  /** Datos de facturación de cada cliente (id = id del cliente). */
  billing: Repository<BillingProfile>;
}

/** El cliente marcó a un profesional como favorito. `id` = `${customerId}:${providerId}`. */
export interface FavoriteProvider {
  id: string;
  customerId: string;
  providerId: string;
  createdAt: string;
}

const PREFIX = 'arku.dev.v1';

/** MOCK de desarrollo, igual que los jardines: se reemplaza por Supabase sin tocar pantallas. */
export function createDevBookingRepositories(storage: KeyValueStorage): BookingRepositories {
  return {
    providers: new StorageRepository<Provider>(storage, `${PREFIX}.providers`),
    reviews: new StorageRepository<Review>(storage, `${PREFIX}.reviews`),
    bookings: new StorageRepository<Booking>(storage, `${PREFIX}.bookings`),
    messages: new StorageRepository<BookingMessage>(storage, `${PREFIX}.messages`),
    notifications: new StorageRepository<AppNotification>(storage, `${PREFIX}.notifications`),
    paymentCards: new StorageRepository<PaymentCard>(storage, `${PREFIX}.paymentCards`),
    favorites: new StorageRepository<FavoriteProvider>(storage, `${PREFIX}.favorites`),
    applications: new StorageRepository<ProviderApplication>(storage, `${PREFIX}.applications`),
    team: new StorageRepository<TeamMember>(storage, `${PREFIX}.team`),
    charges: new StorageRepository<ProviderCharge>(storage, `${PREFIX}.charges`),
    payouts: new StorageRepository<ProviderPayout>(storage, `${PREFIX}.payouts`),
    payoutAccounts: new StorageRepository<PayoutAccount>(storage, `${PREFIX}.payoutAccounts`),
    activity: new StorageRepository<ActivityEntry>(storage, `${PREFIX}.activity`),
    settings: new StorageRepository<ServiceSettings>(storage, `${PREFIX}.settings`),
    waitlist: new StorageRepository<WaitlistEntry>(storage, `${PREFIX}.waitlist`),
    referrals: new StorageRepository<ReferralAccount>(storage, `${PREFIX}.referrals`),
    invoices: new StorageRepository<Invoice>(storage, `${PREFIX}.invoices`),
    billing: new StorageRepository<BillingProfile>(storage, `${PREFIX}.billing`),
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
  /** App del cliente: tarjetas para reservar. Con él, reservar exige una tarjeta vigente. */
  payments?: PaymentService;
  /** Código del enlace para quien abre la puerta; aleatorio y difícil de adivinar si no se indica. */
  newShareToken?: () => string;
  /** 4 dígitos del código de invitación; aleatorios si no se indica. */
  newReferralDigits?: () => string;
}

/** Tarjeta de profesional para listas y perfil. */
export interface ProviderCard {
  provider: Provider;
  rating: RatingSummary;
  /** Ya hizo un servicio en la dirección de este jardín. */
  servedHere: boolean;
  /** El cliente lo marcó como favorito. */
  favorite?: boolean;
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
  /** Tarjeta con que paga; si falta, la principal. */
  cardId?: string;
  /** «¿Algo más para esta visita?» (opcional). */
  extraWish?: ExtraWish;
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

/**
 * El celular no entra a Arku Pro. `unknown`: Arku no lo conoce, puede postular. `applied`: su
 * postulación está en revisión. `pending`: Arku lo aprobó y falta activarlo.
 */
export class NotActivatedError extends Error {
  constructor(
    readonly reason: 'unknown' | 'applied' | 'pending' = 'unknown',
    message = 'Este número no está activado en Arku Pro. Si aún no trabajas con Arku, postula desde la pantalla de inicio.',
  ) {
    super(message);
    this.name = 'NotActivatedError';
  }
}

/** «el 3/12 a las 10:00, en la oficina de Arku». */
function interviewText(a: ProviderApplication) {
  if (!a.interview) return '';
  const [, m, d] = a.interview.date.split('-');
  return `el ${Number(d)}/${Number(m)} a las ${a.interview.time}, ${INTERVIEW_PLACES[a.interview.place].toLowerCase()}`;
}

/** Lo que ve el profesional de un trabajo: sin teléfono ni apellido completo del cliente. */
export interface ProviderJob {
  booking: Booking;
  /** «Ana P.» */
  customerName: string;
  address: { line: string; reference?: string; arrivalInstructions?: string };
  garden: { name: string; accessNotes: string; photoCount: number };
  /** Lo que recibe el profesional: su precio del jardín y de los extras aprobados, más la propina. Nunca ve el precio al cliente. */
  payCents: number;
  /** Calificación del cliente, cuando el trabajo terminó y calificó. */
  review?: Review;
  /** Si Arku ya le pagó este trabajo; solo en trabajos terminados que se cobraron. */
  payout?: { status: ChargeStatus; paidAt?: string };
}

/** P21 · Ganancias de un mes: lo que Arku le paga por los trabajos terminados ese mes (hora de Ecuador). */
export interface ProviderEarnings {
  /** "2026-11" */
  month: string;
  /** Meses con trabajos terminados, más el actual; el más reciente primero. */
  months: string[];
  totalCents: Cents;
  /** Su parte del precio de los jardines. */
  workCents: Cents;
  /** Su parte de los extras aprobados. */
  extrasCents: Cents;
  /** Propinas: 100 % para el profesional. */
  tipsCents: Cents;
  /** Trabajos terminados ese mes, el más reciente primero. */
  jobs: ProviderJob[];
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
        Number(!!b.favorite) - Number(!!a.favorite) ||
        Number(b.servedHere) - Number(a.servedHere) ||
        (b.rating.showStars ? b.rating.average : 0) - (a.rating.showStars ? a.rating.average : 0) ||
        b.provider.jobsCompleted - a.provider.jobsCompleted,
    );
  }

  /** C12: perfil con reseñas. */
  async getProvider(customerId: string, providerId: string, addressId?: string): Promise<ProviderProfile> {
    const provider = await this.deps.repos.providers.get(providerId);
    if (!provider || !provider.active) throw new NotFoundError('Profesional');
    const [reviews, mine, favorite] = await Promise.all([
      this.deps.repos.reviews.list({ providerId }),
      this.customerBookings(customerId),
      this.deps.repos.favorites.get(favoriteId(customerId, providerId)),
    ]);
    const visits = mine.filter((b) => b.status === 'completed' && b.providerId === providerId);
    return {
      provider,
      favorite: !!favorite,
      rating: ratingSummary(reviews),
      reviews: reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      servedHere: !!addressId && visits.some((b) => b.addressId === addressId),
      lastVisitDate: lastDate(visits),
    };
  }

  /** «Tus profesionales»: favoritos y quienes ya hicieron un servicio para el cliente; favoritos primero, luego el más reciente. */
  async myProviders(customerId: string): Promise<ProviderCard[]> {
    const visits = (await this.customerBookings(customerId)).filter((b) => b.status === 'completed' && b.providerId);
    const favorites = await this.deps.repos.favorites.list({ customerId });
    const ids = [...new Set([...favorites.map((f) => f.providerId), ...visits.map((b) => b.providerId!)])];
    const cards = await Promise.all(ids.map((id) => this.getProvider(customerId, id).catch(() => undefined)));
    return cards
      .filter((c): c is ProviderProfile => !!c)
      .map(({ reviews: _reviews, ...card }) => card)
      .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || (b.lastVisitDate ?? '').localeCompare(a.lastVisitDate ?? ''));
  }

  /** Marca o quita a un profesional de los favoritos del cliente. */
  async setFavorite(customerId: string, providerId: string, favorite: boolean): Promise<void> {
    const id = favoriteId(customerId, providerId);
    if (!favorite) return this.deps.repos.favorites.remove(id);
    const provider = await this.deps.repos.providers.get(providerId);
    if (!provider || !provider.active) throw new NotFoundError('Profesional');
    await this.deps.repos.favorites.save({ id, customerId, providerId, createdAt: this.deps.now().toISOString() });
  }

  /** «Avísame cuando lleguen»: guarda una dirección fuera de cobertura (una vez por dirección). */
  async joinWaitlist(customerId: string, line: string, coordinates: Coordinates): Promise<WaitlistEntry> {
    const text = line.trim().slice(0, MAX_WAITLIST_LINE);
    if (!text) throw new Error('Escribe la dirección antes de pedir el aviso.');
    const existing = (await this.deps.repos.waitlist.list({ customerId })).find((e) => sameWaitlistRequest(e, { customerId, line: text }));
    if (existing) return existing;
    const entry: WaitlistEntry = { id: this.deps.newId(), customerId, line: text, coordinates, createdAt: this.deps.now().toISOString() };
    await this.deps.repos.waitlist.save(entry);
    return entry;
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
    const payment = this.deps.payments ? await this.deps.payments.cardForBooking(customerId, input.cardId) : undefined;
    const extraWish = normalizeExtraWish(input.extraWish);

    const booking: Booking = {
      id: this.deps.newId(),
      customerId,
      quoteId: quote.id,
      gardenId: garden.id,
      addressId: address.id,
      coverageZoneId: address.coverageZoneId,
      snapshot: quote.snapshot,
      priceCents: quote.price.baseCents,
      providerPriceCents: quote.price.providerCents ?? providerPriceForQuote(quote.snapshot.sizeBand, quote.price.baseCents),
      isDemoPrice: quote.price.isDemo,
      date: input.date,
      window: input.window,
      mode: input.mode,
      declinedProviderIds: [],
      status: 'awaiting_acceptance',
      createdAt: now.toISOString(),
      payment,
      ...(extraWish ? { extraWish } : {}),
    };
    const providerId = await this.pickProvider(customerId, address, booking, input.mode === 'chosen' ? input.providerId : undefined);
    // «Invita a un vecino»: se aparta el descuento más antiguo; vuelve a estar libre si la reserva se cancela.
    const account = await this.deps.repos.referrals.get(customerId);
    const credit = availableCredits(account)[0];
    const referralDiscount = credit ? { creditId: credit.id, cents: discountFor(credit, booking.priceCents) } : undefined;
    const saved = await this.offerTo({ ...booking, providerId, offerExpiresAt: offerExpiry(now), ...(referralDiscount ? { referralDiscount } : {}) });
    if (account && credit) await this.markCredit(account, credit.id, saved.id);
    return saved;
  }

  /** ¿Tiene reservas por atender? Para no quitar su única tarjeta. */
  async hasOpenBookings(customerId: string): Promise<boolean> {
    return (await this.customerBookings(customerId)).some(isOpenBooking);
  }

  /** La reserva, aplicando el vencimiento de la oferta (1 hora). */
  async getBooking(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.customerId !== customerId) throw new NotFoundError('Reserva');
    return this.withVisit(await this.refresh(booking));
  }

  /** Reservas del cliente: abiertas primero (por fecha), luego el historial. */
  async listBookings(customerId: string): Promise<Booking[]> {
    const all = await this.customerBookings(customerId);
    const fresh = await Promise.all(all.map((b) => this.refresh(b)));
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
    const saved = await this.deps.repos.bookings.save({
      ...withOfferEvent(booking, 'accepted', booking.providerId, this.deps.now()),
      status: 'confirmed',
      offerExpiresAt: undefined,
      lastIssue: undefined,
      lastProviderId: undefined,
      confirmedAt: this.deps.now().toISOString(),
      stage: 'scheduled',
      arrivalCode: this.newArrivalCode(),
      extras: [],
    });
    const name = await this.providerFirstName(saved.providerId);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'offer_accepted', '¡Reserva confirmada!', `${name} aceptó tu reserva de ${saved.snapshot.gardenName}.`, saved.id);
    return saved;
  }

  /** C33: el profesional no aceptó y el cliente elige a otro o deja que Arku elija. Mismo precio. */
  async reassign(customerId: string, bookingId: string, choice: { mode: AssignmentMode; providerId?: string }): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'reassignment_pending') throw new Error('Esta reserva no necesita otro profesional.');
    if (choice.mode === 'chosen' && !choice.providerId) throw new Error('Elige un profesional o deja que Arku elija.');
    const { address } = await this.deps.gardens.getGarden(customerId, booking.gardenId);
    const next = { ...booking, mode: choice.mode };
    const providerId = await this.pickProvider(customerId, address, next, choice.mode === 'chosen' ? choice.providerId : undefined);
    return this.offerTo({
      ...next,
      providerId,
      status: 'awaiting_acceptance',
      offerExpiresAt: offerExpiry(this.deps.now()),
      lastIssue: undefined,
      lastProviderId: undefined,
    });
  }

  /** C33 · «Volver a solicitar»: se la ofrece otra vez al mismo profesional que no respondió a tiempo. */
  async retrySameProvider(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'reassignment_pending' || booking.lastIssue !== 'timeout' || !booking.lastProviderId) {
      throw new Error('Solo puedes volver a solicitar al profesional que no alcanzó a responder.');
    }
    const { address } = await this.deps.gardens.getGarden(customerId, booking.gardenId);
    const retry = booking.lastProviderId;
    const next = { ...booking, mode: 'chosen' as const, declinedProviderIds: booking.declinedProviderIds.filter((id) => id !== retry) };
    const providerId = await this.pickProvider(customerId, address, next, retry);
    return this.offerTo({ ...next, providerId, status: 'awaiting_acceptance', offerExpiresAt: offerExpiry(this.deps.now()), lastIssue: undefined, lastProviderId: undefined });
  }

  /** Cancelar es gratis (decisión del 2026-11-30) hasta que el profesional llega. */
  async cancel(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (!canCancel(booking)) {
      throw new Error(isOpenBooking(booking) ? 'El profesional ya llegó. Si algo salió mal, escríbele por el chat o repórtalo a Arku.' : 'Esta reserva ya no se puede cancelar.');
    }
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      status: 'cancelled',
      offerExpiresAt: undefined,
      reschedule: undefined,
      rescheduleCount: undefined,
      cancelledAt: this.deps.now().toISOString(),
      cancelledBy: 'customer',
      cancellationFeeCents: CANCELLATION_FEE_CENTS,
    });
    await this.releaseCredit(saved);
    if (booking.providerId && (booking.status === 'awaiting_acceptance' || booking.status === 'confirmed')) {
      await this.notify({ kind: 'provider', id: booking.providerId }, 'cancelled_by_customer', 'El cliente canceló', `Se canceló el trabajo de ${whenText(booking)}. Ese horario quedó libre.`, booking.id);
    }
    return saved;
  }

  // ── Arku Pro: lo que ve y hace el profesional ──

  /** P02 · Entrar: solo profesionales activos que Arku verificó y dio de alta. */
  async signInProvider(phone: string): Promise<Provider> {
    const normalized = phone.replace(/\D/g, '');
    const provider = (await this.deps.repos.providers.list()).find((p) => p.phone === normalized);
    if (provider?.active && provider.verifiedAt) return provider;
    const application = (await this.deps.repos.applications.list())
      .filter((a) => a.phone === normalized)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (provider || application?.status === 'approved')
      throw new NotActivatedError('pending', 'Ya casi: Arku te aprobó y está terminando tu verificación. Te avisaremos por SMS cuando puedas ingresar.');
    if (application?.status === 'interview') throw new NotActivatedError('applied', `Tu entrevista con Arku es ${interviewText(application)}. Después de la entrevista y la verificación podrás ingresar.`);
    if (application?.status === 'received') throw new NotActivatedError('applied', 'Recibimos tu postulación. Arku te llamará a este número para agendar una entrevista.');
    throw new NotActivatedError();
  }

  // ── Postulaciones (Arku Pro, sin cuenta) ──

  /** «Quiero trabajar con Arku»: deja sus datos para que el equipo lo llame a una entrevista. */
  /** Zonas encendidas en el panel: donde se puede postular y registrar direcciones nuevas. */
  async activeZones(): Promise<CoverageZone[]> {
    return activeZones(await loadSettings(this.deps.repos.settings));
  }

  async applyToWork(input: ApplicationInput): Promise<ProviderApplication> {
    const errors = applicationErrors(input, (await this.activeZones()).map((z) => z.id));
    const first = Object.values(errors)[0];
    if (first) throw new Error(first);
    const phone = input.phone.replace(/\D/g, '');
    if ((await this.deps.repos.providers.list()).some((p) => p.phone === phone)) throw new Error('Ese celular ya está registrado en Arku Pro. Ingresa con él.');
    const mine = (await this.deps.repos.applications.list()).filter((a) => a.phone === phone);
    if (mine.some(isOpenApplication)) throw new Error('Ya recibimos tu postulación con ese celular. Arku te llamará para agendar la entrevista.');
    if (mine.some((a) => a.status === 'approved')) throw new Error('Ya fuiste aprobado. Ingresa con tu celular cuando Arku te avise por SMS.');
    const now = this.deps.now();
    const lastDeclined = mine
      .filter((a) => a.status === 'declined')
      .map((a) => a.updatedAt)
      .sort()
      .at(-1);
    if (lastDeclined && now.getTime() - new Date(lastDeclined).getTime() < REAPPLY_DAYS * 86_400_000) {
      const from = ecuadorClock(new Date(new Date(lastDeclined).getTime() + REAPPLY_DAYS * 86_400_000)).date;
      throw new Error(`Puedes volver a postular ${REAPPLY_DAYS} días después de tu última postulación, desde el ${Number(from.slice(8))} de ${MONTH_NAMES[Number(from.slice(5, 7)) - 1]}.`);
    }
    return this.deps.repos.applications.save({
      id: this.deps.newId(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      phone,
      coverageZoneIds: [...new Set(input.coverageZoneIds)],
      yearsExperience: input.yearsExperience,
      skills: [...new Set(input.skills.map((s) => s.trim()).filter(Boolean))].slice(0, 12),
      tools: input.tools,
      transport: input.transport,
      about: (input.about ?? '').trim().slice(0, MAX_APPLICATION_ABOUT),
      status: 'received',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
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
    const fresh = await Promise.all(mine.map((b) => this.refresh(b)));
    const offers = fresh.filter((b) => b.status === 'awaiting_acceptance' && b.providerId === providerId);
    return Promise.all(offers.sort((a, b) => (a.offerExpiresAt ?? '').localeCompare(b.offerExpiresAt ?? '')).map((b) => this.toJob(b)));
  }

  /** P04 · Agenda: trabajos confirmados desde hoy, en orden de fecha y franja. */
  async agenda(providerId: string): Promise<ProviderJob[]> {
    const today = ecuadorClock(this.deps.now()).date;
    const mine = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId);
    const jobs = (await Promise.all(mine.map((b) => this.refresh(b)))).filter((b) => b.providerId === providerId && b.status === 'confirmed' && b.date >= today);
    const order = (b: Booking) => `${b.date}${b.window === 'manana' ? 0 : 1}`;
    return Promise.all(jobs.sort((a, b) => order(a).localeCompare(order(b))).map((b) => this.toJob(b)));
  }

  /** P14 · Historial: terminados, el más reciente primero. */
  async providerHistory(providerId: string): Promise<ProviderJob[]> {
    const done = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId).filter((b) => b.status === 'completed');
    return Promise.all(done.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).map((b) => this.toJob(b)));
  }

  /** P21 · Ganancias del mes (por defecto, el actual) e historial de trabajos terminados. */
  async earnings(providerId: string, month?: string): Promise<ProviderEarnings> {
    await this.activeProvider(providerId);
    const current = ecuadorMonth(this.deps.now().toISOString());
    const target = month ?? current;
    if (!/^\d{4}-\d{2}$/.test(target)) throw new Error('Mes inválido.');
    const done = (await this.deps.repos.bookings.list()).filter((b) => b.providerId === providerId && b.status === 'completed' && b.completedAt);
    const months = [...new Set([current, ...done.map((b) => ecuadorMonth(b.completedAt!))])].sort().reverse();
    const inMonth = done.filter((b) => ecuadorMonth(b.completedAt!) === target).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
    const sum = { workCents: 0, extrasCents: 0, tipsCents: 0, totalCents: 0 };
    for (const b of inMonth) {
      const p = providerPayBreakdown(b);
      sum.workCents += p.workCents;
      sum.extrasCents += p.extrasCents;
      sum.tipsCents += p.tipCents;
      sum.totalCents += p.totalCents;
    }
    return { month: target, months, ...sum, jobs: await Promise.all(inMonth.map((b) => this.toJob(b))) };
  }

  /** P06 · Detalle de una oferta o trabajo; solo del profesional al que se le ofreció. */
  async getJob(providerId: string, bookingId: string): Promise<ProviderJob> {
    let booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Trabajo');
    booking = await this.refresh(booking);
    if (booking.providerId !== providerId) {
      throw new Error(booking.lastIssue === 'reschedule_expired' ? 'La propuesta de horario venció sin respuesta. El cliente buscará a otro profesional.' : 'Esta oferta venció y se le ofreció a otro profesional.');
    }
    return this.toJob(await this.withVisit(booking));
  }

  /** P07 · Aceptar o rechazar desde Arku Pro: comprueba que la oferta sea suya. */
  async respondAsProvider(providerId: string, bookingId: string, answer: 'accept' | 'decline'): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Oferta');
    return this.respondToOffer(bookingId, answer);
  }

  /** P08 · El profesional cancela un trabajo aceptado, hasta que llega. El cliente elige a otro o vuelve a pedir. */
  async cancelByProvider(providerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Trabajo');
    const current = await this.withVisit(booking);
    if (current.status !== 'confirmed') throw new Error('Este trabajo ya no está confirmado.');
    if (current.stage !== 'scheduled' && current.stage !== 'en_route' && !(current.stage === 'arrived' && needsPriceAgreement(current))) throw new Error('Ya llegaste a la casa. Si no puedes seguir, escríbele a Arku.');
    const saved = await this.deps.repos.bookings.save({
      ...withOfferEvent(current, 'cancelled', providerId, this.deps.now()),
      status: 'reassignment_pending',
      providerId: undefined,
      lastProviderId: providerId,
      lastIssue: 'provider_cancelled',
      declinedProviderIds: [...current.declinedProviderIds, providerId],
      confirmedAt: undefined,
      stage: undefined,
      arrivalCode: undefined,
      enRouteAt: undefined,
      etaAt: undefined,
      arrivedAt: undefined,
      reschedule: undefined,
      rescheduleCount: undefined,
      priceAgreement: undefined,
    });
    const name = await this.providerFirstName(providerId);
    await this.notify(
      { kind: 'customer', id: saved.customerId },
      'cancelled_by_provider',
      `${name} canceló tu reserva`,
      `No podrá ir a ${saved.snapshot.gardenName} ${whenText(saved)}. Elige otro profesional o deja que Arku elija; el precio no cambia.`,
      saved.id,
    );
    return saved;
  }

  // ── P10 · Disponibilidad: días, franjas y bloqueos que el profesional maneja en Arku Pro ──

  // ── Cambio de horario negociado (Bernardo, 2026-11-30) ──

  /**
   * Días y franjas a los que se puede mover un trabajo confirmado: los próximos 7 días en que ese
   * profesional está libre, sin contar el horario actual. Sirve a los dos lados de la negociación.
   */
  async rescheduleOptions(as: Recipient, bookingId: string): Promise<DayAvailability[]> {
    const booking = await this.negotiable(as, bookingId);
    const [provider, all] = await Promise.all([this.activeProvider(booking.providerId!), this.deps.repos.bookings.list()]);
    const others = all.filter((b) => b.id !== booking.id);
    return bookableDays(this.deps.now()).map((day) => ({
      date: day.date,
      windows: day.windows.map((window) => ({
        window,
        available:
          !(day.date === booking.date && window === booking.window) &&
          isProviderFree(provider, { date: day.date, window, coverageZoneId: booking.coverageZoneId }, others),
      })),
    }));
  }

  /**
   * Propone otro horario. El profesional lo hace antes de cancelar; el cliente, para contraproponer.
   * Una nueva propuesta reemplaza la anterior. La reserva sigue con su horario hasta que el otro acepte.
   */
  async proposeReschedule(as: Recipient, bookingId: string, slot: { date: string; window: ServiceWindow; reason?: 'rain' }): Promise<Booking> {
    const booking = await this.negotiable(as, bookingId);
    const count = booking.rescheduleCount ?? 0;
    if (count >= MAX_RESCHEDULE_PROPOSALS) {
      const pending = booking.reschedule && booking.reschedule.by !== as.kind;
      const otherwise = as.kind === 'provider' ? 'o cancela el trabajo' : 'o elige a otro profesional';
      throw new Error(`Ya se propusieron ${MAX_RESCHEDULE_PROPOSALS} horarios. ${pending ? `Acepta el último ${otherwise}.` : 'Espera la respuesta a tu última propuesta.'}`);
    }
    if (slot.date === booking.date && slot.window === booking.window) throw new Error('Ese ya es el horario de la reserva. Elige otro.');
    await this.assertProviderFreeFor(booking, slot, as);
    const rain = slot.reason === 'rain';
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      reschedule: { by: as.kind, date: slot.date, window: slot.window, reason: rain ? 'rain' : undefined, createdAt: this.deps.now().toISOString() },
      rescheduleCount: count + 1,
    });
    if (as.kind === 'provider') {
      const name = await this.providerFirstName(as.id);
      await this.notify(
        { kind: 'customer', id: saved.customerId },
        'reschedule_proposed',
        rain ? `${name} propone otro horario por lluvia` : `${name} propone otro horario`,
        `${rain ? 'Por la lluvia no puede' : 'No puede'} ir ${whenText(booking)}. Propone ir ${whenText(slot)}. Acéptalo o propón otro día.`,
        saved.id,
      );
    } else {
      const customer = await this.deps.gardens.getCustomer(saved.customerId);
      const who = customer ? reviewerName(customer.firstName, customer.lastName) : 'El cliente';
      await this.notify(
        { kind: 'provider', id: saved.providerId! },
        'reschedule_proposed',
        rain ? `${who} propone otro horario por lluvia` : `${who} propone otro horario`,
        `Para ${saved.snapshot.gardenName}: ${whenText(slot)}. Acéptalo, propón otro o cancela el trabajo.`,
        saved.id,
      );
    }
    return saved;
  }

  /** Acepta la propuesta del otro lado: la reserva pasa a ese horario con el mismo profesional, precio y código. */
  async acceptReschedule(as: Recipient, bookingId: string): Promise<Booking> {
    const booking = await this.negotiable(as, bookingId);
    const proposal = booking.reschedule;
    if (!proposal || proposal.by === as.kind) throw new Error('No hay una propuesta de horario para aceptar.');
    await this.assertProviderFreeFor(booking, proposal, as);
    const saved = await this.deps.repos.bookings.save({ ...booking, date: proposal.date, window: proposal.window, reschedule: undefined, rescheduleCount: undefined });
    const to: Recipient = as.kind === 'customer' ? { kind: 'provider', id: saved.providerId! } : { kind: 'customer', id: saved.customerId };
    const title = as.kind === 'customer' ? 'El cliente aceptó el cambio' : `${await this.providerFirstName(as.id)} aceptó tu horario`;
    await this.notify(to, 'reschedule_accepted', title, `Nuevo horario para ${saved.snapshot.gardenName}: ${whenText(saved)}.`, saved.id);
    return saved;
  }

  /**
   * El cliente no quiere el horario que propone el profesional y prefiere a otro para su horario original.
   * Queda como cuando el profesional cancela: elige a otro o deja que Arku elija, con el mismo precio.
   */
  async declineReschedule(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.negotiable({ kind: 'customer', id: customerId }, bookingId);
    if (booking.reschedule?.by !== 'provider') throw new Error('No hay una propuesta de horario para rechazar.');
    const providerId = booking.providerId!;
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      status: 'reassignment_pending',
      providerId: undefined,
      lastProviderId: providerId,
      lastIssue: 'reschedule_declined',
      declinedProviderIds: [...booking.declinedProviderIds, providerId],
      confirmedAt: undefined,
      stage: undefined,
      arrivalCode: undefined,
      reschedule: undefined,
      rescheduleCount: undefined,
    });
    await this.notify(
      { kind: 'provider', id: providerId },
      'reschedule_declined',
      'El cliente buscará a otro profesional',
      `No le sirve el horario que propusiste para ${saved.snapshot.gardenName}. Ya no tienes que ir ${whenText(booking)}.`,
      saved.id,
    );
    return saved;
  }

  /** La reserva es de quien pregunta y todavía se puede mover de horario. */
  private async negotiable(as: Recipient, bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    const mine = booking && (as.kind === 'customer' ? booking.customerId === as.id : booking.providerId === as.id);
    if (!booking || !mine) throw new NotFoundError(as.kind === 'customer' ? 'Reserva' : 'Trabajo');
    const current = await this.withVisit(await this.refresh(booking));
    if (!canReschedule(current)) {
      if (current.lastIssue === 'reschedule_expired' && current.status === 'reassignment_pending') throw new Error('La propuesta de horario venció sin respuesta.');
      throw new Error(current.status === 'confirmed' ? 'El profesional ya salió hacia la casa; ya no se puede cambiar el horario.' : 'Esta reserva ya no está confirmada.');
    }
    return current;
  }

  private async assertProviderFreeFor(booking: Booking, slot: { date: string; window: ServiceWindow }, as: Recipient) {
    if (!isBookableSlot(this.deps.now(), slot.date, slot.window)) throw new Error('Elige un horario de los próximos 7 días al que todavía se alcance a llegar.');
    const [provider, all] = await Promise.all([this.activeProvider(booking.providerId!), this.deps.repos.bookings.list()]);
    const others = all.filter((b) => b.id !== booking.id);
    if (!isProviderFree(provider, { ...slot, coverageZoneId: booking.coverageZoneId }, others)) {
      throw new Error(as.kind === 'provider' ? 'No tienes libre ese horario. Revisa tu agenda y tus días bloqueados.' : `${provider.firstName} no está libre en ese horario. Elige otro.`);
    }
  }

  /** Cambia los días y franjas en que trabaja. No puede dejar fuera un trabajo que ya tiene. */
  async updateSchedule(providerId: string, input: { workDays: number[]; windows: ServiceWindow[] }): Promise<Provider> {
    const provider = await this.activeProvider(providerId);
    const workDays = [...new Set(input.workDays)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    const windows = SERVICE_WINDOWS.filter((w) => input.windows.includes(w));
    if (!workDays.length) throw new Error('Elige al menos un día de trabajo.');
    if (!windows.length) throw new Error('Elige al menos una franja.');
    const conflict = (await this.upcomingJobs(providerId)).find((b) => !workDays.includes(weekdayOf(b.date)) || !windows.includes(b.window));
    if (conflict) throw new Error(`Tienes un trabajo ${whenText(conflict)}. Cancélalo o mantén ese día y franja.`);
    return this.deps.repos.providers.save({ ...provider, workDays, windows });
  }

  /** Bloquea un día completo o una franja puntual («ese día no puedo»). */
  async blockTime(providerId: string, block: TimeBlock): Promise<Provider> {
    const provider = await this.activeProvider(providerId);
    const today = ecuadorClock(this.deps.now()).date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(block.date) || block.date < today || block.date > addDays(today, MAX_BLOCK_DAYS_AHEAD)) {
      throw new Error(`Puedes bloquear desde hoy hasta ${MAX_BLOCK_DAYS_AHEAD} días adelante.`);
    }
    if (block.window && !SERVICE_WINDOWS.includes(block.window)) throw new Error('Franja inválida.');
    const windows = block.window ? [block.window] : SERVICE_WINDOWS;
    if (windows.every((w) => isBlocked(provider, block.date, w))) throw new Error('Ese horario ya está bloqueado.');
    const busy = (await this.upcomingJobs(providerId, true)).find((b) => b.date === block.date && windows.includes(b.window));
    if (busy) throw new Error(busy.status === 'confirmed' ? `Tienes un trabajo ${whenText(busy)}. Cancélalo antes de bloquear ese horario.` : `Tienes una oferta para ${whenText(busy)}. Respóndela antes de bloquear ese horario.`);
    // Un bloqueo de todo el día reemplaza los de sus franjas.
    const kept = (provider.blocked ?? []).filter((b) => b.date !== block.date || (block.window !== undefined && b.window !== block.window));
    const blocked = [...kept, block.window ? { date: block.date, window: block.window } : { date: block.date }].sort((a, b) => `${a.date}${a.window ?? ''}`.localeCompare(`${b.date}${b.window ?? ''}`));
    return this.deps.repos.providers.save({ ...provider, blocked });
  }

  async unblockTime(providerId: string, block: TimeBlock): Promise<Provider> {
    const provider = await this.activeProvider(providerId);
    const blocked = (provider.blocked ?? []).filter((b) => !(b.date === block.date && b.window === block.window));
    return this.deps.repos.providers.save({ ...provider, blocked });
  }

  /** Bloqueos desde hoy; los pasados ya no importan. */
  async listBlocks(providerId: string): Promise<TimeBlock[]> {
    const provider = await this.activeProvider(providerId);
    const today = ecuadorClock(this.deps.now()).date;
    return (provider.blocked ?? []).filter((b) => b.date >= today);
  }

  private async activeProvider(providerId: string): Promise<Provider> {
    const provider = await this.deps.repos.providers.get(providerId);
    if (!provider || !provider.active) throw new NotFoundError('Profesional');
    return provider;
  }

  /** Trabajos confirmados (y, si se pide, ofertas pendientes) desde hoy. */
  private async upcomingJobs(providerId: string, withOffers = false): Promise<Booking[]> {
    const today = ecuadorClock(this.deps.now()).date;
    return (await this.deps.repos.bookings.list())
      .filter((b) => b.providerId === providerId && b.date >= today)
      .filter((b) => b.status === 'confirmed' || (withOffers && b.status === 'awaiting_acceptance' && !isOfferExpired(b, this.deps.now())));
  }

  // ── Notificaciones dentro de la app ──

  async listNotifications(to: Recipient): Promise<AppNotification[]> {
    // Antes de mostrar avisos, las ofertas vencidas pasan a «sin respuesta» (y generan su aviso).
    if (to.kind === 'customer') {
      await this.listBookings(to.id);
      await this.deliverDueReminders(to.id);
    } else await this.listOffers(to.id);
    const mine = await this.deps.repos.notifications.list({ recipientKind: to.kind, recipientId: to.id });
    return mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  }

  async unreadCount(to: Recipient): Promise<number> {
    return (await this.listNotifications(to)).filter((n) => !n.readAt).length;
  }

  async markNotificationsRead(to: Recipient): Promise<void> {
    const now = this.deps.now().toISOString();
    const unread = (await this.deps.repos.notifications.list({ recipientKind: to.kind, recipientId: to.id })).filter((n) => !n.readAt);
    for (const n of unread) await this.deps.repos.notifications.save({ ...n, readAt: now });
  }

  private async notify(to: Recipient, kind: NotificationKind, title: string, body: string, bookingId?: string, tone?: NotificationTone): Promise<void> {
    await this.deps.repos.notifications.save({
      id: this.deps.newId(),
      recipientKind: to.kind,
      recipientId: to.id,
      kind,
      tone,
      title,
      body,
      bookingId,
      createdAt: this.deps.now().toISOString(),
    });
  }

  /** Guarda la oferta y avisa al profesional en Arku Pro. */
  private async offerTo(booking: Booking): Promise<Booking> {
    const saved = await this.deps.repos.bookings.save(withOfferEvent(booking, 'offered', booking.providerId, this.deps.now()));
    if (saved.providerId) {
      await this.notify(
        { kind: 'provider', id: saved.providerId },
        'offer_new',
        'Nueva oferta de trabajo',
        `Jardín ${SIZE_WORDS[saved.snapshot.sizeBand]} ${whenText(saved)}. Tienes 1 hora para responder.`,
        saved.id,
      );
    }
    return saved;
  }

  private async providerFirstName(providerId: string | undefined): Promise<string> {
    const p = providerId ? await this.deps.repos.providers.get(providerId) : undefined;
    return p?.firstName ?? 'El profesional';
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
      payCents: providerPayCents(booking),
      review: booking.reviewId ? await this.deps.repos.reviews.get(booking.reviewId) : undefined,
      payout: booking.status === 'completed' ? await this.jobPayout(booking.id) : undefined,
    };
  }

  private async jobPayout(bookingId: string): Promise<ProviderJob['payout']> {
    const charges = (await Promise.all((['service', 'tip', 'warranty'] as const).map((p) => this.deps.repos.charges.get(chargeId(bookingId, p))))).filter((c): c is ProviderCharge => !!c);
    const status = jobPayoutStatus(charges);
    if (!status) return undefined;
    const paid = status === 'paid' ? await this.deps.repos.payouts.get(charges[charges.length - 1]!.payoutId!) : undefined;
    return { status, paidAt: paid?.paidAt };
  }

  /**
   * Guarda los cobros de un trabajo terminado (jardín y extras; la propina aparte). No cambia los que ya
   * existen: lo que el procesador acreditó o Arku pagó se respeta. En esta versión el cobro es simulado.
   */
  async recordCharges(booking: Booking, tipAt?: string): Promise<ProviderCharge[]> {
    const out: ProviderCharge[] = [];
    for (const c of chargesForBooking(booking, tipAt)) out.push((await this.deps.repos.charges.get(c.id)) ?? (await this.deps.repos.charges.save(c)));
    return out;
  }

  /**
   * C21 · Los cobros que ve el cliente en su reserva (Bernardo, 2026-12-02): uno al terminar el trabajo
   * (jardín y extras) y otro, aparte, por la propina si la deja al calificar. Ambos a la tarjeta de la
   * reserva. La visita de garantía no aparece: no se le cobra.
   */
  async bookingCharges(customerId: string, bookingId: string): Promise<CustomerCharge[]> {
    await this.getBooking(customerId, bookingId);
    const charges = await Promise.all((['service', 'tip'] as const).map((p) => this.deps.repos.charges.get(chargeId(bookingId, p))));
    return charges.filter((c): c is ProviderCharge => !!c && c.clientCents > 0).map((c) => ({ part: c.part as CustomerCharge['part'], cents: c.clientCents, chargedAt: c.chargedAt }));
  }

  /** P21 · Lo que le falta recibir al profesional y los pagos que Arku ya le hizo. */
  async payoutSummary(providerId: string): Promise<ProviderPayoutSummary> {
    await this.activeProvider(providerId);
    const [charges, payouts, account] = await Promise.all([this.deps.repos.charges.list({ providerId }), this.deps.repos.payouts.list({ providerId }), this.deps.repos.payoutAccounts.get(providerId)]);
    const sum = (status: ChargeStatus) => charges.filter((c) => chargeStatus(c) === status).reduce((t, c) => t + c.providerCents, 0);
    return {
      waitingCents: sum('charged'),
      onTheWayCents: sum('settled'),
      accountLabel: account ? accountLabel(account) : undefined,
      payouts: payouts.sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    };
  }

  // ── P2 · Día del servicio: lo marca el profesional desde Arku Pro, solo en sus propios trabajos. ──

  /** El profesional sale hacia la casa e indica en cuántos minutos llega. */
  async startRoute(providerId: string, bookingId: string, etaMinutes = DEFAULT_ETA_MINUTES): Promise<Booking> {
    const booking = await this.visit(providerId, bookingId, 'scheduled', 'El profesional ya salió.');
    if (!Number.isInteger(etaMinutes) || etaMinutes < 1 || etaMinutes > 180) throw new Error('La hora estimada debe estar entre 1 y 180 minutos.');
    const now = this.deps.now();
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      stage: 'en_route',
      // Si sale en el horario original, la propuesta de cambio ya no aplica.
      reschedule: undefined,
      rescheduleCount: undefined,
      enRouteAt: now.toISOString(),
      etaAt: new Date(now.getTime() + etaMinutes * 60_000).toISOString(),
    });
    const name = await this.providerFirstName(saved.providerId);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'en_route', `${name} va en camino`, `Llega en unos ${etaMinutes} minutos. Ten a mano tu código de llegada.`, saved.id);
    return saved;
  }

  /** El profesional llegó a la dirección. */
  async arrive(providerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.visit(providerId, bookingId, 'en_route', 'El profesional todavía no ha salido o ya llegó.');
    const saved = await this.deps.repos.bookings.save({ ...booking, stage: 'arrived', arrivedAt: this.deps.now().toISOString() });
    const name = await this.providerFirstName(saved.providerId);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'arrived', `${name} llegó`, 'Dale tu código de llegada en persona para que empiece.', saved.id);
    return saved;
  }

  /** Empieza el trabajo solo con el código que el cliente le da: así el cliente sabe que es la persona correcta. */
  async startWork(providerId: string, bookingId: string, code: string): Promise<Booking> {
    const booking = await this.visit(providerId, bookingId, 'arrived', 'El profesional tiene que llegar antes de empezar.');
    if (needsPriceAgreement(booking)) throw new Error('Primero acuerden el precio del jardín XL con el cliente.');
    if (!isValidArrivalCode(code.trim()) || code.trim() !== booking.arrivalCode) throw new ArrivalCodeError();
    return this.deps.repos.bookings.save({ ...booking, stage: 'in_progress', startedAt: this.deps.now().toISOString() });
  }

  /** C18 · El profesional propone un extra. No se hace ni se cobra sin la aprobación del cliente. */
  async proposeExtra(providerId: string, bookingId: string, input: { description: string; priceCents: number; isDemoPrice: boolean }): Promise<Booking> {
    const booking = await this.visit(providerId, bookingId, 'in_progress', 'Los extras se proponen durante el trabajo.');
    if (booking.redoOf) throw new Error('En una visita de garantía no se proponen extras.');
    if (pendingExtra(booking)) throw new Error('Ya hay un extra esperando la respuesta del cliente.');
    const description = input.description.trim();
    if (description.length < 3 || description.length > 120) throw new Error('Describe el extra en 3 a 120 caracteres.');
    assertCents(input.priceCents);
    if (input.priceCents < MIN_EXTRA_PRICE_CENTS) throw new Error('El extra necesita un precio de al menos $1.');
    if (input.priceCents > MAX_EXTRA_PRICE_CENTS) throw new Error('Revisa el precio: no puede pasar de $1.000.');
    const extra: ExtraRequest = {
      id: this.deps.newId(),
      description,
      priceCents: input.priceCents,
      providerPriceCents: splitExtraPrice(input.priceCents).providerCents,
      isDemoPrice: input.isDemoPrice,
      status: 'proposed',
      proposedAt: this.deps.now().toISOString(),
    };
    const saved = await this.deps.repos.bookings.save({ ...booking, extras: [...(booking.extras ?? []), extra] });
    await this.notify({ kind: 'customer', id: saved.customerId }, 'extra_proposed', 'Te proponen un extra', `${description}. Solo se hace y se cobra si lo apruebas.`, saved.id);
    return saved;
  }

  /** C32 · El cliente aprueba o rechaza el extra. Rechazar no cambia el precio garantizado. */
  async decideExtra(customerId: string, bookingId: string, extraId: string, answer: 'approve' | 'reject'): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    const extra = booking.extras?.find((e) => e.id === extraId);
    if (!extra) throw new NotFoundError('Extra');
    if (extra.status !== 'proposed') throw new Error('Ya respondiste a este extra.');
    if (booking.status !== 'confirmed') throw new Error('Esta reserva ya no acepta extras.');
    const decided: ExtraRequest = { ...extra, status: answer === 'approve' ? 'approved' : 'rejected', decidedAt: this.deps.now().toISOString() };
    const saved = await this.deps.repos.bookings.save({ ...booking, extras: booking.extras!.map((e) => (e.id === extraId ? decided : e)) });
    if (saved.providerId) {
      await this.notify({ kind: 'provider', id: saved.providerId }, 'extra_decided', answer === 'approve' ? 'El cliente aprobó el extra' : 'El cliente no quiso el extra', answer === 'approve' ? `Puedes hacer: ${extra.description}.` : `No hagas: ${extra.description}. El precio no cambia.`, saved.id, answer === 'approve' ? 'success' : 'warning');
    }
    return saved;
  }

  /**
   * C19 · El profesional marca el trabajo como terminado con fotos de antes y después;
   * el cliente no confirma (Bernardo, 2026-11-30).
   */
  async finish(providerId: string, bookingId: string, evidence: { before: string[]; after: string[] }, note = ''): Promise<Booking> {
    const booking = await this.visit(providerId, bookingId, 'in_progress', 'El trabajo todavía no ha empezado.');
    if (pendingExtra(booking)) throw new Error('Espera a que el cliente responda el extra antes de terminar.');
    if (!evidence.after.length) throw new Error('Sube al menos una foto de cómo quedó el jardín.');
    if (evidence.before.length > MAX_EVIDENCE_PHOTOS || evidence.after.length > MAX_EVIDENCE_PHOTOS) throw new Error(`Hasta ${MAX_EVIDENCE_PHOTOS} fotos de antes y ${MAX_EVIDENCE_PHOTOS} de después.`);
    if ([...evidence.before, ...evidence.after].some((k) => /^https?:/i.test(k) || !k.trim())) throw new Error('Las fotos se guardan como archivos privados, no como enlaces.');
    const providerNote = maskContactInfo(note.trim()).text;
    if (providerNote.length > MAX_PROVIDER_NOTE_LENGTH) throw new Error(`La nota puede tener hasta ${MAX_PROVIDER_NOTE_LENGTH} caracteres.`);
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      providerNote: providerNote || undefined,
      shareToken: undefined,
      status: 'completed',
      completedAt: this.deps.now().toISOString(),
      finalPriceCents: finalPriceCents(booking),
      evidence: { before: [...evidence.before], after: [...evidence.after] },
    });
    await this.recordCharges(saved);
    const name = await this.providerFirstName(saved.providerId);
    const due = serviceChargeCents(saved);
    const discount = saved.referralDiscount ? ` (con ${formatUSD(saved.referralDiscount.cents)} de descuento por invitación)` : '';
    const charged = saved.payment && !saved.redoOf && saved.finalPriceCents ? `Cobramos ${formatUSD(due)}${discount} a tu ${cardLabel(saved.payment)}. ` : '';
    await this.notify({ kind: 'customer', id: saved.customerId }, 'finished', `${name} terminó tu jardín`, `${charged}Mira las fotos de antes y después, y cuéntanos cómo te fue.`, saved.id);
    if (!saved.redoOf) await this.rewardInviter(saved.customerId);
    await this.issueInvoice(saved);
    return saved;
  }

  // ── Factura electrónica (Bernardo, 2026-12-08) ──

  /** Datos de facturación del cliente. Sin guardar: su nombre y cédula, y falta el correo. */
  async billingProfile(customerId: string): Promise<BillingProfile & { saved: boolean }> {
    const saved = await this.deps.repos.billing.get(customerId);
    if (saved) return { ...saved, saved: true };
    const customer = await this.deps.gardens.getCustomer(customerId);
    return {
      id: customerId,
      email: '',
      idKind: 'cedula',
      idNumber: customer?.idNumber ?? '',
      name: customer ? `${customer.firstName} ${customer.lastName}` : '',
      updatedAt: '',
      saved: false,
    };
  }

  /** Falta el correo para enviarle las facturas: se pide al reservar por primera vez. */
  async needsBillingEmail(customerId: string): Promise<boolean> {
    return !(await this.deps.repos.billing.get(customerId))?.email;
  }

  async saveBillingProfile(customerId: string, input: BillingInput): Promise<BillingProfile> {
    const clean: BillingInput = {
      email: input.email.trim().toLowerCase(),
      idKind: input.idKind,
      idNumber: input.idNumber.replace(/\s/g, ''),
      name: input.name.trim().replace(/\s+/g, ' '),
      address: input.address?.trim() || undefined,
    };
    const errors = Object.values(billingErrors(clean));
    if (errors.length) throw new Error(errors[0]);
    return this.deps.repos.billing.save({ id: customerId, ...clean, updatedAt: this.deps.now().toISOString() });
  }

  /** «Mis facturas», de la más nueva a la más antigua. */
  async invoices(customerId: string): Promise<Invoice[]> {
    return (await this.deps.repos.invoices.list({ customerId })).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  async invoice(customerId: string, invoiceId: string): Promise<Invoice> {
    const inv = await this.deps.repos.invoices.get(invoiceId);
    if (!inv || inv.customerId !== customerId) throw new Error('No encontramos esa factura.');
    return inv;
  }

  /** «Ver factura» en una visita terminada, si se facturó. */
  async invoiceForBooking(customerId: string, bookingId: string): Promise<Invoice | undefined> {
    const inv = await this.deps.repos.invoices.get(bookingId);
    return inv && inv.customerId === customerId ? inv : undefined;
  }

  /** «Reenviar a mi correo»: al correo de sus datos de facturación de hoy. En esta versión no sale un correo. */
  async resendInvoice(customerId: string, invoiceId: string): Promise<Invoice> {
    const inv = await this.invoice(customerId, invoiceId);
    const email = (await this.deps.repos.billing.get(customerId))?.email;
    if (!email) throw new Error('Agrega tu correo en Datos de facturación para recibir la factura.');
    return this.deps.repos.invoices.save({ ...inv, emailedTo: email, emailedAt: this.deps.now().toISOString() });
  }

  /**
   * Al cobrar la visita, Arku emite la factura a nombre del cliente (o de su empresa) y la envía a su
   * correo. Sin cobro (visita de garantía o pagada toda con descuento) no hay factura. La propina no se factura.
   */
  private async issueInvoice(b: Booking): Promise<Invoice | undefined> {
    const total = serviceChargeCents(b);
    if (b.redoOf || total <= 0 || (await this.deps.repos.invoices.get(b.id))) return undefined;
    const profile = await this.billingProfile(b.customerId);
    const approved = (b.extras ?? []).filter((e) => e.status === 'approved');
    const amounts = invoiceAmounts(
      [{ description: `Mantenimiento de jardín (tamaño ${b.snapshot.sizeBand}) · ${b.snapshot.gardenName}`, cents: b.finalPriceCents! - approved.reduce((s, e) => s + e.priceCents, 0) }, ...approved.map((e) => ({ description: `Extra: ${e.description}`, cents: e.priceCents }))],
      b.referralDiscount?.cents ?? 0,
    );
    const sequence = (await this.deps.repos.invoices.list()).length + 1;
    const now = this.deps.now().toISOString();
    const email = profile.saved ? profile.email : undefined;
    const inv = await this.deps.repos.invoices.save({
      id: b.id,
      bookingId: b.id,
      customerId: b.customerId,
      number: invoiceNumber(sequence),
      accessKey: accessKey(now, sequence, numericCodeFor(b.id)),
      issuedAt: now,
      buyer: { idKind: profile.idKind, idNumber: profile.idNumber, name: profile.name, address: profile.address || b.snapshot.addressLine, email },
      ...amounts,
      ivaPercent: IVA_PERCENT,
      paymentLabel: b.payment ? cardLabel(b.payment) : 'Tarjeta',
      gardenName: b.snapshot.gardenName,
      visitDate: b.date,
      emailedTo: email,
      emailedAt: email ? now : undefined,
      isDemo: ARKU_ISSUER.isDemo,
    });
    await this.notify(
      { kind: 'customer', id: b.customerId },
      'invoice_issued',
      `Tu factura ${inv.number}`,
      email ? `Te la enviamos a ${email}. También está en Perfil › Mis facturas.` : 'Está en Perfil › Mis facturas. Agrega tu correo para recibir las próximas.',
      b.id,
    );
    return inv;
  }

  // ── «Invita a un vecino» (Bernardo, 2026-12-08) ──

  /** El código del cliente, sus descuentos y a quiénes invitó. Crea el código la primera vez. */
  async referrals(customerId: string): Promise<{ account: ReferralAccount; friends: ReferralFriend[] }> {
    const account = await this.referralAccount(customerId);
    const invited = (await this.deps.repos.referrals.list()).filter((a) => a.invitedBy === customerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const friends = invited.map((f) => ({ name: f.displayName, status: f.inviterRewardedAt ? ('rewarded' as const) : ('joined' as const), joinedAt: f.createdAt }));
    return { account, friends };
  }

  /** Antes de crear la cuenta: de quién es el código. */
  async referralInvite(code: string): Promise<{ code: string; name: string }> {
    const owner = await this.findReferralCode(code);
    if (!owner) throw new Error('No encontramos ese código. Revisa que esté bien escrito.');
    return { code: owner.code, name: owner.displayName.split(' ')[0]! };
  }

  /**
   * El cliente nuevo escribe el código de quien lo invitó y recibe $10 de descuento en cada una de sus
   * 2 primeras visitas. Solo una vez y antes de su primera reserva.
   */
  async redeemReferral(customerId: string, code: string): Promise<ReferralAccount> {
    if (!isReferralCodeFormat(code)) throw new Error('El código tiene letras y 4 números, por ejemplo ANA4821.');
    const owner = await this.findReferralCode(code);
    if (!owner) throw new Error('No encontramos ese código. Revisa que esté bien escrito.');
    if (owner.id === customerId) throw new Error('Ese es tu propio código. Compártelo con tus vecinos.');
    const account = await this.referralAccount(customerId);
    if (account.invitedBy) throw new Error('Ya usaste un código de invitación.');
    if ((await this.customerBookings(customerId)).length) throw new Error('El código de invitación se usa antes de tu primera reserva.');
    const now = this.deps.now().toISOString();
    return this.deps.repos.referrals.save({
      ...account,
      invitedBy: owner.id,
      credits: [...account.credits, ...this.newCredits('welcome', owner.displayName, now)],
    });
  }

  /** El descuento que se aplicará en la próxima reserva, si tiene uno. */
  async nextReferralCredit(customerId: string): Promise<ReferralCredit | undefined> {
    return availableCredits(await this.deps.repos.referrals.get(customerId))[0];
  }

  private newCredits(reason: ReferralCredit['reason'], fromName: string, at: string): ReferralCredit[] {
    return Array.from({ length: REFERRAL_VISITS }, () => ({ id: this.deps.newId(), cents: REFERRAL_DISCOUNT_CENTS, reason, fromName, createdAt: at }));
  }

  private async referralAccount(customerId: string): Promise<ReferralAccount> {
    const existing = await this.deps.repos.referrals.get(customerId);
    if (existing) return existing;
    const customer = await this.deps.gardens.getCustomer(customerId);
    if (!customer) throw new NotFoundError('Cliente');
    const taken = new Set((await this.deps.repos.referrals.list()).map((a) => a.code));
    const digits = this.deps.newReferralDigits ?? (() => String(Math.floor(Math.random() * 10_000)));
    let code = makeReferralCode(customer.firstName, digits());
    for (let i = 0; taken.has(code) && i < 20; i++) code = makeReferralCode(customer.firstName, digits());
    if (taken.has(code)) code = makeReferralCode(customer.firstName, String(taken.size + 1));
    return this.deps.repos.referrals.save({
      id: customerId,
      code,
      displayName: reviewerName(customer.firstName, customer.lastName),
      credits: [],
      createdAt: this.deps.now().toISOString(),
    });
  }

  private async findReferralCode(code: string): Promise<ReferralAccount | undefined> {
    const wanted = normalizeReferralCode(code);
    return (await this.deps.repos.referrals.list({ code: wanted }))[0];
  }

  private async markCredit(account: ReferralAccount, creditId: string, bookingId: string | undefined) {
    const fresh = (await this.deps.repos.referrals.get(account.id)) ?? account;
    await this.deps.repos.referrals.save({ ...fresh, credits: fresh.credits.map((c) => (c.id === creditId ? { ...c, bookingId } : c)) });
  }

  /** Una reserva cancelada devuelve su descuento para la próxima. */
  private async releaseCredit(booking: Booking) {
    if (!booking.referralDiscount) return;
    const account = await this.deps.repos.referrals.get(booking.customerId);
    if (account?.credits.some((c) => c.id === booking.referralDiscount!.creditId && c.bookingId === booking.id)) await this.markCredit(account, booking.referralDiscount.creditId, undefined);
  }

  /** Cuando el invitado termina su primera visita, quien lo invitó recibe sus 2 descuentos. */
  private async rewardInviter(customerId: string) {
    const account = await this.deps.repos.referrals.get(customerId);
    if (!account?.invitedBy || account.inviterRewardedAt) return;
    const inviter = await this.deps.repos.referrals.get(account.invitedBy);
    if (!inviter) return;
    const now = this.deps.now().toISOString();
    await this.deps.repos.referrals.save({ ...account, inviterRewardedAt: now });
    await this.deps.repos.referrals.save({ ...inviter, credits: [...inviter.credits, ...this.newCredits('inviter', account.displayName, now)] });
    const first = account.displayName.split(' ')[0];
    await this.notify(
      { kind: 'customer', id: inviter.id },
      'referral_reward',
      `${first} terminó su primera visita`,
      `Gracias por invitar a ${first}. Tienes ${formatUSD(REFERRAL_DISCOUNT_CENTS)} de descuento en cada una de tus ${REFERRAL_VISITS} próximas visitas.`,
    );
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
    const saved = await this.deps.repos.bookings.save({ ...booking, reviewId: review.id, tipCents: tip || undefined, ratingDismissedAt: undefined });
    await this.recordCharges(saved, now);
    const stars = `${input.rating} ${input.rating === 1 ? 'estrella' : 'estrellas'}`;
    await this.notify({ kind: 'provider', id: booking.providerId }, 'rated', `Te calificaron con ${stars}`, tip ? `${review.authorName} te dejó una propina de ${formatUSD(tip)}.` : `${review.authorName} calificó tu trabajo en ${booking.snapshot.gardenName}.`, booking.id);
    return saved;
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
  /**
   * C22 · El cliente reporta un problema hasta 5 días después de la visita; lo revisa el equipo de Arku.
   * Garantía (Bernardo, 2026-12-01): si el trabajo no quedó bien o faltó algo, puede pedir que se vuelva
   * a hacer sin costo, con el mismo profesional o con otro que elija Arku, en el día y la franja que prefiera.
   */
  async reportIssue(
    customerId: string,
    bookingId: string,
    input: { category: IssueCategory; detail: string; redo?: { preference: RedoPreference; date: string; window: ServiceWindow } },
  ): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'completed') throw new Error('Puedes reportar un problema cuando el servicio termina. Antes, escríbele al profesional por el chat.');
    if (booking.issueReport) throw new Error(booking.issueReport.status === 'open' ? 'Ya reportaste un problema con este servicio. Arku lo está revisando.' : 'Ya reportaste un problema con este servicio y Arku lo resolvió.');
    const now = this.deps.now();
    if (!isUnderGuarantee(booking, now)) throw new Error(`Los problemas se reportan hasta ${GUARANTEE_DAYS} días después de la visita. Escríbenos desde Ayuda.`);
    const detail = input.detail.trim();
    if (detail.length < 10) throw new Error('Cuéntanos qué pasó en al menos 10 caracteres.');
    if (detail.length > MAX_COMMENT_LENGTH) throw new Error(`El detalle puede tener hasta ${MAX_COMMENT_LENGTH} caracteres.`);
    if (input.redo) {
      if (!REDO_CATEGORIES.includes(input.category)) throw new Error('La garantía cubre trabajos que no quedaron bien o a los que les faltó algo.');
      if (input.redo.preference !== 'same' && input.redo.preference !== 'other') throw new Error('Elige quién vuelve a hacer el trabajo.');
      if (!isBookableSlot(now, input.redo.date, input.redo.window)) throw new Error('Elige un día de los próximos 7 al que todavía se alcance a llegar.');
    }
    return this.deps.repos.bookings.save({
      ...booking,
      issueReport: {
        category: input.category,
        detail: maskContactInfo(detail).text,
        createdAt: now.toISOString(),
        status: 'open',
        redo: input.redo ? { preference: input.redo.preference, date: input.redo.date, window: input.redo.window } : undefined,
      },
    });
  }

  /** Días y franjas para la visita de garantía: los próximos 7 días con algún profesional libre en esa zona. */
  async redoAvailability(customerId: string, bookingId: string): Promise<DayAvailability[]> {
    const booking = await this.getBooking(customerId, bookingId);
    const [providers, bookings] = await Promise.all([this.deps.repos.providers.list(), this.deps.repos.bookings.list()]);
    return bookableDays(this.deps.now()).map((day) => ({
      date: day.date,
      windows: day.windows.map((window) => ({
        window,
        available: providers.some((p) => isProviderFree(p, { date: day.date, window, coverageZoneId: booking.coverageZoneId }, bookings)),
      })),
    }));
  }

  // ── Bitácora del jardín y recordatorio (Bernardo, 2026-12-01) ──

  /** Visitas terminadas de un jardín, la más reciente primero, con la nota del profesional. */
  async gardenLog(customerId: string, gardenId: string): Promise<GardenLogEntry[]> {
    const visits = (await this.customerBookings(customerId)).filter((b) => b.gardenId === gardenId && b.status === 'completed');
    const providers = new Map((await this.deps.repos.providers.list()).map((p) => [p.id, p]));
    return visits
      .sort((a, b) => (b.completedAt ?? b.date).localeCompare(a.completedAt ?? a.date))
      .map((b) => {
        const p = b.providerId ? providers.get(b.providerId) : undefined;
        return {
          bookingId: b.id,
          date: b.date,
          providerName: p ? reviewerName(p.firstName, p.lastName) : 'Profesional de Arku',
          note: b.providerNote,
          afterPhotos: b.evidence?.after ?? [],
          isRedo: !!b.redoOf,
        };
      });
  }

  /** «Recuérdame en N semanas»: Arku avisa en la app cuando toca el próximo mantenimiento. */
  async remindMe(customerId: string, bookingId: string, weeks: number): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'completed') throw new Error('El recordatorio se programa cuando el servicio termina.');
    if (!REMINDER_WEEKS.includes(weeks)) throw new Error(`Elige ${REMINDER_WEEKS.join(', ')} semanas.`);
    const remindAt = new Date(this.deps.now().getTime() + weeks * 7 * 86_400_000).toISOString();
    return this.deps.repos.bookings.save({ ...booking, reminder: { weeks, remindAt } });
  }

  /** Quita el recordatorio programado. */
  async cancelReminder(customerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    return this.deps.repos.bookings.save({ ...booking, reminder: undefined });
  }

  /** Convierte en aviso los recordatorios que ya vencieron. Sin servidor, se revisa al leer los avisos. */
  private async deliverDueReminders(customerId: string) {
    const now = this.deps.now();
    const due = (await this.customerBookings(customerId)).filter((b) => b.reminder && !b.reminder.sentAt && new Date(b.reminder.remindAt) <= now);
    for (const b of due) {
      await this.deps.repos.bookings.save({ ...b, reminder: { ...b.reminder!, sentAt: now.toISOString() } });
      await this.notify(
        { kind: 'customer', id: customerId },
        'maintenance_reminder',
        `Toca cuidar ${b.snapshot.gardenName}`,
        `Pasaron ${b.reminder!.weeks} semanas desde la última visita. Reserva cuando quieras, con el mismo precio garantizado.`,
        b.id,
      );
    }
  }

  // ── Enlace para quien abre la puerta (Bernardo, 2026-12-01) ──

  /**
   * Crea (o devuelve) el enlace de la visita para el guardia o quien esté en casa. Se abre en la web,
   * sin la app, y deja de funcionar cuando la visita termina o se cancela.
   */
  async shareVisit(customerId: string, bookingId: string): Promise<string> {
    const booking = await this.getBooking(customerId, bookingId);
    if (booking.status !== 'confirmed') throw new Error('El enlace se comparte cuando un profesional confirmó la visita.');
    if (booking.shareToken) return booking.shareToken;
    const token = this.deps.newShareToken?.() ?? randomToken();
    if (!/^[A-Za-z0-9_-]{16,}$/.test(token)) throw new Error('Código de enlace inválido.');
    await this.deps.repos.bookings.save({ ...booking, shareToken: token });
    return token;
  }

  /** Página pública del enlace: solo lo mínimo para reconocer al profesional. Sin teléfonos, dirección ni precio. */
  async visitPass(token: string): Promise<VisitPass> {
    if (!/^[A-Za-z0-9_-]{16,}$/.test(token)) throw new NotFoundError('Enlace');
    const found = (await this.deps.repos.bookings.list()).find((b) => b.shareToken === token);
    if (!found || !isVisitPassValid(found)) throw new NotFoundError('Enlace');
    const booking = await this.withVisit(found);
    const provider = booking.providerId ? await this.deps.repos.providers.get(booking.providerId) : undefined;
    if (!provider) throw new NotFoundError('Enlace');
    return {
      providerName: reviewerName(provider.firstName, provider.lastName),
      idLast4: provider.idLast4,
      vehicle: provider.vehicle,
      verified: !!provider.verifiedAt && isFullyVerified(provider),
      date: booking.date,
      window: booking.window,
      stage: booking.stage ?? 'scheduled',
      arrivalCode: booking.arrivalCode,
    };
  }

  // ── Chat dentro de Arku ──

  async listMessages(customerId: string, bookingId: string): Promise<BookingMessage[]> {
    await this.getBooking(customerId, bookingId);
    return (await this.deps.repos.messages.list({ bookingId })).sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id));
  }

  async sendMessage(customerId: string, bookingId: string, text: string): Promise<BookingMessage> {
    return this.postMessage(await this.getBooking(customerId, bookingId), 'customer', text);
  }

  /** Chat desde Arku Pro: solo en trabajos aceptados por ese profesional. */
  async listProviderMessages(providerId: string, bookingId: string): Promise<BookingMessage[]> {
    await this.ownJob(providerId, bookingId);
    return (await this.deps.repos.messages.list({ bookingId })).sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id));
  }

  async sendProviderMessage(providerId: string, bookingId: string, text: string): Promise<BookingMessage> {
    return this.postMessage(await this.ownJob(providerId, bookingId), 'provider', text);
  }

  private async ownJob(providerId: string, bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Trabajo');
    return booking;
  }

  // ── Jardín XL: precio acordado entre profesional y cliente antes de empezar (Bernardo, 2026-11-30). ──

  /** El profesional propone el precio del jardín XL; puede volver a proponer si el cliente no lo acepta. */
  async proposePrice(providerId: string, bookingId: string, providerCents: number): Promise<Booking> {
    const booking = await this.withVisit(await this.ownJob(providerId, bookingId));
    if (booking.status !== 'confirmed') throw new Error('Esta reserva no está confirmada.');
    if (booking.snapshot.sizeBand !== 'XL') throw new Error('Solo los jardines XL acuerdan el precio.');
    if (!needsPriceAgreement(booking)) throw new Error('El precio ya está acordado.');
    if (booking.stage === 'in_progress') throw new Error('El trabajo ya empezó.');
    assertCents(providerCents);
    if (providerCents === 0) throw new Error('Escribe el precio.');
    if (providerCents > MAX_AGREED_PRICE_CENTS) throw new Error(`El precio no puede pasar de ${formatUSD(MAX_AGREED_PRICE_CENTS)}.`);
    const priceCents = clientPriceFromProvider(providerCents);
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      priceAgreement: {
        proposedCents: priceCents,
        proposedProviderCents: providerCents,
        referenceCents: booking.priceAgreement?.referenceCents ?? booking.priceCents,
        referenceProviderCents: booking.priceAgreement?.referenceProviderCents ?? booking.providerPriceCents ?? providerPriceFromClient(booking.priceCents),
        status: 'proposed',
        proposedAt: this.deps.now().toISOString(),
      },
    });
    const name = await this.providerFirstName(saved.providerId);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'price_proposed', `${name} propone el precio`, `${formatUSD(priceCents)} por tu jardín. Acéptalo para que pueda empezar.`, saved.id);
    return saved;
  }

  /** El cliente acepta el precio (pasa a ser el de la reserva) o no lo acepta (el profesional puede proponer otro). */
  async decidePrice(customerId: string, bookingId: string, answer: 'accept' | 'reject'): Promise<Booking> {
    const booking = await this.getBooking(customerId, bookingId);
    const agreement = booking.priceAgreement;
    if (booking.status !== 'confirmed' || agreement?.status !== 'proposed') throw new Error('No hay un precio esperando tu respuesta.');
    const decided = { ...agreement, status: answer === 'accept' ? ('accepted' as const) : ('rejected' as const), decidedAt: this.deps.now().toISOString() };
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      priceAgreement: decided,
      priceCents: answer === 'accept' ? agreement.proposedCents : booking.priceCents,
      providerPriceCents: answer === 'accept' ? (agreement.proposedProviderCents ?? providerPriceFromClient(agreement.proposedCents)) : booking.providerPriceCents,
      isDemoPrice: answer === 'accept' ? false : booking.isDemoPrice,
    });
    if (saved.providerId) {
      await this.notify(
        { kind: 'provider', id: saved.providerId },
        'price_decided',
        answer === 'accept' ? 'El cliente aceptó el precio' : 'El cliente no aceptó el precio',
        answer === 'accept' ? `${formatUSD(agreement.proposedProviderCents ?? providerPriceFromClient(agreement.proposedCents))}. Ya puedes pedirle el código y empezar.` : 'Conversa con el cliente y propón otro precio, o cancela si no llegan a un acuerdo.',
        saved.id,
        answer === 'accept' ? 'success' : 'warning',
      );
    }
    return saved;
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

  private async visit(providerId: string, bookingId: string, stage: VisitStage, wrongStage: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking || booking.providerId !== providerId) throw new NotFoundError('Trabajo');
    if (booking.status !== 'confirmed') throw new Error('Esta reserva no está confirmada.');
    const current = await this.withVisit(booking);
    if (current.stage !== stage) throw new Error(wrongStage);
    return current;
  }

  /** Aplica los plazos vencidos: la oferta de 1 hora y la propuesta de horario de 1 hora. */
  private async refresh(booking: Booking): Promise<Booking> {
    const now = this.deps.now();
    if (isOfferExpired(booking, now)) return this.notAccepted(booking, 'timeout');
    if (isRescheduleExpired(booking, now)) return this.rescheduleExpired(booking);
    return booking;
  }

  /**
   * Nadie respondió la propuesta de horario en 1 hora: se termina la negociación. Como cuando el
   * profesional cancela, el cliente elige a otro profesional o deja que Arku elija, para su horario original.
   */
  private async rescheduleExpired(booking: Booking): Promise<Booking> {
    const providerId = booking.providerId!;
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      status: 'reassignment_pending',
      providerId: undefined,
      lastProviderId: providerId,
      lastIssue: 'reschedule_expired',
      declinedProviderIds: [...booking.declinedProviderIds, providerId],
      confirmedAt: undefined,
      stage: undefined,
      arrivalCode: undefined,
      reschedule: undefined,
      rescheduleCount: undefined,
    });
    await this.notify(
      { kind: 'customer', id: saved.customerId },
      'reschedule_expired',
      'Venció el cambio de horario',
      `Pasó 1 hora sin respuesta. Elige a otro profesional para ${whenText(booking)} o deja que Arku elija. El precio no cambia.`,
      saved.id,
    );
    await this.notify(
      { kind: 'provider', id: providerId },
      'reschedule_expired',
      'Venció el cambio de horario',
      `Pasó 1 hora sin respuesta. Ya no tienes que ir ${whenText(booking)}; el cliente buscará a otro profesional.`,
      saved.id,
    );
    return saved;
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

  /**
   * El profesional no aceptó. Si rechazó y Arku elegía, se ofrece al siguiente. Si no respondió en 1 hora
   * (Bernardo, 2026-11-30) o el cliente lo había elegido, Arku le avisa al cliente y él decide.
   */
  private async notAccepted(booking: Booking, issue: 'declined' | 'timeout'): Promise<Booking> {
    const declined = booking.providerId ? [...booking.declinedProviderIds, booking.providerId] : booking.declinedProviderIds;
    const base: Booking = { ...withOfferEvent(booking, issue, booking.providerId, this.deps.now()), declinedProviderIds: declined, providerId: undefined, offerExpiresAt: undefined, lastIssue: issue, lastProviderId: booking.providerId };
    const to = { kind: 'customer' as const, id: booking.customerId };
    if (booking.mode === 'arku' && issue === 'declined') {
      const { address } = await this.deps.gardens.getGarden(booking.customerId, booking.gardenId);
      try {
        const providerId = await this.pickProvider(booking.customerId, address, base);
        return this.offerTo({ ...base, providerId, offerExpiresAt: offerExpiry(this.deps.now()) });
      } catch (e) {
        if (!(e instanceof NoProvidersError)) throw e;
        const saved = await this.deps.repos.bookings.save({ ...base, status: 'reassignment_pending', lastIssue: 'no_providers' });
        await this.notify(to, 'no_providers', 'No encontramos profesional', `Nadie está libre ${whenText(saved)}. Elige otro día u horario.`, saved.id);
        return saved;
      }
    }
    const saved = await this.deps.repos.bookings.save({ ...base, status: 'reassignment_pending' });
    const name = await this.providerFirstName(booking.providerId);
    if (issue === 'timeout') {
      await this.notify(to, 'offer_timeout', `${name} no respondió`, `Pasó 1 hora sin respuesta. Puedes volver a solicitarle, elegir otro profesional o dejar que Arku elija.`, saved.id);
    } else {
      await this.notify(to, 'offer_declined', `${name} no puede ir`, 'Elige otro profesional o deja que Arku elija. El precio no cambia.', saved.id);
    }
    return saved;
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
    const [providers, all, reviews, favorites] = await Promise.all([
      this.deps.repos.providers.list(),
      this.deps.repos.bookings.list(),
      this.deps.repos.reviews.list(),
      this.deps.repos.favorites.list({ customerId }),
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
          favorite: favorites.some((f) => f.providerId === provider.id),
          lastVisitDate: lastDate(theirs),
        };
      });
  }

  private async quoteContext(customerId: string, quoteId: string) {
    const quote = await this.deps.gardens.getQuote(customerId, quoteId);
    const { garden, address } = await this.deps.gardens.getGarden(customerId, quote.gardenId);
    return { quote, garden, address };
  }

  // ── Panel de Arku: el equipo ve todas las reservas y actúa sobre ellas ──

  /** Todas las reservas, con las ofertas vencidas ya resueltas. */
  async listAllBookings(): Promise<Booking[]> {
    const all = await this.deps.repos.bookings.list();
    const fresh = await Promise.all(all.map((b) => this.refresh(b)));
    return fresh.sort((a, b) => `${b.date}${b.window}${b.createdAt}`.localeCompare(`${a.date}${a.window}${a.createdAt}`));
  }

  async getAnyBooking(bookingId: string): Promise<Booking> {
    const booking = await this.deps.repos.bookings.get(bookingId);
    if (!booking) throw new NotFoundError('Reserva');
    return this.withVisit(await this.refresh(booking));
  }

  /** Arku cancela una reserva abierta que todavía no empezó y avisa al cliente y al profesional. */
  async cancelByArku(bookingId: string, reason: string): Promise<Booking> {
    const booking = await this.getAnyBooking(bookingId);
    if (!isOpenBooking(booking)) throw new Error('Esta reserva ya no está abierta.');
    if (booking.stage === 'in_progress') throw new Error('El trabajo ya empezó. Habla con el profesional y el cliente antes de cancelar.');
    const text = reason.trim();
    if (text.length < 5 || text.length > 200) throw new Error('Escribe el motivo en 5 a 200 caracteres. El cliente lo va a leer.');
    const saved = await this.deps.repos.bookings.save({
      ...booking,
      status: 'cancelled',
      offerExpiresAt: undefined,
      reschedule: undefined,
      rescheduleCount: undefined,
      cancelledAt: this.deps.now().toISOString(),
      cancelledBy: 'arku',
      cancelReason: text,
      cancellationFeeCents: 0,
    });
    await this.releaseCredit(saved);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'cancelled_by_arku', 'Arku canceló tu reserva', `${text} No se te cobra nada.`, saved.id);
    if (booking.providerId && (booking.status === 'awaiting_acceptance' || booking.status === 'confirmed')) {
      await this.notify({ kind: 'provider', id: booking.providerId }, 'cancelled_by_arku', 'Arku canceló un trabajo', `Se canceló el trabajo de ${whenText(booking)}. Ese horario quedó libre.`, booking.id);
    }
    return saved;
  }

  /** Profesionales activos que pueden tomar esta reserva: cubren la zona y están libres en ese horario. */
  async freeProvidersFor(bookingId: string): Promise<Provider[]> {
    const booking = await this.getAnyBooking(bookingId);
    const slot = { coverageZoneId: booking.coverageZoneId, date: booking.date, window: booking.window };
    const others = (await this.deps.repos.bookings.list()).filter((b) => b.id !== booking.id);
    const holder = booking.status === 'awaiting_acceptance' ? booking.providerId : undefined;
    return (await this.deps.repos.providers.list()).filter((p) => p.id !== holder && p.verifiedAt && isProviderFree(p, slot, others));
  }

  /** Arku le ofrece la reserva a un profesional (nadie aceptó, o el elegido no puede). Tiene 1 hora para responder. */
  async assignByArku(bookingId: string, providerId: string): Promise<Booking> {
    const booking = await this.getAnyBooking(bookingId);
    if (booking.status !== 'reassignment_pending' && booking.status !== 'awaiting_acceptance') throw new Error('Solo se reasignan reservas que todavía no tienen profesional confirmado.');
    if (booking.status === 'awaiting_acceptance' && booking.providerId === providerId) throw new Error('La oferta ya la tiene ese profesional.');
    if (!(await this.freeProvidersFor(bookingId)).some((p) => p.id === providerId)) throw new Error('Ese profesional no cubre la zona o no está libre en ese horario.');
    const previous = booking.status === 'awaiting_acceptance' ? booking.providerId : undefined;
    const saved = await this.offerTo({
      ...booking,
      mode: 'arku',
      providerId,
      status: 'awaiting_acceptance',
      offerExpiresAt: offerExpiry(this.deps.now()),
      declinedProviderIds: booking.declinedProviderIds.filter((id) => id !== providerId),
      lastIssue: undefined,
      lastProviderId: undefined,
    });
    if (previous) await this.notify({ kind: 'provider', id: previous }, 'cancelled_by_arku', 'La oferta ya no está disponible', `Arku le ofreció el trabajo de ${whenText(booking)} a otro profesional.`, booking.id);
    const name = await this.providerFirstName(providerId);
    await this.notify({ kind: 'customer', id: saved.customerId }, 'assigned_by_arku', 'Arku te buscó un profesional', `Le ofrecimos tu reserva a ${name}. Te avisamos apenas acepte; el precio no cambia.`, saved.id);
    return saved;
  }

  /** Arku cierra un problema reportado con lo que hizo; el cliente recibe el aviso. */
  async resolveIssue(bookingId: string, resolution: string): Promise<Booking> {
    const booking = await this.getAnyBooking(bookingId);
    if (booking.issueReport?.status !== 'open') throw new Error('Este reporte ya está resuelto.');
    const text = maskContactInfo(resolution.trim()).text;
    if (text.length < 5 || text.length > 500) throw new Error('Escribe qué hizo Arku en 5 a 500 caracteres. El cliente lo va a leer.');
    const saved = await this.deps.repos.bookings.save({ ...booking, issueReport: { ...booking.issueReport, status: 'resolved', resolution: text, resolvedAt: this.deps.now().toISOString() } });
    await this.notify({ kind: 'customer', id: saved.customerId }, 'issue_resolved', 'Arku revisó tu reporte', text, saved.id);
    return saved;
  }

  /** Profesionales que pueden hacer la visita de garantía en ese día y franja. */
  async freeProvidersForRedo(bookingId: string, slot: { date: string; window: ServiceWindow }): Promise<Provider[]> {
    const booking = await this.getAnyBooking(bookingId);
    const bookings = await this.deps.repos.bookings.list();
    return (await this.deps.repos.providers.list()).filter((p) => p.verifiedAt && isProviderFree(p, { ...slot, coverageZoneId: booking.coverageZoneId }, bookings));
  }

  /**
   * Garantía: Arku asigna quién vuelve a hacer el trabajo. Crea una visita confirmada sin costo para el
   * cliente, cierra el reporte y avisa al cliente y al profesional. El profesional no recibe pago por
   * esta visita (pendiente de confirmar con Bernardo).
   */
  async assignRedo(bookingId: string, input: { providerId: string; date: string; window: ServiceWindow }): Promise<Booking> {
    const original = await this.getAnyBooking(bookingId);
    const report = original.issueReport;
    if (report?.status !== 'open' || !report.redo) throw new Error('Este reporte no pide volver a hacer el trabajo.');
    if (!isBookableSlot(this.deps.now(), input.date, input.window)) throw new Error('Elige un horario de los próximos 7 días al que todavía se alcance a llegar.');
    if (!(await this.freeProvidersForRedo(bookingId, input)).some((p) => p.id === input.providerId)) throw new Error('Ese profesional no cubre la zona o no está libre en ese horario.');
    const now = this.deps.now().toISOString();
    const redo = await this.deps.repos.bookings.save({
      id: this.deps.newId(),
      customerId: original.customerId,
      quoteId: original.quoteId,
      gardenId: original.gardenId,
      addressId: original.addressId,
      coverageZoneId: original.coverageZoneId,
      snapshot: original.snapshot,
      priceCents: 0,
      // Bernardo, 2026-12-01: Arku le paga al profesional la visita de garantía (lo mismo que recibió por el jardín).
      providerPriceCents: original.providerPriceCents ?? providerPriceFromClient(original.priceCents),
      isDemoPrice: original.isDemoPrice,
      date: input.date,
      window: input.window,
      mode: 'arku',
      providerId: input.providerId,
      declinedProviderIds: [],
      status: 'confirmed',
      createdAt: now,
      confirmedAt: now,
      stage: 'scheduled',
      arrivalCode: this.newArrivalCode(),
      extras: [],
      redoOf: original.id,
    });
    const name = await this.providerFirstName(input.providerId);
    const resolution = `${name} vuelve ${whenText(redo)} a arreglar lo que no quedó bien. No tiene costo.`;
    await this.deps.repos.bookings.save({
      ...original,
      issueReport: { ...report, status: 'resolved', resolution, resolvedAt: now, redo: { ...report.redo, bookingId: redo.id } },
    });
    await this.notify({ kind: 'customer', id: redo.customerId }, 'redo_assigned', 'Arku asignó tu visita de garantía', resolution, redo.id);
    await this.notify(
      { kind: 'provider', id: input.providerId },
      'redo_assigned',
      'Visita de garantía',
      `Arreglar lo que no quedó bien en ${redo.snapshot.gardenName}, ${whenText(redo)}. El cliente no paga esta visita; Arku te la paga.`,
      redo.id,
    );
    return redo;
  }

  private customerBookings(customerId: string) {
    return this.deps.repos.bookings.list({ customerId });
  }
}

function favoriteId(customerId: string, providerId: string) {
  return `${customerId}:${providerId}`;
}

/** 22 caracteres aleatorios (unos 130 bits). En el piloto, el servidor genera el código. */
function randomToken(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bytes = new Uint8Array(22);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => alphabet[b % 64]).join('');
}

function lastDate(bookings: Booking[]): string | undefined {
  return bookings.map((b) => b.date).sort().at(-1);
}

const SIZE_WORDS: Record<Booking['snapshot']['sizeBand'], string> = { S: 'pequeño', M: 'mediano', L: 'grande', XL: 'muy grande' };

/** «el 2026-12-01 en la mañana» sin depender del idioma del teléfono. */
function whenText(b: Pick<Booking, 'date' | 'window'>) {
  const [, m, d] = b.date.split('-');
  return `el ${Number(d)}/${Number(m)} en la ${WINDOW_INFO[b.window].label.toLowerCase()}`;
}
