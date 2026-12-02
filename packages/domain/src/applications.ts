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

/** Fotos que sube quien postula. Se guardan como claves privadas, nunca como URLs públicas. */
export type ApplicationDocument = 'cedulaFront' | 'cedulaBack' | 'selfie' | 'background';
export const DOCUMENT_ORDER: ApplicationDocument[] = ['cedulaFront', 'cedulaBack', 'selfie', 'background'];
/** `teamLabel`: cómo lo nombra el equipo de Arku en el panel, si cambia. */
export const APPLICATION_DOCUMENTS: Record<ApplicationDocument, { label: string; teamLabel?: string; hint: string }> = {
  cedulaFront: { label: 'Cédula: frente', hint: 'Que se lean tu nombre y tu número.' },
  cedulaBack: { label: 'Cédula: reverso', hint: 'Toda la parte de atrás, sin reflejos.' },
  selfie: { label: 'Foto de tu cara', teamLabel: 'Foto de su cara', hint: 'De frente y con buena luz, sin gorra ni lentes oscuros.' },
  background: {
    label: 'Certificado de antecedentes penales',
    hint: 'Lo descargas gratis en la página del Ministerio del Interior. Sube una foto o captura de las dos páginas en una.',
  },
};

export type ReferenceRelation = 'client' | 'employer' | 'other';
export const REFERENCE_RELATIONS: Record<ReferenceRelation, string> = {
  client: 'Cliente',
  employer: 'Jefe o empleador',
  other: 'Otra persona que conoce tu trabajo',
};
/** Cuántas referencias pide la postulación. */
export const REFERENCES_REQUIRED = 2;

export interface ReferenceInput {
  name: string;
  phone: string;
  relation: ReferenceRelation;
}

export interface ApplicationReference extends ReferenceInput {
  /** El equipo ya llamó a esta persona. */
  called?: boolean;
  /** Qué dijo, en palabras del equipo. */
  note?: string;
  calledBy?: string;
  calledAt?: ISODate;
}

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
  /** Claves de almacenamiento privado de cada foto. */
  documents: Partial<Record<ApplicationDocument, string>>;
  references: ReferenceInput[];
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
  documents: Partial<Record<ApplicationDocument, string>>;
  references: ApplicationReference[];
  /** El equipo miró las fotos y coinciden con la persona y la cédula. */
  documentsReviewedBy?: string;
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

export type ApplicationErrors = Partial<Record<'firstName' | 'lastName' | 'cedula' | 'phone' | 'coverageZoneIds' | 'yearsExperience' | 'skills' | 'consent' | 'documents' | 'references', string>>;

/** Una clave de almacenamiento («carpeta/archivo»), nunca una URL. */
export const isStorageKey = (key: string | undefined) => !!key && /^[\w.-]+(\/[\w.-]+)+$/.test(key) && !/^https?:/i.test(key);

/** Error de las referencias, o nada si están bien. */
export function referencesError(references: ReferenceInput[], applicantPhone: string): string | undefined {
  if (references.length < REFERENCES_REQUIRED) return `Agrega ${REFERENCES_REQUIRED} referencias.`;
  const phones = references.map((r) => r.phone.replace(/\D/g, ''));
  if (references.some((r) => r.name.trim().length < 3)) return 'Escribe el nombre y apellido de cada referencia.';
  if (phones.some((p) => !/^09\d{8}$/.test(p))) return 'El celular de cada referencia debe tener 10 dígitos y empezar con 09.';
  if (references.some((r) => !REFERENCE_RELATIONS[r.relation])) return 'Elige de dónde te conoce cada referencia.';
  if (new Set(phones).size < phones.length) return 'Las dos referencias deben tener celulares distintos.';
  if (phones.includes(applicantPhone.replace(/\D/g, ''))) return 'Una referencia no puede tener tu mismo celular.';
  return undefined;
}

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
  const missing = DOCUMENT_ORDER.filter((d) => !isStorageKey(input.documents[d]));
  if (missing.length) errors.documents = `Falta: ${missing.map((d) => APPLICATION_DOCUMENTS[d].label.toLowerCase()).join(', ')}.`;
  const refs = referencesError(input.references, input.phone);
  if (refs) errors.references = refs;
  if (!input.consent) errors.consent = 'Para seguir, acepta que Arku revise tus antecedentes y referencias.';
  return errors;
}

/** Lo que falta para poder aprobar, en orden. Vacío si ya se puede. */
export function approvalBlockers(a: ProviderApplication): string[] {
  const out: string[] = [];
  if (a.status !== 'interview') out.push('Agendar y hacer la entrevista.');
  if (DOCUMENT_ORDER.some((d) => !isStorageKey(a.documents?.[d]))) out.push('Faltan fotos de documentos: pide que vuelva a postular con todas.');
  else if (!a.documentsReviewedBy) out.push('Revisar las fotos de la cédula, la cara y el certificado de antecedentes.');
  const pending = (a.references ?? []).filter((r) => !r.called).length;
  if ((a.references ?? []).length < REFERENCES_REQUIRED) out.push('Faltan referencias.');
  else if (pending) out.push(pending === 1 ? 'Llamar a 1 referencia.' : `Llamar a ${pending} referencias.`);
  return out;
}

export const isOpenApplication = (a: ProviderApplication) => a.status === 'received' || a.status === 'interview';
