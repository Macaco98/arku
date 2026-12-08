import type { NotificationTone } from './notifications';
import type { BookingPayment } from './payments';
import type { Cents, GardenSnapshot, ISODate } from './types';

/**
 * Reserva y elección de profesional (doc maestro §8 y decisiones del 2026-11-30).
 * Reglas puras, sin acceso a datos: las usa BookingService.
 */

/** Franja de atención. «Hoy» significa durante el día, no una hora exacta de llegada. */
export type ServiceWindow = 'manana' | 'tarde';
export const SERVICE_WINDOWS: readonly ServiceWindow[] = ['manana', 'tarde'];

export const WINDOW_INFO: Record<ServiceWindow, { label: string; hours: string; startHour: number; endHour: number }> = {
  manana: { label: 'Mañana', hours: '8:00 a 12:00', startHour: 8, endHour: 12 },
  tarde: { label: 'Tarde', hours: '13:00 a 17:00', startHour: 13, endHour: 17 },
};

/** Una franja de hoy se puede reservar hasta 2 horas antes de que termine. */
export const SAME_DAY_CUTOFF_HOURS = 2;
/** Días que se muestran para reservar, contando hoy. */
export const BOOKING_DAYS_AHEAD = 7;
/** El profesional tiene 1 hora para responder una oferta (Bernardo, 2026-11-30; antes 10 minutos). */
export const OFFER_TIMEOUT_MINUTES = 60;
/** Las estrellas se muestran desde 3 reseñas; antes, «Nuevo en Arku» (Bernardo, 2026-11-30). */
export const MIN_REVIEWS_FOR_RATING = 3;
/** Cancelar es gratis en el prototipo y en el MVP (Bernardo, 2026-11-30). */
export const CANCELLATION_FEE_CENTS: Cents = 0;

/** Ecuador continental: UTC−5 todo el año, sin horario de verano. */
const ECUADOR_OFFSET_MS = -5 * 3_600_000;

/** Fecha y hora locales de Ecuador, sin depender de la zona del teléfono. */
export const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;

export function ecuadorClock(now: Date): { date: string; hour: number; weekday: number } {
  const local = new Date(now.getTime() + ECUADOR_OFFSET_MS);
  return { date: local.toISOString().slice(0, 10), hour: local.getUTCHours() + local.getUTCMinutes() / 60, weekday: local.getUTCDay() };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export interface Provider {
  id: string;
  firstName: string;
  lastName: string;
  /** Presentación corta que escribe Arku con el profesional. */
  bio: string;
  yearsExperience: number;
  /** Trabajos terminados con Arku. */
  jobsCompleted: number;
  skills: string[];
  coverageZoneIds: string[];
  /** Días que trabaja: 0 = domingo … 6 = sábado. */
  workDays: number[];
  windows: ServiceWindow[];
  /** «Verificado por Arku» solo cuando se cumplió el protocolo presencial (doc maestro §3). */
  verifiedAt?: ISODate;
  active: boolean;
  /** Datos de ejemplo para el prototipo. */
  isDemo?: boolean;
  /** Celular con el que entra a Arku Pro. Nunca se muestra al cliente. */
  phone?: string;
  /** Días o franjas puntuales en que no puede trabajar. Sin `window`, todo el día. */
  blocked?: TimeBlock[];
  /** Lo que Arku ya comprobó en la verificación presencial (Bernardo, 2026-12-01). */
  verification?: VerificationCheck[];
  /** Últimos 4 dígitos de la cédula, para quien abre la puerta. La cédula completa no se guarda aquí. */
  idLast4?: string;
  /** Vehículo con que llega, por ejemplo «Camioneta blanca · PBX-1234». */
  vehicle?: string;
}

/**
 * Lo que Arku verifica en persona antes de activar a un profesional (Bernardo, 2026-12-01). Desde el
 * 2026-12-02 no hay referencias: Arku se guía por las calificaciones de los clientes.
 */
export type VerificationCheck = 'identity' | 'background' | 'tools' | 'vehicle' | 'skills';

export const VERIFICATION_CHECKS: Record<VerificationCheck, string> = {
  identity: 'Identidad',
  background: 'Antecedentes',
  tools: 'Herramientas',
  vehicle: 'Vehículo',
  skills: 'Habilidades',
};

export const VERIFICATION_ORDER = Object.keys(VERIFICATION_CHECKS) as VerificationCheck[];

/** «Verificado por Arku» solo con las cinco comprobaciones hechas (doc maestro §3). */
export function isFullyVerified(p: Pick<Provider, 'verification'>) {
  return VERIFICATION_ORDER.every((c) => p.verification?.includes(c));
}

/** Un día (o una franja de ese día) que el profesional bloqueó en Arku Pro. */
export interface TimeBlock {
  date: string;
  window?: ServiceWindow;
}

export function isBlocked(provider: Pick<Provider, 'blocked'>, date: string, window: ServiceWindow) {
  return (provider.blocked ?? []).some((b) => b.date === date && (!b.window || b.window === window));
}

export type Rating = 1 | 2 | 3 | 4 | 5;

export interface Review {
  id: string;
  providerId: string;
  bookingId: string;
  customerId: string;
  /** Nombre e inicial del apellido: «María G.». */
  authorName: string;
  rating: Rating;
  comment: string;
  createdAt: ISODate;
}

export type BookingStatus =
  | 'awaiting_acceptance' // se ofreció a un profesional; tiene 1 hora para aceptar
  | 'reassignment_pending' // el profesional elegido no aceptó: el cliente decide qué hacer
  | 'confirmed' // un profesional aceptó
  | 'completed'
  | 'cancelled';

/** «chosen» = el cliente eligió al profesional; «arku» = Arku elige por él. */
export type AssignmentMode = 'chosen' | 'arku';

export interface Booking {
  id: string;
  customerId: string;
  quoteId: string;
  gardenId: string;
  addressId: string;
  coverageZoneId: string;
  /** Copia congelada de la cotización: el precio no cambia al elegir profesional. */
  snapshot: GardenSnapshot;
  /** Precio estándar de la cotización que paga el cliente, igual para cualquier profesional. */
  priceCents: Cents;
  /** Lo que recibe el profesional por el jardín. El cliente paga esto más el 10 % de Arku, redondeado. */
  providerPriceCents?: Cents;
  isDemoPrice: boolean;
  date: string;
  window: ServiceWindow;
  mode: AssignmentMode;
  /** «¿Algo más para esta visita?»: lo que el cliente quisiera además; el profesional pone el precio al verlo. */
  extraWish?: ExtraWish;
  /** Profesional que tiene la oferta o que aceptó. */
  providerId?: string;
  offerExpiresAt?: ISODate;
  /** Profesionales que rechazaron o no respondieron; no se les vuelve a ofrecer. */
  declinedProviderIds: string[];
  /** Por qué el último profesional no aceptó. */
  lastIssue?: 'declined' | 'timeout' | 'no_providers' | 'provider_cancelled' | 'reschedule_declined' | 'reschedule_expired';
  /** Profesional que no respondió o canceló, para «volver a ofrecérsela». */
  lastProviderId?: string;
  status: BookingStatus;
  createdAt: ISODate;
  confirmedAt?: ISODate;
  completedAt?: ISODate;
  cancelledAt?: ISODate;
  /** Quién canceló: el cliente o el equipo de Arku desde su panel. */
  cancelledBy?: 'customer' | 'arku';
  /** Motivo que escribió Arku al cancelar; se le muestra al cliente. */
  cancelReason?: string;
  cancellationFeeCents?: Cents;
  /** Seguimiento de la visita; existe desde que el profesional acepta. */
  stage?: VisitStage;
  /** Código de 4 dígitos que el cliente le da al profesional al llegar. */
  arrivalCode?: string;
  enRouteAt?: ISODate;
  /** Hora estimada de llegada cuando el profesional sale. */
  etaAt?: ISODate;
  arrivedAt?: ISODate;
  startedAt?: ISODate;
  /** Trabajos adicionales que propone el profesional; solo se cobran si el cliente los aprueba. */
  extras?: ExtraRequest[];
  /** Precio base más extras aprobados, fijado al terminar. */
  finalPriceCents?: Cents;
  /** Fotos del profesional al terminar: claves privadas de almacenamiento, nunca URLs públicas. */
  evidence?: { before: string[]; after: string[] };
  /** Propina opcional; 100 % para el profesional (Bernardo, 2026-11-30). */
  tipCents?: Cents;
  reviewId?: string;
  /** El cliente eligió «Ahora no» al pedirle calificar. */
  ratingDismissedAt?: ISODate;
  /** Problema reportado por el cliente; lo revisa Arku. */
  issueReport?: IssueReport;
  /** Cambio de horario propuesto que espera respuesta del otro lado. */
  reschedule?: RescheduleProposal;
  /** Propuestas de horario hechas en la negociación en curso (máximo `MAX_RESCHEDULE_PROPOSALS`). */
  rescheduleCount?: number;
  /** Jardín XL: precio que propone el profesional y que el cliente acepta antes de empezar. */
  priceAgreement?: PriceAgreement;
  /** Visita de garantía: id de la reserva original que se vuelve a hacer, sin costo. */
  redoOf?: string;
  /** Nota del profesional al terminar; queda en la bitácora del jardín. */
  providerNote?: string;
  /** Código del enlace público para el guardia o quien abra la puerta. */
  shareToken?: string;
  /** «Recuérdame en N semanas» para el próximo mantenimiento. */
  reminder?: MaintenanceReminder;
  /** Tarjeta con que paga el cliente (solo marca y últimos 4 dígitos). En esta versión no se cobra. */
  payment?: BookingPayment;
  /** «Invita a un vecino»: descuento que paga Arku en esta visita. El profesional recibe lo mismo. */
  referralDiscount?: { creditId: string; cents: Cents };
  /** A quién se le ofreció y qué hizo: para los reportes de calidad de Arku Admin. */
  offerLog?: OfferEvent[];
}

/** Qué pasó con una oferta: se ofreció, la aceptó, la rechazó, no respondió en 1 hora o canceló después de aceptar. */
export type OfferEventKind = 'offered' | 'accepted' | 'declined' | 'timeout' | 'cancelled';
export interface OfferEvent {
  providerId: string;
  kind: OfferEventKind;
  at: ISODate;
}

export function withOfferEvent<B extends Pick<Booking, 'offerLog'>>(b: B, kind: OfferEventKind, providerId: string | undefined, at: Date): B {
  return providerId ? { ...b, offerLog: [...(b.offerLog ?? []), { providerId, kind, at: at.toISOString() }] } : b;
}

/**
 * Jardín XL (Bernardo, 2026-11-30): el profesional y el cliente acuerdan el precio antes de empezar.
 * El profesional lo propone al ver el jardín; si el cliente lo acepta, pasa a ser el precio de la reserva.
 */
export interface PriceAgreement {
  /** Precio al cliente: el del profesional más el 10 % de Arku, redondeado. */
  proposedCents: Cents;
  /** Lo que propuso el profesional (lo que recibe). */
  proposedProviderCents?: Cents;
  /** Precio de la cotización antes del acuerdo, como referencia. */
  referenceCents: Cents;
  /** La misma referencia, en lo que recibiría el profesional. */
  referenceProviderCents?: Cents;
  status: 'proposed' | 'accepted' | 'rejected';
  proposedAt: ISODate;
  decidedAt?: ISODate;
}

/** Las reservas de jardín XL necesitan un precio acordado antes de empezar el trabajo. */
export function needsPriceAgreement(b: Pick<Booking, 'snapshot' | 'priceAgreement' | 'redoOf'>) {
  return b.snapshot.sizeBand === 'XL' && !b.redoOf && b.priceAgreement?.status !== 'accepted';
}

/** Precio máximo que se puede proponer para un jardín XL: evita errores de tipeo ($1.000,00). */
export const MAX_AGREED_PRICE_CENTS = 100_000;

/**
 * Cambio de horario negociado (Bernardo, 2026-11-30): antes de cancelar, el profesional propone otro
 * horario; el cliente lo acepta o propone otro día, y así hasta que uno acepte. Mientras tanto la
 * reserva sigue con su horario original.
 */
export interface RescheduleProposal {
  by: 'customer' | 'provider';
  date: string;
  window: ServiceWindow;
  /** «Lluvia»: el cambio se pide por el clima. Cambiar de horario nunca cuesta nada. */
  reason?: 'rain';
  createdAt: ISODate;
}

/** Se puede negociar el horario de una reserva confirmada mientras el profesional no sale. */
export function canReschedule(b: Booking) {
  return b.status === 'confirmed' && (b.stage === undefined || b.stage === 'scheduled');
}

/**
 * Límite de la negociación (propuesto por Claude, 2026-12-01; pendiente de confirmar con Bernardo):
 * cada propuesta vence en 1 hora y hay hasta 3 propuestas entre los dos. Si vence o se agotan sin
 * acuerdo, el cliente elige a otro profesional o deja que Arku elija, para su horario original.
 */
export const RESCHEDULE_TIMEOUT_MINUTES = 60;
export const MAX_RESCHEDULE_PROPOSALS = 3;

/** Hasta cuándo se puede responder una propuesta de horario. */
export function rescheduleExpiresAt(p: Pick<RescheduleProposal, 'createdAt'>): ISODate {
  return new Date(new Date(p.createdAt).getTime() + RESCHEDULE_TIMEOUT_MINUTES * 60_000).toISOString();
}

/** La propuesta de horario pendiente pasó 1 hora sin respuesta. */
export function isRescheduleExpired(b: Booking, now: Date) {
  return !!b.reschedule && canReschedule(b) && new Date(rescheduleExpiresAt(b.reschedule)).getTime() <= now.getTime();
}

/** Cuántas propuestas quedan en la negociación (0 = solo se puede aceptar la última o buscar a otro profesional). */
export function rescheduleProposalsLeft(b: Pick<Booking, 'rescheduleCount'>) {
  return Math.max(0, MAX_RESCHEDULE_PROPOSALS - (b.rescheduleCount ?? 0));
}

export type IssueCategory = 'quality' | 'scope' | 'damage' | 'behavior' | 'other';

export const ISSUE_CATEGORIES: Record<IssueCategory, string> = {
  quality: 'El trabajo no quedó bien',
  scope: 'Faltó algo de lo incluido',
  damage: 'Se dañó o se perdió algo',
  behavior: 'Trato del profesional',
  other: 'Otro problema',
};

export interface IssueReport {
  category: IssueCategory;
  detail: string;
  createdAt: ISODate;
  status: 'open' | 'resolved';
  /** Qué hizo Arku; se le muestra al cliente. */
  resolution?: string;
  resolvedAt?: ISODate;
  /** Garantía: el cliente pidió que se vuelva a hacer el trabajo. */
  redo?: RedoRequest;
}

// ── Garantía «Bien hecho o lo volvemos a hacer» (Bernardo, 2026-12-01) ──

/** Días después de la visita para pedir la garantía. */
export const GUARANTEE_DAYS = 5;

/** Problemas que cubre la garantía: el trabajo no quedó bien o faltó algo. */
export const REDO_CATEGORIES: readonly IssueCategory[] = ['quality', 'scope'];

/** «same» = que vuelva el mismo profesional; «other» = que Arku elija a otro. */
export type RedoPreference = 'same' | 'other';

export const REDO_PREFERENCES: Record<RedoPreference, string> = {
  same: 'Que vuelva el mismo profesional',
  other: 'Que Arku envíe a otro profesional',
};

export interface RedoRequest {
  preference: RedoPreference;
  /** Día y franja que prefiere el cliente. */
  date: string;
  window: ServiceWindow;
  /** Visita de garantía que creó Arku al asignar un profesional. */
  bookingId?: string;
}

/**
 * Protección por daños (Bernardo, 2026-12-08): si el profesional daña o pierde algo durante la visita,
 * Arku paga el 100 % de la reparación o reposición. Se reporta como «Se dañó o se perdió algo», en los
 * mismos 5 días de la garantía.
 */
export const DAMAGE_COVERAGE_PERCENT = 100;

/** Último momento para reportar un problema: 5 días después de terminar. */
export function guaranteeEndsAt(b: Pick<Booking, 'completedAt'>): Date | undefined {
  return b.completedAt ? new Date(new Date(b.completedAt).getTime() + GUARANTEE_DAYS * 86_400_000) : undefined;
}

export function isUnderGuarantee(b: Pick<Booking, 'status' | 'completedAt'>, now: Date) {
  const end = guaranteeEndsAt(b);
  return b.status === 'completed' && !!end && now < end;
}

// ── Bitácora, recordatorio y enlace para quien abre la puerta (Bernardo, 2026-12-01) ──

export const MAX_PROVIDER_NOTE_LENGTH = 300;

/** Semanas que el cliente puede elegir para el recordatorio. */
export const REMINDER_WEEKS: readonly number[] = [2, 3, 4];

export interface MaintenanceReminder {
  weeks: number;
  remindAt: ISODate;
  sentAt?: ISODate;
}

/** Una visita terminada en la bitácora del jardín. */
export interface GardenLogEntry {
  bookingId: string;
  date: string;
  providerName: string;
  note?: string;
  /** Claves privadas de las fotos de después. */
  afterPhotos: string[];
  isRedo: boolean;
}

/**
 * Lo que ve el guardia o quien abre la puerta en el enlace público. Solo lo mínimo:
 * sin teléfonos, sin dirección completa y sin precio.
 */
export interface VisitPass {
  providerName: string;
  idLast4?: string;
  vehicle?: string;
  verified: boolean;
  date: string;
  window: ServiceWindow;
  stage: VisitStage;
  arrivalCode?: string;
}

/** El enlace funciona mientras la visita está confirmada y no ha terminado. */
export function isVisitPassValid(b: Pick<Booking, 'status' | 'shareToken'>) {
  return b.status === 'confirmed' && !!b.shareToken;
}

/** Hasta 3 fotos de antes y 3 de después; al menos una de después para terminar. */
export const MAX_EVIDENCE_PHOTOS = 3;
export const MAX_COMMENT_LENGTH = 500;
/** Tope de propina para evitar errores al escribir el monto ($50). */
export const MAX_TIP_CENTS: Cents = 5000;
/** Montos sugeridos de propina. El cliente puede no dejar nada. */
export const TIP_OPTIONS_CENTS: readonly Cents[] = [100, 200, 300, 500];

/**
 * Etapas de una reserva confirmada (C17). En el piloto se muestran estados y hora estimada;
 * el mapa en vivo es solo del prototipo (Bernardo, 2026-11-30).
 */
export type VisitStage = 'scheduled' | 'en_route' | 'arrived' | 'in_progress';

export interface ExtraRequest {
  id: string;
  description: string;
  /** Precio al cliente. Lo pone el profesional, sin redondeo (Bernardo, 2026-12-01). */
  priceCents: Cents;
  /** Lo que recibe el profesional: el 90 % del precio. En extras anteriores, lo que pidió (su precio sin el 10 %). */
  providerPriceCents?: Cents;
  isDemoPrice: boolean;
  status: 'proposed' | 'approved' | 'rejected';
  proposedAt: ISODate;
  decidedAt?: ISODate;
}

/** Chat dentro de Arku: nadie ve el número del otro (Bernardo, 2026-11-30). */
export interface BookingMessage {
  id: string;
  bookingId: string;
  from: 'customer' | 'provider';
  text: string;
  sentAt: ISODate;
}

export const ARRIVAL_CODE_LENGTH = 4;
export const MAX_MESSAGE_LENGTH = 500;
/** Hora estimada que se usa si el profesional no indica otra. */
export const DEFAULT_ETA_MINUTES = 15;

/** Ocupan el horario del profesional. */
export function isActiveBooking(b: Booking) {
  return b.status === 'awaiting_acceptance' || b.status === 'confirmed';
}

/** Reservas que el cliente todavía puede seguir o cancelar. */
export function isOpenBooking(b: Booking) {
  return isActiveBooking(b) || b.status === 'reassignment_pending';
}

export interface BookableDay {
  date: string;
  /** Franjas que todavía se pueden reservar ese día. */
  windows: ServiceWindow[];
}

/** C09: los próximos días con sus franjas. Hoy solo ofrece franjas a las que aún se llega. */
export function bookableDays(now: Date, count = BOOKING_DAYS_AHEAD): BookableDay[] {
  const { date: today, hour } = ecuadorClock(now);
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i);
    const windows = SERVICE_WINDOWS.filter((w) => i > 0 || hour < WINDOW_INFO[w].endHour - SAME_DAY_CUTOFF_HOURS);
    return { date, windows };
  });
}

export function isBookableSlot(now: Date, date: string, window: ServiceWindow) {
  return bookableDays(now).some((d) => d.date === date && d.windows.includes(window));
}

export interface Slot {
  date: string;
  window: ServiceWindow;
  coverageZoneId: string;
}

/** Solo candidatos que cubren la zona, trabajan ese día y franja, y no tienen otra reserva ahí. */
export function isProviderFree(provider: Provider, slot: Slot, bookings: Booking[]) {
  return (
    provider.active &&
    provider.coverageZoneIds.includes(slot.coverageZoneId) &&
    provider.workDays.includes(weekdayOf(slot.date)) &&
    provider.windows.includes(slot.window) &&
    !isBlocked(provider, slot.date, slot.window) &&
    !bookings.some((b) => b.providerId === provider.id && b.date === slot.date && b.window === slot.window && isActiveBooking(b))
  );
}

export interface RatingSummary {
  count: number;
  /** Promedio con un decimal. */
  average: number;
  /** false mientras tenga menos de 3 reseñas: se muestra «Nuevo en Arku». */
  showStars: boolean;
}

export function ratingSummary(reviews: Pick<Review, 'rating'>[]): RatingSummary {
  const count = reviews.length;
  const average = count ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / count) * 10) / 10 : 0;
  return { count, average, showStars: count >= MIN_REVIEWS_FOR_RATING };
}

/** «María González» → «María G.». */
export function reviewerName(firstName: string, lastName: string) {
  const initial = lastName.trim().charAt(0).toUpperCase();
  return initial ? `${firstName.trim()} ${initial}.` : firstName.trim();
}

export interface RankInput {
  provider: Provider;
  rating: RatingSummary;
  /** Ya hizo un servicio en esta dirección. */
  servedHere: boolean;
  /** El cliente lo marcó como favorito. */
  favorite?: boolean;
}

/**
 * «Arku elige por mí»: primero los favoritos del cliente, luego quien ya vino a esa casa, luego la mejor calificación
 * (los nuevos cuentan sin estrellas) y luego más trabajos terminados.
 */
export function rankForArku<T extends RankInput>(candidates: T[]): T[] {
  const score = (c: RankInput) => (c.rating.showStars ? c.rating.average : 0);
  return [...candidates].sort(
    (a, b) =>
      Number(!!b.favorite) - Number(!!a.favorite) ||
      Number(b.servedHere) - Number(a.servedHere) ||
      score(b) - score(a) ||
      b.provider.jobsCompleted - a.provider.jobsCompleted ||
      a.provider.id.localeCompare(b.provider.id),
  );
}

export function offerExpiry(now: Date): ISODate {
  return new Date(now.getTime() + OFFER_TIMEOUT_MINUTES * 60_000).toISOString();
}

export function isOfferExpired(booking: Booking, now: Date) {
  return booking.status === 'awaiting_acceptance' && !!booking.offerExpiresAt && new Date(booking.offerExpiresAt) <= now;
}

export function isValidArrivalCode(code: string) {
  return new RegExp(`^\\d{${ARRIVAL_CODE_LENGTH}}$`).test(code);
}

/** `final_price = confirmed_base_price + customer_approved_extras` (doc maestro §7). */
export function finalPriceCents(b: Pick<Booking, 'priceCents' | 'extras'>): Cents {
  return b.priceCents + (b.extras ?? []).filter((e) => e.status === 'approved').reduce((sum, e) => sum + e.priceCents, 0);
}

export function pendingExtra(b: Pick<Booking, 'extras'>): ExtraRequest | undefined {
  return b.extras?.find((e) => e.status === 'proposed');
}

/** Cancelar es gratis hasta que el profesional llega; después se reporta un problema. */
export function canCancel(b: Booking) {
  if (!isOpenBooking(b)) return false;
  // Jardín XL sin precio acordado: el cliente puede cancelar gratis aunque el profesional ya haya llegado.
  if (b.status === 'confirmed' && b.stage === 'arrived' && needsPriceAgreement(b)) return true;
  return b.status !== 'confirmed' || b.stage === undefined || b.stage === 'scheduled' || b.stage === 'en_route';
}

/** El chat está abierto mientras la reserva confirmada no termina. */
export function isChatOpen(b: Booking) {
  return b.status === 'confirmed';
}

/** Minutos que faltan para la hora estimada de llegada (nunca negativo). */
export function etaMinutesLeft(b: Pick<Booking, 'etaAt'>, now: Date): number | undefined {
  if (!b.etaAt) return undefined;
  return Math.max(0, Math.ceil((new Date(b.etaAt).getTime() - now.getTime()) / 60_000));
}

/** Avance del trayecto entre 0 y 1, para el mapa del prototipo. */
export function routeProgress(b: Pick<Booking, 'enRouteAt' | 'etaAt' | 'stage'>, now: Date): number {
  if (b.stage === 'arrived' || b.stage === 'in_progress') return 1;
  if (b.stage !== 'en_route' || !b.enRouteAt || !b.etaAt) return 0;
  const start = new Date(b.enRouteAt).getTime();
  const total = new Date(b.etaAt).getTime() - start;
  return total <= 0 ? 1 : Math.min(1, Math.max(0, (now.getTime() - start) / total));
}

const PHONE_LIKE = /\+?\d[\d\s().-]{5,}\d/g;
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

/**
 * Oculta teléfonos (7 o más dígitos) y correos en el chat, para que ninguno de los dos
 * comparta su contacto fuera de Arku. El código de llegada (4 dígitos) no se oculta.
 */
export function maskContactInfo(text: string): { text: string; masked: boolean } {
  let masked = false;
  const out = text
    .replace(EMAIL_LIKE, () => ((masked = true), '[correo oculto]'))
    .replace(PHONE_LIKE, (m) => (m.replace(/\D/g, '').length >= 7 ? ((masked = true), '[número oculto]') : m));
  return { text: out, masked };
}

// ── «¿Algo más para esta visita?» (tanda 1, 2026-12-02) ──

/** Lo que el cliente quisiera además del mantenimiento, para que el profesional llegue preparado. */
export const EXTRA_WISH_OPTIONS = ['Cortar setos', 'Más deshierbe', 'Recoger hojas', 'Limpiar macetas'] as const;
export const MAX_EXTRA_WISH_NOTE = 200;

/** No tiene precio: el profesional lo propone como extra al verlo y solo se hace si el cliente lo aprueba. */
export interface ExtraWish {
  items: string[];
  note?: string;
}

/** Solo opciones conocidas, sin repetir; la nota sin teléfonos ni correos. Vacío = sin pedido. */
export function normalizeExtraWish(input?: ExtraWish): ExtraWish | undefined {
  if (!input) return undefined;
  const allowed: readonly string[] = EXTRA_WISH_OPTIONS;
  const items = EXTRA_WISH_OPTIONS.filter((o) => input.items.includes(o));
  const raw = (input.note ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_EXTRA_WISH_NOTE);
  const note = raw ? maskContactInfo(raw).text : undefined;
  if (input.items.some((i) => !allowed.includes(i))) throw new Error('Elige entre las opciones de la lista.');
  return items.length || note ? { items, ...(note ? { note } : {}) } : undefined;
}

/** «Cortar setos · Recoger hojas · “el seto de la entrada”» para mostrar el pedido. */
export function extraWishLabel(w: ExtraWish): string {
  return [...w.items, ...(w.note ? [`“${w.note}”`] : [])].join(' · ');
}

/** Lo que se le cobra al cliente por la visita: precio final menos el descuento por invitación. */
export function serviceChargeCents(b: Pick<Booking, 'priceCents' | 'extras' | 'finalPriceCents' | 'referralDiscount'>): Cents {
  return Math.max(0, (b.finalPriceCents ?? finalPriceCents(b)) - (b.referralDiscount?.cents ?? 0));
}

/** Total pagado por el cliente: la visita (con su descuento, si tiene) más la propina. */
export function totalPaidCents(b: Pick<Booking, 'priceCents' | 'extras' | 'finalPriceCents' | 'tipCents' | 'referralDiscount'>): Cents {
  return serviceChargeCents(b) + (b.tipCents ?? 0);
}

/** Se le pide calificar mientras la visita terminó, no calificó y no dijo «Ahora no». */
export function needsRating(b: Booking) {
  return b.status === 'completed' && !b.reviewId && !b.ratingDismissedAt;
}

/** «Repetir esta visita»: una visita terminada, con profesional, que no fue de garantía. */
export function canRepeatVisit(b: Booking) {
  return b.status === 'completed' && !!b.providerId && !b.redoOf;
}

/** La visita más reciente que se puede repetir, para ofrecerla en Inicio y en Reservas. */
export function lastRepeatableVisit(list: Booking[]): Booking | undefined {
  const when = (b: Booking) => b.completedAt ?? b.date;
  return list.filter(canRepeatVisit).sort((a, b) => when(b).localeCompare(when(a)))[0];
}

// ── Precio del profesional y precio al cliente (Bernardo, 2026-11-30) ──

/**
 * El profesional pone su precio y no ve la comisión. El cliente paga ese precio más el 10 % de Arku,
 * redondeado al valor terminado en 0 o 5 más cercano ($35,20 → $35; $52,80 → $55).
 */
export const ARKU_MARKUP_PERCENT = 10;
/** Paso del redondeo del precio al cliente: $5. */
export const CLIENT_PRICE_STEP_CENTS: Cents = 500;

/** Precio al cliente a partir del precio del profesional. Nunca baja de $5. */
export function clientPriceFromProvider(providerCents: Cents): Cents {
  const withMarkup = (providerCents * (100 + ARKU_MARKUP_PERCENT)) / 100;
  return Math.max(CLIENT_PRICE_STEP_CENTS, Math.round(withMarkup / CLIENT_PRICE_STEP_CENTS) * CLIENT_PRICE_STEP_CENTS);
}

/** Lo que recibe el profesional por un precio al cliente que no salió de su tarifa (cotización manual o reservas antiguas): sin el 10 %, en dólares enteros. */
export function providerPriceFromClient(clientCents: Cents): Cents {
  return Math.round(clientCents / (100 + ARKU_MARKUP_PERCENT)) * 100;
}

/**
 * Extras (Bernardo, 2026-12-01): el profesional pone el precio que paga el cliente, sin redondeo.
 * El profesional recibe el 90 % y Arku el 10 %; el profesional ve ese desglose en sus ganancias.
 */
export const EXTRA_PROVIDER_SHARE_PERCENT = 90;
/** Precio mínimo de un extra ($1) y máximo, para evitar errores de tipeo. */
export const MIN_EXTRA_PRICE_CENTS: Cents = 100;
export const MAX_EXTRA_PRICE_CENTS: Cents = 100_000;

/** Reparto de un extra: el profesional recibe el 90 % (redondeado al centavo) y Arku el resto. */
export function splitExtraPrice(priceCents: Cents): { providerCents: Cents; arkuCents: Cents } {
  const providerCents = Math.round((priceCents * EXTRA_PROVIDER_SHARE_PERCENT) / 100);
  return { providerCents, arkuCents: priceCents - providerCents };
}

/** Desglose de un extra para el profesional: precio al cliente, parte de Arku y lo que recibe. */
export function extraPayBreakdown(e: Pick<ExtraRequest, 'priceCents' | 'providerPriceCents'>) {
  const providerCents = e.providerPriceCents ?? providerPriceFromClient(e.priceCents);
  return { priceCents: e.priceCents, providerCents, arkuCents: e.priceCents - providerCents };
}

type PayInput = Pick<Booking, 'priceCents' | 'providerPriceCents' | 'extras' | 'tipCents'>;

/** Lo que recibe el profesional por el jardín, los extras aprobados y la propina completa. */
export function providerPayBreakdown(b: PayInput) {
  const workCents = b.providerPriceCents ?? providerPriceFromClient(b.priceCents);
  const extrasCents = (b.extras ?? [])
    .filter((e) => e.status === 'approved')
    .reduce((sum, e) => sum + extraPayBreakdown(e).providerCents, 0);
  const tipCents = b.tipCents ?? 0;
  return { workCents, extrasCents, tipCents, totalCents: workCents + extrasCents + tipCents };
}

/** Total que recibe el profesional por un trabajo. */
export function providerPayCents(b: PayInput): Cents {
  return providerPayBreakdown(b).totalCents;
}

/** Mes en Ecuador ("2026-11") de una fecha ISO. */
export function ecuadorMonth(iso: string): string {
  return ecuadorClock(new Date(iso)).date.slice(0, 7);
}

// ── Notificaciones dentro de la app (Arku y Arku Pro) ──

export type NotificationKind =
  | 'offer_new'
  | 'offer_accepted'
  | 'offer_declined'
  | 'offer_timeout'
  | 'no_providers'
  | 'cancelled_by_customer'
  | 'cancelled_by_provider'
  | 'en_route'
  | 'arrived'
  | 'extra_proposed'
  | 'extra_decided'
  | 'finished'
  | 'rated'
  | 'reschedule_proposed'
  | 'reschedule_accepted'
  | 'reschedule_declined'
  | 'reschedule_expired'
  | 'price_proposed'
  | 'price_decided'
  | 'cancelled_by_arku'
  | 'assigned_by_arku'
  | 'issue_resolved'
  | 'redo_assigned'
  | 'maintenance_reminder'
  | 'payout_sent'
  | 'payout_account_changed'
  | 'referral_reward'
  | 'invoice_issued';

export interface Recipient {
  kind: 'customer' | 'provider';
  id: string;
}

export interface AppNotification {
  id: string;
  recipientKind: Recipient['kind'];
  recipientId: string;
  kind: NotificationKind;
  /** Solo cuando el tono depende de la respuesta (extra o precio aceptado o rechazado). */
  tone?: NotificationTone;
  title: string;
  body: string;
  bookingId?: string;
  createdAt: ISODate;
  readAt?: ISODate;
}

/** Bloquear días: hasta 60 días hacia adelante. */
export const MAX_BLOCK_DAYS_AHEAD = 60;
