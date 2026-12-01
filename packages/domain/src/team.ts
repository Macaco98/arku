import type { BookingRepositories } from './booking-service';
import type { ActivityEntry } from './activity';
import type { Repository } from './repositories';
import type { ISODate } from './types';

/**
 * Cuentas del equipo de Arku en Arku Admin (Bernardo, 2026-12-01). Cada persona entra con su
 * correo y una contraseña, como en otros paneles administrativos. Lo que puede hacer depende de su rol.
 */
export type TeamRole = 'admin' | 'operator';

export const TEAM_ROLES: Record<TeamRole, { label: string; summary: string }> = {
  admin: { label: 'Administrador', summary: 'Todo lo de Operación, y además da acceso al panel, registra personas, cambia roles, guarda las cuentas bancarias de los profesionales y cambia precios y zonas.' },
  operator: { label: 'Operación', summary: 'Reservas, problemas, clientes y postulaciones. Aprueba, verifica y activa profesionales, y registra sus pagos.' },
};

/**
 * Acciones con permiso. Bernardo, 2026-12-01: los dos roles aprueban y verifican; solo Administrador maneja el equipo.
 * Elegido por Claude (pendiente de confirmar): los dos registran pagos, pero solo Administrador cambia la cuenta
 * bancaria de un profesional, para que nadie pueda cambiar la cuenta y pagar en el mismo paso sin otra persona.
 */
export type TeamAction = 'decideApplication' | 'verifyProvider' | 'manageTeam' | 'payProviders' | 'editPayoutAccount' | 'editSettings';

const ADMIN_ONLY: Partial<Record<TeamAction, string>> = {
  manageTeam: 'Solo un administrador puede dar acceso al panel o cambiar personas del equipo.',
  editPayoutAccount: 'Solo un administrador puede cambiar la cuenta bancaria de un profesional.',
  editSettings: 'Solo un administrador puede cambiar precios o zonas.',
};

export interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  /** Correo con el que entra al panel, en minúsculas. */
  email: string;
  role: TeamRole;
  active: boolean;
  isDemo?: boolean;
  createdAt: ISODate;
}

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermissionError';
  }
}

export function can(member: Pick<TeamMember, 'role' | 'active'> | undefined, action: TeamAction): boolean {
  if (!member?.active) return false;
  return ADMIN_ONLY[action] ? member.role === 'admin' : true;
}

export function assertCan(member: Pick<TeamMember, 'role' | 'active'> | undefined, action: TeamAction) {
  if (!can(member, action)) throw new PermissionError(ADMIN_ONLY[action] ?? 'Entra al panel con tu cuenta para hacer esto.');
}

/** «Daniela R.» */
export const memberName = (m: Pick<TeamMember, 'firstName' | 'lastName'>) => `${m.firstName} ${m.lastName.charAt(0)}.`;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function emailError(email: string): string | undefined {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim()) ? undefined : 'Escribe un correo válido, por ejemplo nombre@arku.ec.';
}

/** Mínimo 8 caracteres, con letras y números, y distinta del correo. */
export const MIN_PASSWORD = 8;
export function passwordError(password: string, email?: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `Usa al menos ${MIN_PASSWORD} caracteres.`;
  if (!/[a-zA-ZñÑ]/.test(password) || !/\d/.test(password)) return 'Combina letras y números.';
  if (email && password.toLowerCase() === normalizeEmail(email)) return 'No uses tu correo como contraseña.';
  return undefined;
}

/** Después de 5 intentos fallidos seguidos, la cuenta espera 15 minutos. */
export const MAX_SIGN_IN_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
export const WRONG_CREDENTIALS = 'Correo o contraseña incorrectos.';

/**
 * Contraseña guardada de una persona del equipo (id = id de la persona). Nunca se guarda la
 * contraseña, solo su huella con sal. En el piloto esto lo hace Supabase Auth en el servidor.
 */
export interface TeamCredential {
  id: string;
  salt: string;
  hash: string;
  /** Contraseña temporal: al entrar, debe crear una propia. */
  mustChange: boolean;
  failedAttempts: number;
  lockedUntil?: ISODate;
  updatedAt: ISODate;
}

/** Cómo se calcula la huella de una contraseña (PBKDF2 en la app; en el piloto, Supabase Auth). */
export interface PasswordHasher {
  hash(password: string, salt: string): Promise<string>;
  newSalt(): string;
  /** Contraseña temporal para entregar a una persona nueva o a quien la olvidó. */
  temporaryPassword(): string;
}

export interface TeamAuthDeps {
  team: Repository<TeamMember>;
  credentials: Repository<TeamCredential>;
  hasher: PasswordHasher;
  now: () => Date;
  /** Con esto, los ingresos, bloqueos y cambios de contraseña quedan en el registro de actividad. */
  activity?: Repository<ActivityEntry>;
  newId?: () => string;
}

export class TeamAuthService {
  constructor(private readonly deps: TeamAuthDeps) {}

  private async log(member: TeamMember, summary: string, byMember = true) {
    if (!this.deps.activity || !this.deps.newId) return;
    await this.deps.activity.save({
      id: this.deps.newId(),
      at: this.deps.now().toISOString(),
      area: 'access',
      actorId: byMember ? member.id : undefined,
      actorName: byMember ? memberName(member) : 'Arku',
      summary,
      target: { kind: 'team', id: member.id },
    });
  }

  /** Ingreso con correo y contraseña. Si falla no dice cuál de los dos está mal. */
  async signIn(email: string, password: string): Promise<{ member: TeamMember; mustChange: boolean }> {
    const normalized = normalizeEmail(email);
    const member = (await this.deps.team.list()).find((m) => m.email === normalized);
    const cred = member ? await this.deps.credentials.get(member.id) : undefined;
    if (!member || !cred) throw new Error(WRONG_CREDENTIALS);
    const now = this.deps.now();
    if (cred.lockedUntil && new Date(cred.lockedUntil) > now) {
      const minutes = Math.max(1, Math.ceil((new Date(cred.lockedUntil).getTime() - now.getTime()) / 60_000));
      throw new Error(`Demasiados intentos. Vuelve a intentar en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}, o pide a un administrador que restablezca tu contraseña.`);
    }
    if ((await this.deps.hasher.hash(password, cred.salt)) !== cred.hash) {
      const failedAttempts = cred.failedAttempts + 1;
      const locked = failedAttempts >= MAX_SIGN_IN_ATTEMPTS;
      await this.deps.credentials.save({
        ...cred,
        failedAttempts: locked ? 0 : failedAttempts,
        lockedUntil: locked ? new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() : undefined,
        updatedAt: now.toISOString(),
      });
      if (locked) await this.log(member, `Bloqueó la cuenta de ${member.firstName} ${member.lastName} por ${LOCK_MINUTES} minutos después de ${MAX_SIGN_IN_ATTEMPTS} intentos fallidos`, false);
      throw new Error(locked ? `Demasiados intentos. Vuelve a intentar en ${LOCK_MINUTES} minutos, o pide a un administrador que restablezca tu contraseña.` : WRONG_CREDENTIALS);
    }
    if (!member.active) throw new Error('Tu cuenta no tiene acceso al panel. Habla con un administrador de Arku.');
    await this.deps.credentials.save({ ...cred, failedAttempts: 0, lockedUntil: undefined, updatedAt: now.toISOString() });
    await this.log(member, cred.mustChange ? 'Entró al panel con una contraseña temporal' : 'Entró al panel');
    return { member, mustChange: cred.mustChange };
  }

  async hasPassword(memberId: string): Promise<boolean> {
    return !!(await this.deps.credentials.get(memberId));
  }

  async mustChange(memberId: string): Promise<boolean> {
    return (await this.deps.credentials.get(memberId))?.mustChange ?? false;
  }

  /** La persona crea su propia contraseña (después de una temporal, o cuando quiera). */
  async changePassword(memberId: string, current: string, next: string): Promise<void> {
    const [member, cred] = await Promise.all([this.deps.team.get(memberId), this.deps.credentials.get(memberId)]);
    if (!member || !cred) throw new Error(WRONG_CREDENTIALS);
    if ((await this.deps.hasher.hash(current, cred.salt)) !== cred.hash) throw new Error('Tu contraseña actual no es correcta.');
    const problem = passwordError(next, member.email);
    if (problem) throw new Error(problem);
    if (next === current) throw new Error('La nueva contraseña debe ser distinta de la actual.');
    await this.setPassword(memberId, next, false);
    await this.log(member, 'Cambió su contraseña');
  }

  /** Da una contraseña temporal (persona nueva u olvido). La revisión de permisos la hace AdminService. */
  async issueTemporaryPassword(memberId: string): Promise<string> {
    const temp = this.deps.hasher.temporaryPassword();
    await this.setPassword(memberId, temp, true);
    return temp;
  }

  async setPassword(memberId: string, password: string, mustChange: boolean): Promise<void> {
    const salt = this.deps.hasher.newSalt();
    await this.deps.credentials.save({ id: memberId, salt, hash: await this.deps.hasher.hash(password, salt), mustChange, failedAttempts: 0, updatedAt: this.deps.now().toISOString() });
  }
}

/** MOCK: equipo de ejemplo para la vista previa. */
export const DEMO_TEAM: TeamMember[] = [
  { id: 'demo-team-daniela', firstName: 'Daniela', lastName: 'Ríos', email: 'daniela@arku.ec', role: 'admin', active: true, isDemo: true, createdAt: '2026-11-09T12:00:00.000Z' },
  { id: 'demo-team-lucia', firstName: 'Lucía', lastName: 'Andrade', email: 'lucia@arku.ec', role: 'operator', active: true, isDemo: true, createdAt: '2026-12-01T12:00:00.000Z' },
];
/** MOCK: contraseña de las cuentas de ejemplo en la vista previa. No es una contraseña real. */
export const DEMO_TEAM_PASSWORD = 'arku2026';

export async function seedDemoTeam(repos: Pick<BookingRepositories, 'team'>, auth?: TeamAuthService) {
  const existing = await repos.team.list();
  // Las cuentas de antes (con celular) se reemplazan por las de correo.
  if (!existing.length || existing.some((m) => !m.email)) {
    for (const m of existing) await repos.team.remove(m.id);
    for (const m of DEMO_TEAM) await repos.team.save(m);
  }
  if (!auth) return;
  for (const m of DEMO_TEAM) if ((await repos.team.get(m.id)) && !(await auth.hasPassword(m.id))) await auth.setPassword(m.id, DEMO_TEAM_PASSWORD, false);
}
