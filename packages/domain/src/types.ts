/** Banda de tamaño del jardín. Los umbrales en m² son hipótesis configurables (doc maestro §7). */
export type SizeBand = 'S' | 'M' | 'L' | 'XL';
export const SIZE_BANDS: readonly SizeBand[] = ['S', 'M', 'L', 'XL'];

export type QuoteRoute = 'automatic' | 'manual_review';

export type ISODate = string;
export type Cents = number;

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  /** Cédula ecuatoriana validada (10 dígitos). */
  idNumber: string;
  /** Celular verificado por SMS, formato 09XXXXXXXX. */
  phone: string;
  createdAt: ISODate;
}

/** Etiquetas de dirección (Bernardo, 2026-11-30). Con «Otro», el cliente escribe la suya. */
export type AddressLabel = 'Casa' | 'Apartamento' | 'Oficina' | 'Finca' | 'Otro';
export const ADDRESS_LABELS: readonly AddressLabel[] = ['Casa', 'Apartamento', 'Oficina', 'Finca', 'Otro'];
/** Etiquetas anteriores al 2026-11-30: siguen válidas en direcciones ya guardadas. */
export type LegacyAddressLabel = 'Trabajo' | 'Familia' | 'Otra';
export const LEGACY_ADDRESS_LABELS: readonly LegacyAddressLabel[] = ['Trabajo', 'Familia', 'Otra'];
export const MAX_CUSTOM_LABEL = 30;

/** Lo que se muestra como etiqueta: la que escribió el cliente si eligió «Otro». */
export function addressLabelText(a: { label: AddressLabel | LegacyAddressLabel; customLabel?: string }): string {
  return a.label === 'Otro' && a.customLabel?.trim() ? a.customLabel.trim() : a.label;
}

/** «Av. Interoceánica y Pampite»: así se arma la dirección con calle principal y secundaria. */
export function streetLine(mainStreet: string, crossStreet: string): string {
  return `${mainStreet.trim()} y ${crossStreet.trim()}`;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Address {
  id: string;
  customerId: string;
  label: AddressLabel | LegacyAddressLabel;
  /** Etiqueta escrita por el cliente cuando eligió «Otro». */
  customLabel?: string;
  /** Calle principal y calle secundaria (desde el 2026-11-30). Las direcciones anteriores solo tienen `line`. */
  mainStreet?: string;
  crossStreet?: string;
  /** Texto que se muestra: «Calle principal y calle secundaria». */
  line: string;
  reference?: string;
  /** Qué hacer al llegar: guardia, timbre, portón. Sirve para todos los jardines de esta dirección. */
  arrivalInstructions?: string;
  coordinates: Coordinates;
  /** Zona de cobertura que validó la dirección. */
  coverageZoneId: string;
  createdAt: ISODate;
}

export interface GardenPhoto {
  id: string;
  gardenId: string;
  /** Clave de almacenamiento privado. Nunca una URL pública. */
  storageKey: string;
  createdAt: ISODate;
}

export interface Garden {
  id: string;
  customerId: string;
  name: string;
  addressId: string;
  sizeBand: SizeBand;
  photos: GardenPhoto[];
  /** Notas propias de este jardín: mascotas, plantas delicadas, acceso al jardín. */
  accessNotes: string;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface CoverageZone {
  id: string;
  name: string;
  /** Polígono en pares [lng, lat]. */
  polygon: [number, number][];
}

export interface ProviderTariff {
  sizeBand: SizeBand;
  amountCents: Cents;
}

/** Configuración de precios versionada. */
export interface PricingRule {
  version: string;
  arkuMinimumCents: Cents;
  /** Tarifa del profesional por banda. En Sprint 01 es simulada. */
  tariffs: ProviderTariff[];
  /** true mientras los precios sean de demostración. */
  isDemo: boolean;
  /** Lo que recibe el profesional por tamaño, del que sale la tarifa al cliente. */
  providerTariffs?: Partial<Record<SizeBand, Cents>>;
}

export type QuoteStatus =
  | 'automatic' // precio calculado, listo para aceptar
  | 'pending_review' // en revisión manual de Arku
  | 'ready' // revisión manual terminada, precio listo
  | 'expired'
  | 'accepted'
  | 'declined';

/** Copia congelada del jardín al momento de cotizar. Editar el jardín no la cambia. */
export interface GardenSnapshot {
  gardenName: string;
  addressLine: string;
  sizeBand: SizeBand;
  photoCount: number;
  accessNotes: string;
  arrivalInstructions: string;
}

export interface QuotePrice {
  tariffCents: Cents;
  minimumCents: Cents;
  baseCents: Cents;
  /** Lo que recibe el profesional con las tarifas vigentes al cotizar. Sin esto se calcula desde el precio. */
  providerCents?: Cents;
  pricingVersion: string;
  isDemo: boolean;
}

export interface Quote {
  id: string;
  gardenId: string;
  customerId: string;
  route: QuoteRoute;
  status: QuoteStatus;
  snapshot: GardenSnapshot;
  price?: QuotePrice;
  createdAt: ISODate;
  expiresAt?: ISODate;
  /** Cuándo el cliente aceptó o rechazó el precio. */
  respondedAt?: ISODate;
}
