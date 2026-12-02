import type { AssignmentMode, ExtraWish, ServiceWindow } from '@arku/domain';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

/** Pasos de Reservar: fecha, profesional y resumen. */
export const RESERVA_STEPS = 3;

/** Borrador de C09–C13 mientras el cliente elige cuándo y quién. No se guarda hasta confirmar. */
export interface ReservaDraft {
  quoteId: string;
  date?: string;
  window?: ServiceWindow;
  mode: AssignmentMode;
  providerId?: string;
  /** «Volver a pedir»: el profesional que el cliente quiere repetir. */
  rebookProviderId?: string;
  /** Tarjeta elegida para esta reserva; si falta, la principal. */
  cardId?: string;
  /** Ya se preseleccionó al profesional de confianza una vez; no se vuelve a imponer. */
  trustedApplied?: boolean;
  /** «¿Algo más para esta visita?» */
  extraWish?: ExtraWish;
}

interface ReservaValue {
  draft: ReservaDraft;
  update: (changes: Partial<ReservaDraft>) => void;
}

const ReservaContext = createContext<ReservaValue | null>(null);

export function ReservaProvider({ initial, children }: { initial: ReservaDraft; children: ReactNode }) {
  const [draft, setDraft] = useState(initial);
  const value = useMemo(() => ({ draft, update: (changes: Partial<ReservaDraft>) => setDraft((d) => ({ ...d, ...changes })) }), [draft]);
  return <ReservaContext.Provider value={value}>{children}</ReservaContext.Provider>;
}

export function useReserva() {
  const value = useContext(ReservaContext);
  if (!value) throw new Error('useReserva debe usarse dentro de ReservaProvider');
  return value;
}

/**
 * «Volver a pedir» desde el perfil de un profesional: se recuerda aquí mientras
 * el cliente elige el jardín y acepta la cotización. Se lee una sola vez.
 */
let rebook: string | undefined;

export function setRebookProvider(providerId: string | undefined) {
  rebook = providerId;
}

export function peekRebookProvider() {
  return rebook;
}

export function takeRebookProvider() {
  const id = rebook;
  rebook = undefined;
  return id;
}
