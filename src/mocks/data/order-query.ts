import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import type { Row, Result, Filters } from '@/modules/admin/customers/shared/contracts';
import {
  aggregate,
  check,
  activeIssue,
  groups,
  progress,
  reviewing,
  money,
  portion,
  sum,
  type Order,
  type Item,
} from '@/modules/admin/orders/shared/domain';
import { customerData } from './customers';
import { historical, readOrders } from './order-store';
import { catalog } from './order-catalog';
export function orderDetail(id: string) {
  const s = readOrders();
  const live = s.orders.find(
    (o) =>
      o.id === id ||
      o.items.some((i) => i.groupId === id) ||
      [...o.shipments, ...o.exceptions, ...o.cancellations].some((x) => x.id === id),
  );
  if (live) return live;
  const row = customerData().orders.find(
    (o) => !o.managed && (o.id === id || [o.id + '-S1', o.id + '-F1', o.id + '-C1'].includes(id)),
  );
  check(row, 'Order reference not found.');
  return historical(row);
}
function* sharedOrders(from?: string, to?: string, source?: string) {
  const { orders } = customerData();
  for (const o of readOrders().orders.reverse()) {
    const date = todayKey(new Date(o.created));
    if ((!from || date >= from) && (!to || date <= to)) yield o;
  }
  if (source && source !== 'Dashboard') return;
  for (let i = orders.length - 1; i >= 0; i--) {
    const r = orders[i];
    if (!r.managed && (!from || r.date >= from) && (!to || r.date <= to)) yield historical(r);
  }
}
let last: ReturnType<typeof computeStats> | undefined,
  revision = '';
export function sellerStats() {
  const key = todayKey() + readOrders().revision;
  if (!last || revision !== key) {
    last = computeStats();
    revision = key;
  }
  return last;
}
function computeStats() {
  const stats = new Map<
    string,
    {
      totalOrders: number;
      deliveredOrders: number;
      cancelled: number;
      returned: number;
      salesMinor: number;
      commissionMinor: number;
    }
  >();
  for (const o of sharedOrders())
    for (const g of groups(o)) {
      const id = g.items[0].sellerId;
      if (!id) continue;
      const a = stats.get(id) ?? {
        totalOrders: 0,
        deliveredOrders: 0,
        cancelled: 0,
        returned: 0,
        salesMinor: 0,
        commissionMinor: 0,
      };
      a.totalOrders++;
      a.deliveredOrders += Number(g.status === 'Completed');
      a.cancelled += Number(!g.count);
      a.returned += Number(g.items.some((i) => i.returned));
      a.salesMinor += g.total - g.adjustment;
      a.commissionMinor += sum(g.items, (i) =>
        portion(i.commission, i.quantity - progress(o, i).cancelled, i.quantity),
      );
      stats.set(id, a);
    }
  return stats;
}
const has = (s: string, value: string) => !value || s.toLowerCase().includes(value.toLowerCase());
const states = (s: string) => s === 'Pending' || s === 'Confirmed' || s === 'Processing';
export function orderQuery(section: string, f: Filters = {}): Result {
  const report = f.report,
    overview = section === 'overview';
  const mode =
    report === 'Seller' || report === 'Commission estimate'
      ? 'seller-orders'
      : report === 'Cancellation'
        ? 'cancellations'
        : report === 'Order exceptions'
          ? 'exceptions'
          : report === 'Pending orders'
            ? 'pending'
            : report === 'Fulfillment performance'
              ? 'fulfillment'
              : section;
  const rows: Row[] = [],
    charts: Result['charts'] = {},
    panels: Result['panels'] = {},
    summary: Result['summary'] = {};
  const { settings } = readOrders(),
    now = Date.now();
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  const optionSets: Record<string, Set<string>> = {
    category: new Set(),
    seller: new Set(),
    warehouse: new Set(),
    product: new Set(),
  };
  function chart(k: string, v: string, n = 1) {
    const c = (charts[k] ??= Object.create(null));
    c[v] = (c[v] ?? 0) + n;
  }
  function inc(k: string, n = 1) {
    summary[k] = Number(summary[k] ?? 0) + n;
  }
  function panel(title: string, o: Order, detail: string, show: boolean, id = o.id) {
    const p = (panels[title] ??= []);
    if (show && p.length < 5) p.push({ id, values: { Order: o.id, Detail: detail } });
  }
  const buckets = new Map<string, Row>();
  function bucket(
    id: string,
    name: string,
    amount: number,
    units: number,
    commission: number,
    orderId: string,
  ) {
    const row = buckets.get(id) ?? {
      id,
      values: { [report]: name, Units: 0, 'Value (INR)': 0, 'Commission (INR)': 0 },
      context: { parent: orderId },
    };
    row.values.Units = Number(row.values.Units) + units;
    row.values['Value (INR)'] = Math.round(Number(row.values['Value (INR)']) * 100 + amount) / 100;
    row.values['Commission (INR)'] =
      Math.round(Number(row.values['Commission (INR)']) * 100 + commission) / 100;
    buckets.set(id, row);
  }
  let gmv = 0,
    orders = 0,
    active = 0,
    sellerValue = 0,
    commission = 0,
    refund = 0;
  const choice = mode === 'pending' ? catalog() : [];
  if (f.from && f.to) check(f.from <= f.to, 'Check date range.');
  if (f.min && f.max) check(+f.min <= +f.max, 'Minimum exceeds maximum.');
  for (const o of sharedOrders(f.from, f.to, f.source)) {
    if (f.parent && f.parent !== o.id) continue;
    if (selected && !selected.has(o.id)) continue;
    if (o.source === 'Dashboard' && (mode === 'exceptions' || f.severity)) continue;
    const date = o.created.length === 10 ? o.created : todayKey(new Date(o.created));
    const a = aggregate(o),
      amount = a.total - a.adjustment,
      editable = o.source === 'Admin',
      open = a.status !== 'Completed' && a.count > 0;
    const due =
      o.method !== 'Cash on Delivery' &&
      !['Paid', 'Partially Refunded'].includes(o.payment) &&
      open;
    const delayed = open && now - Date.parse(o.created) > settings.delayHours * 3600000;
    const exceptions = o.exceptions.filter(activeIssue);
    const stockIssue =
      editable &&
      a.unallocated &&
      mode === 'pending' &&
      o.items.some((i) => {
        const x = choice.find((c) => c.skuId === i.skuId);
        return !x || sum(x.sites, (t) => t.available) < progress(o, i).unallocated;
      });
    const queue = [
      !o.confirmed && open ? 'Confirmation' : '',
      due ? 'Payment' : '',
      open && o.confirmed && a.unallocated ? 'Allocation' : '',
      stockIssue ? 'Insufficient stock' : '',
      o.hold ? 'Hold' : '',
      exceptions.length ? 'Validation' : '',
      delayed ? 'Delayed' : '',
    ].filter(Boolean);
    if (mode === 'pending' && (!queue.length || (f.queue && !queue.includes(f.queue)))) continue;
    for (const i of o.items) {
      optionSets.category.add(i.category);
      optionSets.seller.add(i.store);
      optionSets.product.add(i.name);
    }
    for (const t of o.shipments) optionSets.warehouse.add(t.warehouse);
    const match = (i: Item) =>
      (!f.seller || i.store === f.seller) &&
      (!f.sellerId || i.sellerId === f.sellerId) &&
      (!f.category || i.category === f.category) &&
      (!f.product || i.name === f.product) &&
      has(i.sku, f.sku) &&
      (!f.warehouse || o.shipments.some((t) => t.itemId === i.id && t.warehouse === f.warehouse));
    if (
      !o.items.some(match) ||
      (f.search &&
        !has(
          [
            o.id,
            o.customer,
            o.code,
            o.email,
            o.phone,
            ...o.items.flatMap((i) => [i.name, i.sku, i.groupId, i.store]),
            ...o.shipments.map((x) => x.id),
            ...o.cancellations.map((c) => c.id),
            ...o.exceptions.map((x) => x.id + ' ' + x.description),
          ].join(' '),
          f.search,
        )) ||
      !has(o.customer + ' ' + o.code, f.customer) ||
      (f.customerId && f.customerId !== o.customerId) ||
      (f.status && a.status !== f.status) ||
      (f.payment && o.payment !== f.payment) ||
      (f.fulfillment &&
        mode !== 'fulfillment' &&
        mode !== 'seller-orders' &&
        a.stage !== f.fulfillment) ||
      (f.method && o.method !== f.method) ||
      (f.source && o.source !== f.source) ||
      (f.min && amount < +f.min * 100) ||
      (f.max && amount > +f.max * 100)
    )
      continue;
    orders++;
    gmv += amount;
    if (a.count) active++;
    const context = {
      parent: o.id,
      source: o.source,
      status: a.status,
      customerId: o.customerId,
      canConfirm: String(
        open &&
          !o.confirmed &&
          !o.hold &&
          !reviewing(o) &&
          (!due || !settings.requirePrepaidSuccess) &&
          o.payment !== 'Failed' &&
          (o.method !== 'Cash on Delivery' || settings.allowCOD),
      ),
      canAllocate: String(open && o.confirmed && a.unallocated > 0 && !o.hold && !reviewing(o)),
      canCancel: String(settings.cancellation && a.eligible > 0 && !reviewing(o)),
      open: String(open),
      hold: o.hold,
      payment: String(due),
    };
    const customer = report ? o.code : o.customer;
    if (overview) {
      inc('Total orders');
      inc('Active exceptions', exceptions.length);
      if (['Pending', 'Confirmed', 'Processing', 'Cancelled', 'On Hold'].includes(a.status))
        inc(a.status);
      if (a.stage === 'Ready for Dispatch') inc('Ready for dispatch');
      if (a.dispatched) inc('Shipped');
      if (a.status === 'Completed') inc('Delivered');
      chart('Order volume', date);
      chart('Order value (INR)', date, amount / 100);
      chart('Order status', a.status);
      chart('Payment methods', o.method);
      chart('Fulfillment', a.stage);
      chart('Cancellations', date, Number(!!a.cancelled));
      for (const c of new Set(o.items.map((i) => i.category))) chart('Categories', c);
      for (const store of new Set(o.items.map((i) => i.store))) chart('Sellers', store);
      panel('Recent orders', o, money(amount), true);
      panel('Awaiting confirmation', o, customer, queue.includes('Confirmation'));
      panel('Awaiting payment', o, o.method, !!due);
      panel('Awaiting allocation', o, String(a.unallocated), queue.includes('Allocation'));
      panel('Ready for dispatch', o, customer, a.stage === 'Ready for Dispatch');
      panel('Delayed orders', o, date, !!delayed);
      panel('Pending cancellations', o, customer, reviewing(o), o.cancellations[0]?.id);
      const critical = exceptions.find((x) => x.severity === 'Critical');
      panel('Critical exceptions', o, critical?.type ?? '', !!critical, critical?.id);
      continue;
    }
    if (mode === 'seller-orders') {
      for (const g of groups(o)) {
        const i = g.items[0];
        if (!g.items.some(match) || (f.fulfillment && g.stage !== f.fulfillment)) continue;
        const warehouses = [
          ...new Set(
            o.shipments
              .filter((t) => g.items.some((x) => x.id === t.itemId))
              .map((t) => t.warehouse),
          ),
        ];
        const fee = sum(g.items, (x) =>
          portion(x.commission, x.quantity - progress(o, x).cancelled, x.quantity),
        );
        sellerValue += g.total - g.adjustment;
        commission += fee;
        if (states(g.status) || g.status === 'Completed')
          inc(g.status === 'Completed' ? 'Delivered' : g.status);
        if (g.stage === 'Ready for Dispatch') inc('Ready for dispatch');
        if (!g.count) inc('Cancelled');
        rows.push({
          id: g.id,
          context: { ...context, sellerId: i.sellerId },
          values: {
            'Seller order': g.id,
            Order: o.id,
            Seller: i.seller,
            Store: i.store,
            Customer: customer,
            Items: sum(g.items, (x) => x.quantity),
            'Amount (INR)': (g.total - g.adjustment) / 100,
            'Commission (INR)': fee / 100,
            Warehouse: warehouses.join(', '),
            Status: g.status,
            Fulfillment: g.stage,
            Date: date,
          },
        });
      }
    } else if (mode === 'fulfillment' || report === 'Warehouse') {
      for (const t of o.shipments) {
        const item = o.items.find((i) => i.id === t.itemId)!;
        if (
          !match(item) ||
          (f.warehouse && f.warehouse !== t.warehouse) ||
          (f.fulfillment && f.fulfillment !== t.stage)
        )
          continue;
        if (report === 'Warehouse') {
          bucket(
            t.warehouse,
            t.warehouse,
            portion(item.total, t.quantity, item.quantity),
            t.quantity,
            portion(item.commission, t.quantity, item.quantity),
            o.id,
          );
          continue;
        }
        rows.push({
          id: t.id,
          context: { ...context, outbound: t.outboundId },
          values: {
            Reference: t.id,
            Order: o.id,
            'Seller order': item.groupId,
            Store: item.store,
            Warehouse: t.warehouse,
            SKU: item.sku,
            Required: t.quantity,
            Allocated: t.quantity,
            Picked: t.picked,
            Packed: t.packed,
            Dispatched:
              t.tracking || ['Dispatched', 'Delivered', 'Out for Delivery'].includes(t.stage)
                ? t.quantity
                : 0,
            Fulfillment: t.stage,
            Date: date,
          },
        });
      }
    } else if (mode === 'cancellations') {
      for (const c of o.cancellations) {
        if (f.review && f.review !== c.status) continue;
        refund += c.refund?.amount ?? 0;
        rows.push({
          id: c.id,
          context,
          values: {
            Reference: c.id,
            Order: o.id,
            Customer: customer,
            Reason: c.reason,
            Quantity: sum(c.lines, (l) => l.quantity),
            Status: c.status,
            'Adjustment (INR)': c.adjustment / 100,
            Refund: c.refund?.status ?? '—',
            Date: c.date,
          },
        });
      }
    } else if (mode === 'exceptions') {
      for (const x of o.exceptions) {
        if (
          (f.severity && x.severity !== f.severity) ||
          (f.issue && x.type !== f.issue) ||
          (f.review && x.status !== f.review)
        )
          continue;
        rows.push({
          id: x.id,
          context,
          values: {
            Reference: x.id,
            Order: o.id,
            Type: x.type,
            Severity: x.severity,
            Reviewer: x.assignee || 'Unassigned',
            Status: x.status,
            Date: x.date,
          },
        });
      }
    } else if (['Category', 'Product', 'Customer'].includes(report)) {
      for (const i of o.items.filter(match)) {
        const n = i.quantity - progress(o, i).cancelled,
          key = report === 'Customer' ? o.code : report === 'Product' ? i.sku : i.category;
        bucket(
          key,
          report === 'Product' ? i.name + ' · ' + i.sku : key,
          i.total - portion(i.total, i.quantity - n, i.quantity),
          n,
          portion(i.commission, n, i.quantity),
          o.id,
        );
      }
    } else {
      if (mode === 'pending') for (const q of queue) inc(q);
      rows.push({
        id: o.id,
        customerId: o.customerId,
        context,
        values: {
          Order: o.id,
          Customer: customer,
          Date: o.created,
          Sellers: new Set(o.items.map((i) => i.groupId)).size,
          Items: sum(o.items, (i) => i.quantity),
          'Amount (INR)': amount / 100,
          Method: o.method,
          Payment: o.payment,
          Status: a.status,
          Fulfillment: a.stage,
          Updated: o.updated,
        },
      });
      if (mode === 'pending') rows.at(-1)!.values.Queue = queue.join(', ');
    }
  }

  for (const b of buckets.values()) rows.push(b);
  if (overview) {
    for (const k of [
      'Total orders',
      'Pending',
      'Confirmed',
      'Processing',
      'Ready for dispatch',
      'Shipped',
      'Delivered',
      'Cancelled',
      'On Hold',
      'Active exceptions',
    ])
      inc(k, 0);
    summary.GMV = money(gmv);
    summary['Average order'] = money(active ? Math.round(gmv / active) : 0);
  } else {
    summary.Records = rows.length;
    if (mode === 'pending')
      for (const k of [
        'Confirmation',
        'Payment',
        'Allocation',
        'Insufficient stock',
        'Hold',
        'Validation',
      ])
        inc(k, 0);
    if (mode === 'seller-orders') {
      for (const k of ['Pending', 'Processing', 'Ready for dispatch', 'Delivered', 'Cancelled'])
        inc(k, 0);
      summary.Sales = money(sellerValue);
      summary['Estimated commission'] = money(commission);
    } else if (mode === 'cancellations') summary['Pending refund'] = money(refund);
    else if (buckets.size)
      summary.Value = money(Math.round(sum(rows, (r) => Number(r.values['Value (INR)'])) * 100));
    else if (mode === 'list' || mode === 'pending' || mode === 'reports') {
      summary.Orders = orders;
      summary.GMV = money(gmv);
    }
  }
  const key = f.sort || 'Date',
    dir = f.dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const x = a.values[key] ?? '',
      y = b.values[key] ?? '';
    return dir * (x < y ? -1 : x > y ? 1 : 0);
  });
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * 15;
  const result = f.export ? rows : rows.slice(offset, offset + 15);
  const people = customerData().people;
  if (!f.export && !report)
    for (const r of result) r.image = people.get(r.context?.customerId ?? '')?.image;
  return {
    rows: result,
    total: rows.length,
    summary,
    charts,
    panels,
    options: Object.fromEntries(Object.entries(optionSets).map(([k, v]) => [k, [...v].sort()])),
  };
}
