import { toMinor } from '../../payments/shared/format';
import type { Benefit, PromotionInput } from './domain';

/** Milliseconds that `zone` is ahead of UTC at the instant `ms`. */
function offset(ms: number, zone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return (
    Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) -
    Math.floor(ms / 1000) * 1000
  );
}
/** `2026-03-01T10:00` typed in `zone` to an instant. Empty text when the input is not a date. */
export function toIso(local: string, zone: string) {
  const guess = Date.parse(local + ':00Z');
  if (Number.isNaN(guess)) return '';
  // The second pass corrects the offset around a daylight-saving change.
  const first = guess - offset(guess, zone);
  return new Date(guess - offset(first, zone)).toISOString();
}
export function toLocal(iso: string, zone: string) {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? '' : new Date(ms + offset(ms, zone)).toISOString().slice(0, 16);
}
export const when = (iso: string, zone = 'Asia/Kolkata') =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: zone,
      })
    : '—';

/**
 * The form shows rupees, percentages and local times. The store keeps paise, basis points and
 * instants. Field names are the same in both, so a validation path is also a field name.
 */
export type Draft = PromotionInput;
const minor = (n: number) => toMinor(n);
const major = (n: number) => n / 100;
function benefitTo(b: Benefit, to: (n: number) => number): Benefit {
  switch (b.type) {
    case 'Percentage':
      return { ...b, rate: to(b.rate), maximum: to(b.maximum) };
    case 'Fixed Amount':
      return { ...b, amount: to(b.amount) };
    case 'Tiered':
      return {
        ...b,
        maximum: to(b.maximum),
        tiers: b.tiers.map((t) => ({
          from: b.basis === 'Order value' ? to(t.from) : t.from,
          rate: to(t.rate),
        })),
      };
    case 'Flash Sale':
      return {
        ...b,
        items: b.items.map((i) => ({ ...i, original: to(i.original), price: to(i.price) })),
      };
    case 'Buy X Get Y':
      return { ...b, value: b.reward === 'Free' ? b.value : to(b.value) };
    case 'Free Shipping':
      return { ...b, maximum: to(b.maximum) };
  }
}
export const toDraft = (p: PromotionInput): Draft => ({
  ...p,
  minimumAmount: major(p.minimumAmount),
  budget: major(p.budget),
  platformShare: major(p.platformShare),
  from: toLocal(p.from, p.timeZone),
  to: toLocal(p.to, p.timeZone),
  benefit: benefitTo(p.benefit, major),
});
export const fromDraft = (d: Draft): Draft => ({
  ...d,
  minimumAmount: minor(d.minimumAmount),
  budget: minor(d.budget),
  platformShare: minor(d.platformShare),
  from: toIso(d.from, d.timeZone),
  to: toIso(d.to, d.timeZone),
  benefit: benefitTo(d.benefit, minor),
});
/** Same text as the server builds a code from, with a random part. */
export function makeCode(format: string) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => letters[n % 32]).join(
    '',
  );
  return format.replace('{RANDOM}', part);
}
