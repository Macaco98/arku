import { validateCedula } from './cedula';
import type { ISODate } from './types';

/**
 * Postulaciones a Arku Pro (Bernardo, 2026-12-01): un profesional que aún no trabaja con Arku
 * descarga Arku Pro, toca «Quiero trabajar con Arku» y deja sus datos. El equipo lo llama a una
 * entrevista, lo verifica en persona y, si lo aprueba, le da acceso a la app.
 */

export const APPLICATION_SKILLS = ['Corte de césped', 'Bordes', 'Poda', 'Deshierbe', 'Plantas ornamentales', 'Limpieza', 'Riego', 'Jardines grandes'] as const;
export type ApplicationSkill = (typeof APPLICATION_SKILLS)[number];

export type ToolsAnswer = 'all' | 'some' | 'none';
export const TOOLS_ANSWERS: Record<ToolsAnswer, string> = {
  all: 'Sí, tengo todas',
  some: 'Tengo algunas',
  none: 'No tengo',
};

export type TransportAnswer = 'car' | 'motorcycle' | 'public';
export const TRANSPORT_ANSWERS: Record<TransportAnswer, string> = {
  car: 'Camioneta o auto propio',
  motorcycle: 'Moto propia',
  public: 'Transporte público',
};

export type InterviewPlace = 'office' | 'video';
export const INTERVIEW_PLACES: Record<InterviewPlace, string> = {
  office: 'En la oficina de Arku',
  video: 'Por videollamada',
};

/**
 * received: Arku aún no lo llama. interview: entrevista agendada. approved: Arku creó su cuenta,
 * que se activa al terminar la verificación presencial. declined: no siguió.
 */
export type ApplicationStatus = 'received' | 'interview' | 'approved' | 'declined';
export const APPLICATION_STATUS: Record<ApplicationStatus, string> = {
  received: 'Por llamar',
  interview: 'Entrevista agendada',
  approved: 'Aprobado',
  declined: 'No siguió',
};

export interface ApplicationInput {
  firstName: string;
  lastName: string;
  cedula: string;
  phone: string;
  coverageZoneIds: string[];
  yearsExperience: number;
  skills: string[];
  tools: ToolsAnswer;
  transport: TransportAnswer;
  about?: string;
  /** Acepta que Arku revise antecedentes y referencias antes de activarlo. */
  consent: boolean;
}

export interface Interview {
  date: string;
  /** «10:00», hora de Ecuador. */
  time: string;
  place: InterviewPlace;
}

export interface ProviderApplication {
  id: string;
  firstName: string;
  lastName: string;
  /** Cédula completa: solo la ve el equipo de Arku, para revisar antecedentes. */
  cedula: string;
  phone: string;
  coverageZoneIds: string[];
  yearsExperience: number;
  skills: string[];
  tools: ToolsAnswer;
  transport: TransportAnswer;
  about: string;
  status: ApplicationStatus;
  interview?: Interview;
  /** Nota interna del equipo. No la ve quien postula. */
  note?: string;
  /** Cuenta de Arku Pro que se creó al aprobarlo. */
  providerId?: string;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export const MAX_APPLICATION_ABOUT = 300;
export const MAX_APPLICATION_NOTE = 300;
/** Elegido por Claude, pendiente de confirmar: quien no siguió puede volver a postular después de 90 días. */
export const REAPPLY_DAYS = 90;

export type ApplicationErrors = Partial<Record<'firstName' | 'lastName' | 'cedula' | 'phone' | 'coverageZoneIds' | 'yearsExperience' | 'skills' | 'consent', string>>;

/** Errores por campo, para mostrarlos junto a cada pregunta del formulario. */
export function applicationErrors(input: ApplicationInput, zoneIds: string[]): ApplicationErrors {
  const errors: ApplicationErrors = {};
  if (input.firstName.trim().length < 2) errors.firstName = 'Escribe tu nombre.';
  if (input.lastName.trim().length < 2) errors.lastName = 'Escribe tu apellido.';
  const cedula = validateCedula(input.cedula);
  if (cedula.status !== 'valid') errors.cedula = cedula.message || 'Escribe tu cédula.';
  if (!/^09\d{8}$/.test(input.phone.replace(/\D/g, ''))) errors.phone = 'El celular debe tener 10 dígitos y empezar con 09.';
  if (!input.coverageZoneIds.length || input.coverageZoneIds.some((z) => !zoneIds.includes(z))) errors.coverageZoneIds = 'Elige al menos un sector.';
  if (!Number.isInteger(input.yearsExperience) || input.yearsExperience < 0 || input.yearsExperience > 60) errors.yearsExperience = 'Escribe tus años de experiencia, de 0 a 60.';
  if (!input.skills.length) errors.skills = 'Elige al menos una cosa que sabes hacer.';
  if (!input.consent) errors.consent = 'Para seguir, acepta que Arku revise tus antecedentes y referencias.';
  return errors;
}

export const isOpenApplication = (a: ProviderApplication) => a.status === 'received' || a.status === 'interview';
