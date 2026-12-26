import type { Config } from './types';
export function currency(amount: number, c: Config) {
  return new Intl.NumberFormat(c.locale, {
    style: 'currency',
    currency: c.currency,
    minimumFractionDigits: amount % 100 ? 2 : 0,
  }).format(amount / 100);
}
export const priceRange = (min: number, max: number, c: Config) =>
  min === max ? currency(min, c) : currency(min, c) + ' – ' + currency(max, c);
export const discount = (price: number, original: number | null) =>
  original && original > price && price >= 0
    ? Math.floor(((original - price) * 100) / original)
    : 0;
export const availability = (stock: boolean) => (stock ? 'In stock' : 'Out of stock');
