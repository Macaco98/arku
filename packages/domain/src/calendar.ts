import { addDays, isBlocked, MONTH_NAMES, SERVICE_WINDOWS, weekdayOf, type Booking, type Provider, type ServiceWindow } from './booking';
import type { CoverageZone } from './types';

/** Días que muestra el calendario del panel: una semana (Bernardo, 2026-12-01: «calendario por profesional y por zona»). */
export const CALENDAR_DAYS = 7;

/** Reservas que ocupan una franja en el calendario: las canceladas no. */
export function showsInCalendar(b: Pick<Booking, 'status'>) {
  return b.status !== 'cancelled';
}

/**
 * Una franja de un profesional:
 * - `reserva`: tiene un trabajo (o una oferta esperando su respuesta).
 * - `libre`: trabaja ese día y franja, y está disponible.
 * - `bloqueado`: marcó en Arku Pro que no puede.
 * - `no_trabaja`: no es uno de sus días o franjas.
 */
export type ProviderSlotState = 'reserva' | 'libre' | 'bloqueado' | 'no_trabaja';

export interface ProviderSlot {
  date: string;
  window: ServiceWindow;
  state: ProviderSlotState;
  bookings: Booking[];
}

export interface ProviderCalendarRow {
  provider: Provider;
  slots: ProviderSlot[];
  /** Trabajos de la semana (sin contar ofertas sin aceptar). */
  jobs: number;
  /** Franjas libres de la semana. */
  free: number;
}

export interface ZoneSlot {
  date: string;
  window: ServiceWindow;
  bookings: Booking[];
  /** Reservas sin profesional en esa franja: hay que buscar a alguien. */
  unassigned: number;
  /** Profesionales activos de la zona libres en esa franja. */
  freeProviders: number;
}

export interface ZoneCalendarRow {
  zone: CoverageZone;
  slots: ZoneSlot[];
  bookings: number;
}

export const SHORT_DAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;

/** «jue 3 dic»: cabecera de columna del calendario y fecha corta en la búsqueda. */
export function shortDayLabel(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${SHORT_DAY_NAMES[weekdayOf(date)]} ${d} ${MONTH_NAMES[m! - 1]!.slice(0, 3)}`;
}

export function calendarDays(start: string, days = CALENDAR_DAYS): string[] {
  return Array.from({ length: days }, (_, i) => addDays(start, i));
}

/** Calendario de una semana por profesional. Solo profesionales activos; los inactivos no reciben trabajos. */
export function providerCalendar(providers: Provider[], bookings: Booking[], start: string, days = CALENDAR_DAYS): ProviderCalendarRow[] {
  const dates = calendarDays(start, days);
  const shown = bookings.filter(showsInCalendar);
  return providers
    .filter((p) => p.active)
    .map((provider) => {
      const slots = dates.flatMap((date) =>
        SERVICE_WINDOWS.map((window): ProviderSlot => {
          const mine = shown.filter((b) => b.providerId === provider.id && b.date === date && b.window === window && b.status !== 'reassignment_pending');
          const works = provider.workDays.includes(weekdayOf(date)) && provider.windows.includes(window);
          const state: ProviderSlotState = mine.length ? 'reserva' : isBlocked(provider, date, window) ? 'bloqueado' : works ? 'libre' : 'no_trabaja';
          return { date, window, state, bookings: mine };
        }),
      );
      return {
        provider,
        slots,
        jobs: slots.reduce((n, s) => n + s.bookings.filter((b) => b.status !== 'awaiting_acceptance').length, 0),
        free: slots.filter((s) => s.state === 'libre').length,
      };
    })
    .sort((a, b) => a.provider.firstName.localeCompare(b.provider.firstName, 'es'));
}

/** Calendario de una semana por zona: cuántas reservas hay y cuántos profesionales quedan libres en cada franja. */
export function zoneCalendar(zones: CoverageZone[], providers: Provider[], bookings: Booking[], start: string, days = CALENDAR_DAYS): ZoneCalendarRow[] {
  const dates = calendarDays(start, days);
  const byProvider = providerCalendar(providers, bookings, start, days);
  const shown = bookings.filter(showsInCalendar);
  return zones.map((zone) => {
    const slots = dates.flatMap((date) =>
      SERVICE_WINDOWS.map((window): ZoneSlot => {
        const here = shown.filter((b) => b.coverageZoneId === zone.id && b.date === date && b.window === window);
        return {
          date,
          window,
          bookings: here,
          unassigned: here.filter((b) => b.status === 'reassignment_pending').length,
          freeProviders: byProvider.filter((r) => r.provider.coverageZoneIds.includes(zone.id) && r.slots.some((s) => s.date === date && s.window === window && s.state === 'libre')).length,
        };
      }),
    );
    return { zone, slots, bookings: slots.reduce((n, s) => n + s.bookings.length, 0) };
  });
}
