import { clientPriceFromProvider, providerPriceFromClient } from './booking';
import type { Cents, PricingRule, SizeBand } from './types';

/**
 * Lo que recibe el profesional por jardín (Bernardo, 2026-11-30): S $40, M $60, L $80.
 * El cliente paga eso más el 10 % de Arku, redondeado a 0 o 5: S $45, M $65, L $90.
 * XL se reserva con un precio de referencia «desde» $90 (la tarifa de L) y el profesional propone
 * el precio final en el sitio, antes de empezar (Bernardo, 2026-11-30).
 */
export const PROVIDER_TARIFFS_CENTS: Record<SizeBand, Cents> = { S: 4000, M: 6000, L: 8000, XL: 8000 };

/** Tarifas al cliente, calculadas desde las del profesional. El nombre DEMO_PRICING se mantiene. */
export const DEMO_PRICING: PricingRule = {
  version: 'bernardo-2026-11-30-pro-mas-10',
  arkuMinimumCents: 4500,
  isDemo: false,
  tariffs: (['S', 'M', 'L', 'XL'] as const).map((sizeBand) => ({ sizeBand, amountCents: clientPriceFromProvider(PROVIDER_TARIFFS_CENTS[sizeBand]) })),
  providerTariffs: PROVIDER_TARIFFS_CENTS,
};

/** Lo que recibe el profesional por una reserva: su tarifa si el precio salió de ella; si no, el precio sin el 10 %. */
export function providerPriceForQuote(sizeBand: SizeBand, clientCents: Cents): Cents {
  const tariff = PROVIDER_TARIFFS_CENTS[sizeBand];
  return tariff !== undefined && clientPriceFromProvider(tariff) === clientCents ? tariff : providerPriceFromClient(clientCents);
}

/**
 * DEMO: importe con que se simula el fin de una revisión manual mientras no
 * exista el panel de Arku. No es una tarifa real.
 */
export const DEMO_REVIEW_TARIFFS: Record<SizeBand, number> = {
  S: 4500,
  M: 6500,
  L: 9000,
  XL: 11000,
};

/** Texto orientativo por banda. Los umbrales son hipótesis configurables. */
export const SIZE_BAND_LABELS: Record<SizeBand, string> = {
  S: 'Hasta 50 m²',
  M: '51–100 m²',
  L: '101–200 m²',
  XL: 'Más de 200 m²',
};
