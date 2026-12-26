import { money, portion, sum } from '../../../orders/shared/domain';
import {
  normalizeCode,
  scoped,
  type Applied,
  type Campaign,
  type Level,
  type Offer,
  type Promotion,
  type Rejection,
  type Settings,
} from '../domain';
import { campaignSpent, campaignStatus, effectiveStatus, noUsage, type Usage } from './usage';

/*
 * The only discount calculation in the project. It is pure: it reads no storage and changes nothing.
 *
 * 1. Product level. Flash sales, Buy X Get Y and offers limited to products, categories, brands or
 *    sellers. A unit takes at most one product-level promotion, at its original price.
 * 2. Order level. Offers for every product, in priority order. Each one is calculated on the
 *    merchandise value that the promotions before it left over.
 * 3. Shipping level. Lowers the customer shipping charge only, never the carrier cost.
 *
 * Minimum purchase rules use the original value of the eligible items. Amounts are integer paise.
 * A percentage is rounded once per promotion and then divided over the lines with cumulative floors,
 * so line amounts always add up to the promotion amount.
 */
export type CartLine = {
  key: string;
  skuId: string;
  sku: string;
  name: string;
  variant: string;
  image: string;
  index: number;
  productId: string;
  /** The category and its ancestors. */
  categoryIds: string[];
  brandId: string;
  sellerId: string;
  store: string;
  price: number;
  quantity: number;
  available: number;
};
export type CartCustomer = {
  id: string;
  groupIds: string[];
  segmentIds: string[];
  tierId: string;
  /** Null when the purchase history is not known. */
  firstOrder: boolean | null;
  newCustomer: boolean;
  /** Empty, or why the account cannot use promotions. */
  restricted: string;
};
export type Cart = {
  customer: CartCustomer;
  lines: CartLine[];
  coupons: string[];
  automatic: boolean;
  method: string;
  zoneId: string;
  /** Empty when the destination can be served. */
  unserviceable: string;
  service: string;
  shipping: number;
  at: string;
  promotionId?: string;
};
export type Rules = {
  promotions: Promotion[];
  campaigns: Campaign[];
  usage: Map<string, Usage>;
  settings: Settings;
};
export type EvaluatedLine = CartLine & {
  gross: number;
  discount: number;
  /** Share of the shipping charge before the shipping discount. */
  shipping: number;
  shippingDiscount: number;
  offers: Offer[];
};
export type Evaluation = {
  at: string;
  lines: EvaluatedLine[];
  /** Every promotion that would work alone, with its amount. */
  eligible: { promotionId: string; name: string; code: string; discount: number }[];
  applied: Applied[];
  rejected: Rejection[];
  decisions: string[];
  sellers: {
    sellerId: string;
    store: string;
    gross: number;
    discount: number;
    shipping: number;
    platform: number;
    seller: number;
  }[];
  subtotal: number;
  discount: number;
  shipping: number;
  shippingDiscount: number;
  platform: number;
  seller: number;
  total: number;
};
type State = EvaluatedLine & { free: number };
type Share = { line: State; amount: number; units: number };
type Outcome = { lines: State[]; applied: Applied[]; reason: string };

export const inScope = (p: Promotion, l: CartLine, campaign?: Campaign) => {
  const e = p.eligibility;
  const any = (list: string[], ...values: string[]) =>
    !list.length || values.some((v) => list.includes(v));
  // Products and SKUs are one list: a named SKU is not narrowed by a named product.
  const named =
    !(e.productIds.length + e.skuIds.length) ||
    e.productIds.includes(l.productId) ||
    e.skuIds.includes(l.skuId);
  return (
    named &&
    !e.excludedProductIds.includes(l.productId) &&
    !e.excludedSkuIds.includes(l.skuId) &&
    any(e.categoryIds, ...l.categoryIds) &&
    any(e.brandIds, l.brandId) &&
    any(e.sellerIds, l.sellerId) &&
    any(campaign?.categoryIds ?? [], ...l.categoryIds) &&
    any(campaign?.sellerIds ?? [], l.sellerId) &&
    (p.benefit.type !== 'Flash Sale' || p.benefit.items.some((i) => i.skuId === l.skuId))
  );
};
const isReward = (p: Promotion, l: CartLine) => {
  const { benefit: b, eligibility: e } = p;
  return (
    b.type === 'Buy X Get Y' &&
    (b.rewardProductIds.includes(l.productId) || b.rewardSkuIds.includes(l.skuId)) &&
    !e.excludedProductIds.includes(l.productId) &&
    !e.excludedSkuIds.includes(l.skuId) &&
    (p.owner !== 'Seller' || e.sellerIds.includes(l.sellerId))
  );
};
export const levelOf = (p: Promotion): Level =>
  p.benefit.type === 'Free Shipping'
    ? 'Shipping'
    : p.benefit.type === 'Flash Sale' ||
        p.benefit.type === 'Buy X Get Y' ||
        p.maximumQuantity ||
        p.maximumUnits ||
        scoped(p.eligibility)
      ? 'Product'
      : 'Order';

/** Why this customer does not qualify, or an empty string. */
export function customerReason(p: Pick<Promotion, 'eligibility'>, c: CartCustomer, s: Settings) {
  const e = p.eligibility;
  const has = (wanted: string[], own: string[]) =>
    !wanted.length || own.some((id) => wanted.includes(id));
  if (c.restricted) return c.restricted;
  if (e.customerIds.length && !e.customerIds.includes(c.id))
    return 'This offer is for selected customers only.';
  if (e.groupIds.length && !s.groups) return 'Customer group offers are disabled in settings.';
  if (!has(e.groupIds, c.groupIds)) return 'The customer is not in an eligible group.';
  if (e.segmentIds.length && !s.segments) return 'Segment offers are disabled in settings.';
  if (!has(e.segmentIds, c.segmentIds)) return 'The customer is not in an eligible segment.';
  if (e.tierIds.length && !s.tiers) return 'Loyalty tier offers are disabled in settings.';
  if (!has(e.tierIds, [c.tierId])) return 'The loyalty tier of the customer is not eligible.';
  if (e.newCustomer && !c.newCustomer) return 'This offer is for new customers only.';
  if (e.firstOrder) {
    if (!s.firstOrder) return 'First-order offers are disabled in settings.';
    if (c.firstOrder === null)
      return 'The order history of this customer is not known, so a first order cannot be confirmed.';
    if (!c.firstOrder) return 'The customer has already placed an order.';
  }
  return '';
}

/** Checks everything that does not depend on the other promotions. */
function refusal(p: Promotion, cart: Cart, rules: Rules): string {
  const { settings: s } = rules;
  const { benefit: b, eligibility: e } = p;
  const usage = rules.usage.get(p.id) ?? noUsage();
  const campaign = rules.campaigns.find((c) => c.id === p.campaignId);
  if (!s.enabled) return 'Promotions are disabled in settings.';
  if (p.activation === 'Coupon' && !s.coupons) return 'Coupons are disabled in settings.';
  if (p.activation === 'Automatic' && b.type !== 'Flash Sale' && !s.automatic)
    return 'Automatic discounts are disabled in settings.';
  if (b.type === 'Flash Sale' && !s.flashSales) return 'Flash sales are disabled in settings.';
  if (p.approval === 'Pending') return 'This offer waits for approval.';
  if (p.approval === 'Rejected') return 'This offer was rejected in review.';
  const spent = campaign ? campaignSpent(campaign, rules.promotions, rules.usage) : 0;
  const parent = campaign && { status: campaignStatus(campaign, spent, cart.at) };
  const own = effectiveStatus(p, usage, cart.at);
  const status = effectiveStatus(p, usage, cart.at, parent);
  if (status !== 'Active') {
    const subject = own === 'Active' ? 'The campaign ' + campaign!.name : 'This offer';
    const why: Record<string, string> = {
      Draft: ' is still a draft.',
      Scheduled: ' has not started yet.',
      Paused: ' is paused.',
      Expired: ' has expired.',
      Archived: ' is archived.',
      'Usage Limit Reached': ' has reached its usage limit.',
      'Budget Exhausted': ' has used its whole budget.',
    };
    return subject + why[status];
  }
  const customer = customerReason(p, cart.customer, s);
  if (customer) return customer;
  if (p.customerLimit && (usage.customers[cart.customer.id] ?? 0) >= p.customerLimit)
    return 'The customer has already used this offer ' + p.customerLimit + ' time(s).';
  if (e.methods.length && !e.methods.some((m) => m === cart.method))
    return 'Pay with ' + e.methods.join(' or ') + ' to use this offer.';
  if (e.zoneIds.length && !e.zoneIds.includes(cart.zoneId))
    return 'The delivery zone is not eligible.';
  if (b.type === 'Free Shipping') {
    if (cart.unserviceable) return cart.unserviceable;
    if (b.services.length && !b.services.some((x) => x === cart.service))
      return 'The shipping service is not eligible.';
    if (!cart.shipping) return 'There is no shipping charge to discount.';
  }
  const lines = cart.lines.filter((l) => inScope(p, l, campaign));
  if (!lines.length) return 'No item in the order is eligible.';
  const value = sum(lines, (l) => l.price * l.quantity);
  if (value < p.minimumAmount)
    return 'Add ' + money(p.minimumAmount - value) + ' of eligible items to use this offer.';
  const units = sum(lines, (l) => l.quantity);
  if (units < p.minimumQuantity)
    return 'Add ' + (p.minimumQuantity - units) + ' more eligible unit(s) to use this offer.';
  return '';
}

/** Divides an amount over lines by weight. The last line takes the rounding remainder. */
function distribute(rows: { line: State; weight: number; units: number }[], amount: number) {
  const total = sum(rows, (r) => r.weight);
  let seen = 0;
  return rows.map(({ line, weight, units }): Share => {
    const before = portion(amount, seen, total);
    seen += weight;
    return { line, units, amount: portion(amount, seen, total) - before };
  });
}
const percent = (amount: number, basisPoints: number) => Math.round((amount * basisPoints) / 10000);
const byPrice = (a: State, b: State) => a.price - b.price || a.skuId.localeCompare(b.skuId);

/** Buy X Get Y. The rewards are the lowest-priced units, and no unit is counted twice. */
function rewards(p: Promotion, lines: State[], usage: Usage, campaign?: Campaign): Share[] {
  const b = p.benefit;
  if (b.type !== 'Buy X Get Y') return [];
  const separate = b.rewardProductIds.length + b.rewardSkuIds.length > 0;
  const buys = (l: State) => inScope(p, l, campaign);
  const gives = (l: State) => (separate ? isReward(p, l) : buys(l));
  const free = (test: (l: State) => boolean) => sum(lines.filter(test), (l) => l.free);
  const both = free((l) => buys(l) && gives(l));
  const onlyBuy = free((l) => buys(l) && !gives(l));
  const onlyGive = free((l) => gives(l) && !buys(l));
  const fits = (n: number) =>
    Math.max(0, n * b.get - onlyGive) + Math.max(0, n * b.buy - onlyBuy) <= both;
  let groups = Math.floor((both + onlyBuy + onlyGive) / (b.buy + b.get));
  if (b.applications) groups = Math.min(groups, b.applications);
  if (p.maximumQuantity) groups = Math.min(groups, Math.floor(p.maximumQuantity / b.get));
  if (p.maximumUnits)
    groups = Math.min(groups, Math.floor(Math.max(0, p.maximumUnits - usage.units) / b.get));
  while (groups > 0 && !fits(groups)) groups--;
  if (groups <= 0) return [];
  let left = groups * b.get;
  let shared = both - Math.max(0, groups * b.buy - onlyBuy);
  const shares: Share[] = [];
  for (const line of lines.filter(gives).sort(byPrice)) {
    const units = Math.min(left, line.free, buys(line) ? shared : Infinity);
    if (!units) continue;
    if (buys(line)) shared -= units;
    left -= units;
    line.free -= units;
    const each =
      b.reward === 'Free'
        ? line.price
        : b.reward === 'Percentage'
          ? percent(line.price, b.value)
          : Math.min(line.price, b.value);
    shares.push({ line, units, amount: each * units });
  }
  // The units that earned the reward cannot earn another one.
  let needed = groups * b.buy;
  for (const line of lines
    .filter(buys)
    .sort((x, y) => Number(gives(x)) - Number(gives(y)) || byPrice(y, x))) {
    const units = Math.min(needed, line.free);
    line.free -= units;
    needed -= units;
  }
  return shares;
}
function tierDiscount(p: Promotion, value: number, units: number, base: number) {
  const b = p.benefit;
  if (b.type !== 'Tiered') return 0;
  const measure = b.basis === 'Quantity' ? units : value;
  if (b.method === 'Whole eligible subtotal')
    return percent(base, b.tiers.filter((t) => t.from <= measure).at(-1)?.rate ?? 0);
  return Math.round(
    sum(b.tiers, (t) => {
      const end = Math.min(base, b.tiers[b.tiers.indexOf(t) + 1]?.from ?? Infinity);
      return (Math.max(0, end - t.from) * t.rate) / 10000;
    }),
  );
}
function shares(p: Promotion, lines: State[], cart: Cart, rules: Rules): Share[] {
  const b = p.benefit;
  const usage = rules.usage.get(p.id) ?? noUsage();
  const campaign = rules.campaigns.find((c) => c.id === p.campaignId);
  const scope = lines.filter((l) => inScope(p, l, campaign));
  if (b.type === 'Buy X Get Y') return rewards(p, lines, usage, campaign);
  if (b.type === 'Flash Sale')
    return scope.flatMap((line) => {
      const item = b.items.find((i) => i.skuId === line.skuId)!;
      const bought = usage.customerUnits[cart.customer.id + '|' + line.skuId] ?? 0;
      const units = Math.max(
        0,
        Math.min(
          line.free,
          // The quota is not stock. Units must also exist in Inventory Management.
          line.available,
          item.quota - (usage.skuUnits[line.skuId] ?? 0),
          b.customerUnits ? b.customerUnits - bought : Infinity,
          rules.settings.flashUnits || Infinity,
          p.maximumQuantity || Infinity,
        ),
      );
      if (!units || item.price >= line.price) return [];
      line.free -= units;
      return [{ line, units, amount: (line.price - item.price) * units }];
    });
  if (b.type === 'Free Shipping') {
    const rows = scope
      .map((line) => ({
        line,
        weight: line.shipping - line.shippingDiscount,
        units: line.quantity,
      }))
      .filter((r) => r.weight > 0);
    const charge = sum(rows, (r) => r.weight);
    return charge ? distribute(rows, Math.min(charge, b.maximum || charge)) : [];
  }
  let rows: { line: State; weight: number; units: number }[];
  if (levelOf(p) === 'Product') {
    let left = Math.min(
      p.maximumQuantity || Infinity,
      p.maximumUnits ? Math.max(0, p.maximumUnits - usage.units) : Infinity,
    );
    // With a unit limit, the lowest-priced units are discounted first.
    rows = scope.sort(byPrice).flatMap((line) => {
      const units = Math.min(left, line.free);
      left -= units;
      line.free -= units;
      return units ? [{ line, units, weight: line.price * units }] : [];
    });
  } else
    rows = scope
      .map((line) => ({ line, units: line.quantity, weight: line.gross - line.discount }))
      .filter((r) => r.weight > 0);
  const base = sum(rows, (r) => r.weight);
  if (!base) return [];
  const amount =
    b.type === 'Percentage'
      ? percent(base, b.rate)
      : b.type === 'Fixed Amount'
        ? b.amount
        : tierDiscount(
            p,
            sum(scope, (l) => l.gross),
            sum(scope, (l) => l.quantity),
            base,
          );
  const limit = b.type === 'Fixed Amount' ? base : Math.min(base, b.maximum || base);
  return distribute(rows, Math.min(amount, limit));
}
const typeOrder = (p: Promotion) =>
  p.benefit.type === 'Flash Sale' ? 0 : p.benefit.type === 'Buy X Get Y' ? 1 : 2;
const levels: Level[] = ['Product', 'Order', 'Shipping'];

/** Applies a fixed set of promotions. A set where one of them gives nothing is not usable. */
function applySet(set: Promotion[], start: EvaluatedLine[], cart: Cart, rules: Rules): Outcome {
  const { settings: s } = rules;
  const lines: State[] = start.map((l) => ({ ...l, offers: [], free: l.quantity }));
  const applied: Applied[] = [];
  const subtotal = sum(lines, (l) => l.gross);
  const spentNow = new Map<string, number>();
  const ordered = [...set].sort(
    (a, b) =>
      levels.indexOf(levelOf(a)) - levels.indexOf(levelOf(b)) ||
      typeOrder(a) - typeOrder(b) ||
      a.priority - b.priority ||
      a.id.localeCompare(b.id),
  );
  for (const p of ordered) {
    const level = levelOf(p);
    let rows = shares(p, lines, cart, rules).filter((r) => r.amount > 0);
    const full = sum(rows, (r) => r.amount);
    if (!full) return { lines, applied, reason: 'No eligible unit is left for this offer.' };
    let limit = full;
    const given = sum(applied, (a) => a.discount);
    if (level !== 'Shipping' && given && s.maximumCombined)
      limit = Math.min(limit, Math.max(0, portion(subtotal, s.maximumCombined, 10000) - given));
    const campaign = rules.campaigns.find((c) => c.id === p.campaignId);
    const remaining = Math.min(
      p.budget ? p.budget - (rules.usage.get(p.id)?.spent ?? 0) : Infinity,
      campaign?.budget
        ? campaign.budget -
            campaignSpent(campaign, rules.promotions, rules.usage) -
            (spentNow.get(campaign.id) ?? 0)
        : Infinity,
    );
    if (limit > remaining) {
      if (s.budgetEnforcement === 'Reject the promotion')
        return {
          lines,
          applied,
          reason:
            'The discount is above the remaining budget of ' + money(Math.max(0, remaining)) + '.',
        };
      limit = Math.max(0, remaining);
    }
    if (!limit)
      return { lines, applied, reason: 'The maximum combined discount is already reached.' };
    if (limit < full)
      rows = distribute(
        rows.map((r) => ({ line: r.line, units: r.units, weight: r.amount })),
        limit,
      );
    if (campaign) spentNow.set(campaign.id, (spentNow.get(campaign.id) ?? 0) + limit);
    const policy = p.commission === 'Marketplace policy' ? s.commission : p.commission;
    let platform = 0;
    for (const { line, amount, units } of rows) {
      // Items without a marketplace seller belong to the platform, so it pays for them.
      const share = line.sellerId ? portion(amount, p.platformShare, 10000) : amount;
      platform += share;
      const shipping = level === 'Shipping';
      if (shipping) line.shippingDiscount += amount;
      else line.discount += amount;
      line.offers.push({
        promotionId: p.id,
        name: p.name,
        code: p.code,
        type: p.benefit.type,
        units,
        discount: shipping ? 0 : amount,
        shipping: shipping ? amount : 0,
        platform: shipping ? 0 : share,
        shippingPlatform: shipping ? share : 0,
        afterDiscount: policy === 'After seller-funded discounts',
      });
    }
    applied.push({
      promotionId: p.id,
      name: p.name,
      code: p.code,
      type: p.benefit.type,
      level,
      units: sum(rows, (r) => r.units),
      discount: level === 'Shipping' ? 0 : limit,
      shipping: level === 'Shipping' ? limit : 0,
      platform,
      seller: limit - platform,
    });
  }
  return { lines, applied, reason: '' };
}

/** Why two promotions cannot be used together, or an empty string. */
export function conflict(a: Promotion, b: Promotion, s: Settings) {
  if (!s.stacking) return 'Combining promotions is disabled in settings.';
  if (a.stacking === 'Exclusive') return a.name + ' cannot be combined with other offers.';
  if (b.stacking === 'Exclusive') return b.name + ' cannot be combined with other offers.';
  if (a.exclusiveGroup && a.exclusiveGroup === b.exclusiveGroup)
    return a.name + ' and ' + b.name + ' are both in the group ' + a.exclusiveGroup + '.';
  return '';
}
const worth = (o: Outcome) => sum(o.applied, (a) => a.discount + a.shipping);
const label = (p: Pick<Promotion, 'name' | 'code'>) =>
  p.code ? p.code + ' (' + p.name + ')' : p.name;
/** shortcut: compares every combination of the 10 strongest offers, use a search if carts match more. */
const maximumCandidates = 10;

export function evaluate(cart: Cart, rules: Rules): Evaluation {
  const { settings: s } = rules;
  const subtotal = sum(cart.lines, (l) => l.price * l.quantity);
  let seen = 0;
  const start = cart.lines.map((l): EvaluatedLine => {
    const gross = l.price * l.quantity;
    const before = portion(cart.shipping, seen, subtotal || 1);
    seen += gross;
    const shipping = portion(cart.shipping, seen, subtotal || 1) - before;
    return { ...l, gross, discount: 0, shipping, shippingDiscount: 0, offers: [] };
  });
  const rejected: Rejection[] = [];
  const decisions: string[] = [];
  const reject = (p: Promotion, reason: string) =>
    rejected.push({ promotionId: p.id, name: p.name, code: p.code, reason });
  const found = new Set<Promotion>();
  const entered = cart.coupons.map((c) => (s.caseInsensitive ? normalizeCode(c) : c.trim()));
  for (const code of new Set(entered.filter(Boolean))) {
    const p = rules.promotions.find((x) => x.activation === 'Coupon' && x.code === code);
    if (p && p.status !== 'Archived') found.add(p);
    else
      rejected.push({
        promotionId: '',
        name: code,
        code,
        reason: 'This coupon code does not exist.',
      });
  }
  if (cart.automatic)
    for (const p of rules.promotions)
      if (p.activation === 'Automatic' && p.status === 'Active') found.add(p);
  const asked = rules.promotions.find((p) => p.id === cart.promotionId);
  if (asked) found.add(asked);

  const candidates: { p: Promotion; discount: number }[] = [];
  for (const p of found) {
    const why = refusal(p, cart, rules);
    const alone = why ? undefined : applySet([p], start, cart, rules);
    if (!alone) reject(p, why);
    else if (alone.reason)
      reject(
        p,
        p.benefit.type === 'Buy X Get Y'
          ? 'Add ' + p.benefit.buy + ' + ' + p.benefit.get + ' eligible units to use this offer.'
          : p.benefit.type === 'Flash Sale'
            ? 'No promotional unit is available for this customer and stock.'
            : p.benefit.type === 'Tiered' && alone.reason.startsWith('No eligible')
              ? 'The order is below the first tier.'
              : alone.reason,
      );
    else candidates.push({ p, discount: worth(alone) });
  }
  candidates.sort(
    (a, b) =>
      (s.conflict === 'Priority order' ? a.p.priority - b.p.priority : 0) ||
      b.discount - a.discount ||
      a.p.priority - b.p.priority ||
      a.p.id.localeCompare(b.p.id),
  );
  const compatible = (set: Promotion[]) =>
    set.filter((p) => p.code).length <= s.maximumCoupons &&
    set.every((a, i) => set.slice(i + 1).every((b) => !conflict(a, b, s)));

  let best: { set: Promotion[]; outcome: Outcome } = {
    set: [],
    outcome: { lines: start.map((l) => ({ ...l, free: l.quantity })), applied: [], reason: '' },
  };
  if (s.conflict === 'Priority order') {
    for (const { p } of candidates) {
      const set = [...best.set, p];
      if (!compatible(set)) continue;
      const outcome = applySet(set, start, cart, rules);
      if (!outcome.reason) best = { set, outcome };
    }
  } else {
    const pool = candidates.slice(0, maximumCandidates).map((c) => c.p);
    const rank = (set: Promotion[]) => sum(set, (p) => p.priority);
    const names = (set: Promotion[]) =>
      set
        .map((p) => p.id)
        .sort()
        .join();
    for (let mask = 1; mask < 1 << pool.length; mask++) {
      const set = pool.filter((_, i) => mask & (1 << i));
      if (!compatible(set)) continue;
      const outcome = applySet(set, start, cart, rules);
      if (outcome.reason) continue;
      // Most money first, then fewer offers, then the better priority, then the ID.
      const order =
        worth(outcome) - worth(best.outcome) ||
        best.set.length - set.length ||
        rank(best.set) - rank(set) ||
        names(best.set).localeCompare(names(set));
      if (order > 0) best = { set, outcome };
    }
  }
  const { set, outcome } = best;
  for (const { p } of candidates)
    if (!set.includes(p)) {
      const coupons = set.filter((x) => x.code).length;
      const rival = set.map((x) => conflict(p, x, s)).find(Boolean);
      const why = rival
        ? rival
        : p.code && coupons >= s.maximumCoupons
          ? 'An order can use ' + s.maximumCoupons + ' coupon(s).'
          : 'Another offer already covers these items.';
      reject(p, why + ' ' + (set.length ? set.map(label).join(' + ') + ' was chosen.' : ''));
      decisions.push(label(p) + ' was not used. ' + why);
    }
  if (set.length)
    decisions.unshift(
      set.map(label).join(' + ') +
        (s.conflict === 'Priority order'
          ? ' chosen by priority order.'
          : ' gives the lowest order total of the allowed combinations.'),
    );
  const lines = outcome.lines.map(({ free, ...l }): EvaluatedLine => {
    void free;
    return l;
  });
  const discount = sum(lines, (l) => l.discount);
  const shippingDiscount = sum(lines, (l) => l.shippingDiscount);
  const platform = sum(outcome.applied, (a) => a.platform);
  const stores = [...new Set(lines.map((l) => l.sellerId))];
  return {
    at: cart.at,
    lines,
    eligible: candidates.map(({ p, discount: value }) => ({
      promotionId: p.id,
      name: p.name,
      code: p.code,
      discount: value,
    })),
    applied: outcome.applied,
    rejected,
    decisions,
    sellers: stores.map((sellerId) => {
      const own = lines.filter((l) => l.sellerId === sellerId);
      const given = sum(own, (l) => l.discount + l.shippingDiscount);
      const paid = sum(own, (l) => sum(l.offers, (o) => o.platform + o.shippingPlatform));
      return {
        sellerId,
        store: own[0].store,
        gross: sum(own, (l) => l.gross),
        discount: sum(own, (l) => l.discount),
        shipping: sum(own, (l) => l.shippingDiscount),
        platform: paid,
        seller: given - paid,
      };
    }),
    subtotal,
    discount,
    shipping: cart.shipping,
    shippingDiscount,
    platform,
    seller: discount + shippingDiscount - platform,
    total: subtotal - discount + cart.shipping - shippingDiscount,
  };
}
