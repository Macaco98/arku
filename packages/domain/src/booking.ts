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
/** La oferta a un profesional vence a los 10 minutos sin respuesta (doc maestro §8). */
export const OFFER_TIMEOUT_MINUTES = 10;
/** Las estrellas se muestran desde 3 reseñas; antes, «Nuevo en Arku» (Bernardo, 2026-11-30). */
export const MIN_REVIEWS_FOR_RATING = 3;
/** Cancelar es gratis en el prototipo y en el MVP (Bernardo, 2026-11-30). */
export const CANCELLATION_FEE_CENTS: Cents = 0;

/** Ecuador continental: UTC−5 todo el año, sin horario de verano. */
const ECUADOR_OFFSET_MS = -5 * 3_600_000;

/** Fecha y hora locales de Ecuador, sin depender de la zona del teléfono. */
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
  | 'awaiting_acceptance' // se ofreció a un profesional; tiene 10 minutos para aceptar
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
  /** Precio estándar de la cotización, igual para cualquier profesional. */
  priceCents: Cents;
  isDemoPrice: boolean;
  date: string;
  window: ServiceWindow;
  mode: AssignmentMode;
  /** Profesional que tiene la oferta o que aceptó. */
  providerId?: string;
  offerExpiresAt?: ISODate;
  /** Profesionales que rechazaron o no respondieron; no se les vuelve a ofrecer. */
  declinedProviderIds: string[];
  /** Por qué el último profesional no aceptó. */
  lastIssue?: 'declined' | 'timeout' | 'no_providers';
  status: BookingStatus;
  createdAt: ISODate;
  confirmedAt?: ISODate;
  completedAt?: ISODate;
  cancelledAt?: ISODate;
  cancellationFeeCents?: Cents;
}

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
}

/**
 * «Arku elige por mí»: primero quien ya vino a esa casa, luego la mejor calificación
 * (los nuevos cuentan sin estrellas) y luego más trabajos terminados.
 */
export function rankForArku<T extends RankInput>(candidates: T[]): T[] {
  const score = (c: RankInput) => (c.rating.showStars ? c.rating.average : 0);
  return [...candidates].sort(
    (a, b) =>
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
