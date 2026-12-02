import { describe, expect, it } from 'vitest';
import { notificationAction, notificationTone, type AppNotification } from '../src';

const note = (over: Partial<AppNotification>): AppNotification => ({
  id: 'n1',
  recipientKind: 'customer',
  recipientId: 'c1',
  kind: 'offer_accepted',
  title: 't',
  body: 'b',
  bookingId: 'b1',
  createdAt: '2026-12-02T10:00:00.000Z',
  ...over,
});

describe('tono y destino de los avisos', () => {
  it('trabajo terminado: éxito y lleva a calificar y dejar propina', () => {
    expect(notificationAction(note({ kind: 'finished' }))).toEqual({ tone: 'success', target: 'rate', label: 'Calificar y dejar propina' });
  });

  it('el profesional pide un extra, otro horario o precio: advertencia, se revisa en la reserva', () => {
    for (const kind of ['extra_proposed', 'reschedule_proposed', 'price_proposed'] as const) {
      expect(notificationAction(note({ kind }))).toMatchObject({ tone: 'warning', target: 'booking' });
    }
  });

  it('canceló, no respondió o venció el cambio: error y elegir a otro profesional', () => {
    for (const kind of ['cancelled_by_provider', 'offer_declined', 'offer_timeout', 'reschedule_expired'] as const) {
      expect(notificationAction(note({ kind }))).toMatchObject({ tone: 'error', target: 'choose_provider', label: 'Elegir otro profesional' });
    }
    expect(notificationTone(note({ kind: 'no_providers' }))).toBe('error');
    expect(notificationTone(note({ kind: 'cancelled_by_arku' }))).toBe('error');
  });

  it('en camino o llegó: info', () => {
    expect(notificationTone(note({ kind: 'en_route' }))).toBe('info');
    expect(notificationTone(note({ kind: 'arrived' }))).toBe('info');
  });

  it('el tono guardado manda (extra o precio rechazado)', () => {
    expect(notificationTone(note({ kind: 'extra_decided', tone: 'warning' }))).toBe('warning');
    expect(notificationTone(note({ kind: 'extra_decided' }))).toBe('success');
  });

  it('Arku Pro: oferta nueva, ganancias y trabajo', () => {
    expect(notificationAction(note({ recipientKind: 'provider', kind: 'offer_new' }))).toMatchObject({ target: 'offer', label: 'Ver oferta' });
    expect(notificationAction(note({ recipientKind: 'provider', kind: 'payout_sent', bookingId: undefined }))).toMatchObject({ tone: 'success', target: 'earnings' });
    expect(notificationAction(note({ recipientKind: 'provider', kind: 'cancelled_by_customer' }))).toEqual({ tone: 'error', target: 'booking', label: 'Ver trabajo' });
  });

  it('sin reserva no lleva a ningún lado', () => {
    expect(notificationAction(note({ kind: 'offer_accepted', bookingId: undefined }))).toBeUndefined();
  });
});
