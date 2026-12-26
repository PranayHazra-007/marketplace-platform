import type { Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  activeIssue,
  check,
  money,
  portion,
  reviewing,
  sum,
  unsent,
} from '@/modules/admin/orders/shared/domain';
import {
  activeAssignment,
  activePickup,
  checkSchema,
  inRto,
  isDelayed,
  isOpen,
  nextEvents,
  type Assignment,
  type Availability,
  type CashShare,
  type Config,
  type Fulfillment,
  type Performance,
  type Pickup,
  type Shipment,
  type ShipmentDetail,
  type ShipmentStatus,
  type Store,
} from '@/modules/admin/shipping/shared/domain';
import { mockProvider } from '@/modules/admin/shipping/shared/provider';
import { dispatchNetwork } from '@/modules/admin/warehouses/shared/services/repository';
import { readOrders } from './order-store';
import { readPayments } from './payment-store';
import { allProducts } from './products';
import { activeCount } from './shipping-actions';
import {
  allShipments,
  cashShare,
  daysBetween,
  findShipment,
  localDay,
  readShipping,
  warehouseAddress,
} from './shipping-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const cod = (t: Shipment) => t.method === 'Cash on Delivery';
const costOf = (t: Shipment) =>
  t.status === 'Draft' || t.status === 'Cancelled' ? 0 : (t.actualCost ?? t.quote?.carrier ?? 0);
const awaiting: ShipmentStatus[] = ['Created', 'Awaiting Pickup', 'Pickup Scheduled'];
const travelling: ShipmentStatus[] = [
  'Dispatched',
  'In Transit',
  'At Destination Hub',
  'Delivery Rescheduled',
];
const rate = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null);
const percent = (n: number | null) => (n === null ? 'No data' : n + '%');

type View = {
  s: Store;
  today: string;
  pickups: Map<string, Pickup>;
  assignments: Map<string, Assignment>;
};
/** The newest pickup and assignment of each shipment. Both lists are stored newest first. */
function view(): View {
  const s = readShipping();
  const pickups = new Map<string, Pickup>();
  const assignments = new Map<string, Assignment>();
  for (const p of s.pickups)
    for (const id of p.shipmentIds)
      if (!pickups.has(id) && p.status !== 'Cancelled') pickups.set(id, p);
  for (const a of s.assignments)
    if (!assignments.has(a.shipmentId) && a.status !== 'Cancelled')
      assignments.set(a.shipmentId, a);
  return { s, today: todayKey(), pickups, assignments };
}
const pickupStatus = (v: View, t: Shipment) =>
  v.pickups.get(t.id)?.status ??
  (awaiting.includes(t.status) || t.status === 'Draft' || t.status === 'Cancelled'
    ? 'Not Scheduled'
    : 'Picked Up');
const assignmentStatus = (v: View, t: Shipment) => v.assignments.get(t.id)?.status ?? 'Unassigned';
const delayed = (v: View, t: Shipment) => isDelayed(t, v.today, v.s.settings.delayDays);

/** Every shipment list, chart and report reads through this one filter. */
function* matching(v: View, f: Filters, managed = false): Generator<Shipment> {
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  for (const t of allShipments(v.s, f.from, f.to, managed)) {
    if (
      (selected && !selected.has(t.id)) ||
      (f.order && t.orderId !== f.order) ||
      (f.customerId && t.customerId !== f.customerId) ||
      (f.sellerId && t.sellerId !== f.sellerId) ||
      (f.partnerId && t.partnerId !== f.partnerId) ||
      (f.warehouseId && t.warehouseId !== f.warehouseId) ||
      (f.partner && t.partner !== f.partner) ||
      (f.seller && t.store !== f.seller) ||
      (f.warehouse && t.warehouse !== f.warehouse) ||
      (f.zone && t.zone !== f.zone) ||
      (f.service && t.service !== f.service) ||
      (f.status && t.status !== f.status) ||
      (f.method && t.method !== f.method) ||
      (f.cod && cod(t) !== (f.cod === 'Yes')) ||
      (f.source && t.origin !== f.source) ||
      (f.delayed && delayed(v, t) !== (f.delayed === 'Yes')) ||
      (f.pickup && pickupStatus(v, t) !== f.pickup) ||
      (f.assignment && assignmentStatus(v, t) !== f.assignment) ||
      (f.agent && v.assignments.get(t.id)?.assignee !== f.agent) ||
      !has(t.customer + ' ' + t.code, f.customer) ||
      (f.search &&
        !has(
          [
            t.id,
            t.awb,
            t.tracking,
            t.orderId,
            t.sellerOrderId,
            ...t.outbounds,
            t.customer,
            t.code,
            ...t.items.map((i) => i.sku + ' ' + i.name),
          ].join(' '),
          f.search,
        ))
    )
      continue;
    yield t;
  }
}
/** Tells the row menus which commands the engine will accept. */
function context(v: View, t: Shipment): Record<string, string> {
  const a = v.assignments.get(t.id);
  const p = v.pickups.get(t.id);
  const managed = t.origin !== 'Imported';
  const yes = (value: unknown) => (managed && value ? '1' : '');
  const assigned = !!a && activeAssignment(a);
  return {
    shipment: t.id,
    order: t.orderId,
    status: t.status,
    outbound: t.outbounds[0] ?? '',
    warehouse: t.warehouseId,
    partner: t.partnerId,
    pickup: p && activePickup(p) ? p.id : '',
    assignment: assigned ? a.id : '',
    canPickup: yes(t.status === 'Awaiting Pickup'),
    canAssign: yes(
      !assigned && t.status !== 'Draft' && t.status !== 'Delivery Failed' && isOpen(t.status),
    ),
    canTrack: yes(nextEvents(t).length),
    canDeliver: yes(t.status === 'Out for Delivery'),
    canReschedule: yes(
      t.status === 'Delivery Failed' && t.attempts.length < v.s.settings.maximumAttempts,
    ),
    canReturn: yes(['Delivery Failed', 'Lost', 'Damaged'].includes(t.status) && t.outbounds.length),
    canCancel: yes(['Draft', 'Created', 'Awaiting Pickup'].includes(t.status)),
    canSubmit: yes(t.status === 'Draft'),
    managed: yes(true),
  };
}
const product = (t: Shipment) => ({
  Product: t.items[0].name + (t.items.length > 1 ? ' +' + (t.items.length - 1) : ''),
});
const picture = (t: Shipment) => ({ image: t.items[0].image, index: t.items[0].index });

type Totals = Performance & { timed: number; dated: number; days: number; early: number };
const totals = (): Totals => ({
  shipments: 0,
  delivered: 0,
  failedAttempts: 0,
  attempts: 0,
  returned: 0,
  delayed: 0,
  onTime: null,
  averageDays: null,
  cost: 0,
  timed: 0,
  dated: 0,
  days: 0,
  early: 0,
});
function count(x: Totals, v: View, t: Shipment) {
  x.shipments++;
  x.cost += costOf(t);
  x.delivered += Number(t.status === 'Delivered');
  x.returned += Number(inRto.includes(t.status));
  x.delayed += Number(delayed(v, t));
  // Imported deliveries have no attempt records. They count as one successful attempt.
  x.attempts += t.attempts.length || Number(t.status === 'Delivered');
  x.failedAttempts += t.attempts.filter((a) => a.status === 'Failed').length;
  if (!t.deliveredAt) return;
  x.dated++;
  x.days += Math.max(0, daysBetween(t.createdAt, t.deliveredAt));
  if (t.promised) {
    x.timed++;
    x.early += Number(localDay(t.deliveredAt) <= t.promised);
  }
}
function finished(x: Totals): Performance {
  const { timed, dated, days, early, ...rest } = x;
  return {
    ...rest,
    onTime: rate(early, timed),
    averageDays: dated ? Math.round((10 * days) / dated) / 10 : null,
  };
}

export function shippingQuery(section: string, f: Filters = {}): Result {
  if (f.from && f.to) check(f.from <= f.to, 'Start date must be before the end date.');
  const v = view();
  if (section === 'overview') return overview(v, f);
  const report = f.report ?? '';
  const mode = report ? 'report' : section;
  const { s } = v;
  const rows: Row[] = [];
  const summary: Result['summary'] = {};
  const options: Record<string, Set<string>> = {
    partner: new Set(s.partners.map((p) => p.name)),
    zone: new Set(s.zones.map((z) => z.name)),
    warehouse: new Set(dispatchNetwork().warehouses.map((w) => w.name)),
    agent: new Set(s.agents.map((a) => a.name)),
    seller: new Set(),
  };
  const tally = (key: string, n = 1) => (summary[key] = Number(summary[key] ?? 0) + n);
  const push = (
    t: Shipment,
    id: string,
    values: Row['values'],
    more: Record<string, string> = {},
  ) =>
    rows.push({
      id,
      customerId: t.customerId,
      context: { ...context(v, t), ...more },
      ...(report ? {} : picture(t)),
      values,
    });
  const person = (t: Shipment) => (report ? t.code : t.customer);
  let cost = 0;

  if (mode === 'partners') {
    const stats = performance(v, f);
    for (const p of s.partners) {
      if (
        !has(p.name + ' ' + p.code, f.search) ||
        (f.type && p.type !== f.type) ||
        (f.service && !p.services.some((x) => x === f.service)) ||
        (f.state && p.active !== (f.state === 'Active')) ||
        (f.cod && p.cod !== (f.cod === 'Yes'))
      )
        continue;
      const x = stats.get(p.id);
      rows.push({
        id: p.id,
        context: { active: p.active ? '1' : '' },
        values: {
          Partner: p.name,
          Code: p.code,
          Type: p.type + (p.hybrid ? ' (hybrid)' : ''),
          Services: p.services.map((x) => x.replace(' Delivery', '')).join(', '),
          COD: p.cod ? 'Yes' : 'No',
          Reverse: p.reverse ? 'Yes' : 'No',
          Shipments: x?.shipments ?? 0,
          'On time': percent(x?.onTime ?? null),
          'Average days': x?.averageDays ?? 'No data',
          Status: p.active ? 'Active' : 'Inactive',
        },
      });
      tally(p.active ? 'Active' : 'Inactive');
    }
    return finish(rows, { Partners: rows.length, ...summary }, f, options, 'Partner');
  }
  if (mode === 'zones') {
    const names = new Map(dispatchNetwork().warehouses.map((w) => [w.id, w.city]));
    for (const z of s.zones) {
      if (
        !has([z.name, z.code, ...z.states, ...z.cities, ...z.pins].join(' '), f.search) ||
        (f.state && z.active !== (f.state === 'Active')) ||
        (f.cod && z.cod !== (f.cod === 'Yes')) ||
        (f.warehouseId && z.origins.length && !z.origins.includes(f.warehouseId))
      )
        continue;
      rows.push({
        id: z.id,
        values: {
          Zone: z.name,
          Code: z.code,
          Origins: z.origins.map((id) => names.get(id) ?? id).join(', ') || 'All warehouses',
          Matches: [...z.pins, ...z.cities, ...z.states].join(', ') || 'All of ' + z.country,
          Days: z.days,
          COD: z.cod ? 'Yes' : 'No',
          Kind: z.restricted ? 'Restricted' : z.remote ? 'Remote' : 'Standard',
          Priority: z.priority,
          Status: z.active ? 'Active' : 'Inactive',
        },
      });
      tally(z.active ? 'Active' : 'Inactive');
      if (z.restricted) tally('Restricted');
    }
    return finish(rows, { Zones: rows.length, ...summary }, f, options, 'Priority');
  }
  if (mode === 'serviceability' || report === 'PIN code serviceability') {
    const zones = new Map(s.zones.map((z) => [z.id, z.name]));
    const partners = new Map(s.partners.map((p) => [p.id, p.name]));
    const sites = new Map(dispatchNetwork().warehouses.map((w) => [w.id, w.name]));
    const flag = (key: string, value: boolean) => !f[key] || value === (f[key] === 'Yes');
    options.region = new Set(s.rules.map((r) => r.state));
    options.city = new Set(s.rules.map((r) => r.city));
    for (const r of s.rules) {
      const zone = zones.get(r.zoneId) ?? 'Matched automatically';
      const partner = partners.get(r.partnerId) ?? 'All partners';
      if (
        !has([r.pin, r.city, r.district, r.state].join(' '), f.search) ||
        (f.city && r.city !== f.city) ||
        (f.region && r.state !== f.region) ||
        (f.zone && zone !== f.zone) ||
        (f.partner && r.partnerId && partner !== f.partner) ||
        !flag('cod', r.cod) ||
        !flag('reverse', r.reverse) ||
        !flag('express', r.express) ||
        (f.state && r.active !== (f.state === 'Active')) ||
        (f.selected && !f.selected.split(',').includes(r.id))
      )
        continue;
      const yes = (value: boolean) => (value ? 'Yes' : 'No');
      rows.push({
        id: r.id,
        context: { active: r.active ? '1' : '' },
        values: {
          PIN: r.pin,
          City: r.city,
          State: r.state,
          Zone: zone,
          Warehouse: sites.get(r.warehouseId) ?? 'All warehouses',
          Partner: partner,
          Standard: yes(r.standard),
          Express: yes(r.express),
          COD: yes(r.cod),
          Reverse: yes(r.reverse),
          Days: r.days || 'Zone default',
          'Maximum (kg)': r.maximumGrams / 1000,
          Status: r.active ? 'Active' : 'Disabled',
          Reason: r.reason,
        },
      });
      tally(r.active ? 'Active' : 'Disabled');
      if (r.active && r.cod) tally('COD allowed');
    }
    return finish(rows, { 'PIN rules': rows.length, ...summary }, f, options, 'PIN');
  }
  if (mode === 'rates') {
    const name = (list: { id: string; name: string }[], id: string) =>
      list.find((x) => x.id === id)?.name ?? 'Any';
    const sites = dispatchNetwork().warehouses;
    for (const r of s.rates) {
      const state = !r.active
        ? 'Inactive'
        : r.from > v.today
          ? 'Scheduled'
          : r.to && r.to < v.today
            ? 'Expired'
            : 'Active';
      if (
        !has(r.name, f.search) ||
        (f.type && r.type !== f.type) ||
        (f.partner && name(s.partners, r.partnerId) !== f.partner) ||
        (f.zone && name(s.zones, r.zoneId) !== f.zone) ||
        (f.state && state !== f.state)
      )
        continue;
      rows.push({
        id: r.id,
        values: {
          Rate: r.name,
          Type: r.type,
          Partner: name(s.partners, r.partnerId),
          Zone: name(s.zones, r.zoneId),
          Service: r.service || 'Any',
          Warehouse: name(sites, r.warehouseId),
          'Base (INR)': r.base / 100,
          'Additional slab (INR)': r.additional / 100,
          'Included (g)': r.includedGrams,
          Priority: r.priority,
          Effective: r.from + (r.to ? ' to ' + r.to : ' onwards'),
          Status: state,
        },
      });
      tally(state);
    }
    return finish(rows, { Rates: rows.length, ...summary }, f, options, 'Priority');
  }
  if (mode === 'pickups') {
    for (const p of s.pickups) {
      if (
        !has([p.id, p.warehouse, p.partner, p.collector, ...p.shipmentIds].join(' '), f.search) ||
        (f.status && p.status !== f.status) ||
        (f.warehouse && p.warehouse !== f.warehouse) ||
        (f.partner && p.partner !== f.partner) ||
        (f.from && p.date < f.from) ||
        (f.to && p.date > f.to)
      )
        continue;
      rows.push({
        id: p.id,
        context: {
          open: activePickup(p) ? '1' : '',
          ready: activePickup(p) && p.status !== 'Failed' ? '1' : '',
          collector: p.collector,
          packages: String(p.packages),
        },
        values: {
          Pickup: p.id,
          Warehouse: p.warehouse,
          Partner: p.partner,
          Shipments: p.shipmentIds.length,
          Packages: p.packages,
          Date: p.date,
          Window: p.window,
          Collector: p.collector || 'Not assigned',
          Status: p.status,
        },
      });
      tally(p.status);
    }
    return finish(rows, { Pickups: rows.length, ...summary }, f, options);
  }

  const p = readPayments();
  const orders = new Map(readOrders().orders.map((o) => [o.id, o]));
  const cashOf = (t: Shipment): CashShare | null => {
    if (!cod(t)) return null;
    const order = orders.get(t.orderId);
    return order ? cashShare(p, s, order, t.id) : null;
  };
  const groups = new Map<string, Totals>();
  let expected = 0;
  let collected = 0;
  const listed: Partial<Record<string, (t: Shipment) => boolean>> = {
    'Delivered shipments': (t) => t.status === 'Delivered',
    'Pending pickup': (t) => awaiting.includes(t.status),
    'In transit': (t) => travelling.includes(t.status) || t.status === 'Picked Up',
    'Delayed shipments': (t) => delayed(v, t),
  };
  // Imported history has no attempt, assignment or RTO records.
  const managed =
    ['failed', 'rto', 'assignments'].includes(mode) ||
    ['Delivery assignments', 'Delivery attempts', 'Failed deliveries', 'RTO'].includes(report);
  for (const t of matching(
    v,
    mode === 'failed' || mode === 'rto' ? { ...f, status: '' } : f,
    managed,
  )) {
    options.seller.add(t.store);
    const a = v.assignments.get(t.id);
    if (mode === 'assignments' || report === 'Delivery assignments') {
      const list = s.assignments.filter((x) => x.shipmentId === t.id);
      if (mode === 'assignments' && !list.length && awaitingAgent(t)) {
        if (f.state && f.state !== 'Unassigned') continue;
        push(t, 'new-' + t.id, {
          Assignment: 'Not assigned',
          Shipment: t.id,
          Customer: t.customer,
          City: t.city,
          Partner: t.partner,
          Type: '—',
          Assignee: '—',
          Expected: t.promised,
          'Assignment status': 'Unassigned',
          Shipping: t.status,
          Date: t.createdAt,
        });
        tally('Unassigned');
      }
      for (const x of list) {
        if ((f.state && x.status !== f.state) || (f.agent && x.assignee !== f.agent)) continue;
        push(
          t,
          x.id,
          {
            Assignment: x.id,
            Shipment: t.id,
            Customer: person(t),
            City: t.city,
            Partner: t.partner,
            Type: x.type,
            Assignee: x.assignee,
            Expected: x.expected,
            'Assignment status': x.status,
            Shipping: t.status,
            Date: x.createdAt,
          },
          { assignmentStatus: x.status },
        );
        tally(x.status);
      }
    } else if (
      mode === 'failed' ||
      report === 'Delivery attempts' ||
      report === 'Failed deliveries'
    ) {
      for (const x of t.attempts) {
        const last = x === t.attempts.at(-1);
        const state = !last || t.status === 'Delivered' ? 'Superseded' : t.status;
        if (
          (report !== 'Delivery attempts' && x.status !== 'Failed') ||
          (f.reason && x.reason !== f.reason) ||
          (f.status && state !== f.status)
        )
          continue;
        push(
          t,
          x.id,
          {
            Attempt: x.id,
            Shipment: t.id,
            Order: t.orderId,
            Customer: person(t),
            Partner: t.partner,
            Agent: x.by,
            Number: x.number + ' of ' + s.settings.maximumAttempts,
            Reason: x.reason || '—',
            'Next step': (last && x.next) || '—',
            'Attempt status': x.status,
            Status: state,
            Date: x.date,
          },
          { latest: last ? '1' : '', assignment: a && activeAssignment(a) ? a.id : '' },
        );
        tally(x.status === 'Failed' ? 'Failed attempts' : 'Successful attempts');
        if (last && t.status === 'Delivery Failed') tally('Needs a decision');
      }
    } else if (mode === 'rto' || report === 'RTO') {
      for (const r of s.rtos.filter((x) => x.shipmentId === t.id)) {
        if ((f.status && r.status !== f.status) || (f.reason && r.reason !== f.reason)) continue;
        push(
          t,
          r.id,
          {
            RTO: r.id,
            Shipment: t.id,
            Order: t.orderId,
            Seller: t.store,
            Reason: r.reason,
            'Return warehouse': r.warehouse,
            Expected: sum(r.items, (i) => i.expected),
            Received: sum(r.items, (i) => i.received),
            Accepted: sum(r.items, (i) => i.accepted),
            Damaged: sum(r.items, (i) => i.damaged),
            Missing: sum(r.items, (i) => i.missing),
            Inspection: r.inspection,
            'Cost (INR)': r.cost / 100,
            Status: r.status,
            Date: r.createdAt,
          },
          { rto: r.status },
        );
        cost += r.cost;
        tally(r.status);
      }
    } else if (report === 'Partner performance' || report === 'Zone-wise shipments') {
      const key = report === 'Partner performance' ? t.partner : t.zone;
      const x = groups.get(key) ?? totals();
      groups.set(key, x);
      count(x, v, t);
    } else if (report === 'COD shipments') {
      if (!cod(t)) continue;
      const c = cashOf(t);
      expected += c?.expected ?? 0;
      collected += c?.collected ?? 0;
      push(t, t.id, {
        Shipment: t.id,
        Order: t.orderId,
        Customer: t.code,
        Partner: t.partner,
        'Expected (INR)': c ? c.expected / 100 : 'See COD Payments',
        'Collected (INR)': c ? c.collected / 100 : 'See COD Payments',
        Collection: c?.status ?? 'Imported',
        'Order remittance': c?.remittance ?? 'Imported',
        Status: t.status,
        Date: t.createdAt,
      });
    } else if (report === 'Shipping cost') {
      cost += costOf(t);
      push(t, t.id, {
        Shipment: t.id,
        Order: t.orderId,
        Partner: t.partner,
        Zone: t.zone,
        Service: t.service,
        'Chargeable (kg)': t.quote ? t.quote.chargeable / 1000 : 'Not recorded',
        'Customer charge (INR)': t.charge / 100,
        'Estimated cost (INR)': t.quote ? t.quote.carrier / 100 : 'Not recorded',
        'Actual cost (INR)': t.actualCost === null ? 'Not recorded' : t.actualCost / 100,
        Rate: t.quote?.rate ?? (t.origin === 'Imported' ? 'Simulated' : 'Not recorded'),
        Status: t.status,
        Date: t.createdAt,
      });
    } else if (report === 'Delivery timeline') {
      const at = (status: ShipmentStatus) =>
        t.events.find((e) => e.next === status)?.date ?? 'Not recorded';
      push(t, t.id, {
        Shipment: t.id,
        Order: t.orderId,
        Partner: t.partner,
        'Picked up': at('Picked Up'),
        'First out for delivery': at('Out for Delivery'),
        Promised: t.promised || 'Not recorded',
        Delivered: t.deliveredAt || 'Not recorded',
        'Days to deliver': t.deliveredAt ? daysBetween(t.createdAt, t.deliveredAt) : 'Not recorded',
        Status: t.status,
        Date: t.createdAt,
      });
    } else if (mode === 'tracking') {
      const e = t.events.at(-1);
      push(t, t.id, {
        Shipment: t.id,
        AWB: t.awb || 'Not generated',
        Tracking: t.tracking || 'Not generated',
        Order: t.orderId,
        Partner: t.partner,
        Location: e?.location ?? 'No event',
        Events: t.events.length,
        'Expected by': t.promised || 'Not recorded',
        Delayed: delayed(v, t) ? 'Yes' : 'No',
        Status: t.status,
        Updated: t.updatedAt,
        Date: t.createdAt,
      });
      tally(t.status);
    } else {
      if (report && listed[report] && !listed[report]!(t)) continue;
      push(t, t.id, {
        Shipment: t.id,
        ...(report ? {} : product(t)),
        AWB: t.awb || 'Not generated',
        Tracking: t.tracking || 'Not generated',
        Order: t.orderId,
        'Seller order': t.sellerOrderId,
        Customer: person(t),
        Seller: t.store,
        Warehouse: t.warehouse,
        Partner: t.partner,
        Service: t.service,
        Packages: t.packages.length || 'Not recorded',
        Payment: cod(t) ? 'COD' : 'Prepaid',
        'Pickup status': pickupStatus(v, t),
        'Assignment status': assignmentStatus(v, t),
        Status: t.status,
        'Expected by': t.promised || 'Not recorded',
        Updated: t.updatedAt,
        Date: t.createdAt,
      });
      cost += costOf(t);
      if (awaiting.includes(t.status)) tally('Awaiting pickup');
      else if (travelling.includes(t.status)) tally('In transit');
      else if (['Out for Delivery', 'Delivered', 'Delivery Failed'].includes(t.status))
        tally(t.status);
      if (delayed(v, t)) tally('Delayed');
    }
  }
  for (const [name, x] of groups) {
    const r = finished(x);
    rows.push({
      id: name,
      values: {
        [report === 'Partner performance' ? 'Partner' : 'Zone']: name,
        Shipments: r.shipments,
        Delivered: r.delivered,
        'Delivered of shipments': percent(rate(r.delivered, r.shipments)),
        'Failed of attempts': percent(rate(r.failedAttempts, r.attempts)),
        'On time of dated deliveries': percent(r.onTime),
        'Average days': r.averageDays ?? 'No data',
        Delayed: r.delayed,
        RTO: r.returned,
        'Cost (INR)': r.cost / 100,
      },
    });
  }
  const head: Result['summary'] = { Records: rows.length };
  if (report === 'COD shipments') {
    head['Expected cash'] = money(expected);
    head['Collected cash'] = money(collected);
  } else if (cost) head[mode === 'rto' ? 'Return cost' : 'Shipping cost'] = money(cost);
  return finish(rows, { ...head, ...summary }, f, options, groups.size ? 'Shipments' : 'Date');
}
const awaitingAgent = (t: Shipment) =>
  t.origin !== 'Imported' && !['Draft', 'Delivery Failed'].includes(t.status) && isOpen(t.status);

function finish(
  rows: Row[],
  summary: Result['summary'],
  f: Filters,
  options: Record<string, Set<string>>,
  fallback = 'Date',
): Result {
  const key = f.sort && rows[0] && f.sort in rows[0].values ? f.sort : fallback;
  const up = f.dir === 'asc' || (!f.dir && !['Date', 'Shipments'].includes(fallback));
  const direction = up ? 1 : -1;
  rows.sort((a, b) => {
    const x = a.values[key] ?? '';
    const y = b.values[key] ?? '';
    // Text such as "Not recorded" always follows the numbers in a numeric column.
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

function performance(v: View, f: Filters) {
  const result = new Map<string, Totals>();
  for (const t of matching(v, { from: f.from, to: f.to })) {
    const x = result.get(t.partnerId) ?? totals();
    result.set(t.partnerId, x);
    count(x, v, t);
  }
  return new Map([...result].map(([id, x]) => [id, finished(x)]));
}
export function partnerDetail(id: string) {
  const v = view();
  const partner = v.s.partners.find((p) => p.id === id);
  check(partner, 'Shipping partner not found.');
  const from = shiftDay(v.today, -29);
  return {
    partner,
    from,
    to: v.today,
    performance: performance(v, { from, to: v.today }).get(id) ?? finished(totals()),
  };
}

const panels = [
  'Recent shipments',
  'Pending pickups',
  'Unassigned deliveries',
  'Delayed shipments',
  'Failed delivery attempts',
  'Pending RTO receipts',
  'Shipping exceptions',
];
function overview(v: View, f: Filters): Result {
  const { s } = v;
  const all = totals();
  const status = new Map<ShipmentStatus, number>();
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
  const time = new Map<string, [days: number, count: number]>();
  const back = new Map<string, [returned: number, count: number]>();
  const own = new Map<string, Shipment>();
  for (const t of matching(v, { from: f.from, to: f.to })) {
    count(all, v, t);
    status.set(t.status, (status.get(t.status) ?? 0) + 1);
    const day = localDay(t.createdAt);
    add('Shipment volume', day);
    add('Shipment status', t.status);
    add('Shipping cost (INR)', day, costOf(t) / 100);
    add('Zones', t.zone);
    if (t.status === 'Delivered') {
      add('Delivered', localDay(t.deliveredAt || t.createdAt));
      add('Partner deliveries', t.partner);
    }
    for (const a of t.attempts)
      if (a.status === 'Failed') {
        add('Failed attempts', localDay(a.date));
        add('Partner failures', t.partner);
      }
    if (t.deliveredAt) {
      const x = time.get(localDay(t.deliveredAt)) ?? [0, 0];
      time.set(localDay(t.deliveredAt), [x[0] + daysBetween(t.createdAt, t.deliveredAt), x[1] + 1]);
    }
    const r = back.get(day) ?? [0, 0];
    back.set(day, [r[0] + Number(inRto.includes(t.status)), r[1] + 1]);
    show('Recent shipments', t.id, t.id, t.partner + ' · ' + t.status);
    if (delayed(v, t)) show('Delayed shipments', t.id, t.id, 'Expected ' + t.promised);
    if (t.origin === 'Imported') continue;
    own.set(t.id, t);
    if (awaiting.includes(t.status))
      show('Pending pickups', t.id, t.id, t.warehouse + ' · ' + pickupStatus(v, t));
    if (awaitingAgent(t) && !v.assignments.has(t.id))
      show('Unassigned deliveries', t.id, t.id, t.city + ' · ' + t.status);
    if (t.status === 'Delivery Failed')
      show('Failed delivery attempts', t.id, t.id, t.attempts.at(-1)?.reason ?? '');
  }
  for (const [day, [days, n]] of time) add('Average delivery time (days)', day, days / n);
  for (const [day, [returned, n]] of back) add('RTO rate (%)', day, (100 * returned) / n);
  for (const r of s.rtos)
    if (
      own.has(r.shipmentId) &&
      ['Requested', 'Approved', 'Initiated', 'In Transit'].includes(r.status)
    )
      show('Pending RTO receipts', r.id, r.id, r.warehouse + ' · ' + r.status);
  const tasks = new Map([...own.values()].flatMap((t) => t.items.map((i) => [i.taskId, t.id])));
  for (const o of readOrders().orders)
    for (const x of o.exceptions) {
      const id = tasks.get(x.shipmentId);
      if (id && activeIssue(x)) show('Shipping exceptions', x.id, id, x.type + ' · ' + x.severity);
    }
  const n = (...keys: ShipmentStatus[]) => sum(keys, (k) => status.get(k) ?? 0);
  const { onTime, averageDays, cost } = finished(all);
  const summary = {
    'Total shipments': all.shipments,
    'Awaiting pickup': n(...awaiting),
    'Picked up': n('Picked Up'),
    'In transit': n(...travelling),
    'Out for delivery': n('Out for Delivery'),
    Delivered: n('Delivered'),
    'Failed deliveries': n('Delivery Failed'),
    'RTO shipments': n(...inRto),
    Delayed: all.delayed,
    'Active partners': s.partners.filter((p) => p.active).length,
    'Average delivery time': averageDays === null ? 'No data' : averageDays + ' days',
    'On-time delivery rate': percent(onTime),
    'Total shipping cost': money(cost),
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

export function shipmentDetail(id: string): ShipmentDetail & { due: number } {
  const v = view();
  const { s } = v;
  const shipment = findShipment(s, id);
  check(shipment, 'Shipment not found.');
  const order = readOrders().orders.find((o) => o.id === shipment.orderId);
  const cash = order && cod(shipment) ? cashShare(readPayments(), s, order, shipment.id) : null;
  const pickup = v.pickups.get(shipment.id) ?? null;
  const assignments = s.assignments.filter((a) => a.shipmentId === shipment.id);
  const tasks = shipment.items.map((i) => i.taskId);
  const managed = shipment.origin !== 'Imported';
  return {
    shipment,
    editable: managed,
    delayed: delayed(v, shipment),
    pickup,
    pickupStatus: pickupStatus(v, shipment),
    assignment: assignments.find(activeAssignment) ?? null,
    assignments,
    rto: s.rtos.find((r) => r.shipmentId === shipment.id && r.status !== 'Cancelled') ?? null,
    cash,
    due: cash?.due ?? 0,
    exceptions: (order?.exceptions ?? [])
      .filter((x) => tasks.includes(x.shipmentId))
      .map(({ id, type, severity, status, description }) => ({
        id,
        type,
        severity,
        status,
        description,
      })),
    activity: s.activity.filter((a) => a.shipmentId === shipment.id).reverse(),
    context: context(v, shipment),
  };
}
export function pickupDetail(id: string) {
  const s = readShipping();
  const pickup = s.pickups.find((p) => p.id === id);
  check(pickup, 'Pickup not found.');
  return {
    pickup,
    shipments: s.shipments.filter((t) => pickup.shipmentIds.includes(t.id)),
    activity: s.activity.filter((a) => a.reference === id).reverse(),
  };
}
export function assignmentDetail(id: string) {
  const s = readShipping();
  const assignment = s.assignments.find((a) => a.id === id);
  check(assignment, 'Assignment not found.');
  return { assignment, activity: s.activity.filter((a) => a.reference === id).reverse() };
}
export function rtoDetail(id: string) {
  const s = readShipping();
  const rto = s.rtos.find((r) => r.id === id);
  check(rto, 'RTO not found.');
  return {
    rto,
    shipment: s.shipments.find((t) => t.id === rto.shipmentId)!,
    activity: s.activity.filter((a) => a.reference === id).reverse(),
  };
}

/** Order items that can still join a shipment, grouped by seller order and warehouse. */
export function fulfillments(search = '', orderId = ''): Fulfillment[] {
  readShipping();
  const result: Fulfillment[] = [];
  const skus = new Map(allProducts().flatMap((p) => p.skus.map((k) => [k.id, { p, k }])));
  for (const o of readOrders().orders.slice().reverse()) {
    if (o.source !== 'Admin' || !o.confirmed || o.hold || reviewing(o)) continue;
    if (orderId ? o.id !== orderId : !has([o.id, o.customer, o.code].join(' '), search)) continue;
    const groups = new Map<string, Fulfillment>();
    for (const t of o.shipments) {
      if (!unsent(t) || t.shipmentId || !t.outboundId) continue;
      const i = o.items.find((x) => x.id === t.itemId)!;
      const key = i.groupId + t.warehouseId;
      const g = groups.get(key) ?? {
        orderId: o.id,
        customer: o.customer,
        sellerOrderId: i.groupId,
        seller: i.seller,
        store: i.store,
        warehouseId: t.warehouseId,
        warehouse: t.warehouse,
        warehouseAddress: warehouseAddress(t.warehouseId),
        method: o.method,
        address: o.shipping,
        tasks: [],
      };
      groups.set(key, g);
      const source = skus.get(i.skuId);
      const size = source?.k.dimensionsMm ?? source?.p.dimensionsMm;
      g.tasks.push({
        id: t.id,
        itemId: i.id,
        name: i.name,
        sku: i.sku,
        variant: i.variant,
        image: i.image,
        index: i.index,
        quantity: t.quantity,
        stage: t.stage,
        outboundId: t.outboundId,
        value: portion(i.total, t.quantity, i.quantity),
        grams: source?.k.weightGrams ?? source?.p.weightGrams ?? null,
        size: size
          ? { length: size.length / 10, width: size.width / 10, height: size.height / 10 }
          : null,
      });
    }
    result.push(...groups.values());
    if (result.length >= 50) break;
  }
  return result;
}
export function checkDelivery(input: unknown): Availability {
  const allowCOD = readOrders().settings.allowCOD;
  return mockProvider.check({ ...readShipping(), allowCOD }, checkSchema.parse(input), todayKey());
}
export function shippingConfig(): Config {
  const { partners, zones, rates, settings, agents, ...s } = readShipping();
  const { warehouses, locations } = dispatchNetwork();
  const store = { partners, zones, rates, settings, agents, ...s };
  return {
    partners,
    zones,
    rates,
    settings,
    agents: agents.map((a) => ({ ...a, active: activeCount(store, a.id) })),
    warehouses: warehouses
      .filter((w) => w.active)
      .map((w) => ({
        id: w.id,
        name: w.name,
        returns:
          w.canReceive &&
          locations.some(
            (l) =>
              l.warehouseId === w.id && l.type === 'receiving' && l.active && l.stockLocationId,
          ),
      })),
  };
}
/** Shipping figures for the main dashboard. Imported orders are already counted there. */
export function shippingAlerts() {
  const v = view();
  const own = v.s.shipments;
  return {
    pending: own.filter((t) => awaiting.includes(t.status)),
    out: own.filter((t) => t.status === 'Out for Delivery'),
    delayed: own.filter((t) => delayed(v, t)),
    failed: own.filter((t) => t.status === 'Delivery Failed'),
    rto: v.s.rtos.filter((r) => !['Completed', 'Cancelled'].includes(r.status)),
    activity: v.s.activity.slice(-5).reverse(),
  };
}
