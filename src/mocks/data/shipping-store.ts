import { dayNumber, shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  aggregate,
  portion,
  sent,
  sum,
  type Order,
  type Shipment as Task,
} from '@/modules/admin/orders/shared/domain';
import { split, type Store as PaymentStore } from '@/modules/admin/payments/shared/domain';
import { productSellers } from '@/modules/admin/products/constants';
import {
  mockAgents,
  type CashShare,
  type Partner,
  type Rate,
  type Rule,
  type Service,
  type Settings,
  type Shipment,
  type ShipmentStatus,
  type Store,
  type Zone,
} from '@/modules/admin/shipping/shared/domain';
import { dispatchNetwork } from '@/modules/admin/warehouses/shared/services/repository';
import { products } from './catalog';
import { customerData } from './customers';
import { transaction } from './order-actions';
import { readOrders, saveOrders } from './order-store';
import { hash } from './payment-reconcile';
import { collection, live } from './payment-store';
import type { OrderRecord } from './purchases';
import { seedDemo } from './shipping-demo';

export const shippingKey = 'commerce-admin-shipping-v1';
export const shippingVersion = () => localStorage.getItem(shippingKey) ?? '';
const stamp = '2026-01-01T00:00:00.000Z';
const stamps = { createdAt: stamp, updatedAt: stamp };
const windowDefault = '12:00 - 15:00' as const;

function partners(): Partner[] {
  const make = (p: Partial<Partner> & Pick<Partner, 'id' | 'name' | 'code' | 'logo'>): Partner => ({
    type: 'Third-party',
    hybrid: false,
    description: 'Fictional partner for demonstration. No courier API is connected.',
    contact: 'Demo Operations Desk',
    email: 'operations@example.com',
    phone: '+91 90000 20000',
    services: ['Standard Delivery', 'Express Delivery'],
    zoneIds: [],
    pins: [],
    cod: true,
    reverse: true,
    maximumGrams: 30000,
    maximumCm: 120,
    divisor: 5000,
    trackingPrefix: p.code,
    pickupWindow: windowDefault,
    deliveryWindow: '09:00 - 20:00',
    active: true,
    ...stamps,
    ...p,
  });
  return [
    make({
      id: 'partner-marketplace',
      name: 'Marketplace Delivery',
      code: 'MKT',
      logo: 'MD',
      type: 'Platform-owned',
      services: ['Standard Delivery', 'Express Delivery', 'Same-day Delivery'],
      zoneIds: ['zone-kolkata', 'zone-delhi', 'zone-mumbai', 'zone-bengaluru', 'zone-east'],
    }),
    make({ id: 'partner-swift', name: 'SwiftRoute Demo', code: 'SWR', logo: 'SR', hybrid: true }),
    make({
      id: 'partner-blueleaf',
      name: 'BlueLeaf Surface Demo',
      code: 'BLF',
      logo: 'BL',
      services: ['Standard Delivery', 'Economy Delivery', 'Scheduled Delivery'],
      cod: false,
      maximumGrams: 50000,
      maximumCm: 180,
      divisor: 4500,
    }),
    make({
      id: 'partner-summit',
      name: 'Summit Cargo Demo',
      code: 'SMT',
      logo: 'SC',
      services: ['Economy Delivery'],
      cod: false,
      reverse: false,
      active: false,
    }),
  ];
}
function zones(): Zone[] {
  const make = (z: Partial<Zone> & Pick<Zone, 'id' | 'name' | 'code' | 'days'>): Zone => ({
    description: '',
    origins: [],
    country: 'India',
    states: [],
    cities: [],
    pins: [],
    partnerIds: [],
    services: [],
    cod: true,
    remote: false,
    restricted: false,
    distanceKm: 20,
    priority: 10,
    active: true,
    ...stamps,
    ...z,
  });
  const local = (city: string) =>
    make({
      id: 'zone-' + city.toLowerCase(),
      name: city + ' Local',
      code: 'LOC-' + city.slice(0, 3).toUpperCase(),
      origins: ['warehouse-' + city.toLowerCase()],
      cities: [city],
      days: 2,
    });
  return [
    ...['Kolkata', 'Delhi', 'Mumbai', 'Bengaluru'].map(local),
    make({
      id: 'zone-east',
      name: 'East Regional',
      code: 'REG-EAST',
      origins: ['warehouse-kolkata'],
      states: ['West Bengal', 'Odisha', 'Bihar', 'Jharkhand'],
      distanceKm: 400,
      days: 3,
      priority: 20,
    }),
    make({
      id: 'zone-national',
      name: 'National',
      code: 'NAT-IN',
      distanceKm: 1500,
      days: 5,
      priority: 50,
    }),
    make({
      id: 'zone-remote',
      name: 'Remote Hills',
      code: 'RMT-HILL',
      pins: ['790', '791', '792', '194'],
      services: ['Standard Delivery', 'Economy Delivery'],
      cod: false,
      remote: true,
      distanceKm: 2400,
      days: 8,
      priority: 5,
    }),
    make({
      id: 'zone-restricted',
      name: 'Restricted Islands',
      code: 'RST-ISL',
      pins: ['744'],
      restricted: true,
      cod: false,
      distanceKm: 2000,
      days: 12,
      priority: 5,
    }),
  ];
}
function rules(): Rule[] {
  const make = (pin: string, city: string, state: string, rest: Partial<Rule> = {}): Rule => ({
    id: 'rule-' + pin,
    pin,
    city,
    district: city,
    state,
    country: 'India',
    zoneId: '',
    warehouseId: '',
    partnerId: '',
    standard: true,
    express: true,
    cod: true,
    reverse: true,
    days: 0,
    maximumGrams: 30000,
    active: true,
    reason: '',
    ...stamps,
    ...rest,
  });
  return [
    make('700001', 'Kolkata', 'West Bengal'),
    make('700091', 'Kolkata', 'West Bengal'),
    make('110001', 'Delhi', 'Delhi'),
    make('400001', 'Mumbai', 'Maharashtra'),
    make('400050', 'Mumbai', 'Maharashtra'),
    make('411001', 'Pune', 'Maharashtra'),
    make('500001', 'Hyderabad', 'Telangana'),
    make('560001', 'Bengaluru', 'Karnataka'),
    make('600001', 'Chennai', 'Tamil Nadu'),
    make('302001', 'Jaipur', 'Rajasthan', { express: false }),
    make('751001', 'Bhubaneswar', 'Odisha'),
    make('800001', 'Patna', 'Bihar', { cod: false }),
    make('791111', 'Itanagar', 'Arunachal Pradesh', {
      express: false,
      cod: false,
      maximumGrams: 10000,
    }),
    make('194101', 'Leh', 'Ladakh', {
      express: false,
      cod: false,
      active: false,
      reason: 'Winter road closure (demo restriction)',
    }),
    make('744101', 'Port Blair', 'Andaman and Nicobar Islands', { express: false, cod: false }),
  ];
}
function rates(): Rate[] {
  const make = (r: Partial<Rate> & Pick<Rate, 'id' | 'name' | 'type' | 'base'>): Rate => ({
    partnerId: '',
    service: '',
    warehouseId: '',
    zoneId: '',
    includedGrams: 500,
    slabGrams: 500,
    additional: 1500,
    perKm: 0,
    valueBasisPoints: 0,
    minimum: 0,
    maximum: 0,
    express: 4000,
    remote: 6000,
    cod: 0,
    taxBasisPoints: 1800,
    freeAbove: 0,
    from: '2026-01-01',
    to: '',
    priority: 50,
    active: true,
    ...stamps,
    ...r,
  });
  return [
    make({
      id: 'rate-marketplace',
      name: 'Marketplace weight rate',
      type: 'Weight-based Rate',
      base: 4000,
      partnerId: 'partner-marketplace',
      minimum: 4000,
    }),
    make({
      id: 'rate-national',
      name: 'SwiftRoute national zone',
      type: 'Zone-based Rate',
      base: 7500,
      additional: 2500,
      partnerId: 'partner-swift',
      zoneId: 'zone-national',
      minimum: 7500,
    }),
    make({
      id: 'rate-swift',
      name: 'SwiftRoute weight rate',
      type: 'Weight-based Rate',
      base: 5500,
      additional: 2000,
      partnerId: 'partner-swift',
    }),
    make({
      id: 'rate-remote',
      name: 'Remote distance rate',
      type: 'Distance-based Mock Rate',
      base: 5000,
      perKm: 5,
      zoneId: 'zone-remote',
      priority: 10,
    }),
    make({
      id: 'rate-blueleaf',
      name: 'BlueLeaf value rate',
      type: 'Order Value-based Rate',
      base: 3000,
      valueBasisPoints: 150,
      partnerId: 'partner-blueleaf',
      minimum: 4500,
      maximum: 25000,
    }),
    make({
      id: 'rate-default',
      name: 'Default flat rate',
      type: 'Flat Rate',
      base: 9900,
      priority: 999,
    }),
    make({
      id: 'rate-old',
      name: 'Festive flat rate',
      type: 'Flat Rate',
      base: 4900,
      from: '2026-01-01',
      to: '2026-01-31',
      priority: 5,
    }),
  ];
}
const settings: Settings = {
  defaultPartnerId: 'partner-marketplace',
  defaultService: 'Standard Delivery',
  referenceFormat: 'SHP-{SEQ}',
  awbFormat: 'AWB-{PARTNER}-{SEQ}',
  weightUnit: 'kg',
  dimensionUnit: 'cm',
  multiPackage: true,
  partialShipments: true,
  divisor: 5000,
  rounding: 'Round up',
  defaultRateId: 'rate-default',
  freeAbove: 500000,
  codFee: 2500,
  pickupWindow: windowDefault,
  pickupDays: 7,
  pickupCutoff: '16:00',
  requirePacked: true,
  confirmPickup: true,
  platformDelivery: true,
  thirdParty: true,
  strategy: 'Manual',
  maximumActive: 10,
  requireProof: true,
  otp: '123456',
  maximumAttempts: 3,
  reattempt: true,
  rescheduleDays: 7,
  requireFailureNotes: true,
  rto: true,
  requireRtoApproval: true,
  returnWarehouseId: 'warehouse-kolkata',
  rtoInspection: true,
  restock: true,
  requireResolution: true,
  mockTracking: true,
  estimate: 'PIN rule, then zone',
  delayDays: 0,
  latency: 200,
};
const initial = (): Store => ({
  version: 1,
  seeded: false,
  sequence: 1000,
  revision: 0,
  shipments: [],
  partners: partners(),
  zones: zones(),
  rules: rules(),
  rates: rates(),
  pickups: [],
  assignments: [],
  agents: mockAgents(),
  rtos: [],
  activity: [],
  settings: { ...settings },
});

export function warehouseAddress(id: string) {
  const w = dispatchNetwork().warehouses.find((x) => x.id === id);
  return w
    ? [w.name, w.address1, w.address2, w.city, w.state, w.pinCode].filter(Boolean).join(', ')
    : 'Not recorded';
}
/** Snapshot of the order data that every shipment of these tasks shares. */
export function shell(o: Order, tasks: Task[], id: string): Shipment {
  const items = tasks.map((t) => ({ t, i: o.items.find((i) => i.id === t.itemId)! }));
  const first = items[0];
  return {
    id,
    token: '',
    awb: '',
    tracking: '',
    orderId: o.id,
    sellerOrderId: first.i.groupId,
    sellerId: first.i.sellerId,
    store: first.i.store,
    customerId: o.customerId,
    customer: o.customer,
    code: o.code,
    warehouseId: first.t.warehouseId,
    warehouse: first.t.warehouse,
    outbounds: tasks.map((t) => t.outboundId).filter(Boolean),
    partnerId: '',
    partner: 'Not recorded',
    service: 'Not recorded',
    items: items.map(({ t, i }, n) => ({
      id: id + '-' + (n + 1),
      taskId: t.id,
      itemId: i.id,
      productId: i.productId,
      skuId: i.skuId,
      name: i.name,
      sku: i.sku,
      variant: i.variant,
      image: i.image,
      index: i.index,
      quantity: t.quantity,
      packageId: '',
    })),
    packages: [],
    pickupAddress: warehouseAddress(first.t.warehouseId),
    address: o.shipping && { ...o.shipping },
    city: o.shipping?.city ?? o.city,
    zoneId: '',
    zone: 'Not recorded',
    method: o.method,
    charge: sum(items, ({ t, i }) => portion(i.shipping, t.quantity, i.quantity)),
    quote: null,
    actualCost: null,
    status: 'Created',
    promised: '',
    deliveredAt: '',
    events: [],
    attempts: [],
    proof: null,
    origin: 'Order Management',
    by: 'Super Admin',
    createdAt: o.updated,
    updatedAt: o.updated,
  };
}
const statusOf: Partial<Record<Task['stage'], ShipmentStatus>> = {
  Dispatched: 'Dispatched',
  'In Transit': 'In Transit',
  'Out for Delivery': 'Out for Delivery',
  Delivered: 'Delivered',
  'Failed Delivery': 'Delivery Failed',
};
/** Describes tasks that Order Management dispatched. No stock, cash or stage changes. */
function migrated(o: Order, tasks: Task[], id: string): Shipment {
  const t = shell(o, tasks, id);
  const date =
    tasks[0].updated.length === 10 ? tasks[0].updated + 'T06:00:00.000Z' : tasks[0].updated;
  const status = statusOf[tasks[0].stage]!;
  t.status = status;
  t.tracking = tasks[0].tracking;
  t.createdAt = t.updatedAt = date;
  if (status === 'Delivered') t.deliveredAt = date;
  t.events.push({
    id: id + '-E1',
    type: status,
    previous: '',
    next: status,
    location: t.warehouse,
    description: 'Existing fulfillment registered in Shipping Management.',
    source: 'Order Management',
    reference: tasks[0].tracking,
    by: 'System',
    date,
  });
  if (status === 'Delivery Failed')
    t.attempts.push({
      id: id + '-T1',
      assignmentId: '',
      number: 1,
      date,
      status: 'Failed',
      reason: 'Other',
      notes: 'Recorded in Order Management',
      next: 'Reschedule or return to origin',
      evidence: '',
      by: 'System',
    });
  return t;
}
/** Registers shipments that were dispatched from Orders or Warehouses, keeping their references. */
function adopt(s: Store) {
  const orders = readOrders();
  let count = 0;
  for (const o of orders.orders) {
    if (o.source !== 'Admin') continue;
    const byRun = new Map<string, Task[]>();
    for (const t of o.shipments)
      if (sent(t) && !t.shipmentId) {
        const group = o.items.find((i) => i.id === t.itemId)!.groupId;
        const key = [group, t.warehouseId, t.stage, t.tracking].join('|');
        byRun.set(key, [...(byRun.get(key) ?? []), t]);
      }
    for (const tasks of byRun.values()) {
      const id = s.settings.referenceFormat.replace('{SEQ}', String(++s.sequence));
      s.shipments.push(migrated(o, tasks, id));
      for (const t of tasks) t.shipmentId = id;
      count++;
    }
  }
  if (count)
    transaction(() => {
      saveOrders(orders);
      saveShipping(s);
    });
}
/** Reads the store without creating examples or registering shipments. */
export function storedShipping(): Store {
  const raw = shippingVersion();
  return raw ? JSON.parse(raw) : initial();
}
export function readShipping(): Store {
  const s = storedShipping();
  if (!s.seeded) {
    // The flag is saved first, so a failed or repeated seed never adds the examples twice.
    s.seeded = true;
    saveShipping(s);
    try {
      seedDemo();
    } catch (e) {
      console.warn('Shipping examples were not created.', e);
    }
    return readShipping();
  }
  adopt(s);
  return s;
}
export function saveShipping(s: Store) {
  s.revision++;
  localStorage.setItem(shippingKey, JSON.stringify(s));
}

const importedPartners = ['partner-marketplace', 'partner-swift', 'partner-blueleaf'];
const importedZones: Record<string, string> = {
  Kolkata: 'zone-kolkata',
  Delhi: 'zone-delhi',
  Mumbai: 'zone-mumbai',
  Bengaluru: 'zone-bengaluru',
};
/**
 * Read-only view of an imported order. Partner, service and cost are simulated from the order number,
 * and the delivery date is given only when it is already in the past.
 */
function imported(s: Store, r: OrderRecord): Shipment | null {
  const status: ShipmentStatus | null =
    r.status === 'Shipped'
      ? 'Dispatched'
      : r.status === 'Out for Delivery'
        ? 'Out for Delivery'
        : r.status === 'Delivered' || r.status === 'Returned'
          ? 'Delivered'
          : null;
  if (!status) return null;
  const n = hash(r.id);
  const partner = s.partners.find(
    (p) => p.id === importedPartners[n % 10 < 5 ? 0 : n % 10 < 8 ? 1 : 2],
  );
  const zone = s.zones.find((z) => z.id === (importedZones[r.city] ?? 'zone-national'));
  const service: Service = n % 7 === 0 ? 'Express Delivery' : 'Standard Delivery';
  const days = Math.max(1, (zone?.id === 'zone-national' ? 5 : 2) - (n % 7 ? 0 : 1));
  const done = shiftDay(r.date, days + [-1, 0, 0, 0, 1, 0, 0, 2][n % 8]);
  const deliveredAt = status === 'Delivered' && done <= todayKey() ? done : '';
  const p = products[r.productIndex];
  const id = 'SHP-' + r.id.replace('ORD-', '');
  return {
    id,
    token: '',
    awb: 'AWB-DEMO-' + r.id.slice(4),
    tracking: 'DEMO-' + r.id.slice(4),
    orderId: r.id,
    sellerOrderId: r.id + '-S1',
    sellerId: productSellers.find((x) => x.store === r.store)?.id ?? '',
    store: r.store,
    customerId: String(r.customerId),
    customer: r.customer,
    code: 'CUS-' + r.customerId,
    warehouseId: '',
    warehouse: 'Not recorded',
    outbounds: [],
    partnerId: partner?.id ?? '',
    partner: partner?.name ?? 'Not recorded',
    service,
    items: [
      {
        id: id + '-1',
        taskId: r.id + '-F1',
        itemId: r.id + '-1',
        productId: '',
        skuId: 'sku-' + p.sku.toLowerCase(),
        name: r.product,
        sku: p.sku,
        variant: '',
        image: '',
        index: r.productIndex,
        quantity: r.quantity,
        packageId: '',
      },
    ],
    packages: [],
    pickupAddress: 'Not recorded',
    address: null,
    city: r.city,
    zoneId: zone?.id ?? '',
    zone: zone?.name ?? 'Not recorded',
    method: r.paymentMethod,
    charge: 0,
    quote: null,
    actualCost: (zone?.id === 'zone-national' ? 9500 : 5000) + (n % 7 ? 0 : 4000),
    status,
    promised: deliveredAt ? shiftDay(r.date, days) : '',
    deliveredAt,
    events: [
      {
        id: id + '-E1',
        type: status,
        previous: '',
        next: status,
        location: r.city,
        description: 'Imported order. Partner, cost and dates are simulated.',
        source: 'Demo migration',
        reference: '',
        by: 'Demo migration',
        date: deliveredAt || r.date,
      },
    ],
    attempts: [],
    proof: null,
    origin: 'Imported',
    by: 'Demo migration',
    createdAt: r.date,
    updatedAt: deliveredAt || r.date,
  };
}
export const localDay = (date: string) => (date.length === 10 ? date : todayKey(new Date(date)));
/** Managed shipments first, then imported ones, newest first. */
export function* allShipments(s: Store, from = '', to = '', managed = false): Generator<Shipment> {
  const inside = (date: string) =>
    (!from || localDay(date) >= from) && (!to || localDay(date) <= to);
  for (let i = s.shipments.length - 1; i >= 0; i--)
    if (inside(s.shipments[i].createdAt)) yield s.shipments[i];
  if (managed) return;
  for (const o of readOrders().orders)
    if (o.source === 'Demo')
      for (const t of o.shipments)
        if (statusOf[t.stage] && inside(t.updated))
          yield { ...migrated(o, [t], t.id), origin: 'Imported' };
  const rows = customerData().orders;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    if (r.managed || !inside(r.date)) continue;
    const x = imported(s, r);
    if (x) yield x;
  }
}
/** Accepts a shipment, AWB, tracking, fulfillment or outbound reference. */
export function findShipment(s: Store, ref: string): Shipment | undefined {
  const match = (t: Shipment) =>
    [t.id, t.awb, t.tracking].includes(ref) ||
    t.outbounds.includes(ref) ||
    t.items.some((i) => i.taskId === ref) ||
    t.attempts.some((a) => a.id === ref);
  const own = s.shipments.find(match);
  if (own || !ref) return own;
  for (const t of allShipments(s)) if (match(t)) return t;
}
/**
 * Divides the cash obligation of one order across its shipments by item value. Units that are not in
 * a shipment keep their own part, so the shares always add up to the order obligation.
 */
export function cashShare(
  p: PaymentStore,
  s: Store,
  o: Order,
  id: string,
): (CashShare & { due: number }) | null {
  const view = collection(p, live(p, o));
  if (!view) return null;
  const returned = new Set(
    o.shipments.filter((t) => t.stage === 'Returned to Origin').map((t) => t.shipmentId),
  );
  const own = s.shipments.filter(
    (t) => t.orderId === o.id && t.status !== 'Cancelled' && !returned.has(t.id),
  );
  const index = own.findIndex((t) => t.id === id);
  if (index < 0) return null;
  const values = own.map((t) =>
    sum(t.items, (l) => {
      const item = o.items.find((i) => i.id === l.itemId)!;
      return portion(item.total, l.quantity, item.quantity);
    }),
  );
  const a = aggregate(o);
  const shares = split(view.expected, [
    ...values,
    Math.max(0, a.total - a.adjustment - sum(values, (v) => v)),
  ]);
  const collects = view.events.filter((e) => e.kind === 'collect');
  const direct = own.map((t) =>
    sum(
      collects.filter((e) => e.shipmentId === t.id),
      (e) => e.amount,
    ),
  );
  // Cash recorded on the COD page names no shipment. It fills delivered shipments in order.
  let loose = view.collected - sum(direct, (v) => v);
  const collected = own.map((t, i) => {
    const extra =
      t.status === 'Delivered' ? Math.min(loose, Math.max(0, shares[i] - direct[i])) : 0;
    loose -= extra;
    return direct[i] + extra;
  });
  const gap = Math.max(0, shares[index] - collected[index]);
  // Shares are rounded to paise. The last delivery takes the rounding remainder.
  const due = view.eligible - gap <= own.length ? view.eligible : gap;
  const failed = view.events.filter((e) => e.shipmentId === id).at(-1)?.kind === 'fail';
  const delivered = own[index].status === 'Delivered';
  return {
    expected: shares[index],
    collected: collected[index],
    due: Math.min(due, view.eligible),
    status: failed
      ? 'Collection Failed'
      : collected[index] && gap <= own.length
        ? 'Collected'
        : collected[index]
          ? 'Partially Collected'
          : delivered
            ? 'Awaiting Collection'
            : 'Awaiting Delivery',
    remittance: view.remittance,
  };
}
export const daysBetween = (from: string, to: string) =>
  dayNumber(localDay(to)) - dayNumber(localDay(from));
