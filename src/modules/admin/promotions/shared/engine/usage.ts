import { sum } from '../../../orders/shared/domain';
import type {
  Campaign,
  EffectiveStatus,
  Promotion,
  Redemption,
  RedemptionLine,
  Settings,
} from '../domain';

/** What a promotion has used so far. Always derived from the redemption records. */
export type Usage = {
  count: number;
  spent: number;
  units: number;
  customers: Record<string, number>;
  skuUnits: Record<string, number>;
  reservedUnits: Record<string, number>;
  /** Units by customer and SKU, keyed `customer|sku`. */
  customerUnits: Record<string, number>;
};
export const noUsage = (): Usage => ({
  count: 0,
  spent: 0,
  units: 0,
  customers: {},
  skuUnits: {},
  reservedUnits: {},
  customerUnits: {},
});
/** Discount money that still counts against the budget. */
export const spentOf = (r: Redemption) =>
  r.countsBudget ? r.discount + r.shipping - sum(r.adjustments, (a) => a.amount) : 0;
/** Cancelled units leave the regular-price part of a line first. */
export const unitsOf = (r: Redemption, l: RedemptionLine) =>
  r.countsUse ? Math.min(l.units, l.quantity - l.cancelled) : 0;

export function usageMap(redemptions: Redemption[], settings: Settings) {
  const map = new Map<string, Usage>();
  const add = (list: Record<string, number>, key: string, n: number) => {
    list[key] = (list[key] ?? 0) + n;
  };
  for (const r of redemptions) {
    const u = map.get(r.promotionId) ?? noUsage();
    map.set(r.promotionId, u);
    u.spent += spentOf(r);
    if (!r.countsUse) continue;
    u.count++;
    add(u.customers, r.customerId, 1);
    const waits =
      r.status === 'Reserved' && settings.quotaPolicy === 'Count when the order is confirmed';
    for (const l of r.lines) {
      const n = unitsOf(r, l);
      if (r.status === 'Reserved') add(u.reservedUnits, l.skuId, n);
      if (waits) continue;
      u.units += n;
      add(u.skuUnits, l.skuId, n);
      add(u.customerUnits, r.customerId + '|' + l.skuId, n);
    }
  }
  return map;
}
export const campaignSpent = (c: Campaign, promotions: Promotion[], usage: Map<string, Usage>) =>
  sum(
    promotions.filter((p) => p.campaignId === c.id),
    (p) => usage.get(p.id)?.spent ?? 0,
  );

function timed(x: { status: string; from: string; to: string }, at: string): EffectiveStatus {
  if (x.status !== 'Active') return x.status as EffectiveStatus;
  return x.to <= at ? 'Expired' : x.from > at ? 'Scheduled' : 'Active';
}
export function campaignStatus(c: Campaign, spent: number, at: string): EffectiveStatus {
  const status = timed(c, at);
  return status === 'Active' && c.budget && spent >= c.budget ? 'Budget Exhausted' : status;
}
/** The configured status is what an administrator chose. This is what applies at `at`. */
export function effectiveStatus(
  p: Promotion,
  usage: Usage,
  at: string,
  campaign?: { status: EffectiveStatus },
): EffectiveStatus {
  const status = timed(p, at);
  if (status !== 'Active') return status;
  if (p.totalLimit && usage.count >= p.totalLimit) return 'Usage Limit Reached';
  if (p.maximumUnits && usage.units >= p.maximumUnits) return 'Usage Limit Reached';
  if (p.benefit.type === 'Flash Sale') {
    const { items } = p.benefit;
    if (items.every((i) => (usage.skuUnits[i.skuId] ?? 0) >= i.quota)) return 'Usage Limit Reached';
  }
  if (p.budget && usage.spent >= p.budget) return 'Budget Exhausted';
  // Campaign limits apply on top of the promotion limits. A campaign draft does not run either.
  return campaign && campaign.status !== 'Active' ? campaign.status : 'Active';
}
