import { describe, expect, it } from 'vitest';
import {
  BookingService,
  chargesForBooking,
  createDevBookingRepositories,
  createDevRepositories,
  DAMAGE_COVERAGE_PERCENT,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  isReferralCodeFormat,
  makeReferralCode,
  MemoryStorage,
  normalizeReferralCode,
  notificationAction,
  providerPayBreakdown,
  seedDemoProviders,
  serviceChargeCents,
  totalPaidCents,
} from '../src';

// Tanda 2 de la app de clientes (Bernardo, 2026-12-08): «Invita a un vecino» y protección por daños.
const START = '2026-11-30T14:00:00.000Z'; // lunes, 9:00 en Ecuador
const TOMORROW = '2026-12-01';
const CUMBAYA = { lat: -0.2, lng: -78.43 };
const PHOTOS = { before: [], after: ['evidencia/despues-1.jpg'] };

async function setup() {
  let counter = 0;
  const storage = new MemoryStorage();
  let digits = 4821;
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(START) };
  const gardens = new GardenService({ repos: createDevRepositories(storage), coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, ...deps, newReferralDigits: () => String(digits++) });

  async function customer(phone: string, firstName: string, idNumber: string) {
    const c = await gardens.registerCustomer(phone, { firstName, lastName: 'Pérez', idNumber });
    const address = await gardens.addAddress(c.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: CUMBAYA });
    return { c, address };
  }
  async function quote(customerId: string, addressId: string, name: string) {
    const garden = await gardens.createGarden(customerId, { name, addressId, sizeBand: 'M' });
    const q = await gardens.requestQuote(customerId, garden.id);
    await gardens.respondToQuote(customerId, q.id, 'accepted');
    return q;
  }
  async function visit(customerId: string, addressId: string, name: string, providerId = 'demo-pro-carlos', window: 'manana' | 'tarde' = 'manana') {
    const q = await quote(customerId, addressId, name);
    const b = await bookings.createBooking(customerId, { quoteId: q.id, date: TOMORROW, window, mode: 'chosen', providerId });
    await bookings.respondToOffer(b.id, 'accept');
    await bookings.startRoute(providerId, b.id);
    await bookings.arrive(providerId, b.id);
    const working = await bookings.startWork(providerId, b.id, (await bookings.getAnyBooking(b.id)).arrivalCode!);
    return bookings.finish(providerId, working.id, PHOTOS);
  }
  return { bookings, repos, customer, quote, visit };
}

describe('código de invitación', () => {
  it('usa letras del nombre sin tildes y 4 números', () => {
    expect(makeReferralCode('Ángela', '7')).toBe('ANGE0007');
    expect(makeReferralCode('Ana', '4821')).toBe('ANA4821');
    expect(normalizeReferralCode(' ana-4821 ')).toBe('ANA4821');
    expect(isReferralCodeFormat('ana 4821')).toBe(true);
    expect(isReferralCodeFormat('4821')).toBe(false);
  });
});

describe('invita a un vecino', () => {
  it('el invitado tiene $10 menos en sus 2 primeras visitas y Arku paga el descuento', async () => {
    const { bookings, repos, customer, visit } = await setup();
    const ana = await customer('0991234567', 'Ana', '1712345675');
    const luis = await customer('0997654321', 'Luis', '1710034065');
    const { account } = await bookings.referrals(ana.c.id);
    expect(account.code).toBe('ANA4821');
    expect(await bookings.referralInvite('ana4821')).toEqual({ code: 'ANA4821', name: 'Ana' });

    await expect(bookings.redeemReferral(ana.c.id, 'ANA4821')).rejects.toThrow('propio código');
    await expect(bookings.redeemReferral(luis.c.id, 'XYZ0000')).rejects.toThrow('No encontramos');
    const welcomed = await bookings.redeemReferral(luis.c.id, 'ana-4821');
    expect(welcomed.credits.map((c) => [c.cents, c.reason, c.fromName])).toEqual([
      [1000, 'welcome', 'Ana P.'],
      [1000, 'welcome', 'Ana P.'],
    ]);
    await expect(bookings.redeemReferral(luis.c.id, 'ANA4821')).rejects.toThrow('Ya usaste');

    const first = await visit(luis.c.id, luis.address.id, 'Jardín de Luis');
    expect(first.referralDiscount?.cents).toBe(1000);
    expect(serviceChargeCents(first)).toBe(first.priceCents - 1000);
    expect(totalPaidCents(first)).toBe(first.priceCents - 1000);
    const [charge] = chargesForBooking(first);
    expect(charge!.clientCents).toBe(first.priceCents - 1000);
    expect(charge!.providerCents).toBe(providerPayBreakdown(first).workCents);

    // Ana recibe sus 2 descuentos y un aviso que lleva a «Invita a un vecino».
    const ana2 = await bookings.referrals(ana.c.id);
    expect(ana2.account.credits.filter((c) => c.reason === 'inviter')).toHaveLength(2);
    expect(ana2.friends).toEqual([{ name: 'Luis P.', status: 'rewarded', joinedAt: START }]);
    const notice = (await bookings.listNotifications({ kind: 'customer', id: ana.c.id })).find((n) => n.kind === 'referral_reward')!;
    expect(notice.title).toBe('Luis terminó su primera visita');
    expect(notificationAction(notice)).toMatchObject({ tone: 'success', target: 'referrals' });

    // La segunda visita de Luis no vuelve a premiar a Ana.
    const second = await visit(luis.c.id, luis.address.id, 'Patio de Luis', 'demo-pro-carlos', 'tarde');
    expect(second.referralDiscount?.cents).toBe(1000);
    expect((await repos.referrals.get(ana.c.id))!.credits).toHaveLength(2);
    expect(await bookings.nextReferralCredit(luis.c.id)).toBeUndefined();
  });

  it('cancelar devuelve el descuento y no se puede usar un código después de reservar', async () => {
    const { bookings, customer, quote } = await setup();
    const ana = await customer('0991234567', 'Ana', '1712345675');
    const luis = await customer('0997654321', 'Luis', '1710034065');
    const { account } = await bookings.referrals(ana.c.id);
    await bookings.redeemReferral(luis.c.id, account.code);
    const q = await quote(luis.c.id, luis.address.id, 'Jardín de Luis');
    const b = await bookings.createBooking(luis.c.id, { quoteId: q.id, date: TOMORROW, window: 'manana', mode: 'arku' });
    expect((await bookings.referrals(luis.c.id)).account.credits.filter((c) => c.bookingId)).toHaveLength(1);
    await bookings.cancel(luis.c.id, b.id);
    expect((await bookings.referrals(luis.c.id)).account.credits.filter((c) => c.bookingId)).toHaveLength(0);

    const pedro = await customer('0995555555', 'Pedro', '0102030400');
    const q2 = await quote(pedro.c.id, pedro.address.id, 'Jardín de Pedro');
    await bookings.createBooking(pedro.c.id, { quoteId: q2.id, date: TOMORROW, window: 'tarde', mode: 'arku' });
    await expect(bookings.redeemReferral(pedro.c.id, account.code)).rejects.toThrow('antes de tu primera reserva');
  });
});

describe('protección por daños', () => {
  it('Arku cubre el 100 %', () => {
    expect(DAMAGE_COVERAGE_PERCENT).toBe(100);
  });
});
