/**
 * Reportes y calidad de Arku Admin (A17): números por semana y alertas de profesionales.
 * Los umbrales de las alertas los eligió Claude y están pendientes de confirmar con Bernardo.
 */
import { addDays, ecuadorClock, type Booking, type Provider, type Review } from './booking';
import type { Cents } from './types';

/** Lunes de la semana (hora de Ecuador) en que cae un instante: «2026-11-30». */
export function weekOf(iso: string): string {
  const { date, weekday } = ecuadorClock(new Date(iso));
  return addDays(date, -((weekday + 6) % 7));
}

export interface WeekReport {
  /** Lunes de la semana. */
  week: string;
  /** Reservas creadas esa semana (sin visitas de garantía). */
  booked: number;
  /** Trabajos terminados esa semana. */
  completed: number;
  /** Lo que pagaron los clientes por esos trabajos (jardín y extras, sin propina). */
  clientCents: Cents;
  /** Cancelaciones del cliente o de Arku. */
  cancelled: number;
  /** Veces que un profesional canceló después de aceptar. */
  providerCancellations: number;
  /** Ofertas que nadie respondió en 1 hora. */
  timeouts: number;
  /** Minutos que tardaron en aceptar (la mitad tardó menos). */
  medianAcceptMinutes?: number;
  /** Calificación promedio de las reseñas de la semana. */
  rating?: number;
  reviews: number;
  /** Problemas reportados por clientes. */
  issues: number;
  /** Visitas de garantía pedidas. */
  redos: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};
const average = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : undefined);

/** Las últimas `weeks` semanas, la más reciente primero. */
export function weeklyReport(bookings: Booking[], reviews: Review[], now: Date, weeks = 8): WeekReport[] {
  const current = weekOf(now.toISOString());
  const list = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * i));
  const empty = (week: string): WeekReport & { accept: number[]; ratings: number[] } => ({ week, booked: 0, completed: 0, clientCents: 0, cancelled: 0, providerCancellations: 0, timeouts: 0, reviews: 0, issues: 0, redos: 0, accept: [], ratings: [] });
  const by = new Map(list.map((w) => [w, empty(w)]));
  const at = (iso?: string) => (iso ? by.get(weekOf(iso)) : undefined);

  for (const b of bookings) {
    if (!b.redoOf) {
      const w = at(b.createdAt);
      if (w) w.booked++;
    }
    if (b.status === 'completed' && b.completedAt) {
      const w = at(b.completedAt);
      if (w) {
        w.completed++;
        w.clientCents += b.finalPriceCents ?? b.priceCents;
      }
    }
    if (b.status === 'cancelled') {
      const w = at(b.cancelledAt);
      if (w) w.cancelled++;
    }
    const log = b.offerLog ?? [];
    log.forEach((e, i) => {
      const w = at(e.at);
      if (!w) return;
      if (e.kind === 'cancelled') w.providerCancellations++;
      if (e.kind === 'timeout') w.timeouts++;
      if (e.kind === 'accepted') {
        const offer = log.slice(0, i).reverse().find((x) => x.kind === 'offered' && x.providerId === e.providerId);
        if (offer) w.accept.push(Math.round((Date.parse(e.at) - Date.parse(offer.at)) / 60_000));
      }
    });
    if (b.issueReport) {
      const w = at(b.issueReport.createdAt);
      if (w) {
        w.issues++;
        if (b.issueReport.redo) w.redos++;
      }
    }
  }
  for (const r of reviews) {
    const w = at(r.createdAt);
    if (w) w.ratings.push(r.rating);
  }
  return list.map((week) => {
    const { accept, ratings, ...w } = by.get(week)!;
    return { ...w, reviews: ratings.length, rating: average(ratings), medianAcceptMinutes: median(accept) };
  });
}

// ── Calidad por profesional ──

/** Días que mira cada alerta. */
export const QUALITY_WINDOW_DAYS = 30;

/**
 * Umbrales (elegidos por Claude, pendientes de confirmar):
 * calificación promedio menor a 4,0 con al menos 3 reseñas, o 2 reseñas de 1 o 2 estrellas en 30 días;
 * 2 cancelaciones después de aceptar; 3 ofertas sin responder; 2 problemas reportados; 2 visitas de garantía.
 */
export const QUALITY_THRESHOLDS = { minRating: 4, minReviews: 3, lowReviews: 2, cancellations: 2, timeouts: 3, issues: 2, redos: 2 } as const;

export type QualityAlertKind = 'rating' | 'cancellations' | 'timeouts' | 'issues' | 'redos';

export interface QualityAlert {
  kind: QualityAlertKind;
  /** «2 cancelaciones después de aceptar» */
  text: string;
}

export interface ProviderQuality {
  provider: Provider;
  /** Trabajos terminados en los últimos 30 días. */
  completed: number;
  /** Promedio de todas sus reseñas. */
  rating?: number;
  reviews: number;
  lowReviews: number;
  cancellations: number;
  timeouts: number;
  /** De las ofertas que respondió o dejó vencer en 30 días, cuántas aceptó (0 a 100). */
  acceptRate?: number;
  issues: number;
  redos: number;
  alerts: QualityAlert[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function providerQuality(providers: Provider[], bookings: Booking[], reviews: Review[], now: Date): ProviderQuality[] {
  const since = now.getTime() - QUALITY_WINDOW_DAYS * 86_400_000;
  const recent = (iso?: string) => !!iso && Date.parse(iso) >= since;
  const t = QUALITY_THRESHOLDS;
  return providers
    .map((provider) => {
      const mine = reviews.filter((r) => r.providerId === provider.id);
      const events = bookings.flatMap((b) => (b.offerLog ?? []).filter((e) => e.providerId === provider.id && recent(e.at)));
      const count = (k: string) => events.filter((e) => e.kind === k).length;
      const answered = count('accepted') + count('declined') + count('timeout');
      const jobs = bookings.filter((b) => b.providerId === provider.id && b.status === 'completed');
      const reported = jobs.filter((b) => b.issueReport && recent(b.issueReport.createdAt));
      const q: Omit<ProviderQuality, 'alerts'> = {
        provider,
        completed: jobs.filter((b) => recent(b.completedAt) && !b.redoOf).length,
        rating: average(mine.map((r) => r.rating)),
        reviews: mine.length,
        lowReviews: mine.filter((r) => r.rating <= 2 && recent(r.createdAt)).length,
        cancellations: count('cancelled'),
        timeouts: count('timeout'),
        acceptRate: answered ? Math.round((count('accepted') / answered) * 100) : undefined,
        issues: reported.length,
        redos: reported.filter((b) => b.issueReport?.redo).length,
      };
      const alerts: QualityAlert[] = [];
      if (q.rating !== undefined && q.reviews >= t.minReviews && q.rating < t.minRating) alerts.push({ kind: 'rating', text: `Calificación de ${q.rating.toFixed(1).replace('.', ',')} en ${q.reviews} reseñas` });
      else if (q.lowReviews >= t.lowReviews) alerts.push({ kind: 'rating', text: `${plural(q.lowReviews, 'reseña', 'reseñas')} de 1 o 2 estrellas en 30 días` });
      if (q.cancellations >= t.cancellations) alerts.push({ kind: 'cancellations', text: `${plural(q.cancellations, 'cancelación', 'cancelaciones')} después de aceptar` });
      if (q.timeouts >= t.timeouts) alerts.push({ kind: 'timeouts', text: `${plural(q.timeouts, 'oferta', 'ofertas')} sin responder` });
      if (q.issues >= t.issues) alerts.push({ kind: 'issues', text: `${plural(q.issues, 'problema reportado', 'problemas reportados')}` });
      if (q.redos >= t.redos) alerts.push({ kind: 'redos', text: `${plural(q.redos, 'visita', 'visitas')} de garantía` });
      return { ...q, alerts };
    })
    .sort((a, b) => b.alerts.length - a.alerts.length || (a.rating ?? 5) - (b.rating ?? 5) || a.provider.firstName.localeCompare(b.provider.firstName));
}
