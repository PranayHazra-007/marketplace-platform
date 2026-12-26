import type { Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { check, money, progress, sum, type Order } from '@/modules/admin/orders/shared/domain';
import type {
  RefundRequirement,
  Store as PaymentStore,
} from '@/modules/admin/payments/shared/domain';
import {
  addValues,
  closed,
  entitled,
  held,
  scopes,
  type Config,
  type Inspection,
  type OrderChoice,
  type Pickup,
  type RefundCase,
  type RefundDetail,
  type RefundSource,
  type Replacement,
  type ReturnDetail,
  type ReturnItem,
  type ReturnRequest,
  type Store,
} from '@/modules/admin/returns-refunds/shared/domain';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { dispatchNetwork } from '@/modules/admin/warehouses/shared/services/repository';
import { deriveCategories, readCategories } from './categories';
import { categories, products } from './catalog';
import { customerData } from './customers';
import { catalog } from './order-catalog';
import { readOrders } from './order-store';
import { requirements } from './payment-ledger';
import { payable, refundModes, refundSources } from './payment-refunds';
import { readPayments } from './payment-store';
import { allProducts } from './products';
import { abilities, eligibleItem, exchanges, partnersFor } from './returns-actions';
import { allReturns, readReturns } from './returns-store';
import { returnSite } from './shipping-actions';
import { daysBetween, localDay, readShipping } from './shipping-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const inside = (date: string, f: Filters) => {
  const day = localDay(date);
  return (!f.from || day >= f.from) && (!f.to || day <= f.to);
};
const rate = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null);
const percent = (n: number | null) => (n === null ? 'No data' : n + '%');
const units = (r: ReturnRequest, get: (i: ReturnItem) => number) => sum(r.items, get);

/** Everything the lists need, indexed once per request. */
type View = {
  s: Store;
  p: PaymentStore;
  orders: Map<string, Order>;
  pickups: Map<string, Pickup>;
  inspections: Map<string, Inspection>;
  replacements: Map<string, Replacement>;
  refunds: Map<string, RefundRequirement>;
};
function view(): View {
  const s = readReturns();
  const p = readPayments();
  const orders = new Map(readOrders().orders.map((o) => [o.id, o]));
  const refunds = new Map<string, RefundRequirement>();
  for (const id of new Set(s.returns.filter((r) => r.requirementId).map((r) => r.orderId)))
    for (const q of requirements(p, orders.get(id)!)) refunds.set(q.id, q);
  const live = <T extends { status: string }>(rows: T[]) =>
    rows.filter((x) => x.status !== 'Cancelled');
  return {
    s,
    p,
    orders,
    pickups: new Map(live(s.pickups).map((x) => [x.returnId, x])),
    inspections: new Map(s.inspections.map((x) => [x.returnId, x])),
    replacements: new Map(live(s.replacements).map((x) => [x.returnId, x])),
    refunds,
  };
}
const imported = (r: ReturnRequest) => r.origin === 'Imported';
const estimate = (r: ReturnRequest) => addValues(r.items.map((i) => i.value)).total;
const refundState = (v: View, r: ReturnRequest) =>
  imported(r)
    ? 'Refunded'
    : (v.refunds.get(r.requirementId)?.status ??
      (r.resolution === 'Refund' && !closed.includes(r.status) ? 'Not requested' : 'Not required'));
const inspectionState = (v: View, r: ReturnRequest) =>
  v.inspections.get(r.id)?.status ?? (imported(r) ? 'Not recorded' : 'Not started');
const refunded = (v: View, r: ReturnRequest) =>
  imported(r) ? estimate(r) : (v.refunds.get(r.requirementId)?.completed ?? 0);

function* matching(v: View, f: Filters, managed = false): Generator<ReturnRequest> {
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  for (const r of allReturns(v.s)) {
    if (managed && imported(r)) return;
    if (
      (selected && !selected.has(r.id)) ||
      !inside(r.createdAt, f) ||
      (f.order && r.orderId !== f.order) ||
      (f.customerId && r.customerId !== f.customerId) ||
      (f.sellerId && r.sellerId !== f.sellerId) ||
      (f.seller && r.store !== f.seller) ||
      (f.category && !r.items.some((i) => i.category === f.category)) ||
      (f.reason && r.reason !== f.reason) ||
      (f.resolution && r.resolution !== f.resolution) ||
      (f.status && r.status !== f.status) ||
      (f.approval && r.approval !== f.approval) ||
      (f.inspection && inspectionState(v, r) !== f.inspection) ||
      (f.refund && refundState(v, r) !== f.refund) ||
      // Queues behind the overview links.
      (f.waiting === 'Yes' && !['Requested', 'Under Review'].includes(r.status)) ||
      (f.waiting === 'Pickup' && !['Awaiting Pickup', 'Pickup Scheduled'].includes(r.status)) ||
      !has(r.customer + ' ' + r.code, f.customer) ||
      (f.search &&
        !has(
          [
            r.id,
            r.orderId,
            r.sellerOrderId,
            r.customer,
            r.code,
            ...r.items.map((i) => i.sku + ' ' + i.name),
          ].join(' '),
          f.search,
        ))
    )
      continue;
    yield r;
  }
}
/** Tells the row menus which commands the engine will accept. */
function context(v: View, r: ReturnRequest): Record<string, string> {
  const base = { return: r.id, order: r.orderId };
  if (imported(r)) return base;
  const can = Object.entries(abilities(v.s, r)).map(([k, ok]) => ['can-' + k, ok ? '1' : '']);
  return {
    ...base,
    ...(Object.fromEntries(can) as Record<string, string>),
    managed: '1',
    pickup: v.pickups.get(r.id)?.id ?? '',
    inspection: v.inspections.get(r.id)?.id ?? '',
    replacement: v.replacements.get(r.id)?.id ?? '',
    refund: r.requirementId,
  };
}
const product = (r: ReturnRequest) =>
  r.items[0].name + (r.items.length > 1 ? ' +' + (r.items.length - 1) : '');
const picture = (r: ReturnRequest) => ({ image: r.items[0].image, index: r.items[0].index });

// Refunds

/** Which business event asked for the refund. */
function kindOf(p: PaymentStore, o: Order, q: RefundRequirement): RefundSource {
  if (q.source === 'Return') return 'Customer Return';
  if (q.source === 'Compensation') return 'Compensation';
  if (q.source === 'Correction') return 'Authorized Financial Correction';
  if (q.source === 'Dispute')
    return p.disputes.find((d) => d.id === q.sourceId)?.type ===
      'Customer Reports Duplicate Payment'
      ? 'Duplicate Payment'
      : 'Payment Dispute';
  const c = o.cancellations.find((x) => x.id === q.sourceId);
  if (c?.reason === 'Returned to Origin') return 'RTO';
  return sum(c?.lines ?? [], (l) => l.quantity) < sum(o.items, (i) => i.quantity)
    ? 'Partial Cancellation'
    : 'Order Cancellation';
}
function refundCase(s: Store, p: PaymentStore, o: Order, q: RefundRequirement): RefundCase {
  const r = q.source === 'Return' ? s.returns.find((x) => x.requirementId === q.id) : undefined;
  const allowed = r?.items.filter((i) => i.approved).map((i) => i.policy.methods);
  return {
    ...q,
    kind: kindOf(p, o, q),
    customerId: o.customerId,
    customer: o.customer,
    code: o.code,
    method: o.method,
    returnId: r?.id ?? '',
    store:
      r?.store ??
      [
        ...new Set(
          o.items
            .filter((i) => !q.sellerOrderId || i.groupId === q.sellerOrderId)
            .map((i) => i.store),
        ),
      ].join(', '),
    payable: o.source === 'Admin' ? payable(p, o, q) : 0,
    modes: refundModes(p, o, s.settings.wallet).filter(
      (m) => !allowed || allowed.every((list) => list.includes(m)),
    ),
  };
}
function* refundCases(v: View, f: Filters) {
  for (const o of [...v.orders.values()].reverse())
    for (const q of requirements(v.p, o)) {
      if (!inside(q.createdAt, f)) continue;
      yield { o, x: refundCase(v.s, v.p, o, q) };
    }
}
function refundDetailOf(v: View, o: Order, q: RefundRequirement): RefundDetail {
  const x = refundCase(v.s, v.p, o, q);
  const returned = v.s.returns.find((r) => r.id === x.returnId) ?? null;
  const editable = o.source === 'Admin';
  return {
    refund: x,
    transactions: v.p.transactions.filter((t) => t.refund?.requirementId === q.id).reverse(),
    sources: refundSources(v.p, o),
    returned,
    value: returned && addValues(returned.items.filter(entitled).map((i) => i.value)),
    adjustments: v.s.adjustments.filter((a) => a.requirementId === q.id),
    editable,
    block: !editable
      ? 'This is a read-only demonstration order.'
      : x.closed
        ? 'This refund request is ' + x.closed.toLowerCase() + '.'
        : !x.amount
          ? 'Nothing was paid that can be refunded.'
          : !x.remaining
            ? 'The refund is complete.'
            : !x.approved
              ? 'Approve an amount first.'
              : x.payable
                ? ''
                : x.processing
                  ? 'Settle or cancel the pending transaction first.'
                  : 'The approved amount is already refunded. Approve a higher total to continue.',
  };
}
/** Accepts a refund requirement or a refund transaction. */
export function refundDetail(id: string): RefundDetail {
  const v = view();
  const requirementId = v.p.transactions.find((t) => t.id === id)?.refund?.requirementId ?? id;
  for (const o of v.orders.values()) {
    const q = requirements(v.p, o).find((x) => x.id === requirementId);
    if (q) return refundDetailOf(v, o, q);
  }
  throw Error('Refund not found.');
}

// Lists

export function returnsQuery(section: string, f: Filters = {}): Result {
  if (f.from && f.to) check(f.from <= f.to, 'Start date must be before the end date.');
  const v = view();
  if (section === 'overview') return overview(v, f);
  const report = f.report ?? '';
  const { s } = v;
  const rows: Row[] = [];
  const summary: Result['summary'] = {};
  const options: Record<string, Set<string>> = {
    seller: new Set(),
    category: new Set(),
    warehouse: new Set(dispatchNetwork().warehouses.map((w) => w.name)),
    partner: new Set(readShipping().partners.map((p) => p.name)),
  };
  const tally = (key: string, n = 1) => (summary[key] = Number(summary[key] ?? 0) + n);
  const person = (r: Pick<ReturnRequest, 'customer' | 'code'>) => (report ? r.code : r.customer);
  const push = (
    id: string,
    values: Row['values'],
    r?: ReturnRequest,
    more: Record<string, string> = {},
  ) =>
    rows.push({
      id,
      customerId: r?.customerId,
      context: { ...(r ? context(v, r) : {}), ...more },
      ...(r && !report ? picture(r) : {}),
      values,
    });
  const done = (head: Result['summary'] = {}, fallback = 'Date') =>
    finish(rows, { Records: rows.length, ...head, ...summary }, f, options, fallback);
  const byId = new Map(s.returns.map((r) => [r.id, r]));
  const picked = f.selected ? new Set(f.selected.split(',')) : null;
  const skip = (id: string, date: string, text: string) =>
    (picked && !picked.has(id)) || !inside(date, f) || !has(text, f.search);

  if (section === 'policies') {
    const { categories: names, products: goods, sellers } = lookups();
    for (const p of s.policies) {
      const target =
        p.scope === 'Default'
          ? 'All products'
          : ((p.scope === 'Category' ? names : p.scope === 'Product' ? goods : sellers).get(
              p.targetId,
            ) ?? p.targetId);
      const state = !p.active
        ? 'Inactive'
        : p.from > todayKey()
          ? 'Scheduled'
          : p.to && p.to < todayKey()
            ? 'Expired'
            : 'Active';
      if (
        !has(p.name + ' ' + p.code + ' ' + target, f.search) ||
        (f.scope && p.scope !== f.scope) ||
        (f.state && state !== f.state)
      )
        continue;
      push(
        p.id,
        {
          Policy: p.name,
          Code: p.code,
          Scope: p.scope,
          'Applies to': target,
          Returnable: p.returnable ? 'Yes' : 'No',
          'Return days': p.returnDays,
          'Replacement days': p.replacementDays,
          Exchange: p.exchange ? 'Yes' : 'No',
          Evidence: p.evidence ? 'Required' : 'Optional',
          Priority: p.priority,
          Effective: p.from + (p.to ? ' to ' + p.to : ' onwards'),
          Status: state,
        },
        undefined,
        { active: p.active ? '1' : '', default: p.id === s.settings.defaultPolicyId ? '1' : '' },
      );
      tally(state);
    }
    options.scope = new Set(scopes);
    return done({}, 'Policy');
  }
  if (section === 'refunds' || report === 'Pending refunds') {
    let total = 0;
    for (const { o, x } of refundCases(v, f)) {
      const r = byId.get(x.returnId);
      const pending = x.remaining > 0;
      if (
        (picked && !picked.has(x.id)) ||
        (report && !pending) ||
        (f.kind && x.kind !== f.kind) ||
        (f.status && x.status !== f.status) ||
        (f.method && x.method !== f.method) ||
        (f.open && pending !== (f.open === 'Yes')) ||
        !has([x.id, o.id, x.customer, x.code, x.returnId, x.paymentId].join(' '), f.search)
      )
        continue;
      push(
        x.id,
        {
          Refund: x.id,
          Source: x.kind,
          Return: x.returnId || '—',
          Order: o.id,
          Customer: person(o),
          'Payment method': x.method,
          'Maximum (INR)': x.amount / 100,
          'Approved (INR)': x.approved / 100,
          'Completed (INR)': x.completed / 100,
          'Remaining (INR)': x.remaining / 100,
          Status: x.status,
          Date: x.createdAt,
        },
        r,
        {
          order: o.id,
          requirement: x.id,
          customer: o.customerId,
          editable: o.source === 'Admin' ? '1' : '',
          approve: o.source === 'Admin' && !x.closed && x.approved < x.amount ? '1' : '',
          reject:
            o.source === 'Admin' && !x.closed && !x.completed && !x.processing && x.remaining
              ? '1'
              : '',
          pay: x.payable ? '1' : '',
        },
      );
      total += x.remaining;
      tally(x.status);
    }
    return done({ 'Still to refund': money(total) });
  }
  if (
    section === 'transactions' ||
    ['Completed refunds', 'Refund methods', 'Failed refunds'].includes(report)
  ) {
    const methods = new Map<string, [count: number, amount: number, failed: number]>();
    let total = 0;
    const add = (
      row: { id: string; mode: string; amount: number; status: string; date: string },
      values: Row['values'],
      r: ReturnRequest | undefined,
      more: Record<string, string>,
    ) => {
      if (
        (f.method && row.mode !== f.method) ||
        (f.status && row.status !== f.status) ||
        (report === 'Completed refunds' && row.status !== 'Successful') ||
        (report === 'Failed refunds' && row.status !== 'Failed')
      )
        return;
      const m = methods.get(row.mode) ?? [0, 0, 0];
      methods.set(row.mode, m);
      if (row.status === 'Successful') {
        m[0]++;
        m[1] += row.amount;
        total += row.amount;
      }
      m[2] += Number(row.status === 'Failed');
      tally(row.status);
      if (report !== 'Refund methods') push(row.id, values, r, more);
    };
    for (const t of [...v.p.transactions].reverse()) {
      if (!t.refund) continue;
      const o = v.orders.get(t.orderId)!;
      const r = s.returns.find((x) => x.requirementId === t.refund!.requirementId);
      if (
        skip(
          t.id,
          t.date,
          [t.id, t.orderId, o.customer, o.code, t.refund.requirementId, r?.id].join(' '),
        )
      )
        continue;
      add(
        { ...t, mode: t.refund.mode },
        {
          Transaction: t.id,
          Refund: t.refund.requirementId,
          Return: r?.id ?? '—',
          Order: t.orderId,
          Customer: person(o),
          Method: t.refund.mode,
          'Paid to': t.method,
          'Original payment': t.refund.source,
          Attempt: t.refund.attempt,
          'Amount (INR)': t.amount / 100,
          Failure: t.failureReason || '—',
          Status: t.status,
          Date: t.date,
        },
        r,
        {
          order: t.orderId,
          requirement: t.refund.requirementId,
          open: t.status === 'Pending' ? '1' : '',
          failed: t.status === 'Failed' ? '1' : '',
        },
      );
    }
    for (const r of allReturns(s)) {
      if (
        !imported(r) ||
        skip(r.id, r.completedAt, [r.id, r.orderId, r.customer, r.code].join(' '))
      )
        continue;
      const amount = estimate(r);
      add(
        { id: r.id, mode: 'Imported refund', amount, status: 'Successful', date: r.completedAt },
        {
          Transaction: 'Imported refund',
          Refund: 'Not recorded',
          Return: r.id,
          Order: r.orderId,
          Customer: person(r),
          Method: 'Imported refund',
          'Paid to': 'Not recorded',
          'Original payment': 'Not recorded',
          Attempt: 1,
          'Amount (INR)': amount / 100,
          Failure: '—',
          Status: 'Successful',
          Date: r.completedAt,
        },
        r,
        { url: 'requests/' + r.id },
      );
    }
    if (report === 'Refund methods')
      for (const [name, [count, amount, failures]] of methods)
        push(name, {
          Method: name,
          Refunds: count,
          'Failed attempts': failures,
          'Refunded (INR)': amount / 100,
          'Share of refunded value': percent(rate(amount, total)),
        });
    return done({ Refunded: money(total) }, report === 'Refund methods' ? 'Refunds' : 'Date');
  }
  if (
    [
      'Return reasons',
      'Category-wise returns',
      'Product-wise returns',
      'Seller-wise returns',
    ].includes(report)
  ) {
    if (report === 'Return reasons') {
      const reasons = new Map<string, [count: number, units: number, amount: number]>();
      let count = 0;
      for (const r of matching(v, f)) {
        if (r.status === 'Cancelled') continue;
        const x = reasons.get(r.reason) ?? [0, 0, 0];
        reasons.set(r.reason, x);
        x[0]++;
        x[1] += units(r, (i) => i.requested);
        x[2] += refunded(v, r);
        count++;
      }
      for (const [name, [n, quantity, amount]] of reasons)
        push(name, {
          Reason: name,
          Returns: n,
          'Share of returns': percent(rate(n, count)),
          'Requested units': quantity,
          'Refunded (INR)': amount / 100,
        });
      return done({}, 'Returns');
    }
    const by = report.split('-')[0] as 'Category' | 'Product' | 'Seller';
    const all: Unit = { delivered: 0, returned: 0 };
    for (const [name, x] of cohort(v, f)[by]) {
      if (!has(name, f.search)) continue;
      push(name, {
        [by]: name,
        'Delivered units': x.delivered,
        'Returned units': x.returned,
        'Returned of delivered': percent(rate(x.returned, x.delivered)),
      });
      all.delivered += x.delivered;
      all.returned += x.returned;
    }
    return done(
      {
        'Return rate': percent(rate(all.returned, all.delivered)),
        'Orders placed in': 'the period',
      },
      'Returned units',
    );
  }
  if (section === 'pickups' || report === 'Reverse pickups') {
    for (const x of [...s.pickups].reverse()) {
      const r = byId.get(x.returnId)!;
      if (
        skip(
          x.id,
          x.createdAt,
          [x.id, x.returnId, x.orderId, x.awb, x.tracking, r.customer, x.partner].join(' '),
        ) ||
        (f.status && x.status !== f.status) ||
        (f.partner && x.partner !== f.partner) ||
        (f.warehouse && x.warehouse !== f.warehouse)
      )
        continue;
      push(
        x.id,
        {
          Pickup: x.id,
          Return: x.returnId,
          Order: x.orderId,
          Customer: person(r),
          City: r.city,
          Partner: x.partner,
          AWB: x.awb,
          Collector: x.collector || 'Not assigned',
          'Visit date': x.date,
          Window: x.window,
          Approved: sum(x.lines, (l) => l.approved),
          Collected: sum(x.lines, (l) => l.collected),
          Received: sum(x.lines, (l) => l.received),
          'Failed visits': x.failures.length,
          Warehouse: x.warehouse,
          Status: x.status,
          Date: x.createdAt,
        },
        r,
        { pickupStatus: x.status, pickup: x.id },
      );
      tally(x.status);
    }
    return done();
  }
  if (section === 'inspections' || report === 'Quality inspections') {
    for (const x of [...s.inspections].reverse()) {
      const r = byId.get(x.returnId)!;
      if (
        skip(
          x.id,
          x.createdAt,
          [x.id, x.returnId, x.orderId, x.inboundId, r.customer, product(r)].join(' '),
        ) ||
        (f.status && x.status !== f.status) ||
        (f.warehouse && x.warehouse !== f.warehouse) ||
        (f.stock && r.disposed !== (f.stock === 'Recorded')) ||
        (f.waiting && !!x.completedAt)
      )
        continue;
      const count = (key: 'accepted' | 'damaged' | 'rejected') =>
        units(r, (i) => i.inspection?.[key] ?? 0);
      push(
        x.id,
        {
          Inspection: x.id,
          Return: x.returnId,
          Product: product(r),
          Customer: person(r),
          Warehouse: x.warehouse,
          Received: units(r, (i) => i.received),
          Accepted: count('accepted'),
          Damaged: count('damaged'),
          Rejected: count('rejected'),
          Missing: units(r, (i) => i.missing),
          Inspector: x.inspector || 'Not started',
          'Stock decision': !x.completedAt ? '—' : r.disposed ? 'Recorded' : 'Pending',
          Status: x.status,
          Date: x.createdAt,
        },
        r,
        { inspection: x.id, inspectionStatus: x.status },
      );
      tally(x.status);
    }
    return done();
  }
  if (section === 'replacements' || report === 'Replacements') {
    for (const x of [...s.replacements].reverse()) {
      const r = byId.get(x.returnId)!;
      if (
        skip(
          x.id,
          x.createdAt,
          [x.id, x.returnId, x.orderId, x.customer, x.tracking, ...x.lines.map((l) => l.sku)].join(
            ' ',
          ),
        ) ||
        (f.waiting && x.status === 'Completed') ||
        (f.status && x.status !== f.status) ||
        (f.warehouse && x.warehouse !== f.warehouse)
      )
        continue;
      push(
        x.id,
        {
          Replacement: x.id,
          Return: x.returnId,
          Order: x.orderId,
          Customer: person(r),
          'Original SKU': x.lines.map((l) => l.originalSku).join(', '),
          'Replacement SKU': x.lines.map((l) => l.sku).join(', '),
          Units: sum(x.lines, (l) => l.quantity),
          Warehouse: x.warehouse || 'Not allocated',
          Tracking: x.tracking || 'Not dispatched',
          Status: x.status,
          Date: x.createdAt,
        },
        r,
        { replacement: x.id, replacementStatus: x.status, outbound: x.outboundId },
      );
      tally(x.status);
    }
    return done();
  }
  if (section === 'adjustments' || report === 'Seller adjustments') {
    let seller = 0;
    let platform = 0;
    const list = [...s.adjustments].reverse();
    for (const a of list) options.seller.add(a.store);
    for (const a of list) {
      if (
        skip(
          a.id,
          a.createdAt,
          [a.id, a.returnId, a.orderId, a.sellerOrderId, a.store].join(' '),
        ) ||
        (f.type && a.type !== f.type) ||
        (f.seller && a.store !== f.seller) ||
        (f.sellerId && a.sellerId !== f.sellerId) ||
        (f.settlement && a.settlement !== f.settlement)
      )
        continue;
      push(
        a.id,
        {
          Adjustment: a.id,
          Type: a.type,
          Return: a.returnId,
          'Seller order': a.sellerOrderId,
          Seller: a.store,
          'Seller effect (INR)': a.amount / 100,
          'Platform effect (INR)': a.platform / 100,
          Settlement: a.settlement,
          Reason: a.reason,
          Status: a.status,
          Date: a.createdAt,
        },
        undefined,
        { return: a.returnId, order: a.orderId, seller: a.sellerId },
      );
      seller += a.amount;
      platform += a.platform;
    }
    return done({ 'Net seller effect': money(seller), 'Net platform effect': money(platform) });
  }
  if (section === 'disputes' || report === 'Return disputes') {
    for (const d of [...s.disputes].reverse()) {
      const r = byId.get(d.returnId)!;
      if (
        skip(d.id, d.createdAt, [d.id, d.returnId, d.orderId, d.customer, d.type].join(' ')) ||
        (f.status && d.status !== f.status) ||
        (f.severity && d.severity !== f.severity) ||
        (f.type && d.type !== f.type)
      )
        continue;
      push(
        d.id,
        {
          Dispute: d.id,
          Type: d.type,
          Return: d.returnId,
          Order: d.orderId,
          Customer: person(r),
          Seller: d.store,
          Severity: d.severity,
          Reviewer: d.reviewer || 'Not assigned',
          Status: d.status,
          Updated: d.updatedAt,
          Date: d.createdAt,
        },
        r,
      );
      tally(d.status);
    }
    return done();
  }

  // Requests, the approval queue and the reports that list returns or returned items.
  const queue = section === 'approvals';
  const stock = report === 'Damaged returns' || report === 'Restocked inventory';
  let value = 0;
  for (const r of matching(v, f, queue || stock)) {
    options.seller.add(r.store);
    for (const i of r.items) options.category.add(i.category);
    if (
      (report === 'Approved returns' && !r.approval.includes('Approved')) ||
      (report === 'Rejected returns' && r.approval !== 'Rejected')
    )
      continue;
    if (stock) {
      for (const i of r.items) {
        const back = sum(
          i.dispositions.filter((d) => d.disposition === 'Restock as Sellable'),
          (d) => d.quantity,
        );
        const kept = sum(
          i.dispositions.filter((d) => held.includes(d.disposition)),
          (d) => d.quantity,
        );
        const n = report === 'Restocked inventory' ? back : (i.inspection?.damaged ?? 0);
        if (!n) continue;
        push(r.id + ':' + i.itemId, {
          Return: r.id,
          SKU: i.sku,
          Product: i.name,
          Seller: r.store,
          Condition: i.inspection!.condition,
          Received: i.received,
          Damaged: i.inspection!.damaged,
          Restocked: back,
          'Held as unavailable': kept,
          Inbound: r.inboundId,
          Date: r.createdAt,
        });
        tally(report === 'Restocked inventory' ? 'Restocked units' : 'Damaged units', n);
      }
      continue;
    }
    const amount = estimate(r);
    value += amount;
    push(
      r.id,
      {
        Return: r.id,
        Product: product(r),
        Order: r.orderId,
        'Seller order': r.sellerOrderId,
        Customer: person(r),
        Seller: r.store,
        Category: r.items[0].category,
        Reason: r.reason,
        Resolution: r.resolution,
        Requested: units(r, (i) => i.requested),
        Approved: units(r, (i) => i.approved),
        'Estimated refund (INR)': amount / 100,
        Approval: r.approval,
        'Pickup status':
          v.pickups.get(r.id)?.status ?? (imported(r) ? 'Not recorded' : 'Not scheduled'),
        Inspection: inspectionState(v, r),
        'Refund status': refundState(v, r),
        Status: r.status,
        ...(queue ? { Reviewer: r.reviewer || 'Not assigned' } : {}),
        Date: r.createdAt,
      },
      r,
    );
    if (queue) tally(r.approval);
    else if (closed.includes(r.status)) tally(r.status);
    else tally('Open');
  }
  return done(stock ? {} : { 'Estimated value': money(value) });
}
function finish(
  rows: Row[],
  summary: Result['summary'],
  f: Filters,
  options: Record<string, Set<string>>,
  fallback: string,
): Result {
  const key = f.sort && rows[0] && f.sort in rows[0].values ? f.sort : fallback;
  const down = f.dir ? f.dir === 'desc' : fallback !== 'Policy';
  const direction = down ? -1 : 1;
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
    summary,
    charts: {},
    panels: {},
    options: Object.fromEntries(Object.entries(options).map(([k, set]) => [k, [...set].sort()])),
  };
}

type Unit = { delivered: number; returned: number };
/**
 * Delivered and returned units of the orders that were placed in the period. Returned units belong to
 * the same orders, so a rate never exceeds 100%. Packages returned to origin were never delivered.
 */
function cohort(v: View, f: Filters) {
  const groups = {
    Category: new Map<string, Unit>(),
    Product: new Map<string, Unit>(),
    Seller: new Map<string, Unit>(),
  };
  const add = (names: Record<keyof typeof groups, string>, delivered: number, returned: number) => {
    if (!delivered) return;
    for (const key of ['Category', 'Product', 'Seller'] as const) {
      const x = groups[key].get(names[key]) ?? { delivered: 0, returned: 0 };
      groups[key].set(names[key], x);
      x.delivered += delivered;
      x.returned += returned;
    }
  };
  for (const r of customerData().orders)
    if (
      !r.managed &&
      (r.status === 'Delivered' || r.status === 'Returned') &&
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to)
    )
      add(
        {
          Category: categories[products[r.productIndex].category],
          Product: r.product,
          Seller: r.store,
        },
        r.quantity,
        r.status === 'Returned' ? r.quantity : 0,
      );
  for (const o of v.orders.values())
    if (o.source === 'Admin' && inside(o.created, f))
      for (const i of o.items)
        add(
          { Category: i.category, Product: i.name, Seller: i.store },
          progress(o, i).delivered,
          i.returned,
        );
  return groups;
}
/** Returned units of the delivered units, per store. Seller pages use it too. */
export function returnRates(f: Filters = {}) {
  return new Map(
    [...cohort(view(), f).Seller].map(([store, x]) => [store, rate(x.returned, x.delivered)]),
  );
}

const panels = [
  'Recent return requests',
  'Pending approvals',
  'Pending reverse pickups',
  'Awaiting inspection',
  'Pending replacements',
  'Pending refund requirements',
  'Failed refund attempts',
  'Critical disputes',
];
function overview(v: View, f: Filters): Result {
  const { s } = v;
  const charts: Result['charts'] = {};
  const lists: Result['panels'] = Object.fromEntries(panels.map((name) => [name, []]));
  const add = (chart: string, key: string, n = 1) => {
    const c = (charts[chart] ??= Object.create(null) as Record<string, number>);
    c[key] = (c[key] ?? 0) + n;
  };
  const show = (panel: string, id: string, label: string, detail: string) => {
    if (lists[panel].length < 5)
      lists[panel].push({ id, values: { Record: label, Detail: detail } });
  };
  const n = {
    total: 0,
    waiting: 0,
    approved: 0,
    rejected: 0,
    pickup: 0,
    inspection: 0,
    replacements: 0,
    disputes: 0,
    pending: 0,
    approvedAmount: 0,
    completed: 0,
    days: 0,
    timed: 0,
  };
  for (const r of matching(v, { from: f.from, to: f.to })) {
    n.total++;
    n.approved += Number(r.approval.includes('Approved'));
    n.rejected += Number(r.approval === 'Rejected');
    add('Return requests', localDay(r.createdAt));
    add('Return status', r.status);
    add('Return reasons', r.reason);
    add('Resolutions', r.resolution);
    show('Recent return requests', r.id, r.id, r.reason + ' · ' + r.status);
    if (imported(r)) {
      const amount = estimate(r);
      n.completed += amount;
      n.approvedAmount += amount;
      add('Refund amount (INR)', localDay(r.completedAt), amount / 100);
      add('Refund methods (INR)', 'Imported refund', amount / 100);
      continue;
    }
    if (['Requested', 'Under Review'].includes(r.status)) {
      n.waiting++;
      show('Pending approvals', r.id, r.id, r.store + ' · ' + r.approval);
    }
    if (['Awaiting Pickup', 'Pickup Scheduled'].includes(r.status)) {
      n.pickup++;
      show(
        'Pending reverse pickups',
        r.id,
        r.id,
        r.city + ' · ' + (v.pickups.get(r.id)?.status ?? 'Not scheduled'),
      );
    }
    const i = v.inspections.get(r.id);
    if (i?.completedAt) add('Inspection outcomes', i.status);
    else if (i) {
      n.inspection++;
      show('Awaiting inspection', i.id, r.id, i.warehouse + ' · ' + i.status);
    }
    const x = v.replacements.get(r.id);
    if (x) {
      n.replacements++;
      if (x.status !== 'Completed')
        show('Pending replacements', x.id, x.id, x.lines[0].sku + ' · ' + x.status);
    }
  }
  for (const { o, x } of refundCases(v, f)) {
    n.approvedAmount += Math.min(x.approved, x.amount);
    if (x.remaining) {
      n.pending++;
      show(
        'Pending refund requirements',
        x.id,
        x.kind + ' · ' + o.id,
        money(x.remaining) + ' · ' + x.status,
      );
    }
    const sent = v.p.transactions.filter(
      (t) => t.refund?.requirementId === x.id && t.status === 'Successful',
    );
    if (x.completed >= x.amount && sent.length) {
      n.timed++;
      n.days += daysBetween(
        x.createdAt,
        sent
          .map((t) => t.date)
          .sort()
          .at(-1)!,
      );
    }
  }
  for (const t of [...v.p.transactions].reverse()) {
    if (!t.refund || !inside(t.date, f)) continue;
    if (t.status === 'Successful') {
      n.completed += t.amount;
      add('Refund amount (INR)', localDay(t.date), t.amount / 100);
      add('Refund methods (INR)', t.refund.mode, t.amount / 100);
    }
    if (t.status === 'Failed')
      show('Failed refund attempts', t.id, t.id, money(t.amount) + ' · ' + t.failureReason);
  }
  for (const d of [...s.disputes].reverse()) {
    if (!inside(d.createdAt, f) || ['Resolved', 'Closed'].includes(d.status)) continue;
    n.disputes++;
    if (d.severity === 'Critical') show('Critical disputes', d.id, d.id, d.type + ' · ' + d.status);
  }
  const groups = cohort(v, f);
  const all = [...groups.Seller.values()];
  for (const [chart, map] of [
    ['Category return rate (%)', groups.Category],
    ['Seller return rate (%)', groups.Seller],
  ] as const)
    for (const [name, x] of map) if (x.returned) add(chart, name, rate(x.returned, x.delivered)!);
  const summary = {
    'Total return requests': n.total,
    'Pending approvals': n.waiting,
    'Approved returns': n.approved,
    'Rejected returns': n.rejected,
    'Awaiting reverse pickup': n.pickup,
    'Inspection pending': n.inspection,
    'Replacement requests': n.replacements,
    'Pending refunds': n.pending,
    'Approved refund amount': money(n.approvedAmount),
    'Completed refund amount': money(n.completed),
    'Return rate': percent(
      rate(
        sum(all, (x) => x.returned),
        sum(all, (x) => x.delivered),
      ),
    ),
    'Average refund processing time': n.timed
      ? Math.round((10 * n.days) / n.timed) / 10 + ' days'
      : 'No data',
    'Open return disputes': n.disputes,
  };
  return {
    rows: Object.entries(summary).map(([Metric, Value]) => ({
      id: Metric,
      values: { Metric, Value, From: f.from ?? '', To: f.to ?? '' },
    })),
    total: 0,
    summary,
    charts,
    panels: lists,
    options: {},
  };
}

// Details

/** Accepts a return, reverse pickup, inspection, replacement, adjustment or dispute reference. */
export function returnDetail(id: string): ReturnDetail {
  const v = view();
  const { s } = v;
  const returnId =
    [s.pickups, s.inspections, s.replacements, s.adjustments, s.disputes]
      .flatMap((rows) => rows as { id: string; returnId: string }[])
      .find((x) => x.id === id)?.returnId ?? id;
  const request = allReturns(s).find((r) => r.id === returnId);
  check(request, 'Return record not found.');
  const own = <T extends { returnId: string }>(rows: T[]) =>
    rows.filter((x) => x.returnId === returnId).reverse();
  const order = v.orders.get(request.orderId);
  const refund = v.refunds.get(request.requirementId);
  return {
    request,
    pickup: v.pickups.get(returnId) ?? null,
    pickups: own(s.pickups),
    inspection: v.inspections.get(returnId) ?? null,
    replacement: v.replacements.get(returnId) ?? null,
    replacements: own(s.replacements),
    refund: refund && order ? refundDetailOf(v, order, refund) : null,
    adjustments: own(s.adjustments),
    disputes: own(s.disputes),
    gaps: own(s.gaps),
    activity: own(s.activity),
    can: abilities(s, request),
    paymentMethod:
      order?.method ??
      customerData().orders.find((o) => o.id === request.orderId)?.paymentMethod ??
      'Not recorded',
    estimate: estimate(request),
  };
}
/** Partners for a reverse pickup, or for a replacement shipment. */
export function returnPartners(id: string, warehouseId: string, reverse: boolean) {
  const { request } = returnDetail(id);
  check(request.address, 'This imported return has no address.');
  return partnersFor(request, warehouseId, reverse);
}
/** Partners that could collect at the address of an order, before a return exists. */
export function pickupOptions(orderId: string, warehouseId: string) {
  const o = readOrders().orders.find((x) => x.id === orderId);
  check(o?.shipping, 'The order has no customer address.');
  return partnersFor({ address: o.shipping, items: [] }, warehouseId, true);
}
/** Seller orders with delivered units, for the create wizard. */
export function orderChoices(search = '', orderId = ''): OrderChoice[] {
  const s = readReturns();
  const result: OrderChoice[] = [];
  let list: ReturnType<typeof catalog> | undefined;
  const input = { reason: 'Other', resolution: 'Refund' } as const;
  for (const o of readOrders().orders.slice().reverse()) {
    if (o.source !== 'Admin' || !o.shipping) continue;
    if (orderId ? o.id !== orderId : !has([o.id, o.customer, o.code].join(' '), search)) continue;
    for (const id of new Set(o.items.map((i) => i.groupId))) {
      const items = o.items.filter((i) => i.groupId === id);
      if (!items.some((i) => progress(o, i).delivered)) continue;
      const catalogue = (list ??= catalog());
      result.push({
        id: o.id,
        sellerOrderId: id,
        customer: o.customer,
        code: o.code,
        store: items[0].store,
        date: o.created,
        method: o.method,
        address: [o.shipping.line1, o.shipping.city, o.shipping.pin].filter(Boolean).join(', '),
        pin: o.shipping.pin,
        items: items.map((i) => ({
          ...eligibleItem(s, o, i, 0, input),
          image: i.image,
          index: i.index,
          variant: i.variant,
          productId: i.productId,
          price: i.price,
          exchanges: exchanges(i, catalogue)
            .filter((c) => c.skuId !== i.skuId)
            .map((c) => ({
              id: c.skuId,
              name: c.sku + (c.variant ? ' · ' + c.variant : ''),
              available: sum(c.sites, (t) => t.available),
            })),
        })),
      });
    }
    if (result.length >= 40) break;
  }
  return result;
}
/** SKUs that can replace the items of one return. */
export function replacementOptions(id: string) {
  const { request } = returnDetail(id);
  const list = catalog();
  return request.items.map((i) => ({
    itemId: i.itemId,
    options: exchanges(i, list).map((c) => ({
      id: c.skuId,
      name:
        c.sku +
        (c.variant ? ' · ' + c.variant : '') +
        ' · ' +
        sum(c.sites, (t) => t.available) +
        ' available',
    })),
  }));
}
function lookups() {
  return {
    categories: new Map(
      deriveCategories(readCategories()).map((c) => [c.id, c.path.map((x) => x.name).join(' / ')]),
    ),
    products: new Map(allProducts().map((p) => [p.id, p.name])),
    sellers: new Map(sellerOptions().map((x) => [x.id, x.name])),
  };
}
const choices = (map: Map<string, string>) =>
  [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
export function returnsConfig(): Config {
  const s = readReturns();
  const { categories: names, products: goods, sellers } = lookups();
  return {
    settings: s.settings,
    policies: s.policies,
    partners: readShipping()
      .partners.filter((p) => p.active)
      .map(({ id, name, reverse, services }) => ({ id, name, reverse, services })),
    warehouses: dispatchNetwork()
      .warehouses.filter((w) => {
        try {
          return w.active && !!returnSite(w.id);
        } catch {
          return false;
        }
      })
      .map(({ id, name }) => ({ id, name })),
    categories: choices(names),
    products: choices(goods),
    sellers: choices(sellers),
  };
}
export function policyDetail(id: string) {
  const s = readReturns();
  const policy = s.policies.find((p) => p.id === id);
  check(policy, 'Policy not found.');
  const goods = allProducts();
  const tree = new Map(deriveCategories(readCategories()).map((c) => [c.id, c]));
  const names = lookups();
  const covered = goods.filter((p) =>
    policy.scope === 'Product'
      ? p.id === policy.targetId
      : policy.scope === 'Seller'
        ? p.sellerId === policy.targetId
        : policy.scope === 'Default' ||
          p.categoryId === policy.targetId ||
          tree.get(p.categoryId)?.path.some((c) => c.id === policy.targetId),
  );
  return {
    policy,
    target:
      policy.scope === 'Default'
        ? 'All products'
        : ((policy.scope === 'Category'
            ? names.categories
            : policy.scope === 'Product'
              ? names.products
              : names.sellers
          ).get(policy.targetId) ?? policy.targetId),
    products: covered
      .slice(0, 50)
      .map((p) => ({ id: p.id, name: p.name, category: p.categoryName })),
    count: covered.length,
    categories: [...new Set(covered.map((p) => p.categoryName))].sort(),
    returns: s.returns.filter((r) => r.items.some((i) => i.policy.id === id)).length,
    isDefault: s.settings.defaultPolicyId === id,
    activity: s.activity.filter((a) => a.reference === policy.code).reverse(),
  };
}
export type PolicyDetail = ReturnType<typeof policyDetail>;

/** Figures for the main dashboard. Imported returns are already counted there. */
export function returnAlerts() {
  const v = view();
  const refunds = [...refundCases(v, {})];
  return {
    approvals: v.s.returns.filter((r) => ['Requested', 'Under Review'].includes(r.status)),
    open: v.s.returns.filter((r) => !closed.includes(r.status)).length,
    pending: refunds.filter(({ x }) => x.remaining > 0),
    completed: sum(refunds, ({ x }) => x.completed),
    failed: refunds.filter(({ x }) => x.status === 'Failed').length,
    disputes: v.s.disputes.filter((d) => !['Resolved', 'Closed'].includes(d.status)).length,
    activity: v.s.activity.slice(-5).reverse(),
  };
}
