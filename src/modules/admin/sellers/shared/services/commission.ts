import type { CommissionRule } from '../types';

/** Whole paise, half up. A minimum or maximum applies to the combined percentage and fixed amount. */
export function commissionFor(rule: Pick<CommissionRule, 'type' | 'ratePercent' | 'fixedMinor' | 'minMinor' | 'maxMinor'>, valueMinor: number, quantity: number) {
  const percent = rule.type === 'fixed-per-unit' ? 0 : Math.round((Math.max(0, valueMinor) * (rule.ratePercent ?? 0)) / 100);
  const flat = rule.type === 'percentage' ? 0 : Math.round((rule.fixedMinor ?? 0) * quantity);
  return Math.min(rule.maxMinor ?? Number.MAX_SAFE_INTEGER, Math.max(rule.minMinor ?? 0, percent + flat));
}
