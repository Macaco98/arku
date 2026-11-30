import type { PricingRule, SizeBand } from './types';

/**
 * Precios al cliente que fijó Bernardo «de momento» (2026-11-30): S $40, M $60, L $80.
 * Reemplazan a los de demostración del 2026-11-09. XL no tiene tarifa automática: el profesional
 * y el cliente acuerdan el precio antes de empezar.
 * El nombre DEMO_PRICING se mantiene para no tocar a quienes lo usan.
 */
export const DEMO_PRICING: PricingRule = {
  version: 'bernardo-2026-11-30',
  arkuMinimumCents: 4000,
  isDemo: false,
  tariffs: [
    { sizeBand: 'S', amountCents: 4000 },
    { sizeBand: 'M', amountCents: 6000 },
    { sizeBand: 'L', amountCents: 8000 },
  ],
};

/**
 * DEMO: importe con que se simula el fin de una revisión manual mientras no
 * exista el panel de Arku. No es una tarifa real.
 */
export const DEMO_REVIEW_TARIFFS: Record<SizeBand, number> = {
  S: 4000,
  M: 6000,
  L: 8000,
  XL: 10000,
};

/** Texto orientativo por banda. Los umbrales son hipótesis configurables. */
export const SIZE_BAND_LABELS: Record<SizeBand, string> = {
  S: 'Hasta 50 m²',
  M: '51–100 m²',
  L: '101–200 m²',
  XL: 'Más de 200 m²',
};
