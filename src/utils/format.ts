const numberFormatter = new Intl.NumberFormat('en-IN');
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const shortCurrency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatCurrency = (value: number) => currencyFormatter.format(value);
export const formatShortCurrency = (value: number) => shortCurrency.format(value);
export const formatDate = (value: string) =>
  dateFormatter.format(new Date(value.includes('T') ? value : value + 'T12:00:00'));
