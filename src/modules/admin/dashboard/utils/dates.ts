import type { DateRange } from '../types';

const dayMs = 86_400_000;
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
export const dayNumber = (day: string) => Date.parse(day + 'T00:00:00Z') / dayMs;
export const dayKey = (day: number) => dateKey(new Date(day * dayMs));
export const shiftDay = (day: string, offset: number) => dayKey(dayNumber(day) + offset);

export function todayKey(date = new Date()) {
  return dateKey(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())));
}

export const rangeOptions = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last7', 'Last 7 Days'],
  ['last30', 'Last 30 Days'],
  ['thisMonth', 'This Month'],
  ['lastMonth', 'Last Month'],
  ['thisYear', 'This Year'],
  ['custom', 'Custom Date Range'],
] as const;
export type RangePreset = (typeof rangeOptions)[number][0];

export function getPresetRange(
  preset: Exclude<RangePreset, 'custom'>,
  now = new Date(),
): DateRange {
  const to = todayKey(now);
  const year = now.getFullYear();
  const month = now.getMonth();
  switch (preset) {
    case 'today':
      return { from: to, to };
    case 'yesterday':
      return { from: shiftDay(to, -1), to: shiftDay(to, -1) };
    case 'last7':
      return { from: shiftDay(to, -6), to };
    case 'last30':
      return { from: shiftDay(to, -29), to };
    case 'thisMonth':
      return { from: dateKey(new Date(Date.UTC(year, month, 1))), to };
    case 'lastMonth':
      return {
        from: dateKey(new Date(Date.UTC(year, month - 1, 1))),
        to: dateKey(new Date(Date.UTC(year, month, 0))),
      };
    case 'thisYear':
      return { from: dateKey(new Date(Date.UTC(year, 0, 1))), to };
  }
}

export function isValidRange({ from, to }: DateRange) {
  const validDay = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(dayNumber(value)) &&
    dayKey(dayNumber(value)) === value;
  return validDay(from) && validDay(to) && from <= to;
}

export function previousRange(range: DateRange): DateRange {
  return {
    from: shiftDay(range.from, -(dayNumber(range.to) - dayNumber(range.from) + 1)),
    to: shiftDay(range.from, -1),
  };
}
