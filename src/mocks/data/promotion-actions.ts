import {
  aggregate,
  check,
  money,
  portion,
  progress,
  sum,
  type Order,
} from '@/modules/admin/orders/shared/domain';
import {
  commandSchema,
  fundingOf,
  normalizeCode,
  type Applied,
  type Campaign,
  type Command,
  type Promotion,
  type PromotionInput,
  type Redemption,
  type RedemptionLine,
  type Store,
} from '@/modules/admin/promotions/shared/domain';
import {
  evaluate,
  type CartCustomer,
  type Evaluation,
} from '@/modules/admin/promotions/shared/engine/evaluate';
import {
  campaignSpent,
  effectiveStatus,
  noUsage,
  usageMap,
} from '@/modules/admin/promotions/shared/engine/usage';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { readCategories } from './categories';
import { now } from './clock';
import { customerData } from './customers';
import { transaction } from './order-actions';
import { catalog } from './order-catalog';
import { allProducts } from './products';
import { customerOf, inputCart, rulesOf } from './promotion-cart';
import { savePromotions, storedPromotions } from './promotion-store';
import { storedShipping } from './shipping-store';

const actor = 'Super Admin';
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 12).toUpperCase();
type Note = Partial<Pick<Promotion, 'id'>> & {
  reference?: string;
  previous?: string;
  next?: string;
};

/** Append-only history. Nothing in this module edits or removes an entry. */
function note(s: Store, type: string, promotionId: string, description = '', more: Note = {}) {
  s.activity.unshift({
    id: uid('PAC'),
    promotionId,
    reference: more.reference ?? promotionId,
    type,
    description,
    previous: more.previous ?? '',
    next: more.next ?? '',
    by: actor,
    date: now(),
  });
}
const find = <T extends { id: string }>(rows: T[], id: string, name: string) => {
  const row = rows.find((r) => r.id === id);
  check(row, name + ' not found.');
  return row;
};
const usageOf = (s: Store, id: string) => usageMap(s.redemptions, s.settings).get(id) ?? noUsage();
/** Writes a limit to the history once, when a command reaches it. */
function recordLimits(s: Store, p: Promotion) {
  const status = effectiveStatus(p, usageOf(s, p.id), now());
  const limits: Partial<Record<typeof status, string>> = {
    'Usage Limit Reached': 'Usage Limit Reached',
    'Budget Exhausted': 'Budget Exhausted',
    Expired: 'Promotion Expired',
  };
  if (p.recorded === status) return;
  p.recorded = limits[status] ? status : '';
  if (limits[status]) note(s, limits[status], p.id, p.name, { next: status });
}

// Configuration

function verify(s: Store, p: PromotionInput, old?: Promotion) {
  const { eligibility: e, benefit: b } = p;
  const products = allProducts();
  const skus = products.flatMap((x) => x.skus.map((k) => ({ ...k, product: x })));
  const known = (list: string[], have: Iterable<string>, name: string) => {
    const set = new Set(have);
    check(
      list.every((id) => set.has(id)),
      'A selected ' + name + ' no longer exists.',
    );
  };
  const { people, state } = customerData();
  const sellers = sellerOptions();
  known(
    [...e.productIds, ...e.excludedProductIds],
    products.map((x) => x.id),
    'product',
  );
  known(
    [...e.skuIds, ...e.excludedSkuIds],
    skus.map((x) => x.id),
    'SKU',
  );
  known(
    e.categoryIds,
    readCategories().map((c) => c.id),
    'category',
  );
  known(
    e.brandIds,
    products.map((x) => x.brandId ?? ''),
    'brand with products',
  );
  known(
    e.sellerIds,
    sellers.map((x) => x.id),
    'seller',
  );
  known(e.customerIds, people.keys(), 'customer');
  known(
    e.groupIds,
    state.groups.map((g) => g.id),
    'customer group',
  );
  known(
    e.segmentIds,
    state.segments.map((g) => g.id),
    'customer segment',
  );
  known(
    e.tierIds,
    state.tiers.map((t) => t.id),
    'loyalty tier',
  );
  known(
    e.zoneIds,
    storedShipping().zones.map((z) => z.id),
    'shipping zone',
  );
  if (p.code)
    check(
      !s.promotions.some((x) => x.id !== p.id && normalizeCode(x.code) === p.code),
      'The coupon code ' + p.code + ' is already in use.',
    );
  check(
    e.sellerIds.every((id) => sellers.find((x) => x.id === id)?.active),
    'A selected seller is not verified, approved and active.',
  );
  // Named items outside the seller scope could never match, so the rule would be contradictory.
  const named = [
    ...products.filter((x) => e.productIds.includes(x.id)),
    ...skus.filter((x) => e.skuIds.includes(x.id)).map((x) => x.product),
  ];
  if (e.sellerIds.length)
    check(
      named.every((x) => e.sellerIds.includes(x.sellerId ?? '')),
      'A selected product does not belong to the selected seller.',
    );
  if (b.type === 'Flash Sale') {
    known(
      b.items.map((i) => i.skuId),
      skus.map((x) => x.id),
      'SKU',
    );
    for (const i of b.items) {
      const sku = skus.find((x) => x.id === i.skuId)!;
      const same =
        old?.benefit.type === 'Flash Sale' && old.benefit.items.find((x) => x.skuId === i.skuId);
      // The regular price is a snapshot. It is taken once and never written to the product.
      i.original = same ? same.original : sku.sellingMinor;
      check(i.price < i.original, sku.code + ': the sale price must be below the regular price.');
      if (e.sellerIds.length)
        check(
          e.sellerIds.includes(sku.product.sellerId ?? ''),
          sku.code + ' does not belong to the selected seller.',
        );
    }
    check(
      s.settings.scheduledFlashSales || p.status !== 'Active' || p.from <= now(),
      'Scheduled flash sales are disabled in settings.',
    );
  }
  if (b.type === 'Buy X Get Y') {
    known(
      b.rewardProductIds,
      products.map((x) => x.id),
      'reward product',
    );
    known(
      b.rewardSkuIds,
      skus.map((x) => x.id),
      'reward SKU',
    );
    if (p.owner === 'Seller')
      check(
        [
          ...products.filter((x) => b.rewardProductIds.includes(x.id)),
          ...skus.filter((x) => b.rewardSkuIds.includes(x.id)).map((x) => x.product),
        ].every((x) => e.sellerIds.includes(x.sellerId ?? '')),
        'A reward must belong to the seller of the offer.',
      );
  }
  if (p.campaignId) {
    const c = find(s.campaigns, p.campaignId, 'Campaign');
    check(c.status !== 'Archived', 'The campaign is archived.');
    check(
      p.from >= c.from && p.to <= c.to,
      'The promotion dates must be inside the campaign ' + c.name + '.',
    );
  }
}
function savePromotion(s: Store, input: PromotionInput) {
  const old = input.id ? find(s.promotions, input.id, 'Promotion') : undefined;
  check(old?.status !== 'Archived', 'Archived promotions are read-only. Duplicate it instead.');
  verify(s, input, old);
  const used = old && s.redemptions.some((r) => r.promotionId === old.id);
  if (old && used) {
    // Past redemptions name this code and benefit. Limits and dates can still change.
    check(old.code === input.code, 'The code cannot change after the first use. Duplicate it.');
    check(old.benefit.type === input.benefit.type, 'The type cannot change after the first use.');
  }
  const review =
    input.owner === 'Seller' || (input.activation === 'Coupon' && s.settings.couponApproval);
  // A changed seller offer needs a new review, because the approval was for other terms.
  const terms = (p: PromotionInput) =>
    JSON.stringify([p.benefit, p.eligibility, p.platformShare, p.budget, p.from, p.to]);
  const same = old && terms(old) === terms(input);
  const approval = !review
    ? 'Not required'
    : old?.approval === 'Approved' && same
      ? 'Approved'
      : 'Pending';
  const date = now();
  const p: Promotion = {
    ...input,
    id: old?.id ?? 'PRM-' + ++s.sequence,
    status: approval === 'Pending' ? 'Draft' : input.status,
    approval,
    approvedBy: approval === 'Approved' ? (old?.approvedBy ?? '') : '',
    reviewNote: approval === 'Approved' ? (old?.reviewNote ?? '') : '',
    recorded: '',
    createdBy: old?.createdBy ?? actor,
    createdAt: old?.createdAt ?? date,
    updatedAt: date,
  };
  s.promotions = old ? s.promotions.map((x) => (x === old ? p : x)) : [p, ...s.promotions];
  const noun = p.benefit.type === 'Flash Sale' ? 'Flash Sale' : p.code ? 'Coupon' : 'Promotion';
  note(s, noun + (old ? ' Updated' : ' Created'), p.id, p.name, {
    previous: old?.status,
    next: p.status,
  });
  if (p.status === 'Active' && old?.status !== 'Active') started(s, p, old?.status ?? '');
  if (approval === 'Pending')
    note(s, 'Approval Requested', p.id, p.owner === 'Seller' ? 'Seller offer' : 'Coupon');
  return p.id;
}
const started = (s: Store, p: Promotion, previous: string) =>
  note(s, p.from > now() ? 'Promotion Scheduled' : 'Promotion Activated', p.id, p.name, {
    previous,
    next: p.from > now() ? 'Scheduled' : 'Active',
  });
function activate(s: Store, p: Promotion, immediately: boolean) {
  check(p.status !== 'Archived', 'Archived promotions cannot start again.');
  check(p.approval !== 'Pending' && p.approval !== 'Rejected', 'Approve this offer first.');
  if (immediately && p.from > now()) p.from = now();
  check(p.to > now(), 'The end date has passed. Edit the schedule first.');
  verify(s, { ...p, status: 'Active' }, p);
  const status = effectiveStatus({ ...p, status: 'Active' }, usageOf(s, p.id), now());
  check(
    status === 'Active' || status === 'Scheduled',
    'This offer has reached its limit: ' + status,
  );
  const previous = p.status;
  p.status = 'Active';
  p.updatedAt = now();
  started(s, p, previous);
}
function saveCampaign(s: Store, { data, promotionIds }: Extract<Command, { action: 'campaign' }>) {
  const old = data.id ? find(s.campaigns, data.id, 'Campaign') : undefined;
  check(old?.status !== 'Archived', 'Archived campaigns are read-only.');
  check(
    !s.campaigns.some((c) => c.id !== data.id && c.code === data.code),
    'This campaign code is already in use.',
  );
  const sellers = sellerOptions();
  const categories = readCategories();
  check(
    data.sellerIds.every((id) => sellers.some((x) => x.id === id)) &&
      data.categoryIds.every((id) => categories.some((x) => x.id === id)),
    'A selected seller or category no longer exists.',
  );
  const date = now();
  const c: Campaign = {
    ...data,
    id: old?.id ?? 'CMP-' + ++s.sequence,
    createdAt: old?.createdAt ?? date,
    updatedAt: date,
  };
  for (const id of promotionIds) {
    const p = find(s.promotions, id, 'Promotion');
    // One campaign per promotion, so a discount is never counted in two campaigns.
    check(!p.campaignId || p.campaignId === c.id, p.name + ' already belongs to another campaign.');
    check(p.from >= c.from && p.to <= c.to, p.name + ' runs outside the campaign dates.');
  }
  for (const p of s.promotions) {
    const joins = promotionIds.includes(p.id);
    if (joins === (p.campaignId === c.id)) continue;
    check(
      joins || !s.redemptions.some((r) => r.promotionId === p.id && r.campaignId === c.id),
      p.name + ' has redemptions in this campaign, so it stays linked.',
    );
    p.campaignId = joins ? c.id : '';
    note(s, joins ? 'Added to Campaign' : 'Removed from Campaign', p.id, c.name, {
      reference: c.id,
    });
  }
  s.campaigns = old ? s.campaigns.map((x) => (x === old ? c : x)) : [c, ...s.campaigns];
  note(s, old ? 'Campaign Updated' : 'Campaign Created', c.id, c.name, {
    previous: old?.status,
    next: c.status,
  });
  return c.id;
}

// Redemptions

const ruleText = (p: Promotion) => {
  const b = p.benefit;
  const pct = (n: number) => n / 100 + '%';
  return b.type === 'Percentage'
    ? pct(b.rate) + ' off' + (b.maximum ? ', at most ' + money(b.maximum) : '')
    : b.type === 'Fixed Amount'
      ? money(b.amount) + ' off'
      : b.type === 'Tiered'
        ? b.tiers.length + ' tiers by ' + b.basis.toLowerCase() + ', ' + b.method.toLowerCase()
        : b.type === 'Flash Sale'
          ? 'Flash sale price'
          : b.type === 'Buy X Get Y'
            ? 'Buy ' + b.buy + ' get ' + b.get + ' (' + b.reward.toLowerCase() + ')'
            : 'Free shipping' + (b.maximum ? ' up to ' + money(b.maximum) : '');
};
type ReservedLine = Pick<
  RedemptionLine,
  'itemId' | 'sellerOrderId' | 'sellerId' | 'skuId' | 'name' | 'quantity' | 'gross'
> & {
  offers: Evaluation['lines'][number]['offers'];
};
function reserveFor(
  s: Store,
  token: string,
  applied: Applied[],
  rows: ReservedLine[],
  who: CartCustomer & { name: string },
  orderId: string,
) {
  const old = s.redemptions.filter((r) => r.token === token);
  if (old.length) {
    check(old[0].customerId === who.id, 'This reservation belongs to another customer.');
    return old;
  }
  const at = now();
  const expiresAt = new Date(Date.parse(at) + s.settings.reservationMinutes * 60_000).toISOString();
  const { state } = customerData();
  const name = (list: { id: string; name: string }[], ids: string[]) =>
    list.filter((x) => ids.includes(x.id)).map((x) => x.name);
  const made = applied.map((a): Redemption => {
    const p = find(s.promotions, a.promotionId, 'Promotion');
    const lines = rows.flatMap(({ offers, ...line }) => {
      const o = offers.find((x) => x.promotionId === p.id);
      return o
        ? [
            {
              ...line,
              cancelled: 0,
              units: o.units,
              discount: o.discount,
              shipping: o.shipping,
              platform: o.platform,
              shippingPlatform: o.shippingPlatform,
              restored: 0,
              restoredPlatform: 0,
            },
          ]
        : [];
    });
    return {
      id: 'RDM-' + ++s.sequence,
      token,
      promotionId: p.id,
      name: p.name,
      code: p.code,
      type: p.benefit.type,
      campaignId: p.campaignId,
      customerId: who.id,
      customer: who.name,
      orderId,
      lines,
      eligible: sum(lines, (l) => l.gross),
      discount: a.discount,
      shipping: a.shipping,
      platform: a.platform,
      seller: a.seller,
      status: 'Reserved',
      countsUse: true,
      countsBudget: true,
      adjustments: [],
      customerSnapshot: {
        groups: name(state.groups, who.groupIds),
        segments: name(state.segments, who.segmentIds),
        tier: state.tiers.find((t) => t.id === who.tierId)?.name ?? who.tierId,
        firstOrder: who.firstOrder,
      },
      rule: ruleText(p) + ' · ' + fundingOf(p),
      reservedAt: at,
      expiresAt,
      redeemedAt: '',
      releasedAt: '',
    };
  });
  s.redemptions.unshift(...made);
  for (const r of made) {
    note(
      s,
      r.code ? 'Coupon Reserved' : 'Discount Reserved',
      r.promotionId,
      money(r.discount + r.shipping),
      {
        reference: r.id,
        next: 'Reserved',
      },
    );
    recordLimits(s, find(s.promotions, r.promotionId, 'Promotion'));
  }
  return made;
}
/** Checks the limits again without this redemption, for a use that did not count until now. */
function assertRoom(s: Store, r: Redemption) {
  const p = find(s.promotions, r.promotionId, 'Promotion');
  const others = s.redemptions.filter((x) => x !== r);
  const all = usageMap(others, s.settings);
  const u = all.get(p.id) ?? noUsage();
  const refuse = (ok: boolean, why: string) =>
    check(ok, r.name + ' can no longer be used: ' + why + ' Cancel the order and create it again.');
  if (r.status === 'Expired') {
    refuse(p.status === 'Active' && p.to > now(), 'the reservation expired and the offer ended.');
    refuse(!p.totalLimit || u.count < p.totalLimit, 'the usage limit is reached.');
    refuse(
      !p.customerLimit || (u.customers[r.customerId] ?? 0) < p.customerLimit,
      'the customer limit is reached.',
    );
    const cost = r.discount + r.shipping;
    refuse(!p.budget || u.spent + cost <= p.budget, 'the budget is used up.');
    const c = s.campaigns.find((x) => x.id === r.campaignId);
    refuse(
      !c?.budget || campaignSpent(c, s.promotions, all) + cost <= c.budget,
      'the campaign budget is used up.',
    );
  }
  const units = sum(r.lines, (l) => Math.min(l.units, l.quantity - l.cancelled));
  refuse(!p.maximumUnits || u.units + units <= p.maximumUnits, 'the promotional units are gone.');
  const { benefit: b } = p;
  if (b.type !== 'Flash Sale') return;
  for (const l of r.lines) {
    const item = b.items.find((i) => i.skuId === l.skuId);
    refuse(
      !item || (u.skuUnits[l.skuId] ?? 0) + l.units <= item.quota,
      'the units on sale are gone.',
    );
    refuse(
      !b.customerUnits ||
        (u.customerUnits[r.customerId + '|' + l.skuId] ?? 0) + l.units <= b.customerUnits,
      'the customer limit is reached.',
    );
  }
}
/** Safe to repeat: a use that is already redeemed stays as it is. */
function redeem(s: Store, rows: Redemption[]) {
  for (const r of rows) {
    if (r.redeemedAt) continue;
    check(
      ['Reserved', 'Expired'].includes(r.status),
      r.id + ' was already ' + r.status.toLowerCase() + '.',
    );
    if (r.status === 'Expired' || s.settings.quotaPolicy === 'Count when the order is confirmed')
      assertRoom(s, r);
    const previous = r.status;
    Object.assign(r, {
      status: r.adjustments.length ? 'Adjusted' : 'Redeemed',
      redeemedAt: now(),
      releasedAt: '',
      countsUse: true,
      countsBudget: true,
    });
    note(
      s,
      r.code ? 'Coupon Redeemed' : 'Discount Redeemed',
      r.promotionId,
      money(r.discount + r.shipping),
      {
        reference: r.id,
        previous,
        next: r.status,
      },
    );
    recordLimits(s, find(s.promotions, r.promotionId, 'Promotion'));
  }
}
function release(s: Store, rows: Redemption[], status: 'Released' | 'Expired', reason: string) {
  for (const r of rows.filter((x) => x.status === 'Reserved')) {
    Object.assign(r, { status, releasedAt: now(), countsUse: false, countsBudget: false });
    note(s, 'Coupon Reservation ' + status, r.promotionId, reason, {
      reference: r.id,
      previous: 'Reserved',
      next: status,
    });
    recordLimits(s, find(s.promotions, r.promotionId, 'Promotion'));
  }
}

// Orders. These run inside the transaction of Order Management.

const mutate = (fn: (s: Store) => void) => {
  const s = storedPromotions();
  fn(s);
  savePromotions(s);
};
export function reserveOrder(o: Order, token: string) {
  if (!o.promotions) return;
  const { rejected = [], coupons, applied } = o.promotions;
  const missed = rejected.find((r) => r.code && coupons.some((c) => normalizeCode(c) === r.code));
  check(!missed, 'Coupon ' + missed?.code + ' cannot be used. ' + missed?.reason);
  // Rejections belong to the preview. The order keeps what was applied.
  delete o.promotions.rejected;
  if (!applied.length) return;
  mutate((s) => {
    reserveFor(
      s,
      token,
      applied,
      o.items.map((i) => ({
        itemId: i.id,
        sellerOrderId: i.groupId,
        sellerId: i.sellerId,
        skuId: i.skuId,
        name: i.name,
        quantity: i.quantity,
        gross: i.price * i.quantity,
        offers: i.offers ?? [],
      })),
      { ...customerOf(o.customerId), name: o.customer },
      o.id,
    );
  });
}
const ownRedemptions = (s: Store, o: Order) => s.redemptions.filter((r) => r.orderId === o.id);
export function redeemOrder(o: Order) {
  if (o.promotions?.applied.length) mutate((s) => redeem(s, ownRedemptions(s, o)));
}
/**
 * Brings the redemptions in line with cancelled and returned units. It compares totals, so running it
 * again posts nothing. The order keeps its prices: the remaining units keep their original discount.
 */
export function syncOrder(o: Order) {
  if (!o.promotions?.applied.length) return;
  mutate((s) => {
    const { restoration, releaseReservations } = s.settings;
    const closed = !aggregate(o).count;
    for (const r of ownRedemptions(s, o)) {
      for (const l of r.lines)
        l.cancelled = progress(
          o,
          o.items.find((i) => i.id === l.itemId)!,
        ).cancelled;
      if (closed) {
        if (r.status === 'Reserved' && releaseReservations)
          release(s, [r], 'Released', 'Order cancelled');
        else if (r.status === 'Redeemed' || r.status === 'Adjusted') {
          const previous = r.status;
          Object.assign(r, {
            status: 'Cancelled',
            releasedAt: now(),
            countsUse: restoration !== 'Restore usage and budget',
            countsBudget: restoration === 'Keep usage and budget',
          });
          note(s, 'Redemption Cancelled', r.promotionId, 'Order cancelled. ' + restoration + '.', {
            reference: r.id,
            previous,
            next: 'Cancelled',
          });
          recordLimits(s, find(s.promotions, r.promotionId, 'Promotion'));
        }
        continue;
      }
      if (restoration === 'Keep usage and budget' || !r.countsBudget) continue;
      const given = r.lines.map((l) => {
        const { returned } = o.items.find((i) => i.id === l.itemId)!;
        const gone = Math.min(l.quantity, l.cancelled + returned);
        // A returned unit was shipped, so its shipping discount is still an expense.
        const goods = portion(l.discount, gone, l.quantity);
        const shipping = portion(l.shipping, l.cancelled, l.quantity);
        const platform =
          portion(l.platform, gone, l.quantity) +
          portion(l.shippingPlatform, l.cancelled, l.quantity);
        return { amount: goods + shipping, platform };
      });
      const amount = sum(given, (g) => g.amount) - sum(r.adjustments, (a) => a.amount);
      if (amount <= 0) continue;
      const platform = sum(given, (g) => g.platform) - sum(r.adjustments, (a) => a.platform);
      const key = r.id + ':' + sum(given, (g) => g.amount);
      check(!r.adjustments.some((a) => a.key === key), 'This discount was already adjusted.');
      r.adjustments.push({
        id: uid('PAD'),
        key,
        amount,
        platform,
        seller: amount - platform,
        reason: 'Cancelled or returned units of ' + o.id,
        date: now(),
      });
      r.lines.forEach((l, i) => {
        l.restored = given[i].amount;
        l.restoredPlatform = given[i].platform;
      });
      const previous = r.status;
      if (r.status === 'Redeemed') r.status = 'Adjusted';
      note(s, 'Discount Adjusted', r.promotionId, money(amount) + ' no longer counts', {
        reference: r.id,
        previous,
        next: r.status,
      });
    }
  });
}

function run(s: Store, c: Command): string {
  switch (c.action) {
    case 'promotion':
      return savePromotion(s, c.data);
    case 'campaign':
      return saveCampaign(s, c);
    case 'settings':
      s.settings = c.data;
      note(s, 'Settings Updated', '', 'Promotion settings');
      return '';
    case 'campaignStatus': {
      const x = find(s.campaigns, c.id, 'Campaign');
      check(x.status !== 'Archived', 'This campaign is already archived.');
      check(c.status !== 'Active' || x.to > now(), 'The campaign end date has passed.');
      note(s, 'Campaign ' + c.status, x.id, x.name, { previous: x.status, next: c.status });
      Object.assign(x, { status: c.status, updatedAt: now() });
      return x.id;
    }
    case 'reserve': {
      const { cart } = inputCart({ ...c.cart, at: now(), promotionId: '' }, catalog());
      const old = s.redemptions.find((r) => r.token === c.token);
      if (old) return old.token;
      const e = evaluate(cart, rulesOf(s));
      const missed = e.rejected.find((r) => r.code);
      check(!missed, 'Coupon ' + missed?.code + ' cannot be used. ' + missed?.reason);
      check(e.applied.length, 'No promotion applies to this cart.');
      const { people } = customerData();
      const lines = e.lines.map((l) => ({
        itemId: l.key,
        sellerOrderId: '',
        sellerId: l.sellerId,
        skuId: l.skuId,
        name: l.name,
        quantity: l.quantity,
        gross: l.gross,
        offers: l.offers,
      }));
      const who = { ...cart.customer, name: people.get(cart.customer.id)!.name };
      reserveFor(s, c.token, e.applied, lines, who, '');
      return c.token;
    }
    case 'redeem':
    case 'release': {
      const rows = s.redemptions.filter((r) => r.token === c.token);
      check(rows.length, 'Reservation not found.');
      check(!rows[0].orderId, 'Manage this reservation from order ' + rows[0].orderId + '.');
      if (c.action === 'redeem') redeem(s, rows);
      else {
        check(
          rows.every((r) => !r.redeemedAt),
          'A completed redemption cannot be released.',
        );
        release(s, rows, 'Released', c.reason || 'Released by an administrator');
      }
      return rows[0].id;
    }
    case 'expire': {
      const late = s.redemptions.filter((r) => r.status === 'Reserved' && r.expiresAt <= now());
      release(s, late, 'Expired', 'Simulated expiry check');
      for (const p of s.promotions) if (p.status === 'Active') recordLimits(s, p);
      return String(late.length);
    }
  }
  const p = find(s.promotions, c.id, 'Promotion');
  switch (c.action) {
    case 'activate':
      activate(s, p, c.now);
      break;
    case 'pause':
      check(p.status === 'Active', 'Only an active or scheduled promotion can be paused.');
      p.status = 'Paused';
      note(s, 'Promotion Paused', p.id, p.name, { previous: 'Active', next: 'Paused' });
      break;
    case 'archive':
      check(p.status !== 'Archived', 'This promotion is already archived.');
      check(
        !s.redemptions.some((r) => r.promotionId === p.id && r.status === 'Reserved'),
        'Open reservations use this promotion. Confirm or cancel those orders first.',
      );
      note(s, 'Promotion Archived', p.id, p.name, { previous: p.status, next: 'Archived' });
      p.status = 'Archived';
      break;
    case 'approve':
    case 'reject':
      check(p.approval === 'Pending', 'This offer has no open review.');
      if (c.action === 'approve') verify(s, p, p);
      Object.assign(p, {
        approval: c.action === 'approve' ? 'Approved' : 'Rejected',
        approvedBy: c.action === 'approve' ? actor : '',
        reviewNote: c.note,
      });
      note(s, (p.owner === 'Seller' ? 'Seller Promotion ' : 'Coupon ') + p.approval, p.id, c.note, {
        previous: 'Pending',
        next: p.approval,
      });
      if (c.action === 'approve') activate(s, p, false);
      break;
    case 'delete':
      check(p.status === 'Draft', 'Only a draft can be deleted. Archive this promotion instead.');
      check(
        !s.redemptions.some((r) => r.promotionId === p.id),
        'This promotion has redemption history. Archive it instead.',
      );
      s.promotions = s.promotions.filter((x) => x !== p);
      note(s, 'Draft Deleted', p.id, p.name, { previous: 'Draft' });
      return p.id;
    case 'duplicate': {
      let code = p.code && p.code.slice(0, 24) + '-COPY';
      for (let n = 2; s.promotions.some((x) => x.code && x.code === code); n++)
        code = p.code.slice(0, 24) + '-C' + n;
      return savePromotion(s, {
        ...structuredClone(p),
        id: '',
        code,
        name: p.name.slice(0, 110) + ' (copy)',
        status: 'Draft',
        campaignId: s.campaigns.some((x) => x.id === p.campaignId && x.status !== 'Archived')
          ? p.campaignId
          : '',
      });
    }
  }
  p.updatedAt = now();
  return p.id;
}
export function executePromotion(command: unknown) {
  return transaction(() => {
    const s = storedPromotions();
    const c = commandSchema.parse(command);
    const id = run(s, c);
    savePromotions(s);
    return { id };
  });
}
export { ruleText };
