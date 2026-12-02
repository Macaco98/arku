import { cedulaChecksumOk } from './cedula';
import { BANK_ACCOUNT_TYPES, bankNumberError, ECUADOR_BANKS, HOLDER_ID_TYPES, type BankAccountType, type HolderIdType } from './payouts';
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

/**
 * Bernardo, 2026-12-02: la postulación no pide cédula, fotos ni certificado de antecedentes (se revisan
 * en persona en la entrevista) ni referencias (Arku se guía por las calificaciones de los clientes).
 * Sí pide la cuenta a la que Arku le pagará: banco, si está a su cédula o a su RUC, tipo y número.
 * El número de cédula o RUC del titular lo completa el equipo al aprobarlo, con la cédula que vio.
 */
export interface ApplicationBankAccount {
  bank: string;
  holderIdType: HolderIdType;
  type: BankAccountType;
  number: string;
}

/** Lo que lleva a la entrevista quien postula. */
export const INTERVIEW_DOCUMENTS = ['Tu cédula original', 'Tu certificado de antecedentes penales (lo descargas gratis en la página del Ministerio del Interior)'] as const;

export interface ApplicationInput {
  firstName: string;
  lastName: string;
  phone: string;
  coverageZoneIds: string[];
  yearsExperience: number;
  skills: string[];
  tools: ToolsAnswer;
  transport: TransportAnswer;
  about?: string;
  /** Cuenta a la que Arku le pagará si lo aprueban. Debe estar a su nombre. */
  bankAccount: ApplicationBankAccount;
  /** Acepta que Arku lo verifique en la entrevista y le pague en esa cuenta. */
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
  phone: string;
  coverageZoneIds: string[];
  yearsExperience: number;
  skills: string[];
  tools: ToolsAnswer;
  transport: TransportAnswer;
  about: string;
  /** Las postulaciones de antes del 2 de diciembre de 2026 no la tienen: se agrega al aprobar. */
  bankAccount?: ApplicationBankAccount;
  status: ApplicationStatus;
  interview?: Interview;
  /** Nota interna del equipo. No la ve quien postula. */
  note?: string;
  /** Cuenta de Arku Pro que se creó al aprobarlo. */
  providerId?: string;
  /** Quién del equipo aprobó o cerró la postulación. */
  decidedBy?: string;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export const MAX_APPLICATION_ABOUT = 300;
export const MAX_APPLICATION_NOTE = 300;
/** Bernardo, 2026-12-01: quien no siguió puede volver a postular 30 días después. Se le dice en la entrevista y en Arku Pro. */
export const REAPPLY_DAYS = 30;

export type ApplicationErrors = Partial<Record<'firstName' | 'lastName' | 'phone' | 'coverageZoneIds' | 'yearsExperience' | 'skills' | 'bank' | 'holderIdType' | 'accountType' | 'accountNumber' | 'consent', string>>;

/** Errores por campo, para mostrarlos junto a cada pregunta del formulario. */
export function applicationErrors(input: ApplicationInput, zoneIds: string[]): ApplicationErrors {
  const errors: ApplicationErrors = {};
  if (input.firstName.trim().length < 2) errors.firstName = 'Escribe tu nombre.';
  if (input.lastName.trim().length < 2) errors.lastName = 'Escribe tu apellido.';
  if (!/^09\d{8}$/.test(input.phone.replace(/\D/g, ''))) errors.phone = 'El celular debe tener 10 dígitos y empezar con 09.';
  if (!input.coverageZoneIds.length || input.coverageZoneIds.some((z) => !zoneIds.includes(z))) errors.coverageZoneIds = 'Elige al menos un sector.';
  if (!Number.isInteger(input.yearsExperience) || input.yearsExperience < 0 || input.yearsExperience > 60) errors.yearsExperience = 'Escribe tus años de experiencia, de 0 a 60.';
  if (!input.skills.length) errors.skills = 'Elige al menos una cosa que sabes hacer.';
  const bank = input.bankAccount;
  if (!(ECUADOR_BANKS as readonly string[]).includes(bank.bank)) errors.bank = 'Elige tu banco.';
  if (!HOLDER_ID_TYPES[bank.holderIdType]) errors.holderIdType = 'Elige si la cuenta está a tu cédula o a tu RUC.';
  if (!BANK_ACCOUNT_TYPES[bank.type]) errors.accountType = 'Elige si es de ahorros o corriente.';
  const number = bankNumberError(bank.number);
  if (number) errors.accountNumber = number;
  if (!input.consent) errors.consent = 'Para seguir, acepta cómo Arku usa estos datos.';
  return errors;
}

/** Lo que falta para poder aprobar, en orden. Vacío si ya se puede. */
export function approvalBlockers(a: ProviderApplication): string[] {
  return a.status === 'interview' ? [] : ['Agendar y hacer la entrevista.'];
}

/** Lo que el equipo confirma al aprobar, después de la entrevista. */
export interface ApprovalInput {
  /** La cédula original que vio en la entrevista. */
  cedula: string;
  /** Vio la cédula y el certificado de antecedentes penales, sin registros. */
  documentsChecked: boolean;
}

export function approvalErrors(input: ApprovalInput): Partial<Record<keyof ApprovalInput, string>> {
  const errors: Partial<Record<keyof ApprovalInput, string>> = {};
  if (!cedulaChecksumOk(input.cedula.replace(/\D/g, ''))) errors.cedula = 'Revisa la cédula: son 10 dígitos válidos.';
  if (!input.documentsChecked) errors.documentsChecked = 'Confirma que viste la cédula y el certificado de antecedentes.';
  return errors;
}

export const isOpenApplication = (a: ProviderApplication) => a.status === 'received' || a.status === 'interview';
