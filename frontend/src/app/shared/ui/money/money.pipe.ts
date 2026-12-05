import { Pipe, PipeTransform } from '@angular/core';

const FULL = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** "$ 684.000.000" — full amount in Colombian pesos. */
export function formatMoney(value: number | null | undefined): string {
  return FULL.format(Number(value ?? 0)).replace(/ /g, ' ');
}

/**
 * Short amount for tight spaces: "$ 684,0 M", "$ 1,2 MM", "$ 45 mil".
 * Colombian usage: "mil" = 10³, "M" (millones) = 10⁶, "MM" (miles de millones) = 10⁹.
 */
export function formatMoneyCompact(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const fmt = (v: number, digits: number) =>
    v.toLocaleString('es-CO', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (abs >= 1e9) return `${sign}$ ${fmt(abs / 1e9, 1)} MM`;
  if (abs >= 1e6) return `${sign}$ ${fmt(abs / 1e6, 1)} M`;
  if (abs >= 1e4) return `${sign}$ ${fmt(abs / 1e3, 0)} mil`;
  return formatMoney(n);
}

/**
 *   {{ total | money }}            → $ 684.000.000
 *   {{ total | money: 'compact' }} → $ 684,0 M
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined, mode: 'full' | 'compact' = 'full'): string {
    return mode === 'compact' ? formatMoneyCompact(value) : formatMoney(value);
  }
}
