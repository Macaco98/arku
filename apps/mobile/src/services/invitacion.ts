import { normalizeReferralCode } from '@arku/domain';
import { Platform } from 'react-native';

/**
 * Código de invitación con que llegó la persona (enlace arku.ec/invita/CÓDIGO), guardado mientras
 * crea la cuenta para escribirlo solo en «Tus datos».
 */
let pending: string | undefined;

export function rememberInviteCode(code: string) {
  pending = normalizeReferralCode(code);
}

export function pendingInviteCode() {
  return pending;
}

export function clearInviteCode() {
  pending = undefined;
}

/** Copia texto en la web; en el teléfono se comparte con el menú del sistema. */
export function canCopy() {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.clipboard;
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}
