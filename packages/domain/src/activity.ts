/**
 * Registro de actividad de Arku Admin: qué hizo cada persona del equipo y cuándo. Sirve para saber
 * quién canceló una reserva, quién aprobó a un profesional o quién registró un pago.
 * Nunca guarda contraseñas, números de cuenta completos ni datos que el equipo no deba volver a ver.
 * En el piloto lo escribe el servidor; nadie lo puede editar ni borrar desde el panel.
 */
import type { ISODate } from './types';

/** De qué trata cada registro; sirve para filtrar. */
export type ActivityArea = 'access' | 'providers' | 'applications' | 'bookings' | 'payouts' | 'settings';

export const ACTIVITY_AREAS: Record<ActivityArea, string> = {
  bookings: 'Reservas',
  providers: 'Profesionales',
  applications: 'Postulaciones',
  payouts: 'Pagos',
  access: 'Equipo y acceso',
  settings: 'Precios y zonas',
};

/** Lo que cambió: para abrir su ficha desde el registro. */
export type ActivityTargetKind = 'booking' | 'provider' | 'application' | 'team' | 'payouts' | 'settings';

export interface ActivityEntry {
  id: string;
  at: ISODate;
  area: ActivityArea;
  /** Persona del equipo que lo hizo. Sin id, lo hizo el sistema (p. ej. un ingreso fallido). */
  actorId?: string;
  /** «Daniela R.» */
  actorName: string;
  /** Qué hizo, en una frase y en pasado: «Canceló la reserva de Ana Pérez». */
  summary: string;
  /** Detalle opcional, como el motivo de una cancelación. */
  detail?: string;
  target?: { kind: ActivityTargetKind; id: string };
}

/** Hasta cuántos registros muestra el panel de una vez. */
export const ACTIVITY_PAGE = 200;
export const MAX_ACTIVITY_DETAIL = 280;

export interface ActivityFilter {
  area?: ActivityArea;
  actorId?: string;
  /** Solo lo de una reserva, un profesional o una postulación. */
  target?: { kind: ActivityTargetKind; id: string };
  limit?: number;
}

/** Más reciente primero, filtrado. */
export function filterActivity(entries: ActivityEntry[], filter: ActivityFilter = {}): ActivityEntry[] {
  return entries
    .filter((e) => !filter.area || e.area === filter.area)
    .filter((e) => !filter.actorId || e.actorId === filter.actorId)
    .filter((e) => !filter.target || (e.target?.kind === filter.target.kind && e.target.id === filter.target.id))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
    .slice(0, filter.limit ?? ACTIVITY_PAGE);
}
