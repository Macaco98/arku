import type { AppNotification, NotificationKind } from './booking';

/**
 * Tono de un aviso (Bernardo, 2026-12-02): éxito, advertencia y error, más info para lo que solo
 * informa. Advertencia = el otro lado necesita una respuesta (extra, horario, precio). Error = no
 * pudimos cumplir lo que se pidió (canceló, no respondió, venció).
 */
export type NotificationTone = 'success' | 'warning' | 'error' | 'info';

/** A dónde lleva el aviso al tocarlo. Cada app lo traduce a su pantalla. */
export type NotificationTarget =
  | 'booking' // detalle de la reserva (cliente) o del trabajo (Arku Pro)
  | 'rate' // calificar y dejar propina
  | 'choose_provider' // elegir otro profesional, mismo horario y precio
  | 'offer' // oferta nueva en Arku Pro
  | 'earnings' // ganancias del profesional
  | 'referrals' // «Invita a un vecino» del cliente
  | 'invoice'; // factura de la visita (el id del aviso es el de la reserva)

export interface NotificationAction {
  tone: NotificationTone;
  target: NotificationTarget;
  /** Texto corto del enlace al pie del aviso. */
  label: string;
}

const TONE: Record<NotificationKind, NotificationTone> = {
  offer_new: 'info',
  offer_accepted: 'success',
  offer_declined: 'error',
  offer_timeout: 'error',
  no_providers: 'error',
  cancelled_by_customer: 'error',
  cancelled_by_provider: 'error',
  en_route: 'info',
  arrived: 'info',
  extra_proposed: 'warning',
  extra_decided: 'success',
  finished: 'success',
  rated: 'success',
  reschedule_proposed: 'warning',
  reschedule_accepted: 'success',
  reschedule_declined: 'error',
  reschedule_expired: 'error',
  price_proposed: 'warning',
  price_decided: 'success',
  cancelled_by_arku: 'error',
  assigned_by_arku: 'info',
  issue_resolved: 'success',
  redo_assigned: 'info',
  maintenance_reminder: 'info',
  payout_sent: 'success',
  payout_account_changed: 'info',
  referral_reward: 'success',
  invoice_issued: 'info',
};

/** Tono del aviso. Los que dependen de la respuesta (extra, precio) lo guardan al crearse. */
export function notificationTone(n: Pick<AppNotification, 'kind' | 'tone'>): NotificationTone {
  return n.tone ?? TONE[n.kind];
}

const CUSTOMER: Partial<Record<NotificationKind, Omit<NotificationAction, 'tone'>>> = {
  finished: { target: 'rate', label: 'Calificar y dejar propina' },
  offer_declined: { target: 'choose_provider', label: 'Elegir otro profesional' },
  offer_timeout: { target: 'choose_provider', label: 'Elegir otro profesional' },
  cancelled_by_provider: { target: 'choose_provider', label: 'Elegir otro profesional' },
  reschedule_expired: { target: 'choose_provider', label: 'Elegir otro profesional' },
  no_providers: { target: 'booking', label: 'Elegir otro día' },
  extra_proposed: { target: 'booking', label: 'Revisar el extra' },
  reschedule_proposed: { target: 'booking', label: 'Revisar el horario' },
  price_proposed: { target: 'booking', label: 'Revisar el precio' },
  en_route: { target: 'booking', label: 'Ver seguimiento' },
  arrived: { target: 'booking', label: 'Ver código de llegada' },
  maintenance_reminder: { target: 'booking', label: 'Repetir la visita' },
  referral_reward: { target: 'referrals', label: 'Ver mis descuentos' },
  invoice_issued: { target: 'invoice', label: 'Ver factura' },
};

const PROVIDER: Partial<Record<NotificationKind, Omit<NotificationAction, 'tone'>>> = {
  offer_new: { target: 'offer', label: 'Ver oferta' },
  reschedule_proposed: { target: 'booking', label: 'Responder al cliente' },
  payout_sent: { target: 'earnings', label: 'Ver ganancias' },
  payout_account_changed: { target: 'earnings', label: 'Ver ganancias' },
};

/** Qué hace un aviso al tocarlo: su tono, a qué pantalla lleva y con qué texto. Sin reserva, solo los avisos de pagos al profesional y los descuentos por invitación llevan a algún lado. */
export function notificationAction(n: Pick<AppNotification, 'kind' | 'tone' | 'recipientKind' | 'bookingId'>): NotificationAction | undefined {
  const tone = notificationTone(n);
  const byKind = (n.recipientKind === 'customer' ? CUSTOMER : PROVIDER)[n.kind];
  if (byKind?.target === 'earnings' || byKind?.target === 'referrals') return { tone, ...byKind };
  if (!n.bookingId) return undefined;
  return { tone, ...(byKind ?? { target: 'booking', label: n.recipientKind === 'customer' ? 'Ver reserva' : 'Ver trabajo' }) };
}
