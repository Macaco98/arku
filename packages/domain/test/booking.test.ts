import { describe, expect, it } from 'vitest';
import {
  ArrivalCodeError,
  bookableDays,
  canCancel,
  needsRating,
  totalPaidCents,
  maskContactInfo,
  routeProgress,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  ecuadorClock,
  providerPayCents,
  clientPriceFromProvider,
  extraPayBreakdown,
  MAX_RESCHEDULE_PROPOSALS,
  rescheduleExpiresAt,
  rescheduleProposalsLeft,
  splitExtraPrice,
  PROVIDER_TARIFFS_CENTS,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  NoProvidersError,
  NotActivatedError,
  ProviderUnavailableError,
  rankForArku,
  ratingSummary,
  reviewerName,
  seedDemoProviders,
  DemoPaymentGateway,
  PaymentMethodRequiredError,
  PaymentService,
  type Booking,
  type Provider,
} from '../src';

// Lunes 30 de noviembre de 2026, 9:00 en Ecuador (14:00 UTC).
const START = '2026-11-30T14:00:00.000Z';
const CUMBAYA = { lat: -0.2, lng: -78.43 };

async function setup(start = START) {
  let counter = 0;
  let clock = new Date(start).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardens = new GardenService({ repos: createDevRepositories(storage), coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });

  const customer = await gardens.registerCustomer('0991234567', { firstName: 'Ana', lastName: 'Pérez', idNumber: '1712345675' });
  const address = await gardens.addAddress(customer.id, { label: 'Casa', line: 'Av. Interoceánica km 12', coordinates: CUMBAYA });
  const garden = await gardens.createGarden(customer.id, { name: 'Casa Cumbayá', addressId: address.id, sizeBand: 'M' });
  const quote = await gardens.requestQuote(customer.id, garden.id);
  await gardens.respondToQuote(customer.id, quote.id, 'accepted');
  return { gardens, bookings, repos, customer, address, garden, quote, advance: (ms: number) => (clock += ms) };
}

const TOMORROW = '2026-12-01'; // martes
const PHOTOS = { before: ['evidencia/antes-1.jpg'], after: ['evidencia/despues-1.jpg'] };

describe('reglas de reserva', () => {
  it('usa la hora de Ecuador y no ofrece franjas de hoy que ya no alcanzan', () => {
    expect(ecuadorClock(new Date(START))).toMatchObject({ date: '2026-11-30', hour: 9, weekday: 1 });
    const at9 = bookableDays(new Date(START));
    expect(at9).toHaveLength(7);
    expect(at9[0]).toEqual({ date: '2026-11-30', windows: ['manana', 'tarde'] });
    // 11:00 en Ecuador: la mañana (hasta 12:00) ya no alcanza.
    expect(bookableDays(new Date('2026-11-30T16:00:00.000Z'))[0]!.windows).toEqual(['tarde']);
    // 23:30 del domingo en Ecuador es lunes en UTC: hoy sigue siendo domingo y no tiene franjas.
    expect(bookableDays(new Date('2026-11-30T04:30:00.000Z'))[0]).toEqual({ date: '2026-11-29', windows: [] });
  });

  it('muestra estrellas solo desde 3 reseñas y nombres con inicial', () => {
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }])).toEqual({ count: 2, average: 4.5, showStars: false });
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({ count: 3, average: 4.3, showStars: true });
    expect(ratingSummary([])).toEqual({ count: 0, average: 0, showStars: false });
    expect(reviewerName('María', 'González')).toBe('María G.');
  });

  it('Arku prioriza a quien ya vino a la casa, luego la calificación', () => {
    const p = (id: string, jobs = 1) => ({ id, jobsCompleted: jobs }) as Provider;
    const ranked = rankForArku([
      { provider: p('a'), rating: { count: 5, average: 4.9, showStars: true }, servedHere: false },
      { provider: p('b'), rating: { count: 3, average: 4.2, showStars: true }, servedHere: true },
      { provider: p('c'), rating: { count: 1, average: 5, showStars: false }, servedHere: false },
    ]);
    expect(ranked.map((c) => c.provider.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('elegir profesional y reservar', () => {
  it('lista solo a quienes cubren la zona y trabajan ese día y franja', async () => {
    const { bookings, customer, quote } = await setup();
    const tarde = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'tarde');
    // Luis solo trabaja en la mañana.
    expect(tarde.map((c) => c.provider.id)).not.toContain('demo-pro-luis');
    const domingo = await bookings.listCandidates(customer.id, quote.id, '2026-12-06', 'manana');
    expect(domingo).toHaveLength(0);
    const days = await bookings.availability(customer.id, quote.id);
    expect(days.find((d) => d.date === '2026-12-06')!.windows.every((w) => !w.available)).toBe(true);
  });

  it('reserva con el profesional elegido al precio estándar de la cotización', async () => {
    const { bookings, customer, quote } = await setup();
    const booking = await bookings.createBooking(customer.id, {
      quoteId: quote.id,
      date: TOMORROW,
      window: 'manana',
      mode: 'chosen',
      providerId: 'demo-pro-rosa',
    });
    expect(booking).toMatchObject({ status: 'awaiting_acceptance', providerId: 'demo-pro-rosa', priceCents: 6500, offerExpiresAt: '2026-11-30T15:00:00.000Z' });

    // Rosa ya no aparece libre en ese horario para otra reserva.
    const others = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(others.map((c) => c.provider.id)).not.toContain('demo-pro-rosa');

    const confirmed = await bookings.respondToOffer(booking.id, 'accept');
    expect(confirmed.status).toBe('confirmed');
    await expect(
      bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'arku' }),
    ).rejects.toThrow('ya tiene una reserva');
  });

  it('no reserva sin precio aceptado ni con un profesional ocupado', async () => {
    const { gardens, bookings, customer, garden, quote } = await setup();
    const fresh = await gardens.requestQuote(customer.id, garden.id);
    await expect(bookings.createBooking(customer.id, { quoteId: fresh.id, date: TOMORROW, window: 'manana', mode: 'arku' })).rejects.toThrow(
      'Acepta el precio',
    );
    await expect(
      bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-06', window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);
    await expect(bookings.createBooking(customer.id, { quoteId: quote.id, date: '2026-12-06', window: 'manana', mode: 'arku' })).rejects.toBeInstanceOf(
      NoProvidersError,
    );
  });

  it('si el elegido rechaza, el cliente decide; si Arku elige, ofrece al siguiente', async () => {
    const { bookings, customer, quote } = await setup();
    const chosen = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'chosen', providerId: 'demo-pro-jorge' });
    const declined = await bookings.respondToOffer(chosen.id, 'decline');
    expect(declined).toMatchObject({ status: 'reassignment_pending', lastIssue: 'declined', declinedProviderIds: ['demo-pro-jorge'] });
    expect(declined.providerId).toBeUndefined();

    const viaArku = await bookings.reassign(customer.id, chosen.id, { mode: 'arku' });
    expect(viaArku.status).toBe('awaiting_acceptance');
    expect(viaArku.providerId).not.toBe('demo-pro-jorge');
    expect(viaArku.priceCents).toBe(6500);

    const again = await bookings.respondToOffer(viaArku.id, 'decline');
    expect(again.status).toBe('awaiting_acceptance');
    expect(again.declinedProviderIds).toHaveLength(2);
    expect(again.providerId).toBeDefined();
  });

  it('la oferta vence a la hora sin respuesta', async () => {
    const { bookings, customer, quote, advance } = await setup();
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-luis' });
    advance(59 * 60_000);
    expect((await bookings.getBooking(customer.id, booking.id)).status).toBe('awaiting_acceptance');
    advance(60_000);
    expect(await bookings.getBooking(customer.id, booking.id)).toMatchObject({ status: 'reassignment_pending', lastIssue: 'timeout' });
    await expect(bookings.respondToOffer(booking.id, 'accept')).rejects.toThrow('ya no espera');
  });

  it('cuando Arku se queda sin candidatos, pasa la decisión al cliente', async () => {
    const { bookings, customer, quote, repos } = await setup();
    // Solo Luis trabaja el sábado en la mañana en Cumbayá si los demás están ocupados.
    for (const id of ['demo-pro-carlos', 'demo-pro-rosa', 'demo-pro-diego']) {
      await repos.bookings.save({ id: `busy-${id}`, customerId: 'otro', providerId: id, date: TOMORROW, window: 'manana', status: 'confirmed' } as Booking);
    }
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'arku' });
    expect(booking.providerId).toBe('demo-pro-luis');
    const result = await bookings.respondToOffer(booking.id, 'decline');
    expect(result).toMatchObject({ status: 'reassignment_pending', lastIssue: 'no_providers' });
  });

  it('cancelar es gratis y libera al profesional', async () => {
    const { bookings, customer, quote } = await setup();
    const booking = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    const cancelled = await bookings.cancel(customer.id, booking.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', cancellationFeeCents: 0 });
    const free = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(free.map((c) => c.provider.id)).toContain('demo-pro-carlos');
    await expect(bookings.cancel(customer.id, booking.id)).rejects.toThrow('ya no se puede cancelar');
  });
});

describe('volver a pedir', () => {
  it('marca a quien ya vino a la casa, lo pone primero y lo muestra en Tus profesionales', async () => {
    const { bookings, customer, quote, garden, address, repos } = await setup();
    await repos.bookings.save({
      id: 'visita-1',
      customerId: customer.id,
      quoteId: 'q-vieja',
      gardenId: garden.id,
      addressId: address.id,
      coverageZoneId: address.coverageZoneId,
      snapshot: quote.snapshot,
      priceCents: 3500,
      isDemoPrice: true,
      date: '2026-11-10',
      window: 'manana',
      mode: 'chosen',
      providerId: 'demo-pro-jorge',
      declinedProviderIds: [],
      status: 'completed',
      createdAt: '2026-11-09T12:00:00.000Z',
    });
    const list = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'tarde');
    expect(list[0]).toMatchObject({ provider: { id: 'demo-pro-jorge' }, servedHere: true, lastVisitDate: '2026-11-10' });

    const mine = await bookings.myProviders(customer.id);
    expect(mine.map((c) => c.provider.id)).toEqual(['demo-pro-jorge']);

    // Jorge solo trabaja en la tarde: la disponibilidad de «Volver a pedir» lo respeta.
    const days = await bookings.availability(customer.id, quote.id, 'demo-pro-jorge');
    const tomorrow = days.find((d) => d.date === TOMORROW)!;
    expect(tomorrow.windows).toEqual([
      { window: 'manana', available: false },
      { window: 'tarde', available: true },
    ]);

    const arku = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'arku' });
    expect(arku.providerId).toBe('demo-pro-jorge');
  });

  it('el perfil trae las reseñas más recientes primero', async () => {
    const { bookings, customer } = await setup();
    const profile = await bookings.getProvider(customer.id, 'demo-pro-carlos');
    expect(profile.rating).toEqual({ count: 5, average: 4.8, showStars: true });
    expect(profile.reviews[0]!.authorName).toBe('María G.');
    const nuevo = await bookings.getProvider(customer.id, 'demo-pro-diego');
    expect(nuevo.rating.showStars).toBe(false);
  });
});

describe('seguimiento de la visita', () => {
  async function confirmed() {
    const ctx = await setup();
    const booking = await ctx.bookings.createBooking(ctx.customer.id, { quoteId: ctx.quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    return { ...ctx, booking: await ctx.bookings.respondToOffer(booking.id, 'accept') };
  }

  it('al aceptar se crea un código de llegada de 4 dígitos', async () => {
    const { booking } = await confirmed();
    expect(booking.stage).toBe('scheduled');
    expect(booking.arrivalCode).toMatch(/^\d{4}$/);
    expect(booking.extras).toEqual([]);
  });

  it('avanza en orden: sale, llega y empieza solo con el código correcto', async () => {
    const { bookings, booking, advance } = await confirmed();
    await expect(bookings.arrive(booking.providerId!, booking.id)).rejects.toThrow('todavía no ha salido');
    const onRoute = await bookings.startRoute(booking.providerId!, booking.id, 20);
    expect(onRoute.stage).toBe('en_route');
    advance(10 * 60_000);
    expect(routeProgress(onRoute, new Date(new Date(onRoute.enRouteAt!).getTime() + 10 * 60_000))).toBeCloseTo(0.5);
    const there = await bookings.arrive(booking.providerId!, booking.id);
    expect(routeProgress(there, new Date())).toBe(1);
    const wrong = booking.arrivalCode === '0000' ? '1111' : '0000';
    await expect(bookings.startWork(booking.providerId!, booking.id, wrong)).rejects.toBeInstanceOf(ArrivalCodeError);
    const working = await bookings.startWork(booking.providerId!, booking.id, booking.arrivalCode!);
    expect(working.stage).toBe('in_progress');
  });

  it('cancelar es gratis hasta que el profesional llega', async () => {
    const { bookings, booking, customer } = await confirmed();
    expect(canCancel(await bookings.startRoute(booking.providerId!, booking.id))).toBe(true);
    const there = await bookings.arrive(booking.providerId!, booking.id);
    expect(canCancel(there)).toBe(false);
    await expect(bookings.cancel(customer.id, booking.id)).rejects.toThrow('ya llegó');
  });

  it('los extras solo suman al precio si el cliente los aprueba', async () => {
    const { bookings, booking, customer } = await confirmed();
    await bookings.startRoute(booking.providerId!, booking.id);
    await bookings.arrive(booking.providerId!, booking.id);
    await expect(bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Podar el seto', priceCents: 1000, isDemoPrice: true })).rejects.toThrow('durante el trabajo');
    await bookings.startWork(booking.providerId!, booking.id, booking.arrivalCode!);
    const a = await bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Podar el seto del frente', priceCents: 1000, isDemoPrice: true });
    await expect(bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Otro', priceCents: 500, isDemoPrice: true })).rejects.toThrow('esperando');
    await expect(bookings.finish(booking.providerId!, booking.id, PHOTOS)).rejects.toThrow('responda el extra');
    await bookings.decideExtra(customer.id, booking.id, a.extras![0]!.id, 'approve');
    const b = await bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Limpiar la canaleta', priceCents: 800, isDemoPrice: true });
    await bookings.decideExtra(customer.id, booking.id, b.extras![1]!.id, 'reject');
    await expect(bookings.decideExtra(customer.id, booking.id, b.extras![1]!.id, 'approve')).rejects.toThrow('Ya respondiste');
    await expect(bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Gratis', priceCents: 0, isDemoPrice: true })).rejects.toThrow('al menos $1');
    await expect(bookings.proposeExtra(booking.providerId!, booking.id, { description: 'Error de tipeo', priceCents: 150_000, isDemoPrice: true })).rejects.toThrow('$1.000');
    const done = await bookings.finish(booking.providerId!, booking.id, PHOTOS);
    expect(done.status).toBe('completed');
    expect(done.finalPriceCents).toBe(booking.priceCents + 1000);
  });

  it('solo el profesional asignado marca el día del servicio y escribe en el chat', async () => {
    const { bookings, booking } = await confirmed();
    await expect(bookings.startRoute('demo-pro-diego', booking.id)).rejects.toThrow('Trabajo');
    await expect(bookings.sendProviderMessage('demo-pro-diego', booking.id, 'Hola')).rejects.toThrow('Trabajo');
    await expect(bookings.listProviderMessages('demo-pro-diego', booking.id)).rejects.toThrow('Trabajo');
    await bookings.sendProviderMessage(booking.providerId!, booking.id, 'Hola, mañana voy');
    expect(await bookings.listProviderMessages(booking.providerId!, booking.id)).toHaveLength(1);
  });

  it('jardín XL: el profesional propone el precio y el cliente lo acepta antes de empezar', async () => {
    const { bookings, booking, customer, repos } = await confirmed();
    const pro = booking.providerId!;
    await expect(bookings.proposePrice(pro, booking.id, 12000)).rejects.toThrow('Solo los jardines XL');
    await repos.bookings.save({ ...booking, snapshot: { ...booking.snapshot, sizeBand: 'XL' } });
    await bookings.startRoute(pro, booking.id);
    const there = await bookings.arrive(pro, booking.id);
    expect(canCancel(there)).toBe(true); // sin precio acordado, el cliente aún puede cancelar gratis
    await expect(bookings.startWork(pro, booking.id, booking.arrivalCode!)).rejects.toThrow('acuerden el precio');
    await expect(bookings.proposePrice(pro, booking.id, 0)).rejects.toThrow('precio');
    await expect(bookings.proposePrice(pro, booking.id, 200_000)).rejects.toThrow('no puede pasar');
    await bookings.proposePrice(pro, booking.id, 15000);
    const rejected = await bookings.decidePrice(customer.id, booking.id, 'reject');
    expect(rejected.priceCents).toBe(booking.priceCents);
    await expect(bookings.decidePrice(customer.id, booking.id, 'accept')).rejects.toThrow('No hay un precio');
    await bookings.proposePrice(pro, booking.id, 13000);
    const agreed = await bookings.decidePrice(customer.id, booking.id, 'accept');
    expect(agreed.priceCents).toBe(14500); // $130 del profesional + 10 % = $143 → $145
    expect(agreed.providerPriceCents).toBe(13000);
    expect(agreed.priceAgreement).toMatchObject({ status: 'accepted', referenceCents: booking.priceCents });
    expect(canCancel(agreed)).toBe(false);
    await expect(bookings.proposePrice(pro, booking.id, 14000)).rejects.toThrow('ya está acordado');
    await bookings.startWork(pro, booking.id, booking.arrivalCode!);
    const done = await bookings.finish(pro, booking.id, PHOTOS);
    expect(done.finalPriceCents).toBe(14500);
    expect(providerPayCents(done)).toBe(13000);
  });

  it('ganancias del mes: su parte del precio y de los extras, más la propina completa', async () => {
    const { bookings, booking, customer, advance } = await confirmed();
    const pro = booking.providerId!;
    const empty = await bookings.earnings(pro);
    expect(empty).toMatchObject({ month: '2026-11', months: ['2026-11'], totalCents: 0, jobs: [] });
    advance(24 * 3_600_000); // mañana, 1 de diciembre
    await bookings.startRoute(pro, booking.id);
    await bookings.arrive(pro, booking.id);
    await bookings.startWork(pro, booking.id, booking.arrivalCode!);
    const withExtra = await bookings.proposeExtra(pro, booking.id, { description: 'Podar el seto', priceCents: 1000, isDemoPrice: false });
    await bookings.decideExtra(customer.id, booking.id, withExtra.extras![0]!.id, 'approve');
    await bookings.finish(pro, booking.id, PHOTOS);
    await bookings.rate(customer.id, booking.id, { rating: 5, comment: 'Excelente', tipCents: 300 });
    const dec = await bookings.earnings(pro);
    expect(dec).toMatchObject({ month: '2026-12', months: ['2026-12'], workCents: 6000, extrasCents: 900, tipsCents: 300, totalCents: 7200 });
    expect(dec.jobs).toHaveLength(1);
    expect(dec.jobs[0]!.review?.rating).toBe(5);
    expect((await bookings.earnings(pro, '2026-11')).totalCents).toBe(0);
    await expect(bookings.earnings(pro, 'noviembre')).rejects.toThrow('Mes inválido');
  });

  it('el chat oculta teléfonos y correos y se cierra al terminar', async () => {
    expect(maskContactInfo('Mi número es 099 123 4567, escríbeme')).toEqual({ text: 'Mi número es [número oculto], escríbeme', masked: true });
    expect(maskContactInfo('ana@correo.com').text).toBe('[correo oculto]');
    expect(maskContactInfo('Tu código es 4821').masked).toBe(false);

    const { bookings, booking, customer } = await confirmed();
    await bookings.sendMessage(customer.id, booking.id, 'Hola, llámame al +593 99 123 4567');
    await bookings.sendProviderMessage(booking.providerId!, booking.id, 'Voy en camino');
    const msgs = await bookings.listMessages(customer.id, booking.id);
    expect(msgs.map((m) => [m.from, m.text])).toEqual([
      ['customer', 'Hola, llámame al [número oculto]'],
      ['provider', 'Voy en camino'],
    ]);
    await expect(bookings.sendMessage(customer.id, booking.id, '   ')).rejects.toThrow('Escribe');
    await bookings.startRoute(booking.providerId!, booking.id);
    await bookings.arrive(booking.providerId!, booking.id);
    await bookings.startWork(booking.providerId!, booking.id, booking.arrivalCode!);
    await bookings.finish(booking.providerId!, booking.id, PHOTOS);
    await expect(bookings.sendMessage(customer.id, booking.id, 'Gracias')).rejects.toThrow('se cierra');
  });
});

describe('fin del servicio, calificación y propina', () => {
  async function working() {
    const ctx = await setup();
    const b = await ctx.bookings.createBooking(ctx.customer.id, { quoteId: ctx.quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-diego' });
    const ok = await ctx.bookings.respondToOffer(b.id, 'accept');
    await ctx.bookings.startRoute(b.providerId!, b.id);
    await ctx.bookings.arrive(b.providerId!, b.id);
    await ctx.bookings.startWork(b.providerId!, b.id, ok.arrivalCode!);
    return { ...ctx, booking: ok };
  }

  it('terminar exige al menos una foto de después, guardada como clave privada', async () => {
    const { bookings, booking } = await working();
    await expect(bookings.finish(booking.providerId!, booking.id, { before: [], after: [] })).rejects.toThrow('al menos una foto');
    await expect(bookings.finish(booking.providerId!, booking.id, { before: [], after: ['https://x.com/a.jpg'] })).rejects.toThrow('privados');
    const done = await bookings.finish(booking.providerId!, booking.id, PHOTOS);
    expect(done.evidence).toEqual(PHOTOS);
    expect(needsRating(done)).toBe(true);
  });

  it('califica una sola vez, con nombre e inicial, y suma la propina', async () => {
    const { bookings, booking, customer } = await working();
    await expect(bookings.rate(customer.id, booking.id, { rating: 5 })).rejects.toThrow('terminado');
    await bookings.finish(booking.providerId!, booking.id, PHOTOS);
    await expect(bookings.rate(customer.id, booking.id, { rating: 6 })).rejects.toThrow('1 a 5');
    await expect(bookings.rate(customer.id, booking.id, { rating: 5, tipCents: 6000 })).rejects.toThrow('máxima');
    const rated = await bookings.rate(customer.id, booking.id, { rating: 4, comment: 'Muy bien. Mi número 0991234567', tipCents: 200 });
    expect(needsRating(rated)).toBe(false);
    expect(totalPaidCents(rated)).toBe(booking.priceCents + 200);
    const review = await bookings.getReview(customer.id, booking.id);
    expect(review).toMatchObject({ authorName: 'Ana P.', rating: 4, comment: 'Muy bien. Mi número [número oculto]', providerId: 'demo-pro-diego' });
    await expect(bookings.rate(customer.id, booking.id, { rating: 5 })).rejects.toThrow('Ya calificaste');
    const profile = await bookings.getProvider(customer.id, 'demo-pro-diego');
    expect(profile.rating.count).toBe(2);
  });

  it('«Ahora no» deja de pedir la calificación y se puede reportar un problema una vez', async () => {
    const { bookings, booking, customer } = await working();
    await expect(bookings.reportIssue(customer.id, booking.id, { category: 'quality', detail: 'Quedaron hojas por todo lado' })).rejects.toThrow('chat');
    await bookings.finish(booking.providerId!, booking.id, PHOTOS);
    expect(needsRating(await bookings.dismissRating(customer.id, booking.id))).toBe(false);
    await expect(bookings.reportIssue(customer.id, booking.id, { category: 'quality', detail: 'Mal' })).rejects.toThrow('10 caracteres');
    const reported = await bookings.reportIssue(customer.id, booking.id, { category: 'quality', detail: 'Quedaron hojas por todo lado' });
    expect(reported.issueReport).toMatchObject({ category: 'quality', status: 'open' });
    await expect(bookings.reportIssue(customer.id, booking.id, { category: 'other', detail: 'Otra cosa que pasó' })).rejects.toThrow('Ya reportaste');
  });
});

describe('Arku Pro', () => {
  it('solo entran profesionales activados por Arku', async () => {
    const { bookings, repos } = await setup();
    expect((await bookings.signInProvider('099 000 0001')).firstName).toBe('Carlos');
    await expect(bookings.signInProvider('0991111111')).rejects.toBeInstanceOf(NotActivatedError);
    const rosa = (await repos.providers.get('demo-pro-rosa'))!;
    await repos.providers.save({ ...rosa, verifiedAt: undefined });
    await expect(bookings.signInProvider('0990000002')).rejects.toBeInstanceOf(NotActivatedError);
  });

  it('ve sus ofertas con lo necesario para llegar, sin el teléfono del cliente', async () => {
    const { bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    expect(await bookings.listOffers('demo-pro-rosa')).toEqual([]);
    const [offer] = await bookings.listOffers('demo-pro-carlos');
    expect(offer).toMatchObject({ customerName: 'Ana P.', address: { line: 'Av. Interoceánica km 12' }, garden: { name: 'Casa Cumbayá' } });
    expect(JSON.stringify(offer)).not.toContain('0991234567');
    await expect(bookings.respondAsProvider('demo-pro-rosa', b.id, 'accept')).rejects.toThrow();
    await bookings.respondAsProvider('demo-pro-carlos', b.id, 'accept');
    expect(await bookings.listOffers('demo-pro-carlos')).toEqual([]);
    const agenda = await bookings.agenda('demo-pro-carlos');
    expect(agenda.map((j) => j.booking.id)).toEqual([b.id]);
  });

  it('una oferta vencida desaparece y pasa a decisión del cliente', async () => {
    const { bookings, customer, quote, advance } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: 'demo-pro-carlos' });
    advance(61 * 60_000);
    expect(await bookings.listOffers('demo-pro-carlos')).toEqual([]);
    expect((await bookings.getBooking(customer.id, b.id)).status).toBe('reassignment_pending');
    await expect(bookings.getJob('demo-pro-carlos', b.id)).rejects.toThrow();
  });
});

describe('Arku Pro · bloque P2', () => {
  const carlos = { kind: 'provider' as const, id: 'demo-pro-carlos' };

  it('sin respuesta en 1 hora avisa al cliente aunque Arku eligiera, y puede volver a solicitar al mismo', async () => {
    const { bookings, customer, quote, advance } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'arku' });
    const first = b.providerId!;
    advance(61 * 60_000);
    const late = await bookings.getBooking(customer.id, b.id);
    expect(late).toMatchObject({ status: 'reassignment_pending', lastIssue: 'timeout', lastProviderId: first });
    const notes = await bookings.listNotifications({ kind: 'customer', id: customer.id });
    expect(notes[0]).toMatchObject({ kind: 'offer_timeout', bookingId: b.id });
    const again = await bookings.retrySameProvider(customer.id, b.id);
    expect(again).toMatchObject({ status: 'awaiting_acceptance', providerId: first, mode: 'chosen' });
    expect((await bookings.listNotifications({ kind: 'provider', id: first })).filter((n) => n.kind === 'offer_new')).toHaveLength(2);
  });

  it('el profesional recibe la oferta y el cliente el aviso de aceptación, con lo que gana el profesional', async () => {
    const { bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: carlos.id });
    expect(await bookings.unreadCount(carlos)).toBe(1);
    const job = await bookings.getJob(carlos.id, b.id);
    expect(job.payCents).toBe(6000); // tarifa M del profesional: $60
    expect(job.booking.priceCents).toBe(6500); // el cliente paga $66 → $65
    await bookings.respondAsProvider(carlos.id, b.id, 'accept');
    const [note] = await bookings.listNotifications({ kind: 'customer', id: customer.id });
    expect(note).toMatchObject({ kind: 'offer_accepted', title: '¡Reserva confirmada!' });
    await bookings.markNotificationsRead(carlos);
    expect(await bookings.unreadCount(carlos)).toBe(0);
    expect(providerPayCents({ priceCents: 3500, providerPriceCents: 3200, extras: [], tipCents: 300 })).toBe(3500);
  });

  it('el profesional cancela hasta llegar; el cliente recibe el aviso y elige a otro', async () => {
    const { bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: carlos.id });
    await bookings.respondAsProvider(carlos.id, b.id, 'accept');
    await expect(bookings.cancelByProvider('demo-pro-rosa', b.id)).rejects.toThrow();
    const cancelled = await bookings.cancelByProvider(carlos.id, b.id);
    expect(cancelled).toMatchObject({ status: 'reassignment_pending', lastIssue: 'provider_cancelled', providerId: undefined, arrivalCode: undefined });
    const [note] = await bookings.listNotifications({ kind: 'customer', id: customer.id });
    expect(note).toMatchObject({ kind: 'cancelled_by_provider', title: 'Carlos canceló tu reserva' });
    await expect(bookings.retrySameProvider(customer.id, b.id)).rejects.toThrow();
    const next = await bookings.reassign(customer.id, b.id, { mode: 'arku' });
    expect(next.providerId).not.toBe(carlos.id);

    const b2 = await bookings.getBooking(customer.id, next.id);
    await bookings.respondToOffer(b2.id, 'accept');
    await bookings.startRoute(b2.providerId!, b2.id, 10);
    await bookings.arrive(b2.providerId!, b2.id);
    await expect(bookings.cancelByProvider(b2.providerId!, b2.id)).rejects.toThrow('Ya llegaste');
  });

  it('cuando el cliente cancela, el profesional recibe el aviso', async () => {
    const { bookings, customer, quote } = await setup();
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: carlos.id });
    await bookings.cancel(customer.id, b.id);
    const kinds = (await bookings.listNotifications(carlos)).map((n) => n.kind);
    expect(kinds).toEqual(['cancelled_by_customer', 'offer_new']);
  });

  it('cambia días y franjas, sin dejar fuera un trabajo que ya tiene', async () => {
    const { bookings, customer, quote } = await setup();
    const me = await bookings.updateSchedule(carlos.id, { workDays: [1, 2, 3], windows: ['tarde', 'manana'] });
    expect(me).toMatchObject({ workDays: [1, 2, 3], windows: ['manana', 'tarde'] });
    await expect(bookings.updateSchedule(carlos.id, { workDays: [], windows: ['manana'] })).rejects.toThrow('al menos un día');
    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: carlos.id });
    await bookings.respondAsProvider(carlos.id, b.id, 'accept');
    await expect(bookings.updateSchedule(carlos.id, { workDays: [1, 3], windows: ['manana'] })).rejects.toThrow('Tienes un trabajo');
  });

  it('bloquea un día o una franja: deja de recibir ofertas ahí, salvo que ya tenga trabajo', async () => {
    const { bookings, customer, quote } = await setup();
    await bookings.blockTime(carlos.id, { date: TOMORROW, window: 'manana' });
    const free = await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'manana');
    expect(free.map((c) => c.provider.id)).not.toContain(carlos.id);
    expect((await bookings.listCandidates(customer.id, quote.id, TOMORROW, 'tarde')).map((c) => c.provider.id)).toContain(carlos.id);
    await expect(bookings.blockTime(carlos.id, { date: TOMORROW, window: 'manana' })).rejects.toThrow('ya está bloqueado');
    const whole = await bookings.blockTime(carlos.id, { date: TOMORROW });
    expect(whole.blocked).toEqual([{ date: TOMORROW }]);
    await bookings.unblockTime(carlos.id, { date: TOMORROW });
    expect(await bookings.listBlocks(carlos.id)).toEqual([]);
    await expect(bookings.blockTime(carlos.id, { date: '2026-11-01' })).rejects.toThrow('desde hoy');

    const b = await bookings.createBooking(customer.id, { quoteId: quote.id, date: TOMORROW, window: 'tarde', mode: 'chosen', providerId: carlos.id });
    await expect(bookings.blockTime(carlos.id, { date: TOMORROW })).rejects.toThrow('oferta');
    await bookings.respondAsProvider(carlos.id, b.id, 'accept');
    await expect(bookings.blockTime(carlos.id, { date: TOMORROW, window: 'tarde' })).rejects.toThrow('Cancélalo');
  });
});

describe('Cambio de horario negociado', () => {
  const carlos = { kind: 'provider' as const, id: 'demo-pro-carlos' };

  async function confirmed() {
    const ctx = await setup();
    const b = await ctx.bookings.createBooking(ctx.customer.id, { quoteId: ctx.quote.id, date: TOMORROW, window: 'manana', mode: 'chosen', providerId: carlos.id });
    await ctx.bookings.respondAsProvider(carlos.id, b.id, 'accept');
    return { ...ctx, b, me: { kind: 'customer' as const, id: ctx.customer.id } };
  }

  it('el profesional propone otro horario y el cliente lo acepta: mismo profesional, precio y código', async () => {
    const { bookings, b, me } = await confirmed();
    const before = await bookings.getBooking(me.id, b.id);
    const options = await bookings.rescheduleOptions(carlos, b.id);
    const today = options.find((d) => d.date === TOMORROW)!;
    expect(today.windows.find((w) => w.window === 'manana')!.available).toBe(false); // su horario actual
    expect(today.windows.find((w) => w.window === 'tarde')!.available).toBe(true);
    await expect(bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'manana' })).rejects.toThrow('ya es el horario');
    const proposed = await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    expect(proposed).toMatchObject({ status: 'confirmed', window: 'manana', reschedule: { by: 'provider', window: 'tarde' } });
    const [note] = await bookings.listNotifications(me);
    expect(note).toMatchObject({ kind: 'reschedule_proposed', title: 'Carlos propone otro horario' });
    await expect(bookings.acceptReschedule(carlos, b.id)).rejects.toThrow('No hay una propuesta');
    const moved = await bookings.acceptReschedule(me, b.id);
    expect(moved).toMatchObject({ status: 'confirmed', providerId: carlos.id, window: 'tarde', reschedule: undefined, arrivalCode: before.arrivalCode, priceCents: before.priceCents });
    expect((await bookings.listNotifications(carlos))[0]).toMatchObject({ kind: 'reschedule_accepted' });
  });

  it('el cliente contrapropone y el profesional acepta; solo horarios libres del profesional', async () => {
    const { bookings, b, me } = await confirmed();
    await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    await bookings.blockTime(carlos.id, { date: '2026-12-02' });
    await expect(bookings.proposeReschedule(me, b.id, { date: '2026-12-02', window: 'manana' })).rejects.toThrow('Carlos no está libre');
    await expect(bookings.proposeReschedule(me, b.id, { date: '2026-12-20', window: 'manana' })).rejects.toThrow('próximos 7 días');
    const slot = { date: '2026-12-03', window: 'manana' as const };
    const mine = await bookings.proposeReschedule(me, b.id, slot);
    expect(mine.reschedule).toMatchObject({ by: 'customer', ...slot });
    expect((await bookings.listNotifications(carlos))[0]).toMatchObject({ kind: 'reschedule_proposed' });
    const moved = await bookings.acceptReschedule(carlos, b.id);
    expect(moved).toMatchObject({ date: slot.date, window: slot.window, reschedule: undefined });
  });

  it('el cliente rechaza el nuevo horario y elige a otro para su horario original', async () => {
    const { bookings, b, me } = await confirmed();
    await expect(bookings.declineReschedule(me.id, b.id)).rejects.toThrow('No hay una propuesta');
    await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    const open = await bookings.declineReschedule(me.id, b.id);
    expect(open).toMatchObject({ status: 'reassignment_pending', lastIssue: 'reschedule_declined', lastProviderId: carlos.id, window: 'manana', reschedule: undefined });
    expect((await bookings.listNotifications(carlos))[0]).toMatchObject({ kind: 'reschedule_declined' });
    const next = await bookings.reassign(me.id, b.id, { mode: 'arku' });
    expect(next.providerId).not.toBe(carlos.id);
  });

  it('no se negocia cuando el profesional ya salió, ni por alguien ajeno a la reserva', async () => {
    const { bookings, b } = await confirmed();
    await expect(bookings.proposeReschedule({ kind: 'provider', id: 'demo-pro-rosa' }, b.id, { date: TOMORROW, window: 'tarde' })).rejects.toThrow();
    await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    const left = await bookings.startRoute(b.providerId!, b.id, 10);
    expect(left.reschedule).toBeUndefined();
    await expect(bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' })).rejects.toThrow('ya salió');
  });

  it('hasta 3 propuestas entre los dos; después solo se acepta la última o se busca a otro', async () => {
    const { bookings, b, me } = await confirmed();
    await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    await bookings.proposeReschedule(me, b.id, { date: '2026-12-03', window: 'manana' });
    const third = await bookings.proposeReschedule(carlos, b.id, { date: '2026-12-03', window: 'tarde' });
    expect(third.rescheduleCount).toBe(MAX_RESCHEDULE_PROPOSALS);
    expect(rescheduleProposalsLeft(third)).toBe(0);
    await expect(bookings.proposeReschedule(me, b.id, { date: '2026-12-04', window: 'manana' })).rejects.toThrow('Acepta el último o elige a otro profesional');
    await expect(bookings.proposeReschedule(carlos, b.id, { date: '2026-12-04', window: 'manana' })).rejects.toThrow('Espera la respuesta');
    const moved = await bookings.acceptReschedule(me, b.id);
    expect(moved).toMatchObject({ date: '2026-12-03', window: 'tarde', reschedule: undefined, rescheduleCount: undefined });
  });

  it('una propuesta sin respuesta vence en 1 hora y el cliente elige a otro profesional', async () => {
    const { bookings, b, me, advance } = await confirmed();
    const proposed = await bookings.proposeReschedule(carlos, b.id, { date: TOMORROW, window: 'tarde' });
    expect(rescheduleExpiresAt(proposed.reschedule!)).toBe(new Date(new Date(proposed.reschedule!.createdAt).getTime() + 3_600_000).toISOString());
    advance(59 * 60_000);
    expect((await bookings.getBooking(me.id, b.id)).status).toBe('confirmed');
    advance(60_000);
    const expired = await bookings.getBooking(me.id, b.id);
    expect(expired).toMatchObject({ status: 'reassignment_pending', lastIssue: 'reschedule_expired', lastProviderId: carlos.id, window: 'manana', reschedule: undefined });
    expect((await bookings.listNotifications(me))[0]).toMatchObject({ kind: 'reschedule_expired' });
    expect((await bookings.listNotifications(carlos))[0]).toMatchObject({ kind: 'reschedule_expired' });
    await expect(bookings.acceptReschedule(me, b.id)).rejects.toThrow();
    expect(await bookings.agenda(carlos.id)).toHaveLength(0);
    const next = await bookings.reassign(me.id, b.id, { mode: 'arku' });
    expect(next.providerId).not.toBe(carlos.id);
  });
});

describe('extras: precio del profesional, 90 % para él y 10 % para Arku', () => {
  it('no redondea: el cliente paga el precio que puso el profesional', () => {
    expect(splitExtraPrice(1000)).toEqual({ providerCents: 900, arkuCents: 100 });
    expect(splitExtraPrice(700)).toEqual({ providerCents: 630, arkuCents: 70 });
    expect(splitExtraPrice(1250)).toEqual({ providerCents: 1125, arkuCents: 125 });
    expect(splitExtraPrice(105)).toEqual({ providerCents: 95, arkuCents: 10 }); // 94,5 → 95 centavos
    expect(splitExtraPrice(100)).toEqual({ providerCents: 90, arkuCents: 10 }); // sin mínimo de $5
  });

  it('el desglose respeta los extras anteriores, guardados con lo que pidió el profesional', () => {
    expect(extraPayBreakdown({ priceCents: 1500, providerPriceCents: 1200 })).toEqual({ priceCents: 1500, providerCents: 1200, arkuCents: 300 });
    expect(extraPayBreakdown({ priceCents: 1000, providerPriceCents: 900 })).toEqual({ priceCents: 1000, providerCents: 900, arkuCents: 100 });
  });
});

describe('precio del profesional más 10 %', () => {
  it('redondea el precio al cliente al valor terminado en 0 o 5 más cercano', () => {
    expect(clientPriceFromProvider(3200)).toBe(3500); // 35,20
    expect(clientPriceFromProvider(4800)).toBe(5500); // 52,80
    expect(clientPriceFromProvider(6400)).toBe(7000); // 70,40
    expect(clientPriceFromProvider(4000)).toBe(4500); // 44,00
    expect(clientPriceFromProvider(6000)).toBe(6500); // 66,00
    expect(clientPriceFromProvider(8000)).toBe(9000); // 88,00
    expect(clientPriceFromProvider(1200)).toBe(1500); // 13,20
    expect(clientPriceFromProvider(1000)).toBe(1000); // 11,00
    expect(clientPriceFromProvider(100)).toBe(500); // nunca menos de $5
  });
  it('las tarifas al cliente salen de las del profesional', () => {
    expect(DEMO_PRICING.tariffs.map((t) => t.amountCents)).toEqual(Object.values(PROVIDER_TARIFFS_CENTS).map((c) => clientPriceFromProvider(c!)));
  });
});

describe('pago con tarjeta al reservar', () => {
  it('pide una tarjeta para reservar y guarda solo su marca y últimos 4 dígitos', async () => {
    const ctx = await setup();
    let n = 0;
    let svc: BookingService;
    const payments = new PaymentService({ cards: ctx.repos.paymentCards, gateway: new DemoPaymentGateway(() => `t${++n}`), newId: () => `pc${++n}`, now: () => new Date(START), hasOpenBookings: (c) => svc.hasOpenBookings(c) });
    svc = new BookingService({ repos: ctx.repos, gardens: ctx.gardens, newId: () => `b${++n}`, now: () => new Date(START), payments });
    const input = { quoteId: ctx.quote.id, date: TOMORROW, window: 'manana' as const, mode: 'arku' as const };
    await expect(svc.createBooking(ctx.customer.id, input)).rejects.toBeInstanceOf(PaymentMethodRequiredError);
    const card = await payments.addCard(ctx.customer.id, { number: '4242424242424242', expiry: '08/28', cvv: '123', holderName: 'Ana Pérez' });
    const booking = await svc.createBooking(ctx.customer.id, input);
    expect(booking.payment).toEqual({ cardId: card.id, brand: 'visa', funding: 'credito', last4: '4242' });
    await expect(payments.removeCard(ctx.customer.id, card.id)).rejects.toThrow('reserva en curso');
  });
});
