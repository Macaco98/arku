import type { Coordinates, CoverageZone } from './types';

export type CoverageResult =
  | { covered: true; zone: CoverageZone }
  | { covered: false };

/** La cobertura se valida con zonas administrables, nunca con texto libre (doc maestro §6). */
export interface CoverageService {
  check(point: Coordinates): Promise<CoverageResult>;
}

/** Punto dentro de polígono (ray casting). Polígono en pares [lng, lat]. */
export function pointInPolygon(point: Coordinates, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    const crosses =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * FIXTURES DE DESARROLLO. Rectángulos aproximados, no son los polígonos oficiales.
 * Los polígonos reales siguen pendientes (doc maestro §15, punto 9).
 */
export const FIXTURE_COVERAGE_ZONES: CoverageZone[] = [
  {
    id: 'zone-cumbaya',
    name: 'Cumbayá',
    polygon: [
      [-78.45, -0.225],
      [-78.415, -0.225],
      [-78.415, -0.18],
      [-78.45, -0.18],
    ],
  },
  {
    // Barrio de Cumbayá, en la ladera hacia Lumbisí. Dentro del rectángulo de Cumbayá: gana por ser más pequeño.
    id: 'zone-miravalle',
    name: 'Miravalle',
    polygon: [
      [-78.45, -0.225],
      [-78.435, -0.225],
      [-78.435, -0.205],
      [-78.45, -0.205],
    ],
  },
  {
    id: 'zone-tumbaco',
    name: 'Tumbaco',
    polygon: [
      [-78.415, -0.24],
      [-78.37, -0.24],
      [-78.37, -0.19],
      [-78.415, -0.19],
    ],
  },
  {
    id: 'zone-puembo',
    name: 'Puembo',
    polygon: [
      [-78.37, -0.21],
      [-78.33, -0.21],
      [-78.33, -0.15],
      [-78.37, -0.15],
    ],
  },
];

/** Área aproximada del polígono, para que un barrio dentro de una parroquia (Miravalle en Cumbayá) gane. */
function polygonArea(polygon: [number, number][]) {
  let sum = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) sum += (polygon[j]![0] + polygon[i]![0]) * (polygon[j]![1] - polygon[i]![1]);
  return Math.abs(sum / 2);
}

/** La zona que contiene el punto, la más pequeña si hay varias. */
export function zoneAt(point: Coordinates, zones: CoverageZone[]): CoverageZone | undefined {
  return zones.filter((z) => pointInPolygon(point, z.polygon)).sort((a, b) => polygonArea(a.polygon) - polygonArea(b.polygon))[0];
}

/** «Cumbayá, Miravalle, Tumbaco y Puembo». */
export function zoneNames(zones: CoverageZone[] = FIXTURE_COVERAGE_ZONES) {
  const names = zones.map((z) => z.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : (names[0] ?? '');
}

export class FixtureCoverageService implements CoverageService {
  constructor(private readonly zones: CoverageZone[] = FIXTURE_COVERAGE_ZONES) {}

  async check(point: Coordinates): Promise<CoverageResult> {
    const zone = zoneAt(point, this.zones);
    return zone ? { covered: true, zone } : { covered: false };
  }
}
