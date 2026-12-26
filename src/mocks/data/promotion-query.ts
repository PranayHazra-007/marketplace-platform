import type { Cell, Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { dayKey, dayNumber, shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { aggregate, check, money, sum, type Order } from '@/modules/admin/orders/shared/domain';
import { productSpriteIndex } from '@/modules/admin/products/utils/products';
import {
  cartSchema,
  eligibilitySchema,
  fundingOf,
  homeOf,
  kindOf,
  targeted,
  views,
  type Activity,
  type Audience,
  type Campaign,
  type CampaignDetail,
  type Config,
  type EffectiveStatus,
  type Performance,
  type Promotion,
  type PromotionDetail,
  type Redemption,
  type RedemptionDetail,
  type RedemptionLine,
  type Simulation,
  type Store,
  type View,
} from '@/modules/admin/promotions/shared/domain';
import { customerReason, evaluate } from '@/modules/admin/promotions/shared/engine/evaluate';
import {
  campaignSpent,
  campaignStatus,
  effectiveStatus,
  noUsage,
  usageMap,
  type Usage,
} from '@/modules/admin/promotions/shared/engine/usage';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { readCategories } from './categories';
import { now } from './clock';
import { customerData } from './customers';
import { catalog } from './order-catalog';
import { readOrders } from './order-store';
import { allProducts } from './products';
import { ruleText } from './promotion-actions';
import { cartCustomer, inputCart, rulesOf } from './promotion-cart';
import { readPromotions } from './promotion-store';
import { readShipping } from './shipping-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const localDay = (at: string) => todayKey(new Date(at));
const pad = (n: number) => String(n).padStart(2, '0');
/** Sortable local time for tables and exports. */
const stamp = (at: string) => {
  const d = new Date(at);
  return todayKey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const inr = (minor: number) => minor / 100;
const limit = (n: number) => n || 'No limit';
const share = (part: number, whole: number) => (whole ? Math.round((1000 * part) / whole) / 10 : 0);
const finished = (r: Redemption) => r.status === 'Redeemed' || r.status === 'Adjusted';
const usedAt = (r: Redemption) => r.redeemedAt || r.reservedAt;

type Good = { productId: string; categoryIds: string[]; category: string; name: string };
type Context = {
  s: Store;
  at: string;
  usage: Map<string, Usage>;
  campaigns: Map<string, { campaign: Campaign; status: EffectiveStatus; spent: number }>;
  promotions: Map<string, Promotion>;
  orders: Map<string, Order>;
  goods: Map<string, Good>;
  names: Map<string, string>;
};
function context(): Context {
  const s = readPromotions();
  const at = now();
  const usage = usageMap(s.redemptions, s.settings);
  const { state } = customerData();
  const categories = readCategories();
  const parent = new Map(categories.map((c) => [c.id, c.parentId]));
  const line = (id: string): string[] => {
    const up = parent.get(id);
    return up ? [id, ...line(up)] : [id];
  };
  const products = allProducts();
  const goods = new Map<string, Good>();
  const names = new Map<string, string>();
  for (const p of products) {
    names.set(p.id, p.name);
    if (p.brandId) names.set(p.brandId, p.brandName);
    for (const k of p.skus) {
      names.set(k.id, p.name + ' · ' + k.code);
      goods.set(k.id, {
        productId: p.id,
        categoryIds: line(p.categoryId),
        category: p.categoryName,
        name: p.name + ' ' + k.code,
      });
    }
  }
  for (const x of sellerOptions()) names.set(x.id, x.store);
  for (const list of [categories, state.groups, state.segments, state.tiers, readShipping().zones])
    for (const x of list) names.set(x.id, x.name);
  return {
    s,
    at,
    usage,
    goods,
    names,
    promotions: new Map(s.promotions.map((p) => [p.id, p])),
    orders: new Map(readOrders().orders.map((o) => [o.id, o])),
    campaigns: new Map(
      s.campaigns.map((campaign) => {
        const spent = campaignSpent(campaign, s.promotions, usage);
        return [campaign.id, { campaign, spent, status: campaignStatus(campaign, spent, at) }];
      }),
    ),
  };
}
const usageOf = (v: Context, p: Promotion) => v.usage.get(p.id) ?? noUsage();
const statusOf = (v: Context, p: Promotion) =>
  effectiveStatus(p, usageOf(v, p), v.at, v.campaigns.get(p.campaignId));
const sellersOf = (v: Context, p: Promotion) =>
  p.eligibility.sellerIds.map((id) => v.names.get(id) ?? id);
const audienceOf = (v: Context, p: Promotion) => {
  const e = p.eligibility;
  return [
    ...[...e.groupIds, ...e.segmentIds, ...e.tierIds].map((id) => v.names.get(id) ?? id),
    ...(e.customerIds.length ? [e.customerIds.length + ' named customer(s)'] : []),
    ...(e.firstOrder ? ['First order'] : []),
    ...(e.newCustomer ? ['New customers'] : []),
  ].join(', ');
};
/** The tightest of the budgets that apply. Null without a budget. */
const budgetUse = (v: Context, p: Promotion) =>
  p.budget ? share(usageOf(v, p).spent, p.budget) : null;
const usageUse = (v: Context, p: Promotion) =>
  p.totalLimit ? share(usageOf(v, p).count, p.totalLimit) : null;

/** Filters on the promotion itself. The period keeps promotions that run on at least one day of it. */
function promotionMatches(v: Context, p: Promotion, f: Filters, period = true) {
  const e = p.eligibility;
  const named = (ids: string[], name?: string) =>
    !name || ids.some((id) => v.names.get(id) === name);
  const flash = p.benefit.type === 'Flash Sale' ? p.benefit.items.map((i) => i.skuId) : [];
  const categories = [
    ...e.categoryIds,
    ...flash.flatMap((id) => v.goods.get(id)?.categoryIds ?? []),
  ];
  const campaign = v.campaigns.get(p.campaignId)?.campaign.name;
  return (
    (!f.selected || f.selected.split(',').includes(p.id)) &&
    (!f.promotionId || p.id === f.promotionId) &&
    (!f.type || p.benefit.type === f.type) &&
    (!f.campaign || campaign === f.campaign) &&
    (!f.funding || fundingOf(p) === f.funding) &&
    (!f.approval || p.approval === f.approval) &&
    (!f.owner || p.owner === f.owner) &&
    (!f.activation || p.activation === f.activation) &&
    named(e.sellerIds, f.seller) &&
    named(categories, f.category) &&
    named([...e.groupIds, ...e.segmentIds, ...e.tierIds], f.group) &&
    (!f.expiresFrom || localDay(p.to) >= f.expiresFrom) &&
    (!f.expiresTo || localDay(p.to) <= f.expiresTo) &&
    (!period || !f.from || localDay(p.to) >= f.from) &&
    (!period || !f.to || localDay(p.from) <= f.to) &&
    (!f.near || ((f.near === 'Budget' ? budgetUse(v, p) : usageUse(v, p)) ?? 0) >= 80) &&
    (!f.status || statusOf(v, p) === f.status) &&
    (!f.search ||
      has(
        [p.id, p.name, p.code, p.description, campaign ?? '', ...sellersOf(v, p)].join(' '),
        f.search,
      ))
  );
}

/** A redemption, or only its lines that match a seller, category or product filter. */
type Slice = {
  r: Redemption;
  lines: RedemptionLine[];
  discount: number;
  platform: number;
};
const net = (l: RedemptionLine) => l.discount + l.shipping - l.restored;
const netPlatform = (l: RedemptionLine) => l.platform + l.shippingPlatform - l.restoredPlatform;
const lineFiltered = (f: Filters) => !!(f.seller || f.category || f.product);
function slices(v: Context, f: Filters): Slice[] {
  const wanted = (l: RedemptionLine) => {
    const good = v.goods.get(l.skuId);
    return (
      (!f.seller || (v.names.get(l.sellerId) ?? 'Platform store') === f.seller) &&
      (!f.category || !!good?.categoryIds.some((id) => v.names.get(id) === f.category)) &&
      has(good?.name ?? l.name, f.product)
    );
  };
  return v.s.redemptions.flatMap((r) => {
    const day = localDay(usedAt(r));
    const p = v.promotions.get(r.promotionId);
    if (
      (f.from && day < f.from) ||
      (f.to && day > f.to) ||
      (f.promotionId && r.promotionId !== f.promotionId) ||
      (f.type && r.type !== f.type) ||
      (f.campaign && v.campaigns.get(r.campaignId)?.campaign.name !== f.campaign) ||
      (f.funding && (!p || fundingOf(p) !== f.funding)) ||
      (f.group && !r.customerSnapshot.groups.includes(f.group)) ||
      (f.customerId && r.customerId !== f.customerId) ||
      (f.order && r.orderId !== f.order)
    )
      return [];
    const lines = r.lines.filter(wanted);
    return lines.length
      ? [{ r, lines, discount: sum(lines, net), platform: sum(lines, netPlatform) }]
      : [];
  });
}
/** Order totals after cancellations. An order with two promotions counts once. */
const orderValue = (v: Context, ids: Iterable<string>) =>
  sum([...new Set(ids)], (id) => {
    const o = v.orders.get(id);
    if (!o) return 0;
    const a = aggregate(o);
    return a.total - a.adjustment;
  });
function performance(v: Context, rows: Slice[]): Performance {
  const done = rows.filter((x) => finished(x.r));
  const orders = new Set(done.map((x) => x.r.orderId).filter(Boolean));
  const discount = sum(done, (x) => x.discount);
  const platform = sum(done, (x) => x.platform);
  return {
    redemptions: done.length,
    reserved: rows.filter((x) => x.r.status === 'Reserved').length,
    customers: new Set(done.map((x) => x.r.customerId)).size,
    orders: orders.size,
    discount,
    platform,
    seller: discount - platform,
    orderValue: orderValue(v, orders),
  };
}

type Values = Record<string, Cell>;
const dates = (p: Promotion) => ({ 'Start Date': stamp(p.from), 'Expiry Date': stamp(p.to) });
const columns: Record<View | 'promotions', (v: Context, p: Promotion) => Values> = {
  coupons: (v, p) => ({
    'Coupon Code': p.code,
    'Coupon Name': p.name,
    'Discount Type': kindOf(p),
    'Discount Value': ruleText(p),
    'Minimum Order Amount (INR)': inr(p.minimumAmount),
    'Usage Count': usageOf(v, p).count,
    'Usage Limit': limit(p.totalLimit),
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  'automatic-discounts': (v, p) => ({
    Promotion: p.name,
    Type: kindOf(p),
    'Discount Value': ruleText(p),
    'Minimum Order Amount (INR)': inr(p.minimumAmount),
    Applied: usageOf(v, p).count,
    'Discount (INR)': inr(usageOf(v, p).spent),
    Priority: p.priority,
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  'flash-sales': (v, p) => {
    const items = p.benefit.type === 'Flash Sale' ? p.benefit.items : [];
    const quota = sum(items, (i) => i.quota);
    const u = usageOf(v, p);
    const reserved = sum(Object.values(u.reservedUnits), (n) => n);
    return {
      'Flash Sale': p.name,
      SKUs: items.length,
      'Units on sale': quota,
      'Units reserved': reserved,
      'Units used': u.units,
      'Units remaining': Math.max(0, quota - u.units),
      'Discount (INR)': inr(u.spent),
      ...dates(p),
      'Funding Source': fundingOf(p),
    };
  },
  bogo: (v, p) => ({
    Offer: p.name,
    Rule: ruleText(p),
    'Applications per order': p.benefit.type === 'Buy X Get Y' ? limit(p.benefit.applications) : '',
    Applied: usageOf(v, p).count,
    'Reward units': usageOf(v, p).units,
    'Discount (INR)': inr(usageOf(v, p).spent),
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  'seller-promotions': (v, p) => ({
    Promotion: p.name,
    Seller: sellersOf(v, p).join(', '),
    'Submitted by': p.owner,
    'Coupon Code': p.code || 'Automatic',
    'Discount Value': ruleText(p),
    'Budget (INR)': p.budget ? inr(p.budget) : 'No limit',
    'Discount (INR)': inr(usageOf(v, p).spent),
    Approval: p.approval,
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  'customer-offers': (v, p) => ({
    Offer: p.name,
    Audience: audienceOf(v, p),
    'Coupon Code': p.code || 'Automatic',
    'Discount Value': ruleText(p),
    'Per customer': limit(p.customerLimit),
    Redemptions: usageOf(v, p).count,
    'Discount (INR)': inr(usageOf(v, p).spent),
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  'free-shipping': (v, p) => ({
    Offer: p.name,
    'Coupon Code': p.code || 'Automatic',
    'Minimum Order Amount (INR)': inr(p.minimumAmount),
    'Shipping Discount': ruleText(p),
    Zones: p.eligibility.zoneIds.map((id) => v.names.get(id) ?? id).join(', ') || 'All zones',
    Services:
      (p.benefit.type === 'Free Shipping' && p.benefit.services.join(', ')) || 'All services',
    Redemptions: usageOf(v, p).count,
    'Discount (INR)': inr(usageOf(v, p).spent),
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
  promotions: (v, p) => ({
    Promotion: p.name,
    'Coupon Code': p.code || 'Automatic',
    Type: kindOf(p),
    'Discount Value': ruleText(p),
    Campaign: v.campaigns.get(p.campaignId)?.campaign.name ?? '—',
    Redemptions: usageOf(v, p).count,
    'Discount (INR)': inr(usageOf(v, p).spent),
    ...dates(p),
    'Funding Source': fundingOf(p),
  }),
};
function promotionRow(v: Context, p: Promotion, view: View | 'promotions'): Row {
  const status = statusOf(v, p);
  const history = v.s.redemptions.some((r) => r.promotionId === p.id);
  return {
    id: p.id,
    context: {
      status,
      configured: p.status,
      approval: p.approval,
      code: p.code,
      name: p.name,
      view: homeOf(p),
      canDelete: p.status === 'Draft' && !history ? '1' : '',
    },
    values: { ...columns[view](v, p), Status: status },
  };
}
const campaignRow = (v: Context, c: Campaign, f: Filters = {}): Row => {
  const { spent, status } = v.campaigns.get(c.id)!;
  const x = performance(v, slices(v, { ...f, campaign: c.name }));
  return {
    id: c.id,
    context: { status, configured: c.status, name: c.name },
    values: {
      Campaign: c.name,
      Code: c.code,
      Promotions: v.s.promotions.filter((p) => p.campaignId === c.id).length,
      'Start Date': stamp(c.from),
      'Expiry Date': stamp(c.to),
      'Budget (INR)': c.budget ? inr(c.budget) : 'No limit',
      'Used (INR)': inr(spent),
      'Budget used (%)': c.budget ? share(spent, c.budget) : null,
      Redemptions: x.redemptions,
      'Assisted order value (INR)': inr(x.orderValue),
      Status: status,
    },
  };
};
const redemptionRow = (v: Context, { r, discount, platform }: Slice): Row => {
  const p = v.promotions.get(r.promotionId);
  return {
    id: r.id,
    customerId: r.customerId,
    context: {
      promotion: r.promotionId,
      view: p ? homeOf(p) : '',
      order: r.orderId,
      token: r.token,
      status: r.status,
    },
    values: {
      'Redemption Reference': r.id,
      'Coupon Code': r.code || 'Automatic',
      'Promotion Name': r.name,
      Customer: r.customer,
      'Order Number': r.orderId || 'No order',
      Seller: [...new Set(r.lines.map((l) => v.names.get(l.sellerId) ?? 'Platform store'))].join(
        ', ',
      ),
      'Discount Amount (INR)': inr(discount),
      'Seller share (INR)': inr(discount - platform),
      'Funding Source': p ? fundingOf(p) : 'Unknown',
      Status: r.status,
      'Usage Date': stamp(usedAt(r)),
    },
  };
};

function finish(rows: Row[], f: Filters, more: Partial<Result> = {}, fallback = ''): Result {
  const sorted = !!f.sort && !!rows[0] && f.sort in rows[0].values;
  const key = sorted ? f.sort : fallback;
  const direction = sorted && f.dir === 'asc' ? 1 : -1;
  if (key)
    rows.sort((a, b) => {
      const x = a.values[key] ?? '';
      const y = b.values[key] ?? '';
      if (typeof x !== typeof y) return typeof x === 'number' ? -1 : 1;
      return direction * (x < y ? -1 : x > y ? 1 : 0);
    });
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * 15;
  return {
    rows: f.export ? rows : rows.slice(offset, offset + 15),
    total: rows.length,
    summary: {},
    options: {},
    charts: {},
    panels: {},
    ...more,
  };
}
function options(v: Context): Result['options'] {
  const { state } = customerData();
  // Two categories can share a name, and a filter lists names once.
  const names = (list: { name: string }[]) => [...new Set(list.map((x) => x.name))].sort();
  return {
    seller: sellerOptions()
      .map((x) => x.store)
      .sort(),
    category: names(readCategories()),
    group: names([...state.groups, ...state.segments, ...state.tiers]),
    campaign: names(v.s.campaigns),
  };
}
const isView = (section: string): section is View => Object.hasOwn(views, section);

export function promotionQuery(section: string, f: Filters = {}): Result {
  const v = context();
  if (section === 'overview') return overview(v, f);
  if (section === 'reports') return report(v, f);
  if (section === 'campaigns') {
    const rows = v.s.campaigns
      .filter(
        (c) =>
          (!f.selected || f.selected.split(',').includes(c.id)) &&
          (!f.status || v.campaigns.get(c.id)!.status === f.status) &&
          (!f.from || localDay(c.to) >= f.from) &&
          (!f.to || localDay(c.from) <= f.to) &&
          has([c.id, c.name, c.code, c.description].join(' '), f.search),
      )
      .map((c) => campaignRow(v, c));
    return finish(rows, f);
  }
  if (section === 'usage-history') {
    const list = slices(v, f).filter(
      ({ r }) =>
        (!f.status || r.status === f.status) &&
        (!f.selected || f.selected.split(',').includes(r.id)) &&
        (!f.code || has(r.code, f.code)) &&
        has([r.id, r.code, r.name, r.customer, r.orderId].join(' '), f.search),
    );
    const x = performance(v, list);
    return finish(
      list.map((row) => redemptionRow(v, row)),
      f,
      {
        options: options(v),
        summary: {
          Records: list.length,
          Completed: x.redemptions,
          Reserved: x.reserved,
          'Net discount': money(x.discount),
          'Platform-funded': money(x.platform),
          'Seller-funded': money(x.seller),
        },
      },
      'Usage Date',
    );
  }
  check(section === 'promotions' || isView(section), 'Unknown promotion section.');
  const list = v.s.promotions.filter(
    (p) => (!isView(section) || views[section](p)) && promotionMatches(v, p, f),
  );
  return finish(
    list.map((p) => promotionRow(v, p, section)),
    f,
    {
      options: options(v),
      summary: {
        Matching: list.length,
        Active: list.filter((p) => statusOf(v, p) === 'Active').length,
        Redemptions: sum(list, (p) => usageOf(v, p).count),
        'Discount used': money(sum(list, (p) => usageOf(v, p).spent)),
      },
    },
  );
}

/** The target library has no Map.groupBy. */
function byPromotion(rows: Slice[]) {
  const map = new Map<string, Slice[]>();
  for (const row of rows) map.set(row.r.promotionId, [...(map.get(row.r.promotionId) ?? []), row]);
  return map;
}
function overview(v: Context, f: Filters): Result {
  const rows = slices(v, f);
  const x = performance(v, rows);
  const done = rows.filter((row) => finished(row.r));
  const by = (status: EffectiveStatus, view?: View) =>
    v.s.promotions.filter((p) => statusOf(v, p) === status && (!view || views[view](p)));
  const active = by('Active');
  const scheduled = by('Scheduled');
  const open = [...active, ...scheduled].filter((p) => p.budget);
  const remaining = sum(open, (p) => Math.max(0, p.budget - usageOf(v, p).spent));
  const summary: Result['summary'] = {
    'Total Promotions': v.s.promotions.length,
    'Active Promotions': active.length,
    'Scheduled Promotions': scheduled.length,
    'Active Coupons': by('Active', 'coupons').length,
    'Running Flash Sales': by('Active', 'flash-sales').length,
    'Total Coupon Redemptions': done.filter((row) => row.r.code).length,
    'Total Discount Amount': money(x.discount),
    'Platform-funded Discounts': money(x.platform),
    'Seller-funded Discounts': money(x.seller),
    'Promotion-assisted Order Value': money(x.orderValue),
    'Average Discount per Eligible Order': x.orders
      ? money(Math.round(x.discount / x.orders))
      : 'No orders',
    'Remaining Promotion Budget': money(remaining),
  };
  const charts: Result['charts'] = {};
  const add = (chart: string, name: string, n: number) => {
    charts[chart] ??= {};
    charts[chart][name] = (charts[chart][name] ?? 0) + n;
  };
  if (f.from && f.to)
    for (let day = dayNumber(f.from); day <= dayNumber(f.to); day++) {
      add('Coupon redemption trend', dayKey(day), 0);
      add('Discount expense trend (INR)', dayKey(day), 0);
    }
  for (const p of v.s.promotions) add('Promotion type distribution', p.benefit.type, 1);
  for (const { r, lines, discount } of done) {
    const day = localDay(usedAt(r));
    if (r.code) add('Coupon redemption trend', day, 1);
    add('Discount expense trend (INR)', day, inr(discount));
    const campaign = v.campaigns.get(r.campaignId)?.campaign.name;
    if (campaign) add('Campaign discount (INR)', campaign, inr(discount));
    for (const l of lines) {
      add('Category discount (INR)', v.goods.get(l.skuId)?.category ?? 'Unknown', inr(net(l)));
      add('Seller discount (INR)', v.names.get(l.sellerId) ?? 'Platform store', inr(net(l)));
    }
    // A customer in two groups is one redemption, so the combination is the label.
    add('Customer group redemptions', r.customerSnapshot.groups.join(' + ') || 'No group', 1);
  }
  for (const p of open) add('Budget used (%)', p.name, budgetUse(v, p) ?? 0);
  const item = (id: string, name: string, detail: string, view: string): Row => ({
    id,
    context: { view },
    values: { Record: name, Detail: detail },
  });
  const list = (rows: Promotion[], detail: (p: Promotion) => string) =>
    rows.slice(0, 5).map((p) => item(p.id, p.code || p.name, detail(p), homeOf(p)));
  const until = (p: { to: string }) => 'Ends ' + stamp(p.to);
  const soon = shiftDay(localDay(v.at), 14);
  const panels: Result['panels'] = {
    'Active Promotions': list(active, until),
    'Upcoming Campaigns': [...v.campaigns.values()]
      .filter((c) => c.status === 'Scheduled')
      .sort((a, b) => a.campaign.from.localeCompare(b.campaign.from))
      .slice(0, 5)
      .map(({ campaign: c }) => item(c.id, c.name, 'Starts ' + stamp(c.from), 'campaigns')),
    'Expiring Coupons': list(
      by('Active', 'coupons')
        .filter((p) => localDay(p.to) <= soon)
        .sort((a, b) => a.to.localeCompare(b.to)),
      until,
    ),
    'Running Flash Sales': list(by('Active', 'flash-sales'), until),
    'High-performing Coupons': [...byPromotion(done.filter((row) => row.r.code))]
      .map(([id, group]) => ({
        id,
        p: v.promotions.get(id),
        n: group.length,
        given: sum(group, (g) => g.discount),
      }))
      .sort((a, b) => b.n - a.n || b.given - a.given)
      .slice(0, 5)
      .flatMap(({ id, p, n, given }) =>
        p ? [item(id, p.code, n + ' uses · ' + money(given), homeOf(p))] : [],
      ),
    'Nearly Exhausted Usage Limits': list(
      active.filter((p) => (usageUse(v, p) ?? 0) >= 80),
      (p) => usageOf(v, p).count + ' of ' + p.totalLimit + ' uses',
    ),
    'Promotions Near Budget Limits': list(
      active.filter((p) => (budgetUse(v, p) ?? 0) >= 80),
      (p) => budgetUse(v, p) + '% of ' + money(p.budget),
    ),
    'Recent Redemption Activity': rows
      .slice()
      .sort((a, b) => usedAt(b.r).localeCompare(usedAt(a.r)))
      .slice(0, 5)
      .map(({ r, discount }) =>
        item(
          r.id,
          r.code || r.name,
          r.status + ' · ' + money(discount) + ' · ' + r.customer,
          'usage-history',
        ),
      ),
  };
  return {
    rows: Object.entries(summary).map(([Metric, Value]) => ({
      id: Metric,
      values: { Metric, Value, From: f.from ?? '', To: f.to ?? '' },
    })),
    total: 12,
    summary,
    charts,
    panels,
    options: {},
  };
}

/** Which promotions a performance report covers. */
const covers: Record<string, (p: Promotion) => boolean> = {
  'Coupon usage': views.coupons,
  'Automatic discounts': (p) => p.activation === 'Automatic',
  'Flash sale performance': views['flash-sales'],
  'BOGO offers': views.bogo,
  'Seller promotions': views['seller-promotions'],
  'Customer group offers': (p) => targeted(p.eligibility),
  'Free shipping discounts': views['free-shipping'],
  'Platform-funded discounts': (p) => p.platformShare > 0,
  'Seller-funded discounts': (p) => p.platformShare < 10000,
};
function report(v: Context, f: Filters): Result {
  const name = f.report ?? 'Coupon usage';
  const more = { options: options(v) };
  const promotions = (period: boolean) =>
    v.s.promotions.filter((p) => promotionMatches(v, p, f, period));
  if (name === 'Active promotions' || name === 'Expired promotions') {
    const wanted = name === 'Active promotions' ? 'Active' : 'Expired';
    const list = promotions(true).filter((p) => statusOf(v, p) === wanted);
    return finish(
      list.map((p) => promotionRow(v, p, 'promotions')),
      f,
      {
        ...more,
        summary: {
          Promotions: list.length,
          'Discount used': money(sum(list, (p) => usageOf(v, p).spent)),
        },
      },
    );
  }
  if (name === 'Promotion budgets') {
    const list = promotions(true).filter((p) => p.budget);
    const used = sum(list, (p) => usageOf(v, p).spent);
    return finish(
      list.map((p) => ({
        id: p.id,
        context: { view: homeOf(p) },
        values: {
          Promotion: p.name,
          'Coupon Code': p.code || 'Automatic',
          Campaign: v.campaigns.get(p.campaignId)?.campaign.name ?? '—',
          'Budget (INR)': inr(p.budget),
          'Used (INR)': inr(usageOf(v, p).spent),
          'Remaining (INR)': inr(Math.max(0, p.budget - usageOf(v, p).spent)),
          'Budget used (%)': budgetUse(v, p),
          'Funding Source': fundingOf(p),
          Status: statusOf(v, p),
        },
      })),
      f,
      { ...more, summary: { Budget: money(sum(list, (p) => p.budget)), Used: money(used) } },
      'Budget used (%)',
    );
  }
  if (name === 'Campaign performance') {
    const list = v.s.campaigns.filter(
      (c) =>
        (!f.campaign || c.name === f.campaign) &&
        (!f.status || v.campaigns.get(c.id)!.status === f.status) &&
        has(c.name + ' ' + c.code, f.search),
    );
    const names = new Set(list.map((c) => c.id));
    const x = performance(
      v,
      slices(v, f).filter((row) => names.has(row.r.campaignId)),
    );
    return finish(
      list.map((c) => campaignRow(v, c, f)),
      f,
      { ...more, summary: totals(x) },
      'Redemptions',
    );
  }
  if (name === 'Order-level discount allocation') {
    const list = slices(v, f).filter(
      ({ r }) =>
        r.orderId &&
        (!f.status || r.status === f.status) &&
        has([r.orderId, r.code, r.name, r.customer].join(' '), f.search),
    );
    const rows = list.flatMap(({ r, lines }) =>
      lines.map((l): Row => ({
        id: r.id + '-' + l.itemId,
        context: { order: r.orderId, redemption: r.id },
        values: {
          Order: r.orderId,
          'Seller order': l.sellerOrderId,
          Seller: v.names.get(l.sellerId) ?? 'Platform store',
          Item: l.name,
          Promotion: r.code || r.name,
          'Discounted units': l.units,
          'Original value (INR)': inr(l.gross),
          'Item discount (INR)': inr(l.discount),
          'Shipping discount (INR)': inr(l.shipping),
          'Given back (INR)': inr(l.restored),
          'Platform share (INR)': inr(netPlatform(l)),
          'Seller share (INR)': inr(net(l) - netPlatform(l)),
          Status: r.status,
          'Usage Date': stamp(usedAt(r)),
        },
      })),
    );
    return finish(rows, f, { ...more, summary: totals(performance(v, list)) }, 'Usage Date');
  }
  const covered = covers[name];
  check(covered, 'Unknown promotion report.');
  const all = slices(v, f);
  const list = v.s.promotions.filter((p) => {
    if (!covered(p) || (f.status && statusOf(v, p) !== f.status)) return false;
    if (!has([p.id, p.name, p.code].join(' '), f.search)) return false;
    // A seller, category or product filter keeps promotions that were used on such an item.
    return lineFiltered(f) || f.group
      ? all.some((x) => x.r.promotionId === p.id)
      : promotionMatches(v, p, { ...f, search: '', status: '' }, false);
  });
  const ids = new Set(list.map((p) => p.id));
  return finish(
    list.map((p) => {
      const x = performance(
        v,
        all.filter((row) => row.r.promotionId === p.id),
      );
      return {
        id: p.id,
        context: { view: homeOf(p) },
        values: {
          Promotion: p.name,
          'Coupon Code': p.code || 'Automatic',
          Type: kindOf(p),
          Redemptions: x.redemptions,
          Reserved: x.reserved,
          Customers: x.customers,
          Orders: x.orders,
          'Discount (INR)': inr(x.discount),
          'Platform share (INR)': inr(x.platform),
          'Seller share (INR)': inr(x.seller),
          'Assisted order value (INR)': inr(x.orderValue),
          'Funding Source': fundingOf(p),
          Status: statusOf(v, p),
        },
      };
    }),
    f,
    {
      ...more,
      summary: totals(
        performance(
          v,
          all.filter((row) => ids.has(row.r.promotionId)),
        ),
      ),
    },
    'Redemptions',
  );
}
const totals = (x: Performance): Result['summary'] => ({
  Redemptions: x.redemptions,
  Orders: x.orders,
  Discount: money(x.discount),
  'Platform-funded': money(x.platform),
  'Seller-funded': money(x.seller),
  'Assisted order value': money(x.orderValue),
});

// Records

export function promotionDetail(id: string, view?: View): PromotionDetail {
  const v = context();
  const p = v.promotions.get(id);
  check(p && (!view || views[view](p)), 'Promotion not found in this section.');
  const { people } = customerData();
  const { benefit: b, eligibility: e } = p;
  const ids = [
    ...Object.values(e).flatMap((x) => (Array.isArray(x) ? x : [])),
    ...(b.type === 'Flash Sale' ? b.items.map((i) => i.skuId) : []),
    ...(b.type === 'Buy X Get Y' ? [...b.rewardProductIds, ...b.rewardSkuIds] : []),
  ];
  const campaign = v.campaigns.get(p.campaignId)?.campaign;
  const names = Object.fromEntries(
    ids.map((x): [string, string] => [x, v.names.get(x) ?? people.get(x)?.name ?? x]),
  );
  if (campaign) names[campaign.id] = campaign.name;
  const u = usageOf(v, p);
  return {
    promotion: p,
    status: statusOf(v, p),
    used: u.count,
    spent: u.spent,
    units: u.units,
    skuUnits: u.skuUnits,
    reservedUnits: u.reservedUnits,
    performance: performance(v, slices(v, { promotionId: id })),
    names,
    redemptions: v.s.redemptions.filter((r) => r.promotionId === id),
    activity: v.s.activity.filter((a) => a.promotionId === id),
  };
}
export function campaignDetail(id: string): CampaignDetail {
  const v = context();
  const x = v.campaigns.get(id);
  check(x, 'Campaign not found.');
  const own = v.s.promotions.filter((p) => p.campaignId === id);
  return {
    ...x,
    performance: performance(v, slices(v, { campaign: x.campaign.name })),
    names: Object.fromEntries(
      [...x.campaign.sellerIds, ...x.campaign.categoryIds].map((n) => [n, v.names.get(n) ?? n]),
    ),
    promotions: own.map((p) => ({
      id: p.id,
      name: p.name,
      view: homeOf(p),
      status: statusOf(v, p),
      spent: usageOf(v, p).spent,
      from: p.from,
      to: p.to,
    })),
    activity: v.s.activity.filter((a) => a.promotionId === id || a.reference === id),
  };
}
export function redemptionDetail(id: string): RedemptionDetail {
  const v = context();
  const redemption = v.s.redemptions.find((r) => r.id === id);
  check(redemption, 'Redemption not found.');
  const p = v.promotions.get(redemption.promotionId);
  check(p, 'The promotion of this redemption was not found.');
  const o = v.orders.get(redemption.orderId);
  return {
    redemption,
    view: homeOf(p),
    campaign: v.campaigns.get(redemption.campaignId)?.campaign.name ?? '',
    orderStatus: o ? aggregate(o).status : '',
    activity: v.s.activity.filter((a) => a.reference === id),
  };
}
export function promotionConfig(): Config {
  const v = context();
  const { state } = customerData();
  const list = catalog();
  const pick = (rows: { id: string; name: string }[]) => rows.map(({ id, name }) => ({ id, name }));
  const products = allProducts();
  const brands = new Map(products.flatMap((p) => (p.brandId ? [[p.brandId, p.brandName]] : [])));
  return {
    settings: v.s.settings,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      image: p.media[0]?.src || '',
      index: productSpriteIndex(p),
      sellerId: p.sellerId ?? '',
      categoryId: p.categoryId,
      brandId: p.brandId ?? '',
      sellable: list.some((c) => c.productId === p.id),
      skus: p.skus.map((k) => {
        const c = list.find((x) => x.skuId === k.id);
        return {
          id: k.id,
          code: k.code,
          variant: c?.variant ?? '',
          price: k.sellingMinor,
          available: sum(c?.sites ?? [], (x) => x.available),
          image: k.image || '',
        };
      }),
    })),
    categories: pick(readCategories()),
    // shortcut: brands of existing products only, read the brand store when offers target new brands.
    brands: [...brands].map(([id, name]) => ({ id, name })),
    sellers: sellerOptions().map((x) => ({ id: x.id, name: x.store, active: x.active })),
    groups: pick(state.groups),
    segments: pick(state.segments),
    tiers: pick(state.tiers),
    zones: pick(readShipping().zones),
    campaigns: v.s.campaigns,
    promotions: v.s.promotions.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      campaignId: p.campaignId,
      status: statusOf(v, p),
    })),
  };
}

// Checks without side effects

export function simulate(body: unknown): Simulation {
  const s = readPromotions();
  const input = cartSchema.parse(body);
  const { cart, carrier } = inputCart(input, catalog());
  for (const l of cart.lines)
    check(l.quantity <= l.available, l.name + ' ' + l.sku + ': only ' + l.available + ' in stock.');
  const evaluation = evaluate(cart, rulesOf(s));
  const missed = evaluation.rejected.find((r) => r.code);
  return { evaluation, carrier, valid: !missed, reason: missed?.reason ?? '' };
}
export function audience(body: unknown): Audience {
  const eligibility = eligibilitySchema.parse(body);
  const { settings } = readPromotions();
  const { people, state } = customerData();
  const sample: Audience['sample'] = [];
  let total = 0;
  for (const p of people.values()) {
    const who = cartCustomer(p, state.restrictions[p.id], state.settings.newDays);
    if (customerReason({ eligibility }, who, settings)) continue;
    if (++total <= 10)
      sample.push({
        id: p.id,
        name: p.name,
        code: p.code,
        groups: state.groups
          .filter((g) => p.groups.includes(g.id))
          .map((g) => g.name)
          .join(', '),
        tier: state.tiers.find((t) => t.id === p.tier)?.name ?? p.tier,
      });
  }
  return { total, sample };
}
/** Figures for the admin dashboard, in the same period and with the same rules as the overview. */
export function promotionPulse(f: Filters) {
  const v = context();
  const rows = slices(v, f);
  const x = performance(v, rows);
  const sellers = new Map<string, { discount: number; orders: Set<string> }>();
  for (const { r, lines } of rows.filter((row) => finished(row.r)))
    for (const l of lines) {
      const store = v.names.get(l.sellerId) ?? 'Platform store';
      const seller = sellers.get(store) ?? { discount: 0, orders: new Set() };
      sellers.set(store, seller);
      seller.discount += net(l);
      seller.orders.add(r.orderId);
    }
  return {
    ...x,
    active: v.s.promotions.filter((p) => statusOf(v, p) === 'Active').length,
    pending: v.s.promotions.filter((p) => p.approval === 'Pending'),
    sellers: [...sellers]
      .map(([store, y]) => ({ store, discount: y.discount, orders: y.orders.size }))
      .sort((a, b) => b.discount - a.discount)
      .slice(0, 5),
    activity: v.s.activity.filter((a: Activity) => a.promotionId),
  };
}
