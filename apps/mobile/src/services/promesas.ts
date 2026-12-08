import { DAMAGE_COVERAGE_PERCENT, GUARANTEE_DAYS } from '@arku/domain';
import type { IconName } from '@arku/app-ui';

/** Lo que Arku le promete al cliente. Mismo texto en «Qué incluye», el resumen y la reserva. */
export const GARANTIA = {
  icon: 'refresh' as IconName,
  title: 'Bien hecho o lo volvemos a hacer',
  text: `Si algo no quedó bien, avísanos hasta ${GUARANTEE_DAYS} días después de la visita y lo arreglamos sin costo.`,
};

/** Protección por daños (Bernardo, 2026-12-08): Arku paga el 100 %. */
export const PROTECCION = {
  icon: 'shield' as IconName,
  title: 'Protección por daños',
  text: `Si el profesional daña o pierde algo durante la visita, Arku paga el ${DAMAGE_COVERAGE_PERCENT} % de la reparación o reposición.`,
};
