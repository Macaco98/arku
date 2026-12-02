import type { Cents } from './types';

export function assertCents(value: number): asserts value is Cents {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Importe inválido: ${value}. Use centavos enteros no negativos.`);
  }
}

/** Formato de Ecuador (USD): 3500 → "$35,00"; 123456 → "$1.234,56". */
export function formatUSD(cents: Cents): string {
  assertCents(cents);
  const dollars = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rest = (cents % 100).toString().padStart(2, '0');
  return `$${dollars},${rest}`;
}

/** Sin centavos cuando son dólares enteros, para titulares: 4500 → "$45"; 4550 → "$45,50". */
export function formatUSDShort(cents: Cents): string {
  return formatUSD(cents).replace(/,00$/, '');
}

/** Lee un importe escrito por una persona ("120", "120,50", "$1.200,00") y lo pasa a centavos; undefined si no es válido. */
export function parseUSD(text: string): Cents | undefined {
  const clean = text.replace(/[$\s]/g, '');
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(clean) ?? /^(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!m) return undefined;
  const dollars = Number(m[1]!.replace(/\./g, ''));
  const cents = Number((m[2] ?? '0').padEnd(2, '0'));
  const total = dollars * 100 + cents;
  return Number.isSafeInteger(total) ? total : undefined;
}
