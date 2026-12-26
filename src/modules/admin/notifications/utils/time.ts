import type { Zone } from '../types';

/** Offset of a time zone from UTC, in milliseconds, at the given instant. */
export function zoneOffset(zone: string, at: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return local - Math.floor(at / 1000) * 1000;
}
/** `2026-12-30T10:00` in a time zone, as a UTC instant. */
export function zonedToIso(local: string, zone: Zone | string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return '';
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const first = guess - zoneOffset(zone, guess);
  // A second pass handles a zone that changes its offset between the guess and the result.
  return new Date(guess - zoneOffset(zone, first)).toISOString();
}
export function isoToZoned(iso: string, zone: Zone | string) {
  if (!iso) return '';
  const t = Date.parse(iso);
  return new Date(t + zoneOffset(zone, t)).toISOString().slice(0, 16);
}
export const formatZoned = (iso: string, zone: Zone | string = 'Asia/Kolkata') =>
  iso
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: zone,
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso))
    : '—';
export const day = (iso: string, zone: string = 'Asia/Kolkata') =>
  iso ? new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(iso)) : '';
/** The next run of a repeating schedule, always after the given one. */
export function nextRun(iso: string, recurrence: string) {
  const d = new Date(iso);
  if (recurrence === 'Daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (recurrence === 'Weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (recurrence === 'Monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else return '';
  return d.toISOString();
}
/** Quiet hours may wrap over midnight, for example 22:00 to 07:00. */
export function inQuietHours(iso: string, from: string, to: string, zone: string) {
  if (!from || !to || from === to) return false;
  const local = isoToZoned(iso, zone).slice(11);
  return from < to ? local >= from && local < to : local >= from || local < to;
}
