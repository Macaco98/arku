/**
 * Pagos a los profesionales (Bernardo, 2026-12-01): a cada profesional se le transfiere apenas el
 * procesador acredita el cobro en la cuenta de Arku, sin esperar a fin de mes.
 *
 * Cada trabajo terminado deja un cobro al cliente (y otro por la propina, si la hubo). El equipo marca
 * en Arku Admin cuándo el procesador acreditó ese dinero y, al transferirle al profesional, registra el
 * pago con el número del comprobante. Mientras no haya procesador, el cobro es simulado.
 */
import { finalPriceCents, providerPayBreakdown, serviceChargeCents, type Booking } from './booking';
import { cedulaChecksumOk } from './cedula';
import type { Cents, ISODate } from './types';

// ── Cobros ──

/**
 * «service» = jardín y extras aprobados; «tip» = propina, que se cobra cuando el cliente califica;
 * «warranty» = visita de garantía, que no se le cobra al cliente: la paga Arku.
 */
export type ChargePart = 'service' | 'tip' | 'warranty';

export const CHARGE_PART_LABEL: Record<ChargePart, string> = { service: 'Jardín y extras', tip: 'Propina', warranty: 'Visita de garantía (la paga Arku)' };

export interface ProviderCharge {
  /** `${bookingId}:${part}` */
  id: string;
  bookingId: string;
  providerId: string;
  part: ChargePart;
  /** Lo que se le cobró al cliente. */
  clientCents: Cents;
  /** Lo que le toca al profesional de ese cobro. */
  providerCents: Cents;
  chargedAt: ISODate;
  /** Cuando el procesador acreditó el dinero en la cuenta de Arku. */
  settledAt?: ISODate;
  /** Quién del equipo lo marcó como acreditado. */
  settledBy?: string;
  /** Pago al profesional que lo incluyó. */
  payoutId?: string;
}

/** «charged» = cobrado, esperando al procesador; «settled» = acreditado, falta transferir; «paid» = transferido. */
export type ChargeStatus = 'charged' | 'settled' | 'paid';

export const chargeStatus = (c: Pick<ProviderCharge, 'settledAt' | 'payoutId'>): ChargeStatus => (c.payoutId ? 'paid' : c.settledAt ? 'settled' : 'charged');

export const chargeId = (bookingId: string, part: ChargePart) => `${bookingId}:${part}`;

/**
 * Cobros que corresponden a una reserva terminada. La visita de garantía no se le cobra al cliente: Arku
 * le paga al profesional con su propio dinero, así que queda lista para transferir al terminar.
 * Las propinas son 100 % del profesional. Si un descuento cubre toda la visita, el cobro queda en $0 y
 * el profesional igual recibe su parte.
 */
export function chargesForBooking(b: Booking, tipAt?: ISODate): ProviderCharge[] {
  if (b.status !== 'completed' || !b.providerId || !b.completedAt) return [];
  const pay = providerPayBreakdown(b);
  const out: ProviderCharge[] = [];
  // El descuento por invitación lo paga Arku: el profesional recibe su parte completa.
  if ((b.finalPriceCents ?? finalPriceCents(b)) > 0) {
    out.push({ id: chargeId(b.id, 'service'), bookingId: b.id, providerId: b.providerId, part: 'service', clientCents: serviceChargeCents(b), providerCents: pay.workCents + pay.extrasCents, chargedAt: b.completedAt });
  }
  if (b.redoOf && pay.workCents > 0) {
    out.push({ id: chargeId(b.id, 'warranty'), bookingId: b.id, providerId: b.providerId, part: 'warranty', clientCents: 0, providerCents: pay.workCents, chargedAt: b.completedAt, settledAt: b.completedAt, settledBy: 'Arku' });
  }
  if (pay.tipCents > 0) {
    out.push({ id: chargeId(b.id, 'tip'), bookingId: b.id, providerId: b.providerId, part: 'tip', clientCents: pay.tipCents, providerCents: pay.tipCents, chargedAt: tipAt ?? b.completedAt });
  }
  return out;
}

/** Estado del pago de un trabajo para el profesional: el más atrasado de sus cobros. */
export function jobPayoutStatus(charges: Pick<ProviderCharge, 'settledAt' | 'payoutId'>[]): ChargeStatus | undefined {
  if (!charges.length) return undefined;
  const states = charges.map(chargeStatus);
  return states.includes('charged') ? 'charged' : states.includes('settled') ? 'settled' : 'paid';
}

// ── Cuenta bancaria del profesional ──

export type BankAccountType = 'ahorros' | 'corriente';
export const BANK_ACCOUNT_TYPES: Record<BankAccountType, string> = { ahorros: 'Ahorros', corriente: 'Corriente' };

/** A qué identificación está la cuenta: la cédula del profesional o su RUC de persona natural. */
export type HolderIdType = 'cedula' | 'ruc';
export const HOLDER_ID_TYPES: Record<HolderIdType, string> = { cedula: 'Cédula', ruc: 'RUC' };

/** El RUC de una persona natural es su cédula seguida de 001. */
export const holderIdFor = (cedula: string, type: HolderIdType) => (type === 'ruc' ? `${cedula.replace(/\D/g, '')}001` : cedula.replace(/\D/g, ''));

/** Bancos más grandes de Ecuador (Bernardo, 2026-12-02). La cuenta del profesional debe ser de uno de ellos. */
export const ECUADOR_BANKS = [
  'Banco Pichincha',
  'Banco Guayaquil',
  'Produbanco',
  'Banco del Pacífico',
  'Banco Bolivariano',
  'Banco Internacional',
  'Banco del Austro',
] as const;

/**
 * Cuenta a la que Arku le transfiere al profesional (id = id del profesional). Vive aparte del perfil
 * del profesional porque el perfil lo ven los clientes; en el piloto solo la lee el equipo de Arku.
 */
export interface PayoutAccount {
  id: string;
  bank: string;
  type: BankAccountType;
  number: string;
  /** Titular: debe ser el mismo profesional. */
  holderName: string;
  /** Cédula o RUC del titular. Las cuentas de antes del 2 de diciembre de 2026 son a cédula. */
  holderIdType?: HolderIdType;
  holderId: string;
  updatedAt: ISODate;
  updatedBy: string;
}

export interface PayoutAccountInput {
  bank: string;
  type: BankAccountType;
  number: string;
  holderName: string;
  holderIdType: HolderIdType;
  holderId: string;
}

export type PayoutAccountField = keyof PayoutAccountInput;

/**
 * Errores por campo. Con `idLast4` (los 4 últimos dígitos de la cédula del profesional), la cuenta
 * debe estar a su nombre: Arku no transfiere a cuentas de terceros.
 */
export function payoutAccountErrors(input: PayoutAccountInput, idLast4?: string): Partial<Record<PayoutAccountField, string>> {
  const errors: Partial<Record<PayoutAccountField, string>> = {};
  if (!(ECUADOR_BANKS as readonly string[]).includes(input.bank)) errors.bank = 'Elige el banco.';
  if (!BANK_ACCOUNT_TYPES[input.type]) errors.type = 'Elige si es de ahorros o corriente.';
  const number = bankNumberError(input.number);
  if (number) errors.number = number;
  const name = input.holderName.trim();
  if (name.split(/\s+/).length < 2 || !/^[\p{L} .'-]+$/u.test(name)) errors.holderName = 'Escribe nombre y apellido del titular, como en el banco.';
  const id = input.holderId.replace(/\D/g, '');
  const ruc = input.holderIdType === 'ruc';
  if (!HOLDER_ID_TYPES[input.holderIdType]) errors.holderIdType = 'Elige si la cuenta está a su cédula o a su RUC.';
  else if (ruc ? !/^\d{10}001$/.test(id) || !cedulaChecksumOk(id.slice(0, 10)) : !cedulaChecksumOk(id)) {
    errors.holderId = ruc ? 'Revisa el RUC: son 13 dígitos, la cédula seguida de 001.' : 'Revisa la cédula del titular: son 10 dígitos válidos.';
  } else if (idLast4 && id.slice(0, 10).slice(-4) !== idLast4) errors.holderId = `La cuenta debe estar a nombre del profesional. ${ruc ? 'Este RUC' : 'Esta cédula'} no coincide con la suya.`;
  return errors;
}

/** Error del número de cuenta, o nada si está bien. */
export function bankNumberError(value: string): string | undefined {
  const number = value.replace(/[\s-]/g, '');
  if (!number) return 'Escribe el número de cuenta.';
  if (!/^\d{6,20}$/.test(number)) return 'El número de cuenta tiene solo dígitos, entre 6 y 20.';
  return undefined;
}

/** El dinero va a otra cuenta: cambió el banco, el tipo o el número (no solo los datos del titular). */
export function payoutAccountMoved(a: Pick<PayoutAccount, 'bank' | 'type' | 'number'>, b: Pick<PayoutAccount, 'bank' | 'type' | 'number'>) {
  const n = (x: string) => x.replace(/[\s-]/g, '');
  return a.bank.trim() !== b.bank.trim() || a.type !== b.type || n(a.number) !== n(b.number);
}

/** «Banco Pichincha · Ahorros •••• 4821» */
export function accountLabel(a: Pick<PayoutAccount, 'bank' | 'type' | 'number'>) {
  return `${a.bank} · ${BANK_ACCOUNT_TYPES[a.type]} •••• ${a.number.slice(-4)}`;
}

// ── Pagos ──

/** Una transferencia de Arku a un profesional, con todos los cobros acreditados que tenía pendientes. */
export interface ProviderPayout {
  id: string;
  providerId: string;
  chargeIds: string[];
  totalCents: Cents;
  /** Copia de la cuenta a la que se transfirió (sin el número completo). */
  account: { bank: string; type: BankAccountType; last4: string; holderName: string };
  /** Número del comprobante de la transferencia. */
  reference: string;
  paidAt: ISODate;
  paidById?: string;
  /** «Daniela R.» */
  paidByName: string;
}

export function payoutReferenceError(reference: string): string | undefined {
  const r = reference.trim();
  if (!r) return 'Escribe el número del comprobante de la transferencia.';
  if (!/^[A-Za-z0-9-]{3,40}$/.test(r)) return 'El comprobante tiene solo letras, números o guiones (de 3 a 40).';
  return undefined;
}

/** Lo que ve el profesional en Ganancias: lo que le falta recibir y sus pagos. */
export interface ProviderPayoutSummary {
  /** Cobrado al cliente; esperando a que el procesador lo acredite. */
  waitingCents: Cents;
  /** Ya acreditado; Arku se lo transfiere. */
  onTheWayCents: Cents;
  /** «Banco Pichincha · Ahorros •••• 4821», si Arku ya tiene su cuenta. */
  accountLabel?: string;
  /** Pagos recibidos, el más reciente primero. */
  payouts: ProviderPayout[];
}
