import { Linking } from 'react-native';

/**
 * WhatsApp de soporte de Arku, en formato internacional sin «+».
 * Por ahora es el número de Bernardo (2026-12-01); se cambia con EXPO_PUBLIC_SUPPORT_WHATSAPP
 * cuando Arku tenga el suyo.
 */
export const SUPPORT_WHATSAPP = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '593994606189';

/** «099 460 6189»: el número como se escribe en Ecuador. */
export function supportPhoneLabel(intl = SUPPORT_WHATSAPP) {
  const local = intl.startsWith('593') ? `0${intl.slice(3)}` : intl;
  return local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : local;
}

export function supportWhatsAppUrl(message: string) {
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

/**
 * Abre WhatsApp con el mensaje escrito. Sin WhatsApp, abre la página web de WhatsApp.
 * Devuelve false si el teléfono no pudo abrir el enlace (el número también se muestra en Ayuda).
 */
export async function openSupportChat(message = 'Hola, Arku. Necesito ayuda con la app.'): Promise<boolean> {
  try {
    await Linking.openURL(supportWhatsAppUrl(message));
    return true;
  } catch {
    return false;
  }
}
