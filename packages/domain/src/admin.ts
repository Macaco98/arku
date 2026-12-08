import {
  ecuadorClock,
  ecuadorMonth,
  serviceChargeCents,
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
import { approvalBlockers, approvalErrors, INTERVIEW_PLACES, isOpenApplication, MAX_APPLICATION_NOTE, type ApprovalInput, type Interview, type ProviderApplication } from './applications';
import { assertCan, PermissionError, emailError, memberName, normalizeEmail, TEAM_ROLES, type TeamAuthService, type TeamMember, type TeamRole } from './team';
import { FIXTURE_COVERAGE_ZONES } from './coverage';
import { clientPriceFromProvider } from './booking';
import { providerQuality, weeklyReport } from './reports';
import { FIXED_SIZE_BANDS, loadSettings, providerTariffErrors, zonesWithStatus, type FixedSizeBand, type ServiceSettings } from './settings';
import { filterActivity, MAX_ACTIVITY_DETAIL, type ActivityArea, type ActivityEntry, type ActivityFilter, type ActivityTargetKind } from './activity';
import { formatUSD } from './money';
import { providerCalendar, shortDayLabel, zoneCalendar, type ProviderCalendarRow, type ZoneCalendarRow } from './calendar';
import { searchAdmin, type SearchGroup } from './search';
import {
  accountLabel,
  chargeStatus,
  payoutAccountErrors,
  payoutAccountMoved,
  payoutReferenceError,
  type PayoutAccount,
  type PayoutAccountInput,
  type ProviderCharge,
  type ProviderPayout,
} from './payouts';
import { NotFoundError } from './garden-service';
import type { Repositories } from './repositories';
import type { Address, Cents, CoverageZone, Customer, Garden } from './types';
import { waitlistSummary } from './waitlist';
import type { Invoice } from './invoices';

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
  /** Quién del equipo está usando el panel. Las acciones de administrador lo exigen. */
  actor?: TeamMember;
  /** Contraseñas del equipo. Sin esto, el panel no puede dar contraseñas temporales. */
  teamAuth?: TeamAuthService;
}

export interface TeamMemberInput {
  id?: string;
  firstName: string;
  lastName: string;
  email: string;
  role: TeamRole;
}

export interface AdminBookingRow {
  booking: Booking;
  customerName: string;
  customerPhone?: string;
  providerName?: string;
  providerPhone?: string;
  zoneName: string;
  /** Factura electrónica de la visita, si ya se cobró. */
  invoice?: Invoice;
}

/** Fila de «Facturas» en Arku Admin. */
export interface AdminInvoiceRow {
  invoice: Invoice;
  customerName: string;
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
  /** Postulaciones a Arku Pro que nadie ha llamado todavía. */
  newApplications: number;
  /** Profesionales con dinero acreditado que falta transferirles. */
  payoutsDue: number;
  /** Profesionales activos con alguna alerta de calidad. */
  qualityAlerts: number;
  month: AdminMonth;
}

/** Un cobro con lo que hace falta para reconocerlo en la lista. */
export interface AdminChargeRow {
  charge: ProviderCharge;
  gardenName: string;
  customerName: string;
  providerName: string;
}

/** Lo que Arku le debe a un profesional: cobros acreditados que aún no se le transfieren. */
export interface AdminPayoutDue {
  provider: Provider;
  account?: PayoutAccount;
  charges: AdminChargeRow[];
  totalCents: Cents;
}

/** A14 · Pagos a profesionales. */
export interface AdminPayoutsBoard {
  /** Acreditado y por transferir, por profesional. Los de mayor monto primero. */
  due: AdminPayoutDue[];
  dueCents: Cents;
  /** Cobrado al cliente, esperando a que el procesador lo acredite. El más antiguo primero. */
  waiting: AdminChargeRow[];
  waitingCents: Cents;
  /** Pagos hechos, el más reciente primero. */
  paid: (ProviderPayout & { providerName: string })[];
  paidThisMonthCents: Cents;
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

  /** El mismo panel, actuando como una persona del equipo. */
  withActor(actor: TeamMember): AdminService {
    return new AdminService({ ...this.deps, actor });
  }

  get actor(): TeamMember | undefined {
    return this.deps.actor;
  }

  private get actorName() {
    return this.deps.actor ? memberName(this.deps.actor) : 'Equipo de Arku';
  }

  // ── Registro de actividad ──

  /** Deja constancia de lo que hizo la persona del equipo. Nunca guarda contraseñas ni números de cuenta. */
  private async log(area: ActivityArea, summary: string, target?: { kind: ActivityTargetKind; id: string }, detail?: string) {
    await this.deps.bookingRepos.activity.save({
      id: this.deps.newId(),
      at: this.deps.now().toISOString(),
      area,
      actorId: this.deps.actor?.id,
      actorName: this.actorName,
      summary,
      detail: detail?.trim().slice(0, MAX_ACTIVITY_DETAIL) || undefined,
      target,
    });
  }

  /** A15 · Lo que hizo el equipo, lo más reciente primero. */
  async listActivity(filter: ActivityFilter = {}): Promise<ActivityEntry[]> {
    return filterActivity(await this.deps.bookingRepos.activity.list(), filter);
  }

  /** Para acciones de cualquier persona del equipo: exige haber entrado con una cuenta activa. */
  private assertSignedIn() {
    if (!this.deps.actor?.active) throw new PermissionError('Entra al panel con tu cuenta para hacer esto.');
  }

  // ── Equipo ──

  async getTeamMember(id: string): Promise<TeamMember> {
    const member = await this.deps.bookingRepos.team.get(id);
    if (!member) throw new NotFoundError('Persona del equipo');
    return member;
  }

  async listTeam(): Promise<TeamMember[]> {
    return (await this.deps.bookingRepos.team.list()).sort((a, b) => Number(b.active) - Number(a.active) || a.role.localeCompare(b.role) || a.firstName.localeCompare(b.firstName));
  }

  /**
   * Registra o cambia a una persona del equipo. A una persona nueva se le da una contraseña
   * temporal, que el administrador le entrega; al entrar, ella crea la suya.
   */
  async saveTeamMember(input: TeamMemberInput): Promise<{ member: TeamMember; temporaryPassword?: string }> {
    assertCan(this.deps.actor, 'manageTeam');
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const email = normalizeEmail(input.email);
    if (firstName.length < 2 || lastName.length < 2) throw new Error('Escribe nombre y apellido.');
    const badEmail = emailError(email);
    if (badEmail) throw new Error(badEmail);
    if (!TEAM_ROLES[input.role]) throw new Error('Elige un rol.');
    const all = await this.deps.bookingRepos.team.list();
    if (all.some((m) => m.email === email && m.id !== input.id)) throw new Error('Ya hay una persona del equipo con ese correo.');
    const existing = input.id ? all.find((m) => m.id === input.id) : undefined;
    if (input.id && !existing) throw new NotFoundError('Persona del equipo');
    if (existing?.role === 'admin' && input.role !== 'admin') this.assertAnotherAdmin(all, existing.id);
    if (!existing && !this.deps.teamAuth) throw new Error('No se pudo crear la contraseña temporal.');
    const member = await this.deps.bookingRepos.team.save({
      ...(existing ?? { id: this.deps.newId(), active: true, createdAt: this.deps.now().toISOString() }),
      firstName,
      lastName,
      email,
      role: input.role,
    });
    const who = `${firstName} ${lastName}`;
    if (existing) {
      const roleChanged = existing.role !== input.role;
      await this.log('access', roleChanged ? `Cambió el rol de ${who} a ${TEAM_ROLES[input.role].label}` : `Editó los datos de ${who}`, { kind: 'team', id: member.id }, existing.email !== email ? `Correo nuevo: ${email}` : undefined);
      return { member };
    }
    const temporaryPassword = await this.deps.teamAuth!.issueTemporaryPassword(member.id);
    await this.log('access', `Registró a ${who} como ${TEAM_ROLES[input.role].label}`, { kind: 'team', id: member.id }, `Correo: ${email}. Recibió una contraseña temporal.`);
    return { member, temporaryPassword };
  }

  /** Olvidó su contraseña: el administrador le da una temporal nueva. */
  async resetTeamPassword(id: string): Promise<string> {
    assertCan(this.deps.actor, 'manageTeam');
    if (!this.deps.teamAuth) throw new Error('No se pudo crear la contraseña temporal.');
    const member = await this.getTeamMember(id);
    const temp = await this.deps.teamAuth.issueTemporaryPassword(member.id);
    await this.log('access', `Restableció la contraseña de ${member.firstName} ${member.lastName}`, { kind: 'team', id: member.id });
    return temp;
  }

  async setTeamMemberActive(id: string, active: boolean): Promise<TeamMember> {
    assertCan(this.deps.actor, 'manageTeam');
    const all = await this.deps.bookingRepos.team.list();
    const member = all.find((m) => m.id === id);
    if (!member) throw new NotFoundError('Persona del equipo');
    if (!active && id === this.deps.actor?.id) throw new Error('No puedes quitarte el acceso a ti mismo.');
    if (!active && member.role === 'admin') this.assertAnotherAdmin(all, id);
    const saved = await this.deps.bookingRepos.team.save({ ...member, active });
    await this.log('access', active ? `Le dio acceso al panel a ${member.firstName} ${member.lastName}` : `Le quitó el acceso al panel a ${member.firstName} ${member.lastName}`, { kind: 'team', id });
    return saved;
  }

  private assertAnotherAdmin(all: TeamMember[], exceptId: string) {
    if (!all.some((m) => m.id !== exceptId && m.active && m.role === 'admin')) throw new Error('Arku necesita al menos un administrador activo.');
  }

  private get zones() {
    return this.deps.zones ?? FIXTURE_COVERAGE_ZONES;
  }

  zoneName(zoneId: string) {
    return this.zones.find((z) => z.id === zoneId)?.name ?? 'Fuera de cobertura';
  }

  listZones(): CoverageZone[] {
    return this.zones;
  }

  // ── Precios y zonas (A16) ──

  /** Tarifas del profesional, lo que paga el cliente y cada zona con si está encendida. */
  async getSettings() {
    const settings = await loadSettings(this.deps.bookingRepos.settings);
    const providers = await this.deps.bookingRepos.providers.list();
    return {
      settings,
      prices: FIXED_SIZE_BANDS.map((band) => ({ band, providerCents: settings.providerTariffsCents[band], clientCents: clientPriceFromProvider(settings.providerTariffsCents[band]) })),
      zones: zonesWithStatus(settings, this.zones).map(({ zone, active }) => ({ zone, active, providers: providers.filter((p) => p.active && p.coverageZoneIds.includes(zone.id)).length })),
      /** Dónde piden Arku fuera de cobertura («Avísame cuando lleguen»). */
      waitlist: waitlistSummary(await this.deps.bookingRepos.waitlist.list()),
    };
  }

  /** Cambia lo que recibe el profesional por S, M y L. Vale para las cotizaciones nuevas. */
  async saveProviderTariffs(tariffs: Record<FixedSizeBand, Cents>): Promise<ServiceSettings> {
    assertCan(this.deps.actor, 'editSettings');
    const first = Object.values(providerTariffErrors(tariffs))[0];
    if (first) throw new Error(first);
    const current = await loadSettings(this.deps.bookingRepos.settings);
    const changed = FIXED_SIZE_BANDS.filter((b) => current.providerTariffsCents[b] !== tariffs[b]);
    if (!changed.length) return current;
    const saved = await this.deps.bookingRepos.settings.save({ ...current, providerTariffsCents: { S: tariffs.S, M: tariffs.M, L: tariffs.L }, updatedAt: this.deps.now().toISOString(), updatedBy: this.actorName });
    const line = (b: FixedSizeBand) => `${b}: ${formatUSD(current.providerTariffsCents[b])} → ${formatUSD(tariffs[b])} (cliente ${formatUSD(clientPriceFromProvider(tariffs[b]))})`;
    await this.log('settings', 'Cambió lo que recibe el profesional por jardín', { kind: 'settings', id: 'prices' }, changed.map(line).join(' · '));
    return saved;
  }

  /** Enciende o apaga una zona. Apagada, no acepta direcciones ni postulaciones nuevas. */
  async setZoneActive(zoneId: string, active: boolean): Promise<ServiceSettings> {
    assertCan(this.deps.actor, 'editSettings');
    const zone = this.zones.find((z) => z.id === zoneId);
    if (!zone) throw new NotFoundError('Zona');
    const current = await loadSettings(this.deps.bookingRepos.settings);
    const inactive = new Set(current.inactiveZoneIds);
    if (active === !inactive.has(zoneId)) return current;
    if (!active && this.zones.every((z) => z.id === zoneId || inactive.has(z.id))) throw new Error('Arku necesita al menos una zona encendida.');
    if (active) inactive.delete(zoneId);
    else inactive.add(zoneId);
    const saved = await this.deps.bookingRepos.settings.save({ ...current, inactiveZoneIds: [...inactive], updatedAt: this.deps.now().toISOString(), updatedBy: this.actorName });
    await this.log('settings', active ? `Encendió la zona ${zone.name}` : `Apagó la zona ${zone.name}`, { kind: 'settings', id: 'zones' });
    return saved;
  }

  async overview(): Promise<AdminOverview> {
    const today = ecuadorClock(this.deps.now()).date;
    const [rows, applications, charges, reviews, providers] = await Promise.all([this.listBookings(), this.deps.bookingRepos.applications.list(), this.deps.bookingRepos.charges.list(), this.deps.bookingRepos.reviews.list(), this.deps.bookingRepos.providers.list()]);
    const open = rows.filter((r) => isOpenBooking(r.booking));
    return {
      today,
      todayBookings: open.filter((r) => r.booking.date === today && isActiveBooking(r.booking)),
      unassigned: open.filter((r) => r.booking.status === 'reassignment_pending'),
      awaitingCount: open.filter((r) => r.booking.status === 'awaiting_acceptance').length,
      openIssues: rows.filter((r) => r.booking.issueReport?.status === 'open').length,
      newApplications: applications.filter((a) => a.status === 'received').length,
      payoutsDue: new Set(charges.filter((c) => chargeStatus(c) === 'settled').map((c) => c.providerId)).size,
      qualityAlerts: providerQuality(providers.filter((p) => p.active), rows.map((r) => r.booking), reviews, this.deps.now()).filter((q) => q.alerts.length).length,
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
      clientCents += serviceChargeCents(b);
      providerCents += pay.workCents + pay.extrasCents;
      tipsCents += pay.tipCents;
    }
    return { month, completed: done.length, clientCents, providerCents, arkuCents: clientCents - providerCents, tipsCents };
  }

  /** A17 · Reportes y calidad: números de las últimas semanas y alertas de profesionales. */
  async qualityReport(weeks = 8) {
    const [bookings, reviews, providers] = await Promise.all([this.deps.bookings.listAllBookings(), this.deps.bookingRepos.reviews.list(), this.deps.bookingRepos.providers.list()]);
    const now = this.deps.now();
    const quality = providerQuality(providers.filter((p) => p.active), bookings, reviews, now);
    return { weeks: weeklyReport(bookings, reviews, now, weeks), providers: quality, alerts: quality.filter((q) => q.alerts.length).length };
  }

  /** Todas las reservas con nombres, las más recientes primero. */
  async listBookings(): Promise<AdminBookingRow[]> {
    const [bookings, customers, providers] = await Promise.all([this.deps.bookings.listAllBookings(), this.deps.gardens.customers.list(), this.deps.bookingRepos.providers.list()]);
    return bookings.map((b) => this.row(b, customers, providers));
  }

  async getBooking(bookingId: string): Promise<AdminBookingRow> {
    const booking = await this.deps.bookings.getAnyBooking(bookingId);
    const [customers, providers, invoice] = await Promise.all([this.deps.gardens.customers.list(), this.deps.bookingRepos.providers.list(), this.deps.bookingRepos.invoices.get(bookingId)]);
    return { ...this.row(booking, customers, providers), invoice };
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
    const before = input.id ? await this.deps.bookingRepos.providers.get(input.id) : undefined;
    const saved = await this.persistProvider(input);
    const who = `${saved.firstName} ${saved.lastName}`;
    const changes: string[] = [];
    if (before && !!before.verifiedAt !== !!saved.verifiedAt) changes.push(saved.verifiedAt ? 'lo marcó verificado' : 'le quitó la marca de verificado');
    if (before && before.active !== saved.active) changes.push(saved.active ? 'lo activó' : 'lo desactivó');
    const summary = !before ? `Agregó a ${who}` : changes.length ? `Editó la ficha de ${who} y ${changes.join(' y ')}` : `Editó la ficha de ${who}`;
    await this.log('providers', summary, { kind: 'provider', id: saved.id });
    return saved;
  }

  private async persistProvider(input: ProviderInput): Promise<Provider> {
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
    if (input.verified && !isFullyVerified({ verification })) throw new Error('Para marcarlo verificado, completa las cinco comprobaciones.');
    const idLast4 = (input.idLast4 ?? '').trim();
    if (idLast4 && !/^\d{4}$/.test(idLast4)) throw new Error('Escribe solo los últimos 4 dígitos de la cédula.');
    const vehicle = (input.vehicle ?? '').trim().slice(0, 60);
    const existing = input.id ? all.find((p) => p.id === input.id) : undefined;
    if (input.id && !existing) throw new NotFoundError('Profesional');
    if (input.verified !== !!existing?.verifiedAt || input.active !== !!existing?.active) assertCan(this.deps.actor, 'verifyProvider');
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
    assertCan(this.deps.actor, 'verifyProvider');
    if (!active) await this.assertNoUpcoming(providerId);
    if (active && !provider.verifiedAt) throw new Error('Marca al profesional como verificado antes de activarlo.');
    const saved = await this.deps.bookingRepos.providers.save({ ...provider, active });
    await this.log('providers', `${active ? 'Activó' : 'Desactivó'} a ${provider.firstName} ${provider.lastName}`, { kind: 'provider', id: providerId });
    return saved;
  }

  private async assertNoUpcoming(providerId: string) {
    const upcoming = (await this.deps.bookings.listAllBookings()).filter((b) => b.providerId === providerId && (b.status === 'confirmed' || b.status === 'awaiting_acceptance'));
    if (upcoming.length) throw new Error(`Tiene ${upcoming.length === 1 ? '1 trabajo pendiente' : `${upcoming.length} trabajos pendientes`}. Reasígnalos antes de desactivarlo.`);
  }

  // ── Postulaciones ──

  /** Por llamar primero, luego con entrevista; dentro de cada grupo, las más antiguas primero. */
  async listApplications(): Promise<ProviderApplication[]> {
    const order = { received: 0, interview: 1, approved: 2, declined: 3 } as const;
    return (await this.deps.bookingRepos.applications.list()).sort(
      (a, b) => order[a.status] - order[b.status] || (isOpenApplication(a) ? a.createdAt.localeCompare(b.createdAt) : b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async getApplication(id: string): Promise<ProviderApplication> {
    const application = await this.deps.bookingRepos.applications.get(id);
    if (!application) throw new NotFoundError('Postulación');
    return application;
  }

  private async openApplication(id: string) {
    const application = await this.getApplication(id);
    if (!isOpenApplication(application)) throw new Error('Esta postulación ya se cerró.');
    return application;
  }

  /** Agenda (o cambia) la entrevista. Arku se la confirma por llamada o SMS; la persona también la ve al intentar ingresar. */
  async scheduleInterview(id: string, interview: Interview): Promise<ProviderApplication> {
    const application = await this.openApplication(id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(interview.date) || interview.date < ecuadorClock(this.deps.now()).date) throw new Error('Elige un día de hoy en adelante.');
    const hour = /^(\d{2}):(\d{2})$/.exec(interview.time);
    if (!hour || Number(hour[1]) < 7 || Number(hour[1]) > 18 || Number(hour[2]) > 59) throw new Error('Elige una hora entre las 07:00 y las 18:00.');
    if (!INTERVIEW_PLACES[interview.place]) throw new Error('Elige dónde será la entrevista.');
    const saved = await this.deps.bookingRepos.applications.save({ ...application, status: 'interview', interview: { ...interview }, updatedAt: this.deps.now().toISOString() });
    await this.log('applications', `${application.interview ? 'Cambió' : 'Agendó'} la entrevista de ${application.firstName} ${application.lastName}`, { kind: 'application', id }, `${interview.date} a las ${interview.time}, ${INTERVIEW_PLACES[interview.place].toLowerCase()}.`);
    return saved;
  }

  /**
   * Después de la entrevista: el equipo escribe la cédula que vio y confirma que revisó el certificado
   * de antecedentes. Se crea su cuenta de Arku Pro con identidad y antecedentes ya marcados. Queda sin
   * activar hasta que el equipo complete las demás comprobaciones y agregue su cuenta bancaria en su ficha.
   */
  async approveApplication(id: string, input: ApprovalInput): Promise<Provider> {
    assertCan(this.deps.actor, 'decideApplication');
    const application = await this.openApplication(id);
    const blockers = approvalBlockers(application);
    if (blockers.length) throw new Error(`Antes de aprobar: ${blockers.join(' ')}`);
    const problem = Object.values(approvalErrors(input))[0];
    if (problem) throw new Error(problem);
    const cedula = input.cedula.replace(/\D/g, '');
    const provider = await this.persistProvider({
      firstName: application.firstName,
      lastName: application.lastName,
      phone: application.phone,
      bio: application.about,
      yearsExperience: application.yearsExperience,
      coverageZoneIds: application.coverageZoneIds,
      workDays: [1, 2, 3, 4, 5, 6],
      windows: ['manana', 'tarde'],
      verified: false,
      active: false,
      verification: ['identity', 'background'],
      idLast4: cedula.slice(-4),
    });
    const saved = await this.deps.bookingRepos.providers.save({ ...provider, skills: application.skills });
    await this.deps.bookingRepos.applications.save({ ...application, status: 'approved', providerId: saved.id, decidedBy: this.actorName, updatedAt: this.deps.now().toISOString() });
    await this.log('applications', `Aprobó la postulación de ${application.firstName} ${application.lastName}`, { kind: 'application', id }, `Revisó su cédula y sus antecedentes en la entrevista. Se creó su cuenta de Arku Pro, sin activar.`);
    return saved;
  }

  async declineApplication(id: string): Promise<ProviderApplication> {
    assertCan(this.deps.actor, 'decideApplication');
    const application = await this.openApplication(id);
    const saved = await this.deps.bookingRepos.applications.save({ ...application, status: 'declined', decidedBy: this.actorName, updatedAt: this.deps.now().toISOString() });
    await this.log('applications', `No siguió con la postulación de ${application.firstName} ${application.lastName}`, { kind: 'application', id });
    return saved;
  }

  /** Nota interna del equipo (cómo fue la llamada o la entrevista). */
  async saveApplicationNote(id: string, note: string): Promise<ProviderApplication> {
    const application = await this.getApplication(id);
    const saved = await this.deps.bookingRepos.applications.save({ ...application, note: note.trim().slice(0, MAX_APPLICATION_NOTE) || undefined, updatedAt: this.deps.now().toISOString() });
    await this.log('applications', `Guardó una nota en la postulación de ${application.firstName} ${application.lastName}`, { kind: 'application', id });
    return saved;
  }

  // ── A14 · Pagos a profesionales ──

  /** Crea los cobros de trabajos terminados que aún no los tienen (reservas de antes de este cambio). */
  private async syncCharges(bookings: Booking[]) {
    const [existing, reviews] = await Promise.all([this.deps.bookingRepos.charges.list(), this.deps.bookingRepos.reviews.list()]);
    const known = new Set(existing.map((c) => c.id));
    for (const b of bookings) {
      if (b.status !== 'completed' || !b.providerId) continue;
      if (known.has(`${b.id}:service`) && (!b.tipCents || known.has(`${b.id}:tip`))) continue;
      await this.deps.bookings.recordCharges(b, reviews.find((r) => r.id === b.reviewId)?.createdAt);
    }
  }

  async payoutsBoard(): Promise<AdminPayoutsBoard> {
    const [bookings, customers, providers, accounts] = await Promise.all([
      this.deps.bookingRepos.bookings.list(),
      this.deps.gardens.customers.list(),
      this.deps.bookingRepos.providers.list(),
      this.deps.bookingRepos.payoutAccounts.list(),
    ]);
    await this.syncCharges(bookings);
    const [charges, payouts] = await Promise.all([this.deps.bookingRepos.charges.list(), this.deps.bookingRepos.payouts.list()]);
    const providerName = (id: string) => {
      const p = providers.find((x) => x.id === id);
      return p ? `${p.firstName} ${p.lastName}` : 'Profesional';
    };
    const toRow = (charge: ProviderCharge): AdminChargeRow => {
      const b = bookings.find((x) => x.id === charge.bookingId);
      const c = customers.find((x) => x.id === b?.customerId);
      return { charge, gardenName: b?.snapshot.gardenName ?? 'Jardín', customerName: c ? `${c.firstName} ${c.lastName}` : 'Cliente', providerName: providerName(charge.providerId) };
    };
    const sum = (list: ProviderCharge[]) => list.reduce((t, c) => t + c.providerCents, 0);

    const settled = charges.filter((c) => chargeStatus(c) === 'settled');
    const due = [...new Set(settled.map((c) => c.providerId))]
      .flatMap((id): AdminPayoutDue[] => {
        const mine = settled.filter((c) => c.providerId === id).sort((a, b) => a.chargedAt.localeCompare(b.chargedAt));
        const provider = providers.find((p) => p.id === id);
        return provider ? [{ provider, account: accounts.find((a) => a.id === id), charges: mine.map(toRow), totalCents: sum(mine) }] : [];
      })
      .sort((a, b) => b.totalCents - a.totalCents);
    const waiting = charges.filter((c) => chargeStatus(c) === 'charged').sort((a, b) => a.chargedAt.localeCompare(b.chargedAt));
    const month = ecuadorMonth(this.deps.now().toISOString());
    const paid = payouts.sort((a, b) => b.paidAt.localeCompare(a.paidAt)).map((p) => ({ ...p, providerName: providerName(p.providerId) }));
    return {
      due,
      dueCents: due.reduce((t, d) => t + d.totalCents, 0),
      waiting: waiting.map(toRow),
      waitingCents: sum(waiting),
      paid,
      paidThisMonthCents: paid.filter((p) => ecuadorMonth(p.paidAt) === month).reduce((t, p) => t + p.totalCents, 0),
    };
  }

  /**
   * El procesador acreditó estos cobros en la cuenta de Arku. Mientras no haya integración con el
   * procesador, el equipo lo marca al ver el dinero en el estado de cuenta.
   */
  async markChargesSettled(chargeIds: string[]): Promise<void> {
    assertCan(this.deps.actor, 'payProviders');
    if (!chargeIds.length) throw new Error('Elige al menos un cobro.');
    const now = this.deps.now().toISOString();
    let count = 0;
    let cents = 0;
    for (const id of chargeIds) {
      const charge = await this.deps.bookingRepos.charges.get(id);
      if (!charge) throw new NotFoundError('Cobro');
      if (chargeStatus(charge) !== 'charged') continue;
      await this.deps.bookingRepos.charges.save({ ...charge, settledAt: now, settledBy: this.actorName });
      count++;
      cents += charge.providerCents;
    }
    if (count) await this.log('payouts', `Marcó como acreditado${count === 1 ? ' 1 cobro' : `s ${count} cobros`} (${formatUSD(cents)} para profesionales)`, { kind: 'payouts', id: 'board' });
  }

  async getPayoutAccount(providerId: string): Promise<PayoutAccount | undefined> {
    return this.deps.bookingRepos.payoutAccounts.get(providerId);
  }

  /**
   * Cuenta a la que se le transfiere al profesional. Debe estar a su nombre. Bernardo, 2026-12-08:
   * el registro guarda la cuenta anterior y la nueva, y el profesional recibe un aviso en Arku Pro
   * cada vez que cambia a dónde le pagamos, por si él no lo pidió.
   */
  async savePayoutAccount(providerId: string, input: PayoutAccountInput): Promise<PayoutAccount> {
    assertCan(this.deps.actor, 'editPayoutAccount');
    const provider = await this.deps.bookingRepos.providers.get(providerId);
    if (!provider) throw new NotFoundError('Profesional');
    const problem = Object.values(payoutAccountErrors(input, provider.idLast4))[0];
    if (problem) throw new Error(problem);
    const before = await this.deps.bookingRepos.payoutAccounts.get(providerId);
    const now = this.deps.now().toISOString();
    const saved = await this.deps.bookingRepos.payoutAccounts.save({
      id: providerId,
      bank: input.bank.trim(),
      type: input.type,
      number: input.number.replace(/[\s-]/g, ''),
      holderName: input.holderName.trim().replace(/\s+/g, ' ').toUpperCase(),
      holderIdType: input.holderIdType,
      holderId: input.holderId.replace(/\D/g, ''),
      updatedAt: now,
      updatedBy: this.actorName,
    });
    const who = `${provider.firstName} ${provider.lastName}`;
    const moved = !before || payoutAccountMoved(before, saved);
    if (!before) await this.log('payouts', `Agregó la cuenta bancaria de ${who}`, { kind: 'provider', id: providerId }, accountLabel(saved));
    else if (moved) await this.log('payouts', `Cambió la cuenta bancaria de ${who}`, { kind: 'provider', id: providerId }, `Antes: ${accountLabel(before)} · Ahora: ${accountLabel(saved)}`);
    else await this.log('payouts', `Corrigió los datos del titular de la cuenta de ${who}`, { kind: 'provider', id: providerId }, accountLabel(saved));
    if (moved) {
      await this.deps.bookingRepos.notifications.save({
        id: this.deps.newId(),
        recipientKind: 'provider',
        recipientId: providerId,
        kind: 'payout_account_changed',
        title: before ? 'Cambió tu cuenta para pagos' : 'Arku agregó tu cuenta para pagos',
        body: `Desde ahora te transferimos a ${accountLabel(saved)}. Si no lo pediste, escríbele a Arku.`,
        createdAt: now,
      });
    }
    return saved;
  }

  /**
   * Registra la transferencia al profesional por todo lo acreditado que tenía pendiente. Se hace después
   * de transferir desde el banco, con el número del comprobante. El profesional recibe un aviso.
   */
  async registerPayout(providerId: string, reference: string, expectedCents?: Cents): Promise<ProviderPayout> {
    assertCan(this.deps.actor, 'payProviders');
    const badReference = payoutReferenceError(reference);
    if (badReference) throw new Error(badReference);
    const [provider, account, charges] = await Promise.all([
      this.deps.bookingRepos.providers.get(providerId),
      this.deps.bookingRepos.payoutAccounts.get(providerId),
      this.deps.bookingRepos.charges.list({ providerId }),
    ]);
    if (!provider) throw new NotFoundError('Profesional');
    if (!account) throw new Error(`Falta la cuenta bancaria de ${provider.firstName}. Un administrador la agrega en su ficha.`);
    const settled = charges.filter((c) => chargeStatus(c) === 'settled');
    const totalCents = settled.reduce((t, c) => t + c.providerCents, 0);
    if (!totalCents) throw new Error(`No hay nada acreditado por pagarle a ${provider.firstName}.`);
    // Si mientras tanto se acreditó otro cobro, el monto cambió: mejor revisar antes de registrar.
    if (expectedCents !== undefined && expectedCents !== totalCents) throw new Error(`El monto cambió a ${formatUSD(totalCents)} porque se acreditó otro cobro. Revísalo y vuelve a registrar el pago.`);
    const ref = reference.trim().toUpperCase();
    if ((await this.deps.bookingRepos.payouts.list()).some((p) => p.reference === ref)) throw new Error('Ya registraste un pago con ese comprobante.');
    const now = this.deps.now().toISOString();
    const payout = await this.deps.bookingRepos.payouts.save({
      id: this.deps.newId(),
      providerId,
      chargeIds: settled.map((c) => c.id),
      totalCents,
      account: { bank: account.bank, type: account.type, last4: account.number.slice(-4), holderName: account.holderName },
      reference: ref,
      paidAt: now,
      paidById: this.deps.actor?.id,
      paidByName: this.actorName,
    });
    for (const c of settled) await this.deps.bookingRepos.charges.save({ ...c, payoutId: payout.id });
    await this.deps.bookingRepos.notifications.save({
      id: this.deps.newId(),
      recipientKind: 'provider',
      recipientId: providerId,
      kind: 'payout_sent',
      title: `Arku te transfirió ${formatUSD(totalCents)}`,
      body: `A tu cuenta ${accountLabel(account)}. Comprobante ${ref}. Mira el detalle en Ganancias.`,
      createdAt: now,
    });
    await this.log('payouts', `Registró un pago de ${formatUSD(totalCents)} a ${provider.firstName} ${provider.lastName}`, { kind: 'provider', id: providerId }, `Comprobante ${ref} · ${account.bank} •••• ${account.number.slice(-4)}`);
    return payout;
  }

  // ── Reservas: acciones del equipo, con su registro ──

  private async bookingLabel(bookingId: string) {
    const row = await this.getBooking(bookingId);
    return { row, label: `${row.booking.snapshot.gardenName} de ${row.customerName}` };
  }

  /** Cancela una reserva con un motivo que ve el cliente. */
  async cancelBooking(bookingId: string, reason: string): Promise<Booking> {
    this.assertSignedIn();
    const { label } = await this.bookingLabel(bookingId);
    const saved = await this.deps.bookings.cancelByArku(bookingId, reason);
    await this.log('bookings', `Canceló la reserva de ${label}`, { kind: 'booking', id: bookingId }, `Motivo: ${reason.trim()}`);
    return saved;
  }

  /** Le ofrece la reserva a otro profesional. */
  async offerBooking(bookingId: string, providerId: string): Promise<Booking> {
    this.assertSignedIn();
    const { label } = await this.bookingLabel(bookingId);
    const saved = await this.deps.bookings.assignByArku(bookingId, providerId);
    const p = await this.deps.bookingRepos.providers.get(providerId);
    await this.log('bookings', `Le ofreció la reserva de ${label} a ${p ? `${p.firstName} ${p.lastName}` : 'un profesional'}`, { kind: 'booking', id: bookingId });
    return saved;
  }

  async resolveIssue(bookingId: string, resolution: string): Promise<Booking> {
    this.assertSignedIn();
    const { label } = await this.bookingLabel(bookingId);
    const saved = await this.deps.bookings.resolveIssue(bookingId, resolution);
    await this.log('bookings', `Resolvió el problema de la reserva de ${label}`, { kind: 'booking', id: bookingId }, resolution);
    return saved;
  }

  async assignRedo(bookingId: string, input: { providerId: string; date: string; window: ServiceWindow }): Promise<Booking> {
    this.assertSignedIn();
    const { label } = await this.bookingLabel(bookingId);
    const saved = await this.deps.bookings.assignRedo(bookingId, input);
    const p = await this.deps.bookingRepos.providers.get(input.providerId);
    await this.log('bookings', `Asignó la visita de garantía de ${label} a ${p ? `${p.firstName} ${p.lastName}` : 'un profesional'}`, { kind: 'booking', id: bookingId }, `${input.date}, ${input.window === 'manana' ? 'mañana' : 'tarde'}.`);
    return saved;
  }

  // ── Facturas (Bernardo, 2026-12-08) ──

  /** Facturas emitidas, de la más nueva a la más antigua, con el total facturado e IVA del mes. */
  async invoicesBoard(): Promise<{ rows: AdminInvoiceRow[]; month: { count: number; totalCents: Cents; ivaCents: Cents }; notEmailed: number }> {
    const [invoices, customers] = await Promise.all([this.deps.bookingRepos.invoices.list(), this.deps.gardens.customers.list()]);
    const name = (id: string) => {
      const c = customers.find((x) => x.id === id);
      return c ? `${c.firstName} ${c.lastName}` : 'Cliente';
    };
    const rows = invoices.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).map((invoice) => ({ invoice, customerName: name(invoice.customerId) }));
    const thisMonth = this.deps.now().toISOString().slice(0, 7);
    const month = invoices.filter((i) => i.issuedAt.startsWith(thisMonth));
    return {
      rows,
      month: { count: month.length, totalCents: month.reduce((s, i) => s + i.totalCents, 0), ivaCents: month.reduce((s, i) => s + i.ivaCents, 0) },
      notEmailed: invoices.filter((i) => !i.emailedTo).length,
    };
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

  // ── Calendario y búsqueda rápida ──

  /** Semana desde `start` (hoy si no se da), por profesional y por zona. */
  async calendar(start?: string): Promise<{ start: string; providers: ProviderCalendarRow[]; zones: ZoneCalendarRow[] }> {
    const day = start ?? ecuadorClock(this.deps.now()).date;
    const [providers, bookings] = await Promise.all([this.deps.bookingRepos.providers.list(), this.deps.bookings.listAllBookings()]);
    return { start: day, providers: providerCalendar(providers, bookings, day), zones: zoneCalendar(this.zones, providers, bookings, day) };
  }

  /** Búsqueda rápida en reservas, profesionales, clientes y postulaciones. */
  async search(query: string): Promise<SearchGroup[]> {
    const [rows, providers, customers, applications] = await Promise.all([this.listBookings(), this.deps.bookingRepos.providers.list(), this.deps.gardens.customers.list(), this.deps.bookingRepos.applications.list()]);
    return searchAdmin(query, {
      bookings: rows.map((r) => ({ ...r, when: `${shortDayLabel(r.booking.date)} · ${r.booking.window === 'manana' ? 'mañana' : 'tarde'}` })),
      providers,
      customers,
      applications,
      zoneName: (id) => this.zoneName(id),
    });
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
