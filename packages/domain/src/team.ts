import type { BookingRepositories } from './booking-service';
import type { ISODate } from './types';

/**
 * Cuentas del equipo de Arku en Arku Admin (Bernardo, 2026-12-01). Cada persona entra con su
 * celular y un código por SMS; lo que puede hacer depende de su rol.
 */
export type TeamRole = 'admin' | 'operator';

export const TEAM_ROLES: Record<TeamRole, { label: string; summary: string }> = {
  admin: { label: 'Administrador', summary: 'Todo, incluido aprobar postulaciones, verificar y activar profesionales, y manejar el equipo.' },
  operator: { label: 'Operación', summary: 'Reservas, problemas, clientes, entrevistas, referencias y documentos. No aprueba ni activa profesionales.' },
};

/** Acciones que solo hace un administrador. Elegido por Claude, pendiente de confirmar con Bernardo. */
export type TeamAction = 'decideApplication' | 'verifyProvider' | 'manageTeam';

const ADMIN_ONLY: Record<TeamAction, string> = {
  decideApplication: 'Solo un administrador puede aprobar o cerrar una postulación.',
  verifyProvider: 'Solo un administrador puede verificar, activar o desactivar a un profesional.',
  manageTeam: 'Solo un administrador puede agregar o cambiar personas del equipo.',
};

export interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  /** Celular con el que entra al panel. */
  phone: string;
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

export function can(member: Pick<TeamMember, 'role' | 'active'> | undefined, _action: TeamAction): boolean {
  return !!member?.active && member.role === 'admin';
}

export function assertCan(member: Pick<TeamMember, 'role' | 'active'> | undefined, action: TeamAction) {
  if (!can(member, action)) throw new PermissionError(ADMIN_ONLY[action]);
}

/** «Daniela R.» */
export const memberName = (m: Pick<TeamMember, 'firstName' | 'lastName'>) => `${m.firstName} ${m.lastName.charAt(0)}.`;

/** MOCK: equipo de ejemplo para la vista previa. El código de la versión de prueba es 123456. */
export const DEMO_TEAM: TeamMember[] = [
  { id: 'demo-team-daniela', firstName: 'Daniela', lastName: 'Ríos', phone: '0990000100', role: 'admin', active: true, isDemo: true, createdAt: '2026-11-09T12:00:00.000Z' },
  { id: 'demo-team-lucia', firstName: 'Lucía', lastName: 'Andrade', phone: '0990000101', role: 'operator', active: true, isDemo: true, createdAt: '2026-12-01T12:00:00.000Z' },
];

export async function seedDemoTeam(repos: Pick<BookingRepositories, 'team'>) {
  if ((await repos.team.list()).length) return;
  for (const m of DEMO_TEAM) await repos.team.save(m);
}
