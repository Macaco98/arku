import { describe, expect, it } from 'vitest';
import {
  accessKey,
  accessKeyCheckDigit,
  billingErrors,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  invoiceAmounts,
  invoiceNumber,
  invoiceXml,
  isValidRuc,
  MemoryStorage,
  notificationAction,
  seedDemoProviders,
  withoutIva,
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


describe('montos de la factura (IVA 15 % incluido)', () => {
  it('desglosa el precio que pagó el cliente sin cambiarlo', () => {
    expect(withoutIva(4500)).toBe(3913);
    const a = invoiceAmounts([{ description: 'Mantenimiento', cents: 4500 }], 0);
    expect(a).toMatchObject({ subtotalCents: 3913, ivaCents: 587, totalCents: 4500, discountCents: 0 });
  });

  it('con descuento y extras, base + IVA es exactamente lo cobrado', () => {
    const a = invoiceAmounts([{ description: 'Mantenimiento', cents: 6500 }, { description: 'Extra', cents: 1000 }], 1000);
    expect(a.totalCents).toBe(6500);
    expect(a.subtotalCents + a.ivaCents).toBe(6500);
    expect(a.lines.reduce((s, l) => s + l.unitCents, 0) - a.discountCents).toBe(a.subtotalCents);
    expect(Math.abs(Math.round(a.subtotalCents * 0.15) - a.ivaCents)).toBeLessThanOrEqual(1);
  });
});

describe('validaciones del SRI', () => {
  it('RUC de persona natural, sociedad y entidad pública', () => {
    expect(isValidRuc('1712345675001')).toBe(true);
    expect(isValidRuc('1712345675000')).toBe(false);
    expect(isValidRuc('1712345674001')).toBe(false);
    expect(isValidRuc('1790011674001')).toBe(true);
    expect(isValidRuc('1760001550001')).toBe(true);
    expect(isValidRuc('171234567500')).toBe(false);
  });

  it('pide correo, identificación y, con RUC, razón social y dirección', () => {
    expect(billingErrors({ email: 'maria@gmail.com', idKind: 'cedula', idNumber: '1712345675', name: 'María Cevallos' })).toEqual({});
    const e = billingErrors({ email: 'maria@', idKind: 'ruc', idNumber: '1712345675', name: '', address: '' });
    expect(Object.keys(e).sort()).toEqual(['address', 'email', 'idNumber', 'name']);
  });

  it('numera y arma la clave de acceso de 49 dígitos con su verificador', () => {
    expect(invoiceNumber(123)).toBe('001-001-000000123');
    // Ejemplo de la ficha técnica del SRI: 41261533 → verificador 6.
    expect(accessKeyCheckDigit('41261533')).toBe(6);
    const key = accessKey('2026-12-01T15:00:00.000Z', 1, '12345678');
    expect(key).toHaveLength(49);
    expect(key.slice(0, 10)).toBe('0112202601');
    expect(Number(key[48])).toBe(accessKeyCheckDigit(key.slice(0, 48)));
  });
});

describe('factura al terminar la visita', () => {
  it('sale a nombre del cliente con su cédula, llega a su correo y no incluye la propina', async () => {
    const { bookings, repos, customer, visit } = await setup();
    const ana = await customer('0991234567', 'Ana', '1712345675');
    expect(await bookings.needsBillingEmail(ana.c.id)).toBe(true);
    const draft = await bookings.billingProfile(ana.c.id);
    expect(draft).toMatchObject({ saved: false, idKind: 'cedula', idNumber: '1712345675', name: 'Ana Pérez', email: '' });
    await bookings.saveBillingProfile(ana.c.id, { ...draft, email: ' Ana@Gmail.com ' });
    expect(await bookings.needsBillingEmail(ana.c.id)).toBe(false);

    const done = await visit(ana.c.id, ana.address.id, 'Casa');
    const inv = (await bookings.invoiceForBooking(ana.c.id, done.id))!;
    expect(inv).toMatchObject({ number: '001-001-000000001', totalCents: 6500, subtotalCents: 5652, ivaCents: 848, emailedTo: 'ana@gmail.com', isDemo: true });
    expect(inv.buyer).toMatchObject({ idKind: 'cedula', idNumber: '1712345675', name: 'Ana Pérez', address: 'Av. Interoceánica km 12' });
    expect(inv.accessKey).toHaveLength(49);

    await bookings.rate(ana.c.id, done.id, { rating: 5, tipCents: 500 });
    expect((await bookings.invoice(ana.c.id, inv.id)).totalCents).toBe(6500);
    expect(await bookings.invoices(ana.c.id)).toHaveLength(1);

    const xml = invoiceXml(inv);
    expect(xml).toContain('<tipoIdentificacionComprador>05</tipoIdentificacionComprador>');
    expect(xml).toContain('<importeTotal>65.00</importeTotal>');
    expect(xml).toContain('<codigoPorcentaje>4</codigoPorcentaje>');

    const notice = (await repos.notifications.list()).find((n) => n.kind === 'invoice_issued')!;
    expect(notice.body).toContain('ana@gmail.com');
    expect(notificationAction(notice)).toMatchObject({ target: 'invoice', label: 'Ver factura', tone: 'info' });
  });

  it('a nombre de una empresa con RUC; sin correo se emite igual y se puede reenviar después', async () => {
    const { bookings, customer, visit } = await setup();
    const luis = await customer('0997654321', 'Luis', '1710034065');
    const first = await visit(luis.c.id, luis.address.id, 'Casa');
    const noMail = (await bookings.invoiceForBooking(luis.c.id, first.id))!;
    expect(noMail.emailedTo).toBeUndefined();
    await expect(bookings.resendInvoice(luis.c.id, noMail.id)).rejects.toThrow('Agrega tu correo');

    await expect(bookings.saveBillingProfile(luis.c.id, { email: 'pagos@verde.ec', idKind: 'ruc', idNumber: '1790011674001', name: 'Verde S.A.' })).rejects.toThrow('dirección');
    await bookings.saveBillingProfile(luis.c.id, { email: 'pagos@verde.ec', idKind: 'ruc', idNumber: '1790011674001', name: 'Verde S.A.', address: 'Av. Amazonas N24-10' });
    expect((await bookings.resendInvoice(luis.c.id, noMail.id)).emailedTo).toBe('pagos@verde.ec');

    const second = await visit(luis.c.id, luis.address.id, 'Oficina', 'demo-pro-carlos', 'tarde');
    const inv = (await bookings.invoiceForBooking(luis.c.id, second.id))!;
    expect(inv.number).toBe('001-001-000000002');
    expect(inv.buyer).toMatchObject({ idKind: 'ruc', name: 'Verde S.A.', address: 'Av. Amazonas N24-10' });
    expect(invoiceXml(inv)).toContain('<tipoIdentificacionComprador>04</tipoIdentificacionComprador>');
    await expect(bookings.invoice('otro-cliente', inv.id)).rejects.toThrow('No encontramos');
  });
});
