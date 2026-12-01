import {
  ecuadorClock,
  ecuadorMonth,
  finalPriceCents,
  isActiveBooking,
  isOpenBooking,
  providerPayBreakdown,
  ratingSummary,
  reviewerName,
  isFullyVerified,
  VERIFICATION_ORDER,
  type VerificationCheck,
  type Booking,
  type Provider,
  type RatingSummary,
  type ServiceWindow,
} from './booking';
import type { BookingRepositories, BookingService } from './booking-service';
import { FIXTURE_COVERAGE_ZONES } from './coverage';
import { NotFoundError } from './garden-service';
import type { Repositories } from './repositories';
import type { Address, Cents, CoverageZone, Customer, Garden } from './types';

/**
 * Panel de Arku (Arku Admin): lo que ve y hace el equipo de Arku. Lee todas las reservas, da de alta profesionales y resuelve problemas. En el piloto real
 * corre en el servidor con permisos de administrador; nunca en las apps de clientes o profesionales.
 */
export interface AdminDeps {
  gardens: Repositories;
  bookingRepos: BookingRepositories;
  bookings: BookingService;
  newId: () => string;
  now: () => Date;
  zones?: CoverageZone[];
}

export interface AdminBookingRow {
  booking: Booking;
  customerName: string;
  customerPhone?: string;
  providerName?: string;
  providerPhone?: string;
  zoneName: string;
}

export interface AdminOverview {
  today: string;
  /** Reservas abiertas para hoy. */
  todayBookings: AdminBookingRow[];
  /** Nadie aceptó o el profesional canceló: hay que buscar a otro. */
  unassigned: AdminBookingRow[];
  /** Ofertas esperando que el profesional responda. */
  awaitingCount: number;
  openIssues: number;
  month: AdminMonth;
}

/** Números del mes en Ecuador, solo con trabajos terminados. */
export interface AdminMonth {
  month: string;
  completed: number;
  /** Lo que pagaron los clientes por jardines y extras, sin propinas. */
  clientCents: Cents;
  /** Lo que reciben los profesionales por jardines y extras, sin propinas. */
  providerCents: Cents;
  /** Diferencia: lo que queda para Arku. */
  arkuCents: Cents;
  tipsCents: Cents;
}

export interface AdminProviderRow {
  provider: Provider;
  rating: RatingSummary;
  monthJobs: number;
  monthPayCents: Cents;
  upcomingJobs: number;
}

export interface ProviderInput {
  id?: string;
  firstName: string;
  lastName: string;
  phone: string;
  bio: string;
  yearsExperience: number;
  coverageZoneIds: string[];
  workDays: number[];
  windows: ServiceWindow[];
  verified: boolean;
  active: boolean;
  /** Comprobaciones hechas en la verificación presencial. Las seis son necesarias para marcarlo verificado. */
  verification?: VerificationCheck[];
  /** Últimos 4 dígitos de la cédula. */
  idLast4?: string;
  vehicle?: string;
}

export interface AdminCustomerRow {
  customer: Customer;
  gardens: number;
  bookings: number;
  lastBookingDate?: string;
}

export interface AdminCustomerDetail {
  customer: Customer;
  addresses: Address[];
  gardens: Garden[];
  bookings: AdminBookingRow[];
}

export class AdminService {
  constructor(private readonly deps: AdminDeps) {}

  private get zones() {
    return this.deps.zones ?? FIXTURE_COVERAGE_ZONES;
  }

  zoneName(zoneId: string) {
    return this.zones.find((z) => z.id === zoneId)?.name ?? 'Fuera de cobertura';
  }

  listZones(): CoverageZone[] {
    return this.zones;
  }

  async overview(): Promise<AdminOverview> {
    const today = ecuadorClock(this.deps.now()).date;
    const rows = await this.listBookings();
    const open = rows.filter((r) => isOpenBooking(r.booking));
    return {
      today,
      todayBookings: open.filter((r) => r.booking.date === today && isActiveBooking(r.booking)),
      unassigned: open.filter((r) => r.booking.status === 'reassignment_pending'),
      awaitingCount: open.filter((r) => r.booking.status === 'awaiting_acceptance').length,
      openIssues: rows.filter((r) => r.booking.issueReport?.status === 'open').length,
      month: this.monthNumbers(rows.map((r) => r.booking), ecuadorMonth(this.deps.now().toISOString())),
    };
  }

  private monthNumbers(bookings: Booking[], month: string): AdminMonth {
    const done = bookings.filter((b) => b.status === 'completed' && b.completedAt && ecuadorMonth(b.completedAt) === month);
    let clientCents = 0;
    let providerCents = 0;
    let tipsCents = 0;
    for (const b of done) {
      const pay = providerPayBreakdown(b);
      clientCents += b.finalPriceCents ?? finalPriceCents(b);
      providerCents += pay.workCents + pay.extrasCents;
      tipsCents += pay.tipCents;
    }
    return { month, completed: done.length, clientCents, providerCents, arkuCents: clientCents - providerCents, tipsCents };
  }

  /** Todas las reservas con nombres, las más recientes primero. */
  async listBookings(): Promise<AdminBookingRow[]> {
    const [bookings, customers, providers] = await Promise.all([this.deps.bookings.listAllBookings(), this.deps.gardens.customers.list(), this.deps.bookingRepos.providers.list()]);
    return bookings.map((b) => this.row(b, customers, providers));
  }

  async getBooking(bookingId: string): Promise<AdminBookingRow> {
    const booking = await this.deps.bookings.getAnyBooking(bookingId);
    const [customers, providers] = await Promise.all([this.deps.gardens.customers.list(), this.deps.bookingRepos.providers.list()]);
    return this.row(booking, customers, providers);
  }

  private row(booking: Booking, customers: Customer[], providers: Provider[]): AdminBookingRow {
    const c = customers.find((x) => x.id === booking.customerId);
    const p = providers.find((x) => x.id === booking.providerId);
    return {
      booking,
      customerName: c ? `${c.firstName} ${c.lastName}` : 'Cliente',
      customerPhone: c?.phone,
      providerName: p ? `${p.firstName} ${p.lastName}` : undefined,
      providerPhone: p?.phone,
      zoneName: this.zoneName(booking.coverageZoneId),
    };
  }

  // ── Profesionales ──

  async listProviders(): Promise<AdminProviderRow[]> {
    const [providers, bookings, reviews] = await Promise.all([this.deps.bookingRepos.providers.list(), this.deps.bookings.listAllBookings(), this.deps.bookingRepos.reviews.list()]);
    const month = ecuadorMonth(this.deps.now().toISOString());
    return providers
      .map((provider) => {
        const mine = bookings.filter((b) => b.providerId === provider.id);
        const done = mine.filter((b) => b.status === 'completed' && b.completedAt && ecuadorMonth(b.completedAt) === month);
        return {
          provider,
          rating: ratingSummary(reviews.filter((r) => r.providerId === provider.id)),
          monthJobs: done.length,
          monthPayCents: done.reduce((sum, b) => sum + providerPayBreakdown(b).totalCents, 0),
          upcomingJobs: mine.filter((b) => b.status === 'confirmed').length,
        };
      })
      .sort((a, b) => Number(b.provider.active) - Number(a.provider.active) || a.provider.firstName.localeCompare(b.provider.firstName));
  }

  async getProvider(providerId: string): Promise<AdminProviderRow> {
    const row = (await this.listProviders()).find((r) => r.provider.id === providerId);
    if (!row) throw new NotFoundError('Profesional');
    return row;
  }

  /** Alta o edición de un profesional. Solo entra a Arku Pro si está activo y verificado. */
  async saveProvider(input: ProviderInput): Promise<Provider> {
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const phone = input.phone.replace(/\D/g, '');
    if (firstName.length < 2 || lastName.length < 2) throw new Error('Escribe nombre y apellido.');
    if (!/^09\d{8}$/.test(phone)) throw new Error('El celular debe tener 10 dígitos y empezar con 09.');
    if (!input.coverageZoneIds.length || input.coverageZoneIds.some((z) => !this.zones.some((x) => x.id === z))) throw new Error('Elige al menos una zona.');
    if (!input.workDays.length || input.workDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error('Elige al menos un día de trabajo.');
    if (!input.windows.length) throw new Error('Elige al menos una franja.');
    if (!Number.isInteger(input.yearsExperience) || input.yearsExperience < 0 || input.yearsExperience > 60) throw new Error('Años de experiencia inválidos.');
    const all = await this.deps.bookingRepos.providers.list();
    if (all.some((p) => p.phone === phone && p.id !== input.id)) throw new Error('Ya hay un profesional con ese celular.');
    const verification = VERIFICATION_ORDER.filter((c) => input.verification?.includes(c));
    if (input.verified && !isFullyVerified({ verification })) throw new Error('Para marcarlo verificado, completa las seis comprobaciones.');
    const idLast4 = (input.idLast4 ?? '').trim();
    if (idLast4 && !/^\d{4}$/.test(idLast4)) throw new Error('Escribe solo los últimos 4 dígitos de la cédula.');
    const vehicle = (input.vehicle ?? '').trim().slice(0, 60);
    const existing = input.id ? all.find((p) => p.id === input.id) : undefined;
    if (input.id && !existing) throw new NotFoundError('Profesional');
    if (existing?.active && !input.active) await this.assertNoUpcoming(existing.id);
    const now = this.deps.now().toISOString();
    return this.deps.bookingRepos.providers.save({
      ...(existing ?? { id: this.deps.newId(), jobsCompleted: 0, skills: ['Corte de césped', 'Poda', 'Deshierbe'] }),
      firstName,
      lastName,
      phone,
      bio: input.bio.trim().slice(0, 300),
      yearsExperience: input.yearsExperience,
      coverageZoneIds: [...new Set(input.coverageZoneIds)],
      workDays: [...new Set(input.workDays)].sort(),
      windows: [...new Set(input.windows)],
      verifiedAt: input.verified ? (existing?.verifiedAt ?? now) : undefined,
      verification,
      idLast4: idLast4 || undefined,
      vehicle: vehicle || undefined,
      active: input.active,
    });
  }

  async setProviderActive(providerId: string, active: boolean): Promise<Provider> {
    const provider = await this.deps.bookingRepos.providers.get(providerId);
    if (!provider) throw new NotFoundError('Profesional');
    if (!active) await this.assertNoUpcoming(providerId);
    if (active && !provider.verifiedAt) throw new Error('Marca al profesional como verificado antes de activarlo.');
    return this.deps.bookingRepos.providers.save({ ...provider, active });
  }

  private async assertNoUpcoming(providerId: string) {
    const upcoming = (await this.deps.bookings.listAllBookings()).filter((b) => b.providerId === providerId && (b.status === 'confirmed' || b.status === 'awaiting_acceptance'));
    if (upcoming.length) throw new Error(`Tiene ${upcoming.length === 1 ? '1 trabajo pendiente' : `${upcoming.length} trabajos pendientes`}. Reasígnalos antes de desactivarlo.`);
  }

  // ── Clientes ──

  async listCustomers(): Promise<AdminCustomerRow[]> {
    const [customers, gardens, bookings] = await Promise.all([this.deps.gardens.customers.list(), this.deps.gardens.gardens.list(), this.deps.bookingRepos.bookings.list()]);
    return customers
      .map((customer) => {
        const mine = bookings.filter((b) => b.customerId === customer.id);
        return { customer, gardens: gardens.filter((g) => g.customerId === customer.id).length, bookings: mine.length, lastBookingDate: mine.map((b) => b.date).sort().at(-1) };
      })
      .sort((a, b) => (b.lastBookingDate ?? '').localeCompare(a.lastBookingDate ?? '') || a.customer.firstName.localeCompare(b.customer.firstName));
  }

  async getCustomer(customerId: string): Promise<AdminCustomerDetail> {
    const customer = await this.deps.gardens.customers.get(customerId);
    if (!customer) throw new NotFoundError('Cliente');
    const [addresses, gardens, rows] = await Promise.all([this.deps.gardens.addresses.list({ customerId }), this.deps.gardens.gardens.list({ customerId }), this.listBookings()]);
    return { customer, addresses, gardens, bookings: rows.filter((r) => r.booking.customerId === customerId) };
  }

  // ── Problemas reportados ──

  /** Reservas con un problema reportado: abiertos primero. */
  async listIssues(): Promise<AdminBookingRow[]> {
    return (await this.listBookings())
      .filter((r) => r.booking.issueReport)
      .sort((a, b) => Number(b.booking.issueReport!.status === 'open') - Number(a.booking.issueReport!.status === 'open') || b.booking.issueReport!.createdAt.localeCompare(a.booking.issueReport!.createdAt));
  }
}

/** «Ana P.»: nombre corto para listas. */
export const shortName = reviewerName;
