import { describe, expect, it } from 'vitest';
import {
  notificationAction,
  payoutAccountMoved,
  accountLabel,
  AdminService,
  BookingService,
  chargesForBooking,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  DEMO_TEAM,
  FixtureCoverageService,
  GardenService,
  jobPayoutStatus,
  MemoryStorage,
  payoutAccountErrors,
  payoutReferenceError,
  PermissionError,
  seedDemoProviders,
  seedDemoTeam,
  type Booking,
} from '../src';

// Pagos a profesionales (Bernardo, 2026-12-01): se le transfiere apenas el procesador acredita el cobro.
const START = '2026-11-30T14:00:00.000Z';
const CUMBAYA = { lat: -0.2, lng: -78.43 };
const PHOTOS = { before: ['evidencia/antes-1.jpg'], after: ['evidencia/despues-1.jpg'] };
const PRO = 'demo-pro-carlos';
const [ADMIN, OPERATOR] = DEMO_TEAM as [(typeof DEMO_TEAM)[number], (typeof DEMO_TEAM)[number]];
const ACCOUNT = { bank: 'Banco Pichincha', type: 'ahorros' as const, number: '2200 123 456', holderName: 'Carlos Mendoza', holderIdType: 'cedula' as const, holderId: '1710014521' };

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  await seedDemoTeam(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const panel = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, ...deps });
  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: CUMBAYA });
  const garden = await gardens.createGarden(customer.id, { name: 'Casa Cumbayá', addressId: address.id, sizeBand: 'M' });

  /** Reserva, acepta y termina un trabajo de Carlos; opcionalmente con un extra de $10. */
  const finishJob = async (extra = false): Promise<Booking> => {
    const quote = await gardens.requestQuote(customer.id, garden.id);
    await gardens.respondToQuote(customer.id, quote.id, 'accepted');
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-01', window: 'manana', mode: 'chosen', providerId: PRO });
    const ok = await bookings.respondToOffer(b.id, 'accept');
    await bookings.startRoute(PRO, b.id);
    await bookings.arrive(PRO, b.id);
    await bookings.startWork(PRO, b.id, ok.arrivalCode!);
    if (extra) {
      const withExtra = await bookings.proposeExtra(PRO, b.id, { description: 'Podar el seto', priceCents: 1000, isDemoPrice: false });
      await bookings.decideExtra(customer.id, b.id, withExtra.extras![0]!.id, 'approve');
    }
    return bookings.finish(PRO, b.id, PHOTOS);
  };
  return { repos, bookings, customer, finishJob, admin: panel.withActor(ADMIN), operator: panel.withActor(OPERATOR), advance: (ms: number) => (clock += ms) };
}

describe('reglas de pagos a profesionales', () => {
  it('cuenta bancaria a nombre del profesional, con cédula válida', () => {
    expect(payoutAccountErrors(ACCOUNT, '4521')).toEqual({});
    expect(payoutAccountErrors({ ...ACCOUNT, holderId: '1710039999' }, '4521').holderId).toContain('a nombre del profesional');
    expect(payoutAccountErrors({ ...ACCOUNT, holderId: '1710014522' }).holderId).toContain('10 dígitos válidos');
    expect(payoutAccountErrors({ ...ACCOUNT, number: '12-ab' }).number).toContain('solo dígitos');
    expect(payoutAccountErrors({ ...ACCOUNT, holderName: 'Carlos' }).holderName).toContain('nombre y apellido');
    expect(payoutAccountErrors({ ...ACCOUNT, bank: '' }).bank).toBeTruthy();
    expect(accountLabel({ ...ACCOUNT, number: '2200123456' })).toBe('Banco Pichincha · Ahorros •••• 3456');
    expect(payoutReferenceError('')).toContain('comprobante');
    expect(payoutReferenceError('TRX 1')).toContain('letras, números o guiones');
    expect(payoutReferenceError('TRX-00123')).toBeUndefined();
  });

  it('el estado del trabajo es el del cobro más atrasado', () => {
    expect(jobPayoutStatus([])).toBeUndefined();
    expect(jobPayoutStatus([{ settledAt: 'x', payoutId: 'p' }, {}])).toBe('charged');
    expect(jobPayoutStatus([{ settledAt: 'x', payoutId: 'p' }, { settledAt: 'x' }])).toBe('settled');
    expect(jobPayoutStatus([{ settledAt: 'x', payoutId: 'p' }])).toBe('paid');
  });
});

describe('pagos en Arku Admin', () => {
  it('terminar cobra el jardín y los extras; la propina se cobra aparte al calificar', async () => {
    const { bookings, repos, customer, finishJob, advance } = await setup();
    const done = await finishJob(true);
    expect(await repos.charges.list()).toEqual([expect.objectContaining({ id: `${done.id}:service`, part: 'service', clientCents: done.finalPriceCents, providerCents: 6000 + 900 })]);
    expect(await bookings.bookingCharges(customer.id, done.id)).toEqual([{ part: 'service', cents: done.finalPriceCents, chargedAt: done.completedAt }]);
    advance(3_600_000);
    await bookings.rate(customer.id, done.id, { rating: 5, tipCents: 300 });
    const tip = await repos.charges.get(`${done.id}:tip`);
    expect(tip).toMatchObject({ clientCents: 300, providerCents: 300 });
    // Un cobro nuevo, una hora después, sin tocar el del trabajo.
    expect(await bookings.bookingCharges(customer.id, done.id)).toEqual([
      { part: 'service', cents: done.finalPriceCents, chargedAt: done.completedAt },
      { part: 'tip', cents: 300, chargedAt: new Date(new Date(done.completedAt!).getTime() + 3_600_000).toISOString() },
    ]);
    expect((await bookings.getJob(PRO, done.id)).payout).toEqual({ status: 'charged' });
  });

  it('la visita de garantía no se le cobra al cliente: Arku le paga al profesional', () => {
    const redo = { id: 'r', status: 'completed', providerId: PRO, completedAt: START, priceCents: 0, providerPriceCents: 6000, extras: [], redoOf: 'b' } as unknown as Booking;
    expect(chargesForBooking(redo)).toEqual([
      { id: 'r:warranty', bookingId: 'r', providerId: PRO, part: 'warranty', clientCents: 0, providerCents: 6000, chargedAt: START, settledAt: START, settledBy: 'Arku' },
    ]);
  });

  it('acreditar, registrar la transferencia con comprobante y avisar al profesional', async () => {
    const { admin, operator, bookings, repos, finishJob } = await setup();
    const one = await finishJob();
    const two = await finishJob(true);
    let board = await operator.payoutsBoard();
    expect(board).toMatchObject({ dueCents: 0, waitingCents: 6000 + 6900, due: [] });
    expect(board.waiting.map((w) => w.charge.bookingId)).toEqual([one.id, two.id]);
    expect((await operator.overview()).payoutsDue).toBe(0);

    await operator.markChargesSettled([`${one.id}:service`]);
    board = await operator.payoutsBoard();
    expect(board.due).toHaveLength(1);
    expect(board.due[0]).toMatchObject({ totalCents: 6000, account: undefined });
    expect(board.waitingCents).toBe(6900);
    expect((await operator.overview()).payoutsDue).toBe(1);

    // Sin cuenta bancaria no se puede pagar; solo un administrador la guarda.
    await expect(operator.registerPayout(PRO, 'TRX-1')).rejects.toThrow('Falta la cuenta bancaria');
    // Bernardo, 2026-12-01: Operación también guarda la cuenta bancaria.
    expect(await operator.savePayoutAccount(PRO, ACCOUNT)).toMatchObject({ bank: ACCOUNT.bank });
    await expect(admin.savePayoutAccount(PRO, { ...ACCOUNT, holderId: '1710039999' })).rejects.toThrow('a nombre del profesional');
    const account = await admin.savePayoutAccount(PRO, ACCOUNT);
    expect(account).toMatchObject({ number: '2200123456', holderName: 'CARLOS MENDOZA', updatedBy: 'Daniela R.' });

    // Bernardo, 2026-12-08: el profesional recibe un aviso cuando le agregan o cambian la cuenta;
    // guardar la misma cuenta otra vez no lo avisa. El registro guarda la anterior y la nueva.
    const accountNotes = async () => (await bookings.listNotifications({ kind: 'provider', id: PRO })).filter((n) => n.kind === 'payout_account_changed');
    expect((await accountNotes()).map((n) => n.title)).toEqual(['Arku agregó tu cuenta para pagos']);
    const moved = await admin.savePayoutAccount(PRO, { ...ACCOUNT, bank: 'Produbanco', type: 'corriente', number: '3300127745' });
    const notes = await accountNotes();
    expect(notes).toHaveLength(2);
    const changedNote = notes.find((n) => n.title === 'Cambió tu cuenta para pagos')!;
    expect(changedNote.body).toBe('Desde ahora te transferimos a Produbanco · Corriente •••• 7745. Si no lo pediste, escríbele a Arku.');
    expect(notificationAction(changedNote)).toMatchObject({ tone: 'info', target: 'earnings' });
    const [changeLog, sameLog] = await admin.listActivity({ area: 'payouts' });
    expect(changeLog).toMatchObject({ summary: 'Cambió la cuenta bancaria de Carlos Mendoza', detail: 'Antes: Banco Pichincha · Ahorros •••• 3456 · Ahora: Produbanco · Corriente •••• 7745' });
    expect(sameLog?.summary).toBe('Corrigió los datos del titular de la cuenta de Carlos Mendoza');
    expect(JSON.stringify(changeLog)).not.toContain('3300127745');
    expect(payoutAccountMoved(account, moved)).toBe(true);
    expect(payoutAccountMoved(account, { ...account, number: '2200-123-456' })).toBe(false);
    await admin.savePayoutAccount(PRO, ACCOUNT);

    // Si se acreditó algo más desde que lo vio, el monto cambió y no se registra.
    await operator.markChargesSettled([`${two.id}:service`]);
    await expect(operator.registerPayout(PRO, 'TRX-1', 6000)).rejects.toThrow('El monto cambió a $129,00');
    await expect(operator.registerPayout(PRO, '')).rejects.toThrow('comprobante');
    const payout = await operator.registerPayout(PRO, 'trx-1', 12900);
    expect(payout).toMatchObject({ totalCents: 12900, reference: 'TRX-1', paidByName: 'Lucía A.', account: { bank: 'Banco Pichincha', last4: '3456' } });
    expect(JSON.stringify(payout)).not.toContain('2200123456');

    board = await operator.payoutsBoard();
    expect(board).toMatchObject({ dueCents: 0, waitingCents: 0, paidThisMonthCents: 12900 });
    expect(board.paid[0]).toMatchObject({ providerName: 'Carlos Mendoza' });
    await expect(operator.registerPayout(PRO, 'TRX-2')).rejects.toThrow('No hay nada acreditado');

    // El profesional lo ve en Ganancias y recibe un aviso.
    expect((await bookings.getJob(PRO, two.id)).payout).toEqual({ status: 'paid', paidAt: payout.paidAt });
    const summary = await bookings.payoutSummary(PRO);
    expect(summary).toMatchObject({ waitingCents: 0, onTheWayCents: 0, accountLabel: 'Banco Pichincha · Ahorros •••• 3456' });
    expect(summary.payouts).toHaveLength(1);
    const note = (await bookings.listNotifications({ kind: 'provider', id: PRO })).find((n) => n.kind === 'payout_sent');
    expect(note).toMatchObject({ title: 'Arku te transfirió $129,00' });
    expect(note!.body).toContain('TRX-1');

    // Un comprobante no se repite.
    const three = await finishJob();
    await operator.markChargesSettled([`${three.id}:service`]);
    await expect(operator.registerPayout(PRO, 'TRX-1')).rejects.toThrow('Ya registraste');
    expect((await repos.charges.list()).filter((c) => c.payoutId)).toHaveLength(2);
  });

  it('crea los cobros de trabajos terminados antes de este cambio', async () => {
    const { operator, repos, finishJob } = await setup();
    const done = await finishJob();
    await repos.charges.remove(`${done.id}:service`);
    expect((await operator.payoutsBoard()).waiting.map((w) => w.charge.id)).toEqual([`${done.id}:service`]);
  });

  it('sin cuenta del equipo no se marca ni se paga', async () => {
    const { repos, bookings, finishJob } = await setup();
    const done = await finishJob();
    const nobody = new AdminService({ gardens: createDevRepositories(new MemoryStorage()), bookingRepos: repos, bookings, newId: () => 'x', now: () => new Date(START) });
    await expect(nobody.markChargesSettled([`${done.id}:service`])).rejects.toBeInstanceOf(PermissionError);
  });
});
