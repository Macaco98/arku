const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "9 nov 2026". Sin Intl, que no siempre está completo en el teléfono. */
export function shortDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function parts(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return { weekday: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth() };
}

/** Fecha de servicio "YYYY-MM-DD" → "martes 1 de diciembre"; "Hoy" y "Mañana" si aplica. */
export function serviceDay(date: string, today?: string) {
  if (today && date === today) return 'Hoy';
  if (today && date === nextDay(today)) return 'Mañana';
  const p = parts(date);
  return `${DAYS[p.weekday]} ${p.day} de ${MONTHS_LONG[p.month]}`;
}

/** Para los botones de día: { top: "Mar", bottom: "1 dic" } o { top: "Hoy", … }. */
export function dayChip(date: string, today: string) {
  const p = parts(date);
  const bottom = `${p.day} ${MONTHS[p.month]}`;
  if (date === today) return { top: 'Hoy', bottom };
  if (date === nextDay(today)) return { top: 'Mañana', bottom };
  const name = DAYS[p.weekday]!;
  return { top: name.charAt(0).toUpperCase() + name.slice(1, 3), bottom };
}

/** "14 nov" para fechas "YYYY-MM-DD". */
export function dayMonth(date: string) {
  const p = parts(date);
  return `${p.day} ${MONTHS[p.month]}`;
}

function nextDay(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Tiempo que falta hasta `expiresAt` como "9:05". "0:00" si ya pasó. */
export function countdown(expiresAt: string | undefined, now: number) {
  if (!expiresAt) return '';
  const left = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** "Ahora", "Hace 5 min", "Hace 2 h", "Ayer" o "9 nov 2026". */
export function timeAgo(iso: string, now: number) {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  if (minutes < 24 * 60) return `Hace ${Math.floor(minutes / 60)} h`;
  if (minutes < 48 * 60) return 'Ayer';
  return shortDate(iso);
}

/** "2026-11" → "Noviembre 2026". */
export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS_LONG[(m ?? 1) - 1] ?? '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

/** Cuándo se le paga al profesional (Bernardo, 2026-12-01): cuando el procesador acredita el cobro, no en una fecha fija del mes. */
export const PAYOUT_NOTE = 'Te pagamos apenas el procesador de pagos acredite el cobro en la cuenta de Arku.';

/** En qué va el pago de un trabajo, para el profesional. */
export function payoutNote(payout?: { status: 'charged' | 'settled' | 'paid'; paidAt?: string }) {
  if (payout?.status === 'paid') return payout.paidAt ? `Arku te pagó este trabajo el ${shortDate(payout.paidAt)}. Mira el comprobante en Ganancias.` : 'Arku ya te pagó este trabajo.';
  if (payout?.status === 'settled') return 'El dinero ya llegó a la cuenta de Arku. Te lo transferimos en estos días.';
  if (payout?.status === 'charged') return `Ya se le cobró al cliente. ${PAYOUT_NOTE}`;
  return PAYOUT_NOTE;
}
