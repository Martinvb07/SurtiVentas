/** Helpers shared by the lots dialog, the expiry page and picking hints. */

export type ExpiryTone = 'expired' | 'soon' | 'ok';

/** yyyy-mm-dd in local time (what the backend stores for dates). */
export function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole days from today to an ISO date (negative when it already passed). */
export function daysUntil(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

export function expiryTone(days: number): ExpiryTone {
  if (days < 0) return 'expired';
  if (days <= 30) return 'soon';
  return 'ok';
}

export function expiryLabel(days: number): string {
  if (days < 0) return days === -1 ? 'Venció ayer' : `Venció hace ${-days} días`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Vence mañana';
  if (days <= 60) return `Vence en ${days} días`;
  const months = Math.round(days / 30);
  return `Vence en ${months} meses`;
}
