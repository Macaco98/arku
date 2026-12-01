import { zoneNames, type CoverageService } from './coverage';
import { buildQuote, completeManualReview, respondToQuote, withExpiry } from './quote';
import type { Repositories } from './repositories';
import {
  addressInputSchema,
  customerProfileSchema,
  gardenInputSchema,
  gardenUpdateSchema,
  MAX_PHOTOS_PER_GARDEN,
  phoneSchema,
  type AddressInput,
  type CustomerProfileInput,
  type GardenInput,
  type GardenUpdate,
} from './schemas';
import { streetLine, type Address, type Coordinates, type Customer, type Garden, type PricingRule, type Quote, type SizeBand } from './types';

export interface RegisterGardenInput {
  /** Dirección guardada o una nueva. */
  address: { addressId: string } | AddressInput;
  garden: Omit<GardenInput, 'addressId'>;
  /** Claves de almacenamiento privado de las fotos ya subidas. */
  photoKeys: string[];
}

/** D02 · Editar jardín: datos, fotos nuevas y fotos quitadas, en un solo guardado. */
export interface GardenEdits extends GardenUpdate {
  addPhotoKeys?: string[];
  removePhotoIds?: string[];
}

export class OutOfCoverageError extends Error {
  constructor() {
    super(`Por ahora atendemos solo en ${zoneNames()}.`);
    this.name = 'OutOfCoverageError';
  }
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} no encontrado`);
    this.name = 'NotFoundError';
  }
}

export interface ServiceDeps {
  repos: Repositories;
  coverage: CoverageService;
  /** Fijo, o leído en cada cotización (precios que el equipo cambia en el panel). */
  pricing: PricingRule | (() => Promise<PricingRule>);
  newId: () => string;
  now: () => Date;
}

/** Casos de uso de Sprint 01: registrar, guardar, editar, reutilizar y cotizar jardines. */
export class GardenService {
  constructor(private readonly deps: ServiceDeps) {}

  private async pricing(): Promise<PricingRule> {
    const p = this.deps.pricing;
    return typeof p === 'function' ? p() : p;
  }

  /** A03. Con backend, `id` es el del usuario que verificó su celular por SMS. */
  async registerCustomer(phoneInput: string, profile: CustomerProfileInput, id?: string): Promise<Customer> {
    const phone = phoneSchema.parse(phoneInput);
    const data = customerProfileSchema.parse(profile);
    const customer: Customer = { id: id ?? this.deps.newId(), phone, ...data, createdAt: this.deps.now().toISOString() };
    return this.deps.repos.customers.save(customer);
  }

  /** P01 · Datos personales: nombre, apellido y cédula. El celular no cambia aquí (se verifica por SMS). */
  async updateCustomerProfile(customerId: string, profile: CustomerProfileInput): Promise<Customer> {
    const customer = await this.deps.repos.customers.get(customerId);
    if (!customer) throw new NotFoundError('Cliente');
    const data = customerProfileSchema.parse(profile);
    return this.deps.repos.customers.save({ ...customer, ...data });
  }

  getCustomer(customerId: string) {
    return this.deps.repos.customers.get(customerId);
  }

  /** S03: aviso en vivo de cobertura mientras el cliente escribe o usa su ubicación. */
  checkCoverage(point: Coordinates) {
    return this.deps.coverage.check(point);
  }

  /** S03: la dirección solo se guarda si cae en una zona de cobertura. */
  async addAddress(customerId: string, input: AddressInput): Promise<Address> {
    const fields = await this.coveredAddress(input);
    const address: Address = { id: this.deps.newId(), customerId, ...fields, createdAt: this.deps.now().toISOString() };
    return this.deps.repos.addresses.save(address);
  }

  /**
   * P01 · Mis direcciones: corregir una dirección guardada. Vuelve a validar la cobertura.
   * Los jardines que la usan toman los datos nuevos; las cotizaciones existentes no cambian (copia congelada).
   */
  async updateAddress(customerId: string, addressId: string, input: AddressInput): Promise<Address> {
    const current = await this.requireAddress(customerId, addressId);
    const fields = await this.coveredAddress(input);
    return this.deps.repos.addresses.save({ id: current.id, customerId, ...fields, createdAt: current.createdAt });
  }

  /** Valida la dirección y su cobertura. Los opcionales vacíos no se guardan. */
  private async coveredAddress(input: AddressInput): Promise<Omit<Address, 'id' | 'customerId' | 'createdAt'>> {
    const data = addressInputSchema.parse(input);
    const coverage = await this.deps.coverage.check(data.coordinates);
    if (!coverage.covered) throw new OutOfCoverageError();
    return {
      label: data.label as Address['label'],
      ...(data.label === 'Otro' && data.customLabel ? { customLabel: data.customLabel } : {}),
      ...(data.mainStreet && data.crossStreet ? { mainStreet: data.mainStreet, crossStreet: data.crossStreet } : {}),
      line: data.mainStreet && data.crossStreet ? streetLine(data.mainStreet, data.crossStreet) : data.line,
      ...(data.reference ? { reference: data.reference } : {}),
      ...(data.arrivalInstructions ? { arrivalInstructions: data.arrivalInstructions } : {}),
      coordinates: data.coordinates,
      coverageZoneId: coverage.zone.id,
    };
  }

  listAddresses(customerId: string) {
    return this.deps.repos.addresses.list({ customerId });
  }

  /** S06: guardar nunca exige fotos, en ningún tamaño. */
  async createGarden(customerId: string, input: GardenInput): Promise<Garden> {
    const data = gardenInputSchema.parse(input);
    await this.requireAddress(customerId, data.addressId);
    const now = this.deps.now().toISOString();
    const garden: Garden = {
      id: this.deps.newId(),
      customerId,
      name: data.name,
      addressId: data.addressId,
      sizeBand: data.sizeBand as SizeBand,
      accessNotes: data.accessNotes,
      photos: [],
      createdAt: now,
      updatedAt: now,
    };
    return this.deps.repos.gardens.save(garden);
  }

  /** S06 · Guardar jardín: usa una dirección guardada o crea una nueva, y adjunta las fotos. */
  async registerGarden(customerId: string, input: RegisterGardenInput): Promise<Garden> {
    if (input.photoKeys.length > MAX_PHOTOS_PER_GARDEN) {
      throw new Error(`Puedes subir hasta ${MAX_PHOTOS_PER_GARDEN} fotos por jardín.`);
    }
    // Valida el jardín antes de crear la dirección, para no dejar direcciones huérfanas.
    gardenInputSchema.parse({ ...input.garden, addressId: 'pendiente' });
    const addressId =
      'addressId' in input.address
        ? (await this.requireAddress(customerId, input.address.addressId)).id
        : (await this.addAddress(customerId, input.address)).id;
    let garden = await this.createGarden(customerId, { ...input.garden, addressId });
    for (const key of input.photoKeys) garden = await this.addPhoto(customerId, garden.id, key);
    return garden;
  }

  /** D01: un jardín del cliente con su dirección. */
  async getGarden(customerId: string, gardenId: string): Promise<{ garden: Garden; address: Address }> {
    const garden = await this.requireGarden(customerId, gardenId);
    return { garden, address: await this.requireAddress(customerId, garden.addressId) };
  }

  /** Jardines del cliente, del más reciente al más antiguo. */
  async listGardens(customerId: string) {
    const gardens = await this.deps.repos.gardens.list({ customerId });
    return gardens.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** D02: editar cambia cotizaciones futuras, nunca las existentes. */
  async updateGarden(customerId: string, gardenId: string, changes: GardenUpdate): Promise<Garden> {
    const garden = await this.requireGarden(customerId, gardenId);
    const data = gardenUpdateSchema.parse(changes);
    if (data.addressId) await this.requireAddress(customerId, data.addressId);
    const updated: Garden = {
      ...garden,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.addressId !== undefined ? { addressId: data.addressId } : {}),
      ...(data.sizeBand !== undefined ? { sizeBand: data.sizeBand as SizeBand } : {}),
      ...(changes.accessNotes !== undefined ? { accessNotes: changes.accessNotes.trim() } : {}),
      updatedAt: this.deps.now().toISOString(),
    };
    return this.deps.repos.gardens.save(updated);
  }

  /** D02/D04: guarda todos los cambios. Las cotizaciones existentes no cambian (copia congelada). */
  async editGarden(customerId: string, gardenId: string, edits: GardenEdits): Promise<Garden> {
    const { addPhotoKeys = [], removePhotoIds = [], ...changes } = edits;
    const garden = await this.requireGarden(customerId, gardenId);
    const kept = garden.photos.filter((p) => !removePhotoIds.includes(p.id)).length;
    if (kept + addPhotoKeys.length > MAX_PHOTOS_PER_GARDEN) {
      throw new Error(`Puedes subir hasta ${MAX_PHOTOS_PER_GARDEN} fotos por jardín.`);
    }
    let updated = await this.updateGarden(customerId, gardenId, changes);
    for (const id of removePhotoIds) updated = await this.removePhoto(customerId, gardenId, id);
    for (const key of addPhotoKeys) updated = await this.addPhoto(customerId, gardenId, key);
    return updated;
  }

  /** S05: la subida real a almacenamiento privado ocurre antes; aquí solo se registra la clave. */
  async addPhoto(customerId: string, gardenId: string, storageKey: string): Promise<Garden> {
    const garden = await this.requireGarden(customerId, gardenId);
    if (garden.photos.length >= MAX_PHOTOS_PER_GARDEN) {
      throw new Error(`Puedes subir hasta ${MAX_PHOTOS_PER_GARDEN} fotos por jardín.`);
    }
    const now = this.deps.now().toISOString();
    const photo = { id: this.deps.newId(), gardenId, storageKey, createdAt: now };
    return this.deps.repos.gardens.save({ ...garden, photos: [...garden.photos, photo], updatedAt: now });
  }

  async removePhoto(customerId: string, gardenId: string, photoId: string): Promise<Garden> {
    const garden = await this.requireGarden(customerId, gardenId);
    const photos = garden.photos.filter((p) => p.id !== photoId);
    return this.deps.repos.gardens.save({ ...garden, photos, updatedAt: this.deps.now().toISOString() });
  }

  /** S07/S08 y R02: cotizar (o volver a cotizar) un jardín guardado. */
  async requestQuote(customerId: string, gardenId: string): Promise<Quote> {
    const garden = await this.requireGarden(customerId, gardenId);
    const address = await this.requireAddress(customerId, garden.addressId);
    const quote = buildQuote({ id: this.deps.newId(), garden, address, pricing: await this.pricing(), now: this.deps.now() });
    return this.deps.repos.quotes.save(quote);
  }

  async listQuotes(customerId: string, gardenId: string): Promise<Quote[]> {
    const now = this.deps.now();
    const quotes = await this.deps.repos.quotes.list({ customerId, gardenId });
    return quotes.map((q) => withExpiry(q, now));
  }

  /** S07/S08: una cotización, marcada como vencida si ya pasó su vigencia. */
  async getQuote(customerId: string, quoteId: string): Promise<Quote> {
    return withExpiry(await this.requireQuote(customerId, quoteId), this.deps.now());
  }

  /** La cotización más reciente de un jardín, si tiene alguna. */
  async latestQuote(customerId: string, gardenId: string): Promise<Quote | undefined> {
    // Al revés antes de ordenar: con la misma hora, gana la última guardada.
    const quotes = (await this.listQuotes(customerId, gardenId)).reverse();
    return quotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  }

  /** S07/S08: aceptar o rechazar un precio vigente. Aceptar no agenda ni cobra en Sprint 01. */
  async respondToQuote(customerId: string, quoteId: string, answer: 'accepted' | 'declined'): Promise<Quote> {
    const quote = await this.requireQuote(customerId, quoteId);
    return this.deps.repos.quotes.save(respondToQuote(quote, answer, this.deps.now()));
  }

  /**
   * Arku termina una revisión manual con un importe. Lo usará el panel de Arku;
   * mientras no exista, la app lo llama con importes de demostración.
   */
  async completeReview(quoteId: string, reviewedTariffCents: number): Promise<Quote> {
    const quote = await this.deps.repos.quotes.get(quoteId);
    if (!quote) throw new NotFoundError('Cotización');
    return this.deps.repos.quotes.save(completeManualReview(quote, reviewedTariffCents, await this.pricing(), this.deps.now()));
  }

  private async requireQuote(customerId: string, quoteId: string) {
    const quote = await this.deps.repos.quotes.get(quoteId);
    if (!quote || quote.customerId !== customerId) throw new NotFoundError('Cotización');
    return quote;
  }

  private async requireGarden(customerId: string, gardenId: string) {
    const garden = await this.deps.repos.gardens.get(gardenId);
    if (!garden || garden.customerId !== customerId) throw new NotFoundError('Jardín');
    return garden;
  }

  private async requireAddress(customerId: string, addressId: string) {
    const address = await this.deps.repos.addresses.get(addressId);
    if (!address || address.customerId !== customerId) throw new NotFoundError('Dirección');
    return address;
  }
}
