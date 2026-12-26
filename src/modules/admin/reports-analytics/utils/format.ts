import type { Cell, Unit } from '../types';

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const inr2 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const plain = (d: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: d });
export const money = (v: number, decimals = 0) => (decimals ? inr2 : inr).format(v);
export const compactMoney = (v: number) => '₹' + compact.format(v);
/** A value for display. A missing value is shown as unavailable, never as zero. */
export function formatValue(
  v: Cell | undefined,
  unit: Unit = 'number',
  decimals = unit === 'currency' || unit === 'count' ? 0 : 1,
): string {
  if (v === null || v === undefined || v === '') return 'Unavailable';
  if (typeof v === 'string') return v;
  if (Number.isNaN(v)) return 'Unavailable';
  switch (unit) {
    case 'currency':
      return money(v, decimals);
    case 'percent':
      return plain(decimals).format(v) + '%';
    case 'days':
      return plain(decimals).format(v) + ' d';
    case 'hours':
      return plain(decimals).format(v) + ' h';
    case 'minutes':
      return plain(decimals).format(v) + ' min';
    case 'rating':
      return plain(1).format(v) + ' / 5';
    default:
      return plain(decimals).format(v);
  }
}
export const formatChange = (v: number | null) =>
  v === null ? 'No comparison' : (v > 0 ? '+' : '') + plain(1).format(v) + '%';
export const shortAxis = (v: number, unit: Unit) =>
  unit === 'currency' ? compactMoney(v) : unit === 'percent' ? v + '%' : compact.format(v);
