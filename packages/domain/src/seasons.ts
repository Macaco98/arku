/**
 * Consejos de temporada para Cumbayá y Tumbaco (tanda 1, 2026-12-02). Son consejos generales de
 * cuidado, no reglas del servicio: en la sierra de Ecuador llueve más de octubre a mayo y el verano
 * (seco y con viento) va de junio a septiembre.
 */
export interface SeasonTip {
  id: 'verano' | 'inicio-lluvias' | 'lluvias-suaves' | 'lluvias-fuertes';
  title: string;
  text: string;
}

const TIPS: Record<SeasonTip['id'], SeasonTip> = {
  verano: {
    id: 'verano',
    title: 'Verano: seco y con viento',
    text: 'Riega temprano en la mañana o al atardecer y deja el césped un poco más alto para que no se queme.',
  },
  'inicio-lluvias': {
    id: 'inicio-lluvias',
    title: 'Empiezan las lluvias',
    text: 'El césped crece más rápido. Un mantenimiento cada 2 a 3 semanas lo mantiene parejo.',
  },
  'lluvias-suaves': {
    id: 'lluvias-suaves',
    title: 'Lluvias intermitentes',
    text: 'Buen momento para deshierbar antes de que la maleza se extienda y para una poda ligera.',
  },
  'lluvias-fuertes': {
    id: 'lluvias-fuertes',
    title: 'Temporada de más lluvia',
    text: 'El césped y la maleza crecen rápido. Reserva con tiempo; si llueve ese día, puedes proponer otra fecha sin costo.',
  },
};

/** Consejo para la fecha dada (YYYY-MM-DD, hora de Ecuador). */
export function seasonTip(date: string): SeasonTip {
  const month = Number(date.slice(5, 7));
  if (month >= 6 && month <= 9) return TIPS.verano;
  if (month === 10 || month === 11) return TIPS['inicio-lluvias'];
  if (month === 12 || month <= 2) return TIPS['lluvias-suaves'];
  return TIPS['lluvias-fuertes'];
}
