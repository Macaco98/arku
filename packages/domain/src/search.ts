import type { Booking, Provider } from './booking';
import type { ProviderApplication } from './applications';
import type { Customer } from './types';

/** Búsqueda rápida del panel: desde 2 letras, hasta 5 resultados por grupo. */
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_PER_GROUP = 5;

export type SearchKind = 'reserva' | 'profesional' | 'cliente' | 'postulacion';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  detail: string;
}

export interface SearchGroup {
  kind: SearchKind;
  label: string;
  results: SearchResult[];
  /** Coincidencias en total, aunque se muestren solo 5. */
  total: number;
}

export const SEARCH_GROUP_LABELS: Record<SearchKind, string> = {
  reserva: 'Reservas',
  profesional: 'Profesionales',
  cliente: 'Clientes',
  postulacion: 'Postulaciones',
};

/** Minúsculas y sin tildes: «Quishpe» encuentra «quíshpe» y al revés. */
export function normalizeSearch(text: string) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * ¿El texto coincide con la búsqueda? Cada palabra de la búsqueda tiene que aparecer en algún campo.
 * Si la búsqueda tiene 4 dígitos o más, también se compara con los celulares sin espacios.
 */
export function matchesSearch(query: string, fields: (string | undefined)[], phones: (string | undefined)[] = []) {
  const q = normalizeSearch(query);
  if (q.length < SEARCH_MIN_CHARS) return false;
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 4 && digits.length === q.replace(/[\s-]/g, '').length) {
    return phones.some((p) => p && p.replace(/\D/g, '').includes(digits));
  }
  const haystack = normalizeSearch(fields.filter(Boolean).join(' '));
  return q.split(' ').every((word) => haystack.includes(word));
}

export interface SearchSources {
  bookings: { booking: Booking; customerName: string; customerPhone?: string; providerName?: string; zoneName: string; when: string }[];
  providers: Provider[];
  customers: Customer[];
  applications: ProviderApplication[];
  zoneName: (id: string) => string;
}

function group(kind: SearchKind, all: SearchResult[]): SearchGroup {
  return { kind, label: SEARCH_GROUP_LABELS[kind], results: all.slice(0, SEARCH_MAX_PER_GROUP), total: all.length };
}

/** Busca en reservas, profesionales, clientes y postulaciones. Devuelve solo los grupos con resultados. */
export function searchAdmin(query: string, s: SearchSources): SearchGroup[] {
  if (normalizeSearch(query).length < SEARCH_MIN_CHARS) return [];
  const bookings = s.bookings
    .filter((r) => matchesSearch(query, [r.customerName, r.providerName, r.booking.snapshot.gardenName, r.booking.snapshot.addressLine, r.zoneName], [r.customerPhone]))
    .sort((a, b) => b.booking.date.localeCompare(a.booking.date))
    .map((r): SearchResult => ({ kind: 'reserva', id: r.booking.id, title: `${r.booking.snapshot.gardenName} · ${r.customerName}`, detail: `${r.when} · ${r.zoneName}${r.providerName ? ` · ${r.providerName}` : ' · Sin profesional'}` }));
  const providers = s.providers
    .filter((p) => matchesSearch(query, [p.firstName, p.lastName, ...p.coverageZoneIds.map(s.zoneName)], [p.phone]))
    .map((p): SearchResult => ({ kind: 'profesional', id: p.id, title: `${p.firstName} ${p.lastName}`, detail: `${p.coverageZoneIds.map(s.zoneName).join(' y ')} · ${p.active ? 'Activo' : 'Inactivo'}` }));
  const customers = s.customers
    .filter((c) => matchesSearch(query, [c.firstName, c.lastName], [c.phone]))
    .map((c): SearchResult => ({ kind: 'cliente', id: c.id, title: `${c.firstName} ${c.lastName}`, detail: c.phone }));
  const applications = s.applications
    .filter((a) => matchesSearch(query, [a.firstName, a.lastName, ...a.coverageZoneIds.map(s.zoneName)], [a.phone]))
    .map((a): SearchResult => ({ kind: 'postulacion', id: a.id, title: `${a.firstName} ${a.lastName}`, detail: `Postulación · ${a.coverageZoneIds.map(s.zoneName).join(' y ')}` }));
  return [group('reserva', bookings), group('profesional', providers), group('cliente', customers), group('postulacion', applications)].filter((g) => g.total > 0);
}
