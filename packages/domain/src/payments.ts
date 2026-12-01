/**
 * Tarjetas de crédito y débito (Bernardo, 2026-11-30). El procesador de pagos aún no está decidido:
 * la app nunca guarda el número completo ni el CVV. Los envía al procesador, que devuelve un token, y
 * Arku solo guarda la marca, los últimos 4 dígitos, el vencimiento y el titular.
 * En esta versión no se hace ningún cobro.
 */
import type { Repository } from './repositories';

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'diners' | 'discover';
export type CardFunding = 'credito' | 'debito';

export const CARD_BRAND_NAMES: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  diners: 'Diners Club',
  discover: 'Discover',
};

/** Marcas que se aceptan hasta elegir procesador; Discover se reconoce pero no se acepta. */
export const ACCEPTED_BRANDS: CardBrand[] = ['visa', 'mastercard', 'amex', 'diners'];

export interface PaymentCard {
  id: string;
  customerId: string;
  brand: CardBrand;
  funding: CardFunding;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  /** Token del procesador; nunca el número de la tarjeta. */
  token: string;
  isDefault: boolean;
  createdAt: string;
}

/** Lo que guarda la reserva de la tarjeta con la que se pagará. */
export interface BookingPayment {
  cardId: string;
  brand: CardBrand;
  funding: CardFunding;
  last4: string;
}

/** Lo que la persona escribe; solo viaja al procesador, no se guarda. */
export interface CardInput {
  number: string;
  /** "MM/AA" */
  expiry: string;
  cvv: string;
  holderName: string;
}

export const MAX_CARDS = 5;

export function onlyDigits(s: string) {
  return s.replace(/\D/g, '');
}

/** Detecta la marca por los primeros dígitos. */
export function cardBrand(number: string): CardBrand | undefined {
  const n = onlyDigits(number);
  if (/^4/.test(n)) return 'visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return 'mastercard';
  if (/^3[47]/.test(n)) return 'amex';
  if (/^3(0[0-5]|[689])/.test(n)) return 'diners';
  if (/^6(011|5)/.test(n)) return 'discover';
  return undefined;
}

const LENGTHS: Record<CardBrand, number[]> = { visa: [13, 16, 19], mastercard: [16], amex: [15], diners: [14, 16], discover: [16] };
export const cvvLength = (brand?: CardBrand) => (brand === 'amex' ? 4 : 3);

/** Algoritmo de Luhn: descarta errores de tipeo antes de enviar la tarjeta. */
export function luhnValid(number: string) {
  const n = onlyDigits(number);
  if (n.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** "4242424242424242" → "4242 4242 4242 4242"; Amex en grupos 4-6-5. */
export function formatCardNumber(number: string) {
  const n = onlyDigits(number).slice(0, 19);
  const groups = cardBrand(n) === 'amex' ? [4, 6, 5] : [4, 4, 4, 4, 3];
  const out: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= n.length) break;
    out.push(n.slice(i, i + g));
    i += g;
  }
  return out.join(' ');
}

/** "1228" → "12/28". */
export function formatExpiry(text: string) {
  const n = onlyDigits(text).slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n;
}

/** Vence al terminar su mes (hora de Ecuador). */
export function isCardExpired(card: Pick<PaymentCard, 'expMonth' | 'expYear'>, now: Date) {
  const local = new Date(now.getTime() - 5 * 3_600_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() + 1;
  return card.expYear < y || (card.expYear === y && card.expMonth < m);
}

export function cardLabel(card: Pick<PaymentCard, 'brand' | 'funding' | 'last4'>) {
  return `${CARD_BRAND_NAMES[card.brand]} ${card.funding === 'credito' ? 'crédito' : 'débito'} •••• ${card.last4}`;
}

export function parseExpiry(expiry: string): { month: number; year: number } | undefined {
  const m = /^(\d{2})\/(\d{2})$/.exec(expiry.trim());
  if (!m) return undefined;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return undefined;
  return { month, year: 2000 + Number(m[2]) };
}

export type CardField = keyof CardInput;

/** Errores por campo, en el orden en que se muestran. Vacío si la tarjeta se puede enviar. */
export function cardFieldErrors(input: CardInput, now: Date): Partial<Record<CardField, string>> {
  const errors: Partial<Record<CardField, string>> = {};
  const n = onlyDigits(input.number);
  const brand = cardBrand(n);
  if (!n) errors.number = 'Escribe el número de la tarjeta.';
  else if (!brand) errors.number = 'No reconocemos esta tarjeta. Revisa los primeros dígitos.';
  else if (!ACCEPTED_BRANDS.includes(brand)) errors.number = `Por ahora no aceptamos ${CARD_BRAND_NAMES[brand]}. Usa Visa, Mastercard, American Express o Diners Club.`;
  else if (!LENGTHS[brand].includes(n.length) || !luhnValid(n)) errors.number = 'El número está incompleto o tiene un error. Revísalo.';

  const exp = parseExpiry(input.expiry);
  if (!input.expiry.trim()) errors.expiry = 'Escribe el mes y año de vencimiento.';
  else if (!exp) errors.expiry = 'Usa el formato MM/AA, por ejemplo 08/28.';
  else if (isCardExpired({ expMonth: exp.month, expYear: exp.year }, now)) errors.expiry = 'Esta tarjeta ya venció. Usa una vigente.';
  else if (exp.year > new Date(now).getUTCFullYear() + 20) errors.expiry = 'Revisa el año de vencimiento.';

  const cvv = onlyDigits(input.cvv);
  if (!cvv) errors.cvv = 'Escribe el código de seguridad.';
  else if (cvv.length !== cvvLength(brand)) errors.cvv = brand === 'amex' ? 'Son los 4 dígitos al frente de la tarjeta.' : 'Son los 3 dígitos al reverso de la tarjeta.';

  const name = input.holderName.trim();
  if (name.length < 3) errors.holderName = 'Escribe el nombre como aparece en la tarjeta.';
  else if (!/^[\p{L} .'-]+$/u.test(name)) errors.holderName = 'Usa solo letras, como aparece en la tarjeta.';
  return errors;
}

// ── Procesador de pagos ──

/** Por qué el procesador rechazó la tarjeta. */
export type CardDeclineReason = 'declined' | 'insufficient_funds' | 'expired' | 'invalid_cvv' | 'not_supported' | 'processor_unavailable';

const DECLINE_MESSAGES: Record<CardDeclineReason, string> = {
  declined: 'Tu banco rechazó la tarjeta. Prueba con otra o llama a tu banco.',
  insufficient_funds: 'Tu banco rechazó la tarjeta por fondos insuficientes. Prueba con otra.',
  expired: 'Tu banco dice que esta tarjeta venció. Revisa la fecha o usa otra.',
  invalid_cvv: 'El código de seguridad no coincide. Revísalo e inténtalo de nuevo.',
  not_supported: 'Esta tarjeta no se puede usar para pagos en línea. Prueba con otra.',
  processor_unavailable: 'No pudimos conectar con el procesador de pagos. Revisa tu conexión e inténtalo de nuevo.',
};

export class CardDeclinedError extends Error {
  constructor(readonly reason: CardDeclineReason) {
    super(DECLINE_MESSAGES[reason]);
    this.name = 'CardDeclinedError';
  }
}

export class PaymentMethodRequiredError extends Error {
  constructor() {
    super('Agrega una tarjeta para confirmar tu reserva.');
    this.name = 'PaymentMethodRequiredError';
  }
}

export interface TokenizedCard {
  token: string;
  brand: CardBrand;
  funding: CardFunding;
  last4: string;
}

/** Lo que hará el procesador que se elija: verificar la tarjeta y devolver un token. */
export interface PaymentGateway {
  tokenize(input: CardInput): Promise<TokenizedCard>;
}

/**
 * MOCK: procesador de prueba. Toda tarjeta válida se acepta salvo estos números de prueba, que
 * simulan los errores del banco (terminan en el motivo):
 */
export const DEMO_DECLINE_CARDS: Record<string, CardDeclineReason> = {
  '4000000000000002': 'declined',
  '4000000000009995': 'insufficient_funds',
  '4000000000000069': 'expired',
  '4000000000000127': 'invalid_cvv',
  '4000000000000119': 'processor_unavailable',
};
/** MOCK: tarjetas de prueba de débito (el resto se toman como crédito). */
export const DEMO_DEBIT_CARDS = ['4000056655665556', '5200828282828210'];

export class DemoPaymentGateway implements PaymentGateway {
  constructor(private readonly newToken: () => string) {}
  async tokenize(input: CardInput): Promise<TokenizedCard> {
    const n = onlyDigits(input.number);
    const reason = DEMO_DECLINE_CARDS[n];
    if (reason) throw new CardDeclinedError(reason);
    const brand = cardBrand(n);
    if (!brand) throw new CardDeclinedError('not_supported');
    return { token: `tok_demo_${this.newToken()}`, brand, funding: DEMO_DEBIT_CARDS.includes(n) ? 'debito' : 'credito', last4: n.slice(-4) };
  }
}

// ── Servicio ──

export interface PaymentDeps {
  cards: Repository<PaymentCard>;
  gateway: PaymentGateway;
  newId: () => string;
  now: () => Date;
  /** ¿El cliente tiene reservas en curso? Para no dejarlo sin tarjeta. */
  hasOpenBookings: (customerId: string) => Promise<boolean>;
}

/** Métodos de pago del cliente: agregar, elegir la principal y quitar. */
export class PaymentService {
  constructor(private readonly deps: PaymentDeps) {}

  /** Principal primero, luego las más recientes. */
  async listCards(customerId: string): Promise<PaymentCard[]> {
    const cards = await this.deps.cards.list({ customerId });
    return cards.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.localeCompare(a.createdAt));
  }

  async defaultCard(customerId: string): Promise<PaymentCard | undefined> {
    return (await this.listCards(customerId)).find((c) => c.isDefault);
  }

  async getCard(customerId: string, cardId: string): Promise<PaymentCard> {
    const card = await this.deps.cards.get(cardId);
    if (!card || card.customerId !== customerId) throw new Error('No encontramos esa tarjeta.');
    return card;
  }

  /** Valida, la envía al procesador y guarda solo el token y los últimos 4 dígitos. La primera queda como principal. */
  async addCard(customerId: string, input: CardInput, options: { makeDefault?: boolean } = {}): Promise<PaymentCard> {
    const errors = cardFieldErrors(input, this.deps.now());
    const first = Object.values(errors)[0];
    if (first) throw new Error(first);
    const existing = await this.listCards(customerId);
    if (existing.length >= MAX_CARDS) throw new Error(`Puedes guardar hasta ${MAX_CARDS} tarjetas. Quita una para agregar otra.`);
    const exp = parseExpiry(input.expiry)!;
    const n = onlyDigits(input.number);
    if (existing.some((c) => c.last4 === n.slice(-4) && c.brand === cardBrand(n) && c.expMonth === exp.month && c.expYear === exp.year)) {
      throw new Error('Ya guardaste esta tarjeta.');
    }
    const tok = await this.deps.gateway.tokenize({ ...input, number: n, cvv: onlyDigits(input.cvv) });
    const makeDefault = existing.length === 0 || !!options.makeDefault;
    if (makeDefault) await Promise.all(existing.filter((c) => c.isDefault).map((c) => this.deps.cards.save({ ...c, isDefault: false })));
    return this.deps.cards.save({
      id: this.deps.newId(),
      customerId,
      brand: tok.brand,
      funding: tok.funding,
      last4: tok.last4,
      expMonth: exp.month,
      expYear: exp.year,
      holderName: input.holderName.trim().replace(/\s+/g, ' ').toUpperCase(),
      token: tok.token,
      isDefault: makeDefault,
      createdAt: this.deps.now().toISOString(),
    });
  }

  async setDefault(customerId: string, cardId: string): Promise<PaymentCard> {
    const card = await this.getCard(customerId, cardId);
    if (isCardExpired(card, this.deps.now())) throw new Error('Esta tarjeta venció. Agrega una nueva.');
    const others = (await this.listCards(customerId)).filter((c) => c.id !== cardId && c.isDefault);
    await Promise.all(others.map((c) => this.deps.cards.save({ ...c, isDefault: false })));
    return this.deps.cards.save({ ...card, isDefault: true });
  }

  /** Quita la tarjeta. Si era la principal, pasa a serlo la más reciente que no haya vencido. */
  async removeCard(customerId: string, cardId: string): Promise<void> {
    const card = await this.getCard(customerId, cardId);
    const rest = (await this.listCards(customerId)).filter((c) => c.id !== cardId);
    const usable = rest.filter((c) => !isCardExpired(c, this.deps.now()));
    if (!usable.length && (await this.deps.hasOpenBookings(customerId))) {
      throw new Error('Tienes una reserva en curso. Agrega otra tarjeta antes de quitar esta.');
    }
    await this.deps.cards.remove(cardId);
    if (card.isDefault && usable[0]) await this.deps.cards.save({ ...usable[0], isDefault: true });
  }

  /** La tarjeta con que se reserva: la elegida o la principal; debe estar vigente. */
  async cardForBooking(customerId: string, cardId?: string): Promise<BookingPayment> {
    const card = cardId ? await this.getCard(customerId, cardId).catch(() => undefined) : await this.defaultCard(customerId);
    if (!card) throw new PaymentMethodRequiredError();
    if (isCardExpired(card, this.deps.now())) throw new Error(`Tu ${cardLabel(card)} venció. Elige o agrega otra tarjeta.`);
    return { cardId: card.id, brand: card.brand, funding: card.funding, last4: card.last4 };
  }
}
