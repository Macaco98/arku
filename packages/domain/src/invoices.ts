import { cedulaChecksumOk, isValidCedula } from './cedula';
import type { Cents, ISODate } from './types';

/**
 * Factura electrónica del SRI (Bernardo, 2026-12-08). Arku factura cada visita cobrada. Los precios
 * que ve el cliente ya incluyen el IVA del 15 %: la factura lo desglosa ($45,00 = $39,13 + $5,87).
 * La propina va completa al profesional y no entra en la factura de Arku. En esta versión la factura
 * es de prueba: no se envía al SRI ni sale un correo de verdad.
 */
export const IVA_PERCENT = 15;
/** Código del IVA del 15 % en el esquema del SRI (impuesto 2, porcentaje 4). */
const SRI_IVA_CODE = { codigo: '2', codigoPorcentaje: '4' } as const;

/** Datos de Arku como emisor. Son de prueba hasta tener RUC, firma electrónica y proveedor. */
export const ARKU_ISSUER = {
  ruc: '0000000000001',
  legalName: 'Arku (datos de prueba)',
  tradeName: 'Arku',
  address: 'Quito, Ecuador',
  establishment: '001',
  emissionPoint: '001',
  /** 1 = ambiente de pruebas del SRI, 2 = producción. */
  environment: '1',
  isDemo: true,
} as const;

export type BuyerIdKind = 'cedula' | 'ruc';
export const BUYER_ID_KINDS: Record<BuyerIdKind, string> = { cedula: 'Cédula', ruc: 'RUC' };
/** Tipo de identificación del comprador en el SRI. */
const SRI_ID_KIND: Record<BuyerIdKind, string> = { ruc: '04', cedula: '05' };

/** A nombre de quién sale la factura y a qué correo llega (id = id del cliente). */
export interface BillingProfile {
  id: string;
  email: string;
  idKind: BuyerIdKind;
  idNumber: string;
  /** Nombre completo o razón social. */
  name: string;
  /** Dirección del comprador. Con RUC es obligatoria; con cédula se usa la del jardín si falta. */
  address?: string;
  updatedAt: ISODate;
}

export interface BillingInput {
  email: string;
  idKind: BuyerIdKind;
  idNumber: string;
  name: string;
  address?: string;
}

export interface InvoiceLine {
  description: string;
  /** Precio sin IVA. */
  unitCents: Cents;
}

export interface Invoice {
  /** Mismo id que la reserva: una factura por visita. */
  id: string;
  bookingId: string;
  customerId: string;
  /** «001-001-000000123». */
  number: string;
  /** Clave de acceso de 49 dígitos. */
  accessKey: string;
  issuedAt: ISODate;
  buyer: { idKind: BuyerIdKind; idNumber: string; name: string; address: string; email?: string };
  lines: InvoiceLine[];
  /** Descuento sin IVA (por ejemplo, «Invita a un vecino»). */
  discountCents: Cents;
  /** Base imponible: líneas menos descuento, sin IVA. */
  subtotalCents: Cents;
  ivaCents: Cents;
  /** Lo que se cobró, con IVA. */
  totalCents: Cents;
  ivaPercent: number;
  /** «Visa •••• 4242». */
  paymentLabel: string;
  gardenName: string;
  visitDate: string;
  /** Correo al que se envió el PDF y el XML. */
  emailedTo?: string;
  emailedAt?: ISODate;
  isDemo: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isValidEmail = (email: string) => EMAIL.test(email.trim());

/**
 * RUC ecuatoriano: 13 dígitos que terminan en 001 (o un establecimiento mayor). Persona natural =
 * cédula + 001; sociedades (tercer dígito 9) y entidades públicas (6) tienen su propio dígito verificador.
 */
export function isValidRuc(input: string): boolean {
  const ruc = input.replace(/\D/g, '');
  if (ruc.length !== 13 || input.trim().length !== 13) return false;
  const province = Number(ruc.slice(0, 2));
  if (!((province >= 1 && province <= 24) || province === 30)) return false;
  if (Number(ruc.slice(10)) < 1) return false;
  const third = Number(ruc[2]);
  if (third < 6) return cedulaChecksumOk(ruc.slice(0, 10));
  const mod11 = (digits: string, weights: number[]) => {
    const sum = weights.reduce((s, w, i) => s + w * Number(digits[i]), 0);
    const r = 11 - (sum % 11);
    return r === 11 ? 0 : r;
  };
  if (third === 9) return mod11(ruc, [4, 3, 2, 7, 6, 5, 4, 3, 2]) === Number(ruc[9]);
  if (third === 6) return mod11(ruc, [3, 2, 7, 6, 5, 4, 3, 2]) === Number(ruc[8]) && Number(ruc.slice(9)) >= 1;
  return false;
}

/** Revisa los datos de facturación. Devuelve el error por campo, o nada si están bien. */
export function billingErrors(input: BillingInput): Partial<Record<keyof BillingInput, string>> {
  const errors: Partial<Record<keyof BillingInput, string>> = {};
  if (!isValidEmail(input.email)) errors.email = 'Escribe un correo válido, por ejemplo maria@gmail.com.';
  if (input.idKind === 'cedula' && !isValidCedula(input.idNumber)) errors.idNumber = 'Revisa la cédula: son 10 números.';
  if (input.idKind === 'ruc' && !isValidRuc(input.idNumber)) errors.idNumber = 'Revisa el RUC: son 13 números y termina en 001.';
  if (input.name.trim().length < 3) errors.name = input.idKind === 'ruc' ? 'Escribe la razón social.' : 'Escribe el nombre completo.';
  if (input.idKind === 'ruc' && (input.address?.trim().length ?? 0) < 5) errors.address = 'Con RUC, la factura lleva la dirección de la empresa.';
  return errors;
}

/** Quita el IVA de un precio que lo incluye. */
export const withoutIva = (cents: Cents): Cents => Math.round((cents * 100) / (100 + IVA_PERCENT));

/**
 * Montos de la factura a partir de lo que pagó el cliente (con IVA). La base imponible sale del total
 * para que base + IVA sea exactamente lo cobrado; el descuento sin IVA cuadra la diferencia.
 */
export function invoiceAmounts(lines: { description: string; cents: Cents }[], discountCents: Cents) {
  const gross = lines.reduce((s, l) => s + l.cents, 0);
  const totalCents = Math.max(0, gross - discountCents);
  const subtotalCents = withoutIva(totalCents);
  const ivaCents = totalCents - subtotalCents;
  const invoiceLines: InvoiceLine[] = lines.map((l) => ({ description: l.description, unitCents: withoutIva(l.cents) }));
  const linesCents = invoiceLines.reduce((s, l) => s + l.unitCents, 0);
  return { lines: invoiceLines, discountCents: Math.max(0, linesCents - subtotalCents), subtotalCents, ivaCents, totalCents };
}

/** «001-001-000000123». */
export function invoiceNumber(sequence: number): string {
  return `${ARKU_ISSUER.establishment}-${ARKU_ISSUER.emissionPoint}-${String(sequence).padStart(9, '0')}`;
}

/** Dígito verificador módulo 11 de la clave de acceso (pesos 2 a 7 desde la derecha). */
export function accessKeyCheckDigit(digits48: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits48.length - 1; i >= 0; i--) {
    sum += Number(digits48[i]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }
  const r = 11 - (sum % 11);
  return r === 11 ? 0 : r === 10 ? 1 : r;
}

/** Clave de acceso de 49 dígitos: fecha, tipo 01 (factura), RUC, ambiente, serie, secuencial, código, tipo de emisión y verificador. */
export function accessKey(issuedAt: ISODate, sequence: number, numericCode: string): string {
  const [y, m, d] = issuedAt.slice(0, 10).split('-');
  const serie = `${ARKU_ISSUER.establishment}${ARKU_ISSUER.emissionPoint}`;
  const base = `${d}${m}${y}01${ARKU_ISSUER.ruc}${ARKU_ISSUER.environment}${serie}${String(sequence).padStart(9, '0')}${numericCode.padStart(8, '0').slice(-8)}1`;
  return `${base}${accessKeyCheckDigit(base)}`;
}

/** Código numérico de 8 dígitos para la clave de acceso, estable para cada reserva. */
export function numericCodeFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return String(h % 100_000_000).padStart(8, '0');
}

const money = (cents: Cents) => (cents / 100).toFixed(2);
const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** XML de la factura (esquema 1.1.0 del SRI), sin firma: en el piloto lo firma el proveedor de facturación. */
export function invoiceXml(inv: Invoice): string {
  const [y, m, d] = inv.issuedAt.slice(0, 10).split('-');
  const [estab, ptoEmi, secuencial] = inv.number.split('-');
  const tax = `<codigo>${SRI_IVA_CODE.codigo}</codigo><codigoPorcentaje>${SRI_IVA_CODE.codigoPorcentaje}</codigoPorcentaje>`;
  const lineDiscounts = inv.lines.map((_, i) => (i === 0 ? inv.discountCents : 0));
  const detalles = inv.lines
    .map((l, i) => {
      const base = l.unitCents - lineDiscounts[i]!;
      const iva = Math.round((base * IVA_PERCENT) / 100);
      return `<detalle><codigoPrincipal>SERV-${i + 1}</codigoPrincipal><descripcion>${xmlText(l.description)}</descripcion><cantidad>1.00</cantidad><precioUnitario>${money(l.unitCents)}</precioUnitario><descuento>${money(lineDiscounts[i]!)}</descuento><precioTotalSinImpuesto>${money(base)}</precioTotalSinImpuesto><impuestos><impuesto>${tax}<tarifa>${IVA_PERCENT}</tarifa><baseImponible>${money(base)}</baseImponible><valor>${money(iva)}</valor></impuesto></impuestos></detalle>`;
    })
    .join('');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<factura id="comprobante" version="1.1.0">',
    `<infoTributaria><ambiente>${ARKU_ISSUER.environment}</ambiente><tipoEmision>1</tipoEmision><razonSocial>${xmlText(ARKU_ISSUER.legalName)}</razonSocial><nombreComercial>${ARKU_ISSUER.tradeName}</nombreComercial><ruc>${ARKU_ISSUER.ruc}</ruc><claveAcceso>${inv.accessKey}</claveAcceso><codDoc>01</codDoc><estab>${estab}</estab><ptoEmi>${ptoEmi}</ptoEmi><secuencial>${secuencial}</secuencial><dirMatriz>${xmlText(ARKU_ISSUER.address)}</dirMatriz></infoTributaria>`,
    `<infoFactura><fechaEmision>${d}/${m}/${y}</fechaEmision><tipoIdentificacionComprador>${SRI_ID_KIND[inv.buyer.idKind]}</tipoIdentificacionComprador><razonSocialComprador>${xmlText(inv.buyer.name)}</razonSocialComprador><identificacionComprador>${inv.buyer.idNumber}</identificacionComprador><direccionComprador>${xmlText(inv.buyer.address)}</direccionComprador><totalSinImpuestos>${money(inv.subtotalCents)}</totalSinImpuestos><totalDescuento>${money(inv.discountCents)}</totalDescuento><totalConImpuestos><totalImpuesto>${tax}<baseImponible>${money(inv.subtotalCents)}</baseImponible><valor>${money(inv.ivaCents)}</valor></totalImpuesto></totalConImpuestos><propina>0.00</propina><importeTotal>${money(inv.totalCents)}</importeTotal><moneda>DOLAR</moneda><pagos><pago><formaPago>19</formaPago><total>${money(inv.totalCents)}</total></pago></pagos></infoFactura>`,
    `<detalles>${detalles}</detalles>`,
    inv.buyer.email ? `<infoAdicional><campoAdicional nombre="Email">${xmlText(inv.buyer.email)}</campoAdicional></infoAdicional>` : '',
    '</factura>',
  ].join('\n');
}

/** Nombre de archivo para descargar: «factura-001-001-000000123.xml». */
export const invoiceFileName = (inv: Pick<Invoice, 'number'>, ext: 'xml' | 'pdf') => `factura-${inv.number}.${ext}`;
