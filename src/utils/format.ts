import { groupValues } from '@/shared/configuration/store';
// Read once at load: a localization change applies after a reload.
const l = groupValues('localization');
const locale = String(l.locale);
const money = { style: 'currency', currency: String(l.currency), currencyDisplay: l.currencyDisplay as 'symbol' | 'code' | 'name' } as const;
const numberFormatter = new Intl.NumberFormat(locale);
const currencyFormatter = new Intl.NumberFormat(locale, { ...money, maximumFractionDigits: 0 });
const shortCurrency = new Intl.NumberFormat(locale, { ...money, notation: 'compact', maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: l.dateStyle as 'short' | 'medium' | 'long', timeZone: String(l.timeZone) });

export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatCurrency = (value: number) => currencyFormatter.format(value);
export const formatShortCurrency = (value: number) => shortCurrency.format(value);
export const formatDate = (value: string) =>
  dateFormatter.format(new Date(value.includes('T') ? value : value + 'T12:00:00'));
