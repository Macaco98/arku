/**
 * «Avísame cuando lleguen» (tanda 1, 2026-12-02): un cliente con una dirección fuera de cobertura
 * deja su dirección y Arku ve en el panel dónde hay demanda. No guarda nombre ni teléfono aparte.
 */
import type { Coordinates, ISODate } from './types';

export interface WaitlistEntry {
  id: string;
  customerId: string;
  /** «Principal y Secundaria», como la escribió el cliente. */
  line: string;
  coordinates: Coordinates;
  createdAt: ISODate;
}

/** Máximo de caracteres de la dirección que se guarda. */
export const MAX_WAITLIST_LINE = 200;

/** Misma persona y misma dirección (sin importar mayúsculas ni espacios) = un solo pedido. */
export function sameWaitlistRequest(a: Pick<WaitlistEntry, 'customerId' | 'line'>, b: Pick<WaitlistEntry, 'customerId' | 'line'>) {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
  return a.customerId === b.customerId && norm(a.line) === norm(b.line);
}

/** Resumen para Arku Admin: pedidos y clientes distintos, los más recientes primero. */
export function waitlistSummary(entries: WaitlistEntry[], recent = 8) {
  const sorted = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { requests: entries.length, customers: new Set(entries.map((e) => e.customerId)).size, recent: sorted.slice(0, recent) };
}
