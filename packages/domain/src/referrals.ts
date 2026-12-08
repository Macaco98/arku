/**
 * «Invita a un vecino» (Bernardo, 2026-12-08): quien invita y quien llega reciben $10 de descuento en
 * cada una de sus dos próximas visitas. Lo paga Arku: el profesional recibe lo mismo de siempre.
 *
 * El invitado recibe sus descuentos al crear la cuenta con el código. Quien invitó los recibe cuando su
 * vecino termina su primera visita (elegido por Claude, pendiente de confirmar con Bernardo).
 */
import type { Cents, ISODate } from './types';

/** Descuento de cada visita. */
export const REFERRAL_DISCOUNT_CENTS: Cents = 1000;
/** Visitas con descuento para cada uno. */
export const REFERRAL_VISITS = 2;
/** Dominio del enlace para compartir; el definitivo está pendiente, igual que el de la visita. */
export const REFERRAL_LINK_BASE = 'https://arku.ec/invita/';

/** Un descuento de $10 para una visita. Se aparta al reservar y se devuelve si la reserva se cancela. */
export interface ReferralCredit {
  id: string;
  cents: Cents;
  /** «welcome» = lo recibió al llegar invitado; «inviter» = porque su vecino terminó su primera visita. */
  reason: 'welcome' | 'inviter';
  /** Nombre corto del otro: «Ana P.». */
  fromName: string;
  createdAt: ISODate;
  /** Reserva en la que se aplicó. */
  bookingId?: string;
}

/** Invitación de un cliente (id = id del cliente). */
export interface ReferralAccount {
  id: string;
  /** «ANA4821»: se comparte por enlace o se escribe al crear la cuenta. */
  code: string;
  /** Nombre corto para mostrar a quien recibe la invitación: «Ana P.». */
  displayName: string;
  /** Cliente que lo invitó, si llegó con un código. */
  invitedBy?: string;
  /** Ya se les dieron los descuentos a quien invitó (su primera visita terminó). */
  inviterRewardedAt?: ISODate;
  credits: ReferralCredit[];
  createdAt: ISODate;
}

/** Lo que el cliente ve de una persona que invitó. */
export interface ReferralFriend {
  name: string;
  /** «joined» = creó su cuenta; «rewarded» = terminó su primera visita y ya tienes tus descuentos. */
  status: 'joined' | 'rewarded';
  joinedAt: ISODate;
}

/** «ANA4821»: letras del nombre sin tildes (hasta 4) y 4 dígitos. */
export function makeReferralCode(firstName: string, digits: string) {
  const letters = firstName
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 4);
  return `${letters || 'ARKU'}${digits.replace(/\D/g, '').padStart(4, '0').slice(-4)}`;
}

/** Sin espacios ni guiones y en mayúsculas: « ana-4821 » → «ANA4821». */
export function normalizeReferralCode(code: string) {
  return code.replace(/[\s-]/g, '').toUpperCase();
}

export function isReferralCodeFormat(code: string) {
  return /^[A-Z]{1,4}\d{4}$/.test(normalizeReferralCode(code));
}

/** Descuentos sin usar, el más antiguo primero. */
export function availableCredits(account: Pick<ReferralAccount, 'credits'> | undefined): ReferralCredit[] {
  return (account?.credits ?? []).filter((c) => !c.bookingId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** El descuento no puede pasar del precio de la visita. */
export function discountFor(credit: Pick<ReferralCredit, 'cents'>, priceCents: Cents): Cents {
  return Math.max(0, Math.min(credit.cents, priceCents));
}

export function referralLink(code: string) {
  return `${REFERRAL_LINK_BASE}${code}`;
}

/** Texto para compartir por WhatsApp u otra app. */
export function referralShareMessage(code: string, firstName: string) {
  return `${firstName} te invita a Arku, mantenimiento de jardines en Cumbayá y Tumbaco con precio garantizado. Tienes $10 de descuento en tus 2 primeras visitas con el código ${code}: ${referralLink(code)}`;
}
