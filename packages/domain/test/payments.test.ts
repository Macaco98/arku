import { describe, expect, it } from 'vitest';
import {
  CardDeclinedError,
  cardBrand,
  cardFieldErrors,
  cardLabel,
  DemoPaymentGateway,
  formatCardNumber,
  formatExpiry,
  isCardExpired,
  luhnValid,
  MemoryStorage,
  PaymentMethodRequiredError,
  PaymentService,
  StorageRepository,
  type PaymentCard,
} from '../src';

const NOW = new Date('2026-11-30T14:00:00.000Z');
const VISA = { number: '4242 4242 4242 4242', expiry: '08/28', cvv: '123', holderName: 'Ana Pérez' };

function setup(open = false) {
  let n = 0;
  const cards = new StorageRepository<PaymentCard>(new MemoryStorage(), 'cards');
  const service = new PaymentService({ cards, gateway: new DemoPaymentGateway(() => `t${++n}`), newId: () => `c${++n}`, now: () => NOW, hasOpenBookings: async () => open });
  return { service, cards };
}

describe('tarjetas', () => {
  it('reconoce la marca, valida con Luhn y da formato', () => {
    expect(cardBrand('4242')).toBe('visa');
    expect(cardBrand('5555 5555')).toBe('mastercard');
    expect(cardBrand('3782')).toBe('amex');
    expect(cardBrand('3056')).toBe('diners');
    expect(luhnValid('4242424242424242')).toBe(true);
    expect(luhnValid('4242424242424241')).toBe(false);
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(formatExpiry('1228')).toBe('12/28');
    expect(isCardExpired({ expMonth: 11, expYear: 2026 }, NOW)).toBe(false);
    expect(isCardExpired({ expMonth: 10, expYear: 2026 }, NOW)).toBe(true);
  });

  it('explica cada error de los datos antes de enviarlos', () => {
    expect(cardFieldErrors(VISA, NOW)).toEqual({});
    const bad = cardFieldErrors({ number: '4242 4242 4242 4241', expiry: '10/26', cvv: '12', holderName: 'A' }, NOW);
    expect(bad.number).toMatch('incompleto o tiene un error');
    expect(bad.expiry).toMatch('ya venció');
    expect(bad.cvv).toMatch('3 dígitos');
    expect(bad.holderName).toMatch('como aparece');
    expect(cardFieldErrors({ ...VISA, number: '6011 1111 1111 1117' }, NOW).number).toMatch('no aceptamos Discover');
    expect(cardFieldErrors({ ...VISA, number: '3782 822463 10005', cvv: '123' }, NOW).cvv).toMatch('4 dígitos');
    expect(cardFieldErrors({ ...VISA, expiry: '13/28' }, NOW).expiry).toMatch('MM/AA');
  });

  it('guarda solo el token y los últimos 4 dígitos; la primera queda como principal', async () => {
    const { service } = setup();
    const card = await service.addCard('cus', VISA);
    expect(card).toMatchObject({ brand: 'visa', funding: 'credito', last4: '4242', expMonth: 8, expYear: 2028, holderName: 'ANA PÉREZ', isDefault: true });
    expect(card.token).toMatch(/^tok_demo_/);
    expect(JSON.stringify(card)).not.toContain('4242424242424242');
    expect(JSON.stringify(card)).not.toContain('"123"');
    expect(cardLabel(card)).toBe('Visa crédito •••• 4242');
    await expect(service.addCard('cus', VISA)).rejects.toThrow('Ya guardaste');
    const debit = await service.addCard('cus', { ...VISA, number: '4000 0566 5566 5556' });
    expect(debit).toMatchObject({ funding: 'debito', isDefault: false });
  });

  it('muestra el rechazo del banco y no guarda nada', async () => {
    const { service } = setup();
    for (const [number, text] of <[string, string][]>[
      ['4000000000000002', 'rechazó la tarjeta'],
      ['4000000000009995', 'fondos insuficientes'],
      ['4000000000000119', 'No pudimos conectar'],
    ]) {
      await expect(service.addCard('cus', { ...VISA, number })).rejects.toThrow(text);
    }
    await expect(service.addCard('cus', { ...VISA, number: '4000000000000002' })).rejects.toBeInstanceOf(CardDeclinedError);
    expect(await service.listCards('cus')).toEqual([]);
  });

  it('cambia la principal y, al quitarla, pasa a otra vigente', async () => {
    const { service } = setup();
    const a = await service.addCard('cus', VISA);
    const b = await service.addCard('cus', { ...VISA, number: '5555 5555 5555 4444' });
    await service.setDefault('cus', b.id);
    expect((await service.defaultCard('cus'))!.id).toBe(b.id);
    await service.removeCard('cus', b.id);
    expect((await service.defaultCard('cus'))!.id).toBe(a.id);
    await expect(service.getCard('otro', a.id)).rejects.toThrow('No encontramos');
  });

  it('no deja sin tarjeta a quien tiene una reserva en curso', async () => {
    const { service } = setup(true);
    const a = await service.addCard('cus', VISA);
    await expect(service.removeCard('cus', a.id)).rejects.toThrow('reserva en curso');
  });

  it('para reservar pide una tarjeta vigente', async () => {
    const { service, cards } = setup();
    await expect(service.cardForBooking('cus')).rejects.toBeInstanceOf(PaymentMethodRequiredError);
    const a = await service.addCard('cus', VISA);
    expect(await service.cardForBooking('cus')).toEqual({ cardId: a.id, brand: 'visa', funding: 'credito', last4: '4242' });
    await cards.save({ ...a, expMonth: 1, expYear: 2026 });
    await expect(service.cardForBooking('cus')).rejects.toThrow('venció');
  });
});
