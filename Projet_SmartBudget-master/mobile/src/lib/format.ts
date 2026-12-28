/** Formatting helpers (French locale, Tunisian dinar). */

/** 1240.5 -> "1 240,5 DT" (up to 3 decimals = millimes). */
export function formatAmount(value: number, { sign = false }: { sign?: boolean } = {}): string {
  const abs = Math.abs(value).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const prefix = value < 0 ? '−' : sign && value > 0 ? '+' : '';
  return `${prefix}${abs} DT`;
}

/**
 * Parse what the user typed in an amount field. iOS French keyboards type "," as the
 * decimal separator. Returns null if invalid (not a number, <= 0, more than 3 decimals).
 */
export function parseAmount(input: string): number | null {
  const normalized = input.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,3})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 ? value : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date -> "YYYY-MM-DD" (not toISOString, which would use UTC and shift the day). */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "YYYY-MM-DD" -> local Date at midnight (new Date("YYYY-MM-DD") would be UTC). */
export function parseISODate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Date -> "YYYY-MM" */
export function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function addMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  return toMonthKey(new Date(y, m - 1 + delta, 1));
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "2026-10" -> "Octobre 2026" */
export function formatMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return capitalize(new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
}

/** "2026-10-17" -> "Aujourd'hui" | "Hier" | "Jeudi 15 octobre" */
export function formatDayLabel(isoDate: string): string {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (isoDate === toISODate(today)) return "Aujourd'hui";
  if (isoDate === toISODate(yesterday)) return 'Hier';
  return capitalize(parseISODate(isoDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** "2026-10" -> "oct." */
export function formatShortMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
}

/** 1250 -> "1,3k" (chart axes) */
export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1000) return `${(value / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}k`;
  return Math.round(value).toLocaleString('fr-FR');
}

/** "2027-06-30" -> "30 juin 2027" */
export function formatDate(isoDate: string): string {
  return parseISODate(isoDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
