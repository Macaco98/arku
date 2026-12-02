/**
 * Precios y zonas que el equipo de Arku cambia desde el panel (A16), sin publicar una versión nueva.
 * Las cotizaciones guardan el precio con que salieron: un cambio vale solo para cotizaciones nuevas.
 */
import { clientPriceFromProvider } from './booking';
import { FIXTURE_COVERAGE_ZONES, zoneAt, type CoverageResult, type CoverageService } from './coverage';
import { PROVIDER_TARIFFS_CENTS } from './pricing-demo';
import { StorageRepository, type KeyValueStorage, type Repository } from './repositories';
import type { Cents, CoverageZone, ISODate, PricingRule, SizeBand } from './types';

/** Tamaños con precio fijo. XL usa el de L como precio «desde» y se acuerda en el sitio. */
export type FixedSizeBand = 'S' | 'M' | 'L';
export const FIXED_SIZE_BANDS: FixedSizeBand[] = ['S', 'M', 'L'];

export interface ServiceSettings {
  id: 'current';
  /** Lo que recibe el profesional por jardín. El cliente paga esto más el 10 %, redondeado a 0 o 5. */
  providerTariffsCents: Record<FixedSizeBand, Cents>;
  /** Zonas apagadas: no aceptan direcciones ni postulaciones nuevas. */
  inactiveZoneIds: string[];
  updatedAt?: ISODate;
  /** «Daniela R.» */
  updatedBy?: string;
}

export const DEFAULT_SERVICE_SETTINGS: ServiceSettings = {
  id: 'current',
  providerTariffsCents: { S: PROVIDER_TARIFFS_CENTS.S, M: PROVIDER_TARIFFS_CENTS.M, L: PROVIDER_TARIFFS_CENTS.L },
  inactiveZoneIds: [],
};

/** Límites para evitar errores de tipeo: de $10 a $500 por jardín, en dólares enteros. */
export const MIN_PROVIDER_TARIFF_CENTS = 1000;
export const MAX_PROVIDER_TARIFF_CENTS = 50000;

export function providerTariffErrors(t: Record<FixedSizeBand, Cents>): Partial<Record<FixedSizeBand, string>> {
  const errors: Partial<Record<FixedSizeBand, string>> = {};
  for (const band of FIXED_SIZE_BANDS) {
    const v = t[band];
    if (!Number.isInteger(v) || v % 100 !== 0) errors[band] = 'Escribe un valor en dólares enteros.';
    else if (v < MIN_PROVIDER_TARIFF_CENTS || v > MAX_PROVIDER_TARIFF_CENTS) errors[band] = 'Debe estar entre $10 y $500.';
  }
  if (!errors.M && !errors.S && t.M < t.S) errors.M = 'Un jardín M no puede pagar menos que uno S.';
  if (!errors.L && !errors.M && t.L < t.M) errors.L = 'Un jardín L no puede pagar menos que uno M.';
  return errors;
}

/** Tarifas al cliente (precio del profesional + 10 %, redondeado) a partir de los ajustes. */
/** «Desde $45»: el precio al cliente del tamaño más barato, para la bienvenida. */
export function startingPriceCents(s: ServiceSettings = DEFAULT_SERVICE_SETTINGS): Cents {
  return clientPriceFromProvider(Math.min(...FIXED_SIZE_BANDS.map((b) => s.providerTariffsCents[b])));
}

export function pricingFromSettings(s: ServiceSettings): PricingRule {
  const provider = (band: SizeBand) => s.providerTariffsCents[band === 'XL' ? 'L' : band];
  return {
    version: s.updatedAt ? `panel-${s.updatedAt}` : 'bernardo-2026-11-30-pro-mas-10',
    arkuMinimumCents: clientPriceFromProvider(s.providerTariffsCents.S),
    isDemo: false,
    tariffs: (['S', 'M', 'L', 'XL'] as const).map((sizeBand) => ({ sizeBand, amountCents: clientPriceFromProvider(provider(sizeBand)) })),
    providerTariffs: { S: provider('S'), M: provider('M'), L: provider('L'), XL: provider('XL') },
  };
}

/** Todas las zonas, con si están encendidas. */
export function zonesWithStatus(s: ServiceSettings, zones: CoverageZone[] = FIXTURE_COVERAGE_ZONES) {
  return zones.map((zone) => ({ zone, active: !s.inactiveZoneIds.includes(zone.id) }));
}

export function activeZones(s: ServiceSettings, zones: CoverageZone[] = FIXTURE_COVERAGE_ZONES): CoverageZone[] {
  return zones.filter((z) => !s.inactiveZoneIds.includes(z.id));
}

export async function loadSettings(repo: Repository<ServiceSettings>): Promise<ServiceSettings> {
  const saved = await repo.get('current');
  return saved ? { ...DEFAULT_SERVICE_SETTINGS, ...saved, providerTariffsCents: { ...DEFAULT_SERVICE_SETTINGS.providerTariffsCents, ...saved.providerTariffsCents } } : DEFAULT_SERVICE_SETTINGS;
}

/**
 * Cobertura con las zonas encendidas en el panel. Si la dirección cae en una zona apagada,
 * queda fuera de cobertura (no cae en la zona vecina).
 */
export class SettingsCoverageService implements CoverageService {
  constructor(
    private readonly settings: () => Promise<ServiceSettings>,
    private readonly zones: CoverageZone[] = FIXTURE_COVERAGE_ZONES,
  ) {}

  async check(point: { lat: number; lng: number }): Promise<CoverageResult> {
    const zone = zoneAt(point, this.zones);
    if (!zone) return { covered: false };
    const s = await this.settings();
    return s.inactiveZoneIds.includes(zone.id) ? { covered: false } : { covered: true, zone };
  }
}

export function createDevSettingsRepository(storage: KeyValueStorage): Repository<ServiceSettings> {
  return new StorageRepository<ServiceSettings>(storage, 'arku.dev.v1.settings');
}

/** Cobertura y precios que leen los ajustes del panel, para GardenService. */
export function settingsSources(repo: Repository<ServiceSettings>) {
  return { coverage: new SettingsCoverageService(() => loadSettings(repo)), pricing: async () => pricingFromSettings(await loadSettings(repo)) };
}
