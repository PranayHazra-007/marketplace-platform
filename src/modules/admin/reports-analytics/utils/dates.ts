import type { CompareMode, Grouping, Preset } from '../constants';
import type { ComparisonPeriod, DateRange } from '../types';

const DAY = 86_400_000;
const num = (d: string) => Date.parse(d.slice(0, 10) + 'T00:00:00Z') / DAY;
const key = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const shift = (d: string, days: number) => key(num(d) + days);
export const daysBetween = (from: string, to: string) => num(to) - num(from);
const ymd = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const parts = (d: string) => ({
  y: Number(d.slice(0, 4)),
  m: Number(d.slice(5, 7)) - 1,
  d: Number(d.slice(8, 10)),
});
const endOfMonth = (y: number, m: number) => ymd(y, m + 1, 0);

/** The financial year in India runs from 1 April to 31 March. */
export function financialYearStart(today: string) {
  const { y, m } = parts(today);
  return ymd(m >= 3 ? y : y - 1, 3, 1);
}
/** `today` is the current date in the application time zone. The result never goes beyond it for open periods. */
export function resolveRange(
  preset: Preset,
  today: string,
  custom?: Partial<DateRange>,
): DateRange {
  const { y, m } = parts(today);
  const q = Math.floor(m / 3);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday':
      return { from: shift(today, -1), to: shift(today, -1) };
    case 'last7':
      return { from: shift(today, -6), to: today };
    case 'last30':
      return { from: shift(today, -29), to: today };
    case 'last90':
      return { from: shift(today, -89), to: today };
    case 'thisMonth':
      return { from: ymd(y, m, 1), to: today };
    case 'lastMonth':
      return { from: ymd(y, m - 1, 1), to: endOfMonth(y, m - 1) };
    case 'thisQuarter':
      return { from: ymd(y, q * 3, 1), to: today };
    case 'lastQuarter':
      return { from: ymd(y, q * 3 - 3, 1), to: endOfMonth(y, q * 3 - 1) };
    case 'thisYear':
      return { from: ymd(y, 0, 1), to: today };
    case 'lastYear':
      return { from: ymd(y - 1, 0, 1), to: ymd(y - 1, 11, 31) };
    case 'financialYear':
      return { from: financialYearStart(today), to: today };
    default:
      return { from: custom?.from ?? shift(today, -29), to: custom?.to ?? today };
  }
}
export function validRange(r: DateRange) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(r.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.to) &&
    r.from <= r.to &&
    !Number.isNaN(num(r.from)) &&
    !Number.isNaN(num(r.to))
  );
}
/** A partial period is compared with the same number of days, never with a full earlier one. */
export function compareRange(range: DateRange, c: ComparisonPeriod): DateRange | null {
  const mode: CompareMode = c.mode;
  if (mode === 'none') return null;
  const days = daysBetween(range.from, range.to) + 1;
  if (mode === 'previous') return { from: shift(range.from, -days), to: shift(range.from, -1) };
  if (mode === 'lastYear') {
    const f = parts(range.from);
    const t = parts(range.to);
    return { from: ymd(f.y - 1, f.m, f.d), to: ymd(t.y - 1, t.m, t.d) };
  }
  return c.from && c.to ? { from: c.from, to: c.to } : null;
}
export const inRange = (d: string, r: DateRange) => d >= r.from && d <= r.to;
const weekStart = (d: string) => shift(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
/** The label of the period that a day or an hour falls in. Weeks start on Monday. */
export function bucketOf(d: string, g: Grouping, hour?: number | null) {
  const day = d.slice(0, 10);
  switch (g) {
    case 'hour':
      return day + ' ' + String(hour ?? 0).padStart(2, '0') + ':00';
    case 'week':
      return weekStart(day);
    case 'month':
      return day.slice(0, 7);
    case 'quarter':
      return day.slice(0, 4) + '-Q' + (Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1);
    case 'year':
      return day.slice(0, 4);
    default:
      return day;
  }
}
/** Every period of the range, so that a quiet period shows as an empty step and not as a gap. */
export function buckets(range: DateRange, g: Grouping): string[] {
  if (g === 'hour') return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (let d = range.from; d <= range.to; d = shift(d, 1)) {
    const b = bucketOf(d, g);
    if (!seen.has(b)) {
      seen.add(b);
      out.push(b);
    }
  }
  return out;
}
/** A grouping that suits the length of the range. */
export function defaultGrouping(range: DateRange): Grouping {
  const n = daysBetween(range.from, range.to) + 1;
  return n <= 1 ? 'hour' : n <= 62 ? 'day' : n <= 200 ? 'week' : n <= 800 ? 'month' : 'quarter';
}
export const fyLabel = (today: string) => {
  const y = Number(financialYearStart(today).slice(0, 4));
  return 'FY ' + y + '-' + String(y + 1).slice(2);
};
