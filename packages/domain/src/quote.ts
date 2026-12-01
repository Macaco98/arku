import { assertCents } from './money';
import type {
  Address,
  Cents,
  Garden,
  GardenSnapshot,
  PricingRule,
  Quote,
  QuoteRoute,
  SizeBand,
} from './types';

const HOUR_MS = 3_600_000;
/** Vigencia provisional de una cotización con precio. Pendiente de definir. */
export const DEFAULT_QUOTE_VALIDITY_HOURS = 72;

/**
 * S, M y XL salen con precio al instante (XL como precio «desde», que el profesional confirma en el sitio).
 * L sin fotos queda pendiente hasta que el cliente suba una foto. Arku no revisa precios a mano
 * (Bernardo, 2026-11-30; reemplaza el doc maestro §7).
 */
export function determineQuoteRoute(size: SizeBand, photoCount: number): QuoteRoute {
  if (!Number.isInteger(photoCount) || photoCount < 0) {
    throw new Error(`Número de fotos inválido: ${photoCount}`);
  }
  if (size === 'L' && photoCount === 0) return 'manual_review';
  return 'automatic';
}

/** base = máx(tarifa del profesional, mínimo de Arku). Nunca se multiplica por m². */
export function basePriceCents(providerBandTariffCents: Cents, arkuMinimumCents: Cents): Cents {
  assertCents(providerBandTariffCents);
  assertCents(arkuMinimumCents);
  return Math.max(providerBandTariffCents, arkuMinimumCents);
}

export function tariffFor(pricing: PricingRule, size: SizeBand): Cents {
  const tariff = pricing.tariffs.find((t) => t.sizeBand === size);
  if (!tariff) throw new Error(`No hay tarifa automática para la banda ${size}`);
  return tariff.amountCents;
}

export function snapshotGarden(garden: Garden, address: Address): GardenSnapshot {
  return {
    gardenName: garden.name,
    addressLine: address.line,
    sizeBand: garden.sizeBand,
    photoCount: garden.photos.length,
    accessNotes: garden.accessNotes,
    arrivalInstructions: address.arrivalInstructions ?? '',
  };
}

/** `providerCents`: lo que recibe el profesional, si el precio salió de su tarifa. Queda guardado en la cotización. */
function priceFor(tariffCents: Cents, pricing: PricingRule, sizeBand: SizeBand) {
  const provider = pricing.providerTariffs?.[sizeBand];
  const fromTariff = provider !== undefined && pricing.tariffs.some((t) => t.sizeBand === sizeBand && t.amountCents === tariffCents);
  return {
    tariffCents,
    ...(fromTariff ? { providerCents: provider } : {}),
    minimumCents: pricing.arkuMinimumCents,
    baseCents: basePriceCents(tariffCents, pricing.arkuMinimumCents),
    pricingVersion: pricing.version,
    isDemo: pricing.isDemo,
  };
}

export interface BuildQuoteInput {
  id: string;
  garden: Garden;
  address: Address;
  pricing: PricingRule;
  now: Date;
  validityHours?: number;
}

/** Crea una cotización con una copia congelada del jardín. */
export function buildQuote({
  id,
  garden,
  address,
  pricing,
  now,
  validityHours = DEFAULT_QUOTE_VALIDITY_HOURS,
}: BuildQuoteInput): Quote {
  if (address.id !== garden.addressId) throw new Error('La dirección no corresponde al jardín');
  const snapshot = snapshotGarden(garden, address);
  const route = determineQuoteRoute(snapshot.sizeBand, snapshot.photoCount);
  const base = {
    id,
    gardenId: garden.id,
    customerId: garden.customerId,
    route,
    snapshot,
    createdAt: now.toISOString(),
  };

  if (route === 'manual_review') return { ...base, status: 'pending_review' };

  return {
    ...base,
    status: 'automatic',
    expiresAt: new Date(now.getTime() + validityHours * HOUR_MS).toISOString(),
    price: priceFor(tariffFor(pricing, snapshot.sizeBand), pricing, snapshot.sizeBand),
  };
}

/** Arku termina la revisión manual con un importe que el cliente debe aceptar. */
export function completeManualReview(
  quote: Quote,
  reviewedTariffCents: Cents,
  pricing: PricingRule,
  now: Date,
  validityHours = DEFAULT_QUOTE_VALIDITY_HOURS,
): Quote {
  if (quote.status !== 'pending_review') throw new Error('La cotización no está en revisión manual');
  return {
    ...quote,
    status: 'ready',
    expiresAt: new Date(now.getTime() + validityHours * HOUR_MS).toISOString(),
    price: priceFor(reviewedTariffCents, pricing, quote.snapshot.sizeBand),
  };
}

/** Devuelve la cotización como vencida si su vigencia ya pasó. */
export function withExpiry(quote: Quote, now: Date): Quote {
  const open = quote.status === 'automatic' || quote.status === 'ready';
  if (open && quote.expiresAt && new Date(quote.expiresAt) <= now) {
    return { ...quote, status: 'expired' };
  }
  return quote;
}

/** El cliente solo puede responder a un precio vigente. */
export function respondToQuote(quote: Quote, answer: 'accepted' | 'declined', now: Date): Quote {
  const current = withExpiry(quote, now);
  if (current.status === 'expired') throw new Error('Esta cotización ya no está vigente.');
  if (current.status !== 'automatic' && current.status !== 'ready') {
    throw new Error('Esta cotización todavía no tiene un precio para aceptar.');
  }
  return { ...current, status: answer, respondedAt: now.toISOString() };
}
