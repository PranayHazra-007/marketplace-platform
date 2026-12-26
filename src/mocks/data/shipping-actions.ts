import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  check,
  money,
  portion,
  sum,
  unsent,
  type Order,
  type Store as OrderStore,
} from '@/modules/admin/orders/shared/domain';
import { cells } from '@/modules/admin/payments/shared/statement';
import {
  activeAssignment,
  activePickup,
  assertTransition,
  beforePickup,
  commandSchema,
  isOpen,
  nextEvents,
  ruleSchema,
  sameScope,
  settingsSchema,
  stageOf,
  volumetric,
  type Assignment,
  type Command,
  type ImportRow,
  type Package,
  type Pickup,
  type Rto,
  type RuleInput,
  type Shipment,
  type ShipmentStatus,
  type Store,
} from '@/modules/admin/shipping/shared/domain';
import { mockProvider } from '@/modules/admin/shipping/shared/provider';
import * as warehouse from '@/modules/admin/warehouses/shared/services/repository';
import { now } from './clock';
import {
  issue,
  moveTasks,
  returnTasks,
  shippableOrder,
  splitTask,
  transaction,
} from './order-actions';
import { readOrders, saveOrders } from './order-store';
import { executePayment } from './payment-actions';
import { readPayments } from './payment-store';
import { cashShare, readShipping, saveShipping, shell, warehouseAddress } from './shipping-store';

const actor = 'Super Admin';
const today = () => todayKey(new Date(now()));
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
/** One snapshot of both stores. It is saved once, after every rule has passed. */
export type Context = { s: Store; orders: OrderStore };
type Input<A extends Command['action']> = Extract<Command, { action: A }>;
type Outcome = { id: string; rows?: ImportRow[]; imported?: number };

function find<T extends { id: string }>(rows: T[], id: string, label: string) {
  const row = rows.find((x) => x.id === id);
  check(row, label + ' not found.');
  return row;
}
const shipmentOf = (x: Context, id: string) => {
  const t = x.s.shipments.find((r) => r.id === id);
  check(t, 'Shipment not found, or it is an imported read-only record.');
  return t;
};
const orderOf = (x: Context, id: string): Order => find(x.orders.orders, id, 'Order');
const assignmentOf = (s: Store, shipmentId: string) =>
  s.assignments.find((a) => a.shipmentId === shipmentId && activeAssignment(a));
const pickupOf = (s: Store, shipmentId: string) =>
  s.pickups.find((p) => activePickup(p) && p.shipmentIds.includes(shipmentId));

function note(
  s: Store,
  type: string,
  reference: string,
  { shipmentId = '', description = '', previous = '', next = '', source = 'Admin' } = {},
) {
  s.activity.push({
    id: uid('ACT'),
    shipmentId,
    reference,
    type,
    description,
    previous,
    next,
    by: actor,
    source,
    date: now(),
  });
}
type EventInput = {
  location?: string;
  description?: string;
  reference?: string;
  date?: string;
  source?: 'Mock provider' | 'Admin';
};
/** The only place that changes a shipment status. */
function advance(
  x: Context,
  t: Shipment,
  status: ShipmentStatus,
  {
    location = t.warehouse,
    description = '',
    reference = '',
    date = now(),
    source = 'Admin',
  }: EventInput = {},
) {
  assertTransition(t.status, status);
  const previous = t.status;
  const last = t.events.at(-1);
  check(!last || date >= last.date, 'An event cannot be earlier than the previous one.');
  check(date <= now(), 'An event cannot be in the future.');
  t.events.push({
    id: uid('TRK'),
    type: status,
    previous,
    next: status,
    location,
    description,
    source,
    reference,
    by: actor,
    date,
  });
  t.status = status;
  t.updatedAt = now();
  const state: Package['status'] | '' =
    status === 'Picked Up'
      ? 'Handed over'
      : status === 'Delivered'
        ? 'Delivered'
        : status === 'RTO In Transit'
          ? 'Returning'
          : status === 'RTO Received'
            ? 'Returned'
            : status === 'Lost' || status === 'Damaged'
              ? 'Exception'
              : '';
  if (state) for (const p of t.packages) p.status = state;
  note(x.s, status, t.id, { shipmentId: t.id, description, previous, next: status, source });
  const stage = stageOf(status);
  if (stage)
    moveTasks(
      x.orders,
      t.orderId,
      t.items.map((i) => i.taskId),
      stage,
      t.tracking,
      description,
    );
}

function create(x: Context, { draft: d }: Input<'create'>) {
  const { s, orders } = x;
  const cfg = s.settings;
  check(!s.shipments.some((t) => t.token === d.token), 'This shipment is already created.');
  const o = shippableOrder(orders, d.orderId);
  check(cfg.multiPackage || d.packages.length === 1, 'Multi-package shipments are disabled.');
  const units = new Map<string, number>();
  for (const p of d.packages)
    for (const l of p.lines) units.set(l.taskId, (units.get(l.taskId) ?? 0) + l.quantity);
  const open = o.shipments.filter(
    (t) =>
      unsent(t) &&
      !t.shipmentId &&
      t.outboundId &&
      t.warehouseId === d.warehouseId &&
      o.items.find((i) => i.id === t.itemId)?.groupId === d.sellerOrderId,
  );
  const tasks = [...units.keys()].map((id) => {
    const task = open.find((t) => t.id === id);
    check(task, 'An item is already in a shipment, or belongs to another seller or warehouse.');
    return task;
  });
  const partial = tasks.length < open.length || tasks.some((t) => units.get(t.id)! < t.quantity);
  check(
    !partial || (cfg.partialShipments && orders.settings.partialFulfillment),
    'Partial shipments are disabled. Include every item of this seller order.',
  );
  for (const t of tasks) {
    const quantity = units.get(t.id)!;
    check(quantity <= t.quantity, 'Quantity exceeds the ' + t.quantity + ' units left to ship.');
    if (quantity < t.quantity) splitTask(o, t, quantity);
  }
  const a = o.shipping;
  check(a, 'The order has no delivery address.');
  const value = sum(tasks, (t) => {
    const item = o.items.find((i) => i.id === t.itemId)!;
    return portion(item.total, t.quantity, item.quantity);
  });
  const result = mockProvider.check(
    { ...s, allowCOD: orders.settings.allowCOD },
    {
      warehouseId: d.warehouseId,
      pin: a.pin,
      country: a.country,
      city: a.city,
      state: a.state,
      partnerId: d.partnerId,
      service: d.service,
      method: o.method,
      value,
      packages: d.packages,
    },
    today(),
  );
  const option = result.options[0];
  check(option, 'This shipment is not serviceable. ' + result.reason);
  const id = cfg.referenceFormat.replace('{SEQ}', String(++s.sequence));
  check(!s.shipments.some((t) => t.id === id), 'Shipment reference already exists.');
  const partner = find(s.partners, d.partnerId, 'Shipping partner');
  const t: Shipment = {
    ...shell(o, tasks, id),
    token: d.token,
    partnerId: partner.id,
    partner: partner.name,
    service: d.service,
    zoneId: result.zoneId,
    zone: result.zone,
    quote: option.quote,
    status: 'Draft',
    promised: shiftDay(today(), option.days),
    origin: 'Shipping',
    createdAt: now(),
    updatedAt: now(),
  };
  const byTask = new Map(t.items.map((i) => [i.taskId, i]));
  t.items = [];
  t.packages = d.packages.map((p, n) => {
    const { lines, ...size } = p;
    const packageId = id + '-P' + (n + 1);
    for (const l of lines)
      t.items.push({
        ...byTask.get(l.taskId)!,
        id: id + '-' + (t.items.length + 1),
        quantity: l.quantity,
        packageId,
      });
    const volume = volumetric(size, option.quote.divisor);
    return {
      ...size,
      id: packageId,
      volumetric: volume,
      chargeable: Math.max(size.grams, volume),
      status: 'Packed',
    };
  });
  for (const task of tasks) task.shipmentId = id;
  s.shipments.push(t);
  note(s, 'Shipment Created', id, { shipmentId: id, description: o.id, next: 'Draft' });
  if (!d.draft) submit(x, t);
  return id;
}
function submit(x: Context, t: Shipment) {
  const { s } = x;
  const partner = find(s.partners, t.partnerId, 'Shipping partner');
  check(partner.active, partner.name + ' is inactive for new shipments.');
  shippableOrder(x.orders, t.orderId);
  Object.assign(t, mockProvider.register(partner, 1001 + s.shipments.indexOf(t), s.settings));
  note(s, 'Shipping Partner Assigned', partner.name, { shipmentId: t.id, description: t.service });
  note(s, 'AWB Generated', t.awb, { shipmentId: t.id, source: 'Mock provider' });
  advance(x, t, 'Created', { description: 'Simulated AWB ' + t.awb });
  advance(x, t, 'Awaiting Pickup', { description: 'Ready to schedule a pickup' });
}
function cancel(x: Context, { id, reason }: Input<'cancel'>) {
  const t = shipmentOf(x, id);
  const pickup = pickupOf(x.s, id);
  check(!pickup, 'Cancel pickup ' + pickup?.id + ' first.');
  check(
    beforePickup.includes(t.status),
    'Only a shipment that has not left the warehouse can be cancelled.',
  );
  const a = assignmentOf(x.s, id);
  if (a) closeAssignment(x.s, a, 'Cancelled', 'Shipment cancelled');
  advance(x, t, 'Cancelled', { description: reason });
  // The items stay reserved in the warehouse and can join another shipment.
  for (const task of orderOf(x, t.orderId).shipments)
    if (task.shipmentId === id) delete task.shipmentId;
}

const overlap = (a: string[], b: string[]) =>
  !a.length || !b.length || a.some((v) => b.includes(v));
const stamped = <T extends { id: string }, R extends T & { createdAt: string; updatedAt: string }>(
  rows: R[],
  data: T,
  prefix: string,
) => {
  const old = rows.find((r) => r.id === data.id);
  check(old || !data.id, 'Record not found.');
  const row = {
    ...data,
    id: old?.id ?? uid(prefix),
    createdAt: old?.createdAt ?? now(),
    updatedAt: now(),
  } as R;
  if (old) rows[rows.indexOf(old)] = row;
  else rows.unshift(row);
  return row;
};
const known = (rows: { id: string }[], ids: string[], label: string) =>
  check(
    ids.every((id) => !id || rows.some((r) => r.id === id)),
    'Choose an existing ' + label + '.',
  );
const spans = (rule: string) =>
  rule.includes('-') ? rule.split('-') : [rule.padEnd(6, '0'), rule.padEnd(6, '9')];

function partner({ s }: Context, { data: d }: Input<'partner'>) {
  const others = s.partners.filter((p) => p.id !== d.id);
  check(!others.some((p) => p.code === d.code), 'Partner code ' + d.code + ' is already used.');
  check(
    !others.some((p) => p.name.toLowerCase() === d.name.toLowerCase()),
    'Partner name is already used.',
  );
  check(
    d.active || s.settings.defaultPartnerId !== d.id,
    'Choose another default partner before you deactivate this one.',
  );
  known(s.zones, d.zoneIds, 'shipping zone');
  const row = stamped(s.partners, d, 'partner');
  note(s, d.id ? 'Partner Updated' : 'Partner Created', row.name, {
    next: row.active ? 'Active' : 'Inactive',
  });
  return row.id;
}
function zone({ s }: Context, { data: d }: Input<'zone'>) {
  known(s.partners, d.partnerIds, 'shipping partner');
  known(warehouse.dispatchNetwork().warehouses, d.origins, 'origin warehouse');
  const others = s.zones.filter((z) => z.id !== d.id);
  check(!others.some((z) => z.code === d.code), 'Zone code ' + d.code + ' is already used.');
  const lower = (v: string[]) => v.map((t) => t.toLowerCase());
  const shared = (a: string[], b: string[]) => lower(a).some((v) => lower(b).includes(v));
  const national = (z: typeof d) => !z.pins.length && !z.cities.length && !z.states.length;
  const conflict = others.find(
    (z) =>
      d.active &&
      z.active &&
      z.priority === d.priority &&
      z.country.toLowerCase() === d.country.toLowerCase() &&
      overlap(z.origins, d.origins) &&
      (shared(z.cities, d.cities) ||
        shared(z.states, d.states) ||
        (national(z) && national(d)) ||
        z.pins.some((a) =>
          d.pins.some((b) => {
            const [[from, to], [first, last]] = [spans(a), spans(b)];
            return from <= last && first <= to;
          }),
        )),
  );
  check(
    !conflict,
    'This zone overlaps ' + conflict?.name + ' at the same priority. Change the priority.',
  );
  const row = stamped(s.zones, d, 'zone');
  note(s, d.id ? 'Zone Updated' : 'Zone Created', row.name);
  return row.id;
}
function checkRule(s: Store, d: RuleInput, others: RuleInput[]) {
  known(s.zones, [d.zoneId], 'shipping zone');
  known(s.partners, [d.partnerId], 'shipping partner');
  known(warehouse.dispatchNetwork().warehouses, [d.warehouseId], 'warehouse');
  check(
    !others.some(
      (r) =>
        r.id !== d.id &&
        r.pin === d.pin &&
        r.country.toLowerCase() === d.country.toLowerCase() &&
        r.partnerId === d.partnerId &&
        r.warehouseId === d.warehouseId,
    ),
    'A rule already covers ' + d.pin + ' for this warehouse and partner.',
  );
}
function rule({ s }: Context, { data }: Input<'rule'>) {
  checkRule(s, data, s.rules);
  const row = stamped(s.rules, data, 'rule');
  note(s, 'Serviceability Updated', row.pin, { next: row.active ? 'Active' : 'Disabled' });
  return row.id;
}
function rules({ s }: Context, c: Input<'rules'>) {
  check(c.change !== 'Disable' || c.reason, 'Give a restriction reason.');
  const on = ['Enable', 'Allow COD', 'Allow reverse'].includes(c.change);
  for (const id of new Set(c.ids)) {
    const r = find(s.rules, id, 'Serviceability rule');
    if (c.change === 'Enable' || c.change === 'Disable') {
      r.active = on;
      r.reason = on ? '' : c.reason;
    } else if (c.change.endsWith('COD')) r.cod = on;
    else r.reverse = on;
    r.updatedAt = now();
  }
  note(s, 'Serviceability Updated', c.ids.length + ' rules', { description: c.change });
  return '';
}
/** Preview and commit run the same checks. Rows with an error are never saved. */
function importRules(s: Store, c: Input<'import'>): Outcome {
  const [head, ...lines] = c.csv
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const columns = cells(head ?? '').map((v) => v.toLowerCase());
  for (const name of ['pin', 'city', 'state'])
    check(columns.includes(name), 'The CSV needs pin, city and state columns.');
  check(lines.length, 'The CSV has no rows.');
  check(lines.length <= 2000, 'Import up to 2,000 rows at a time.');
  const added: RuleInput[] = [];
  const flag = (value: string, fallback: boolean) => {
    if (!value) return fallback;
    check(/^(yes|no|true|false|1|0)$/i.test(value), 'Use yes or no, not ' + value);
    return /^(yes|true|1)$/i.test(value);
  };
  const rows = lines.map((text, i): ImportRow => {
    const cell = cells(text);
    const values = Object.fromEntries(columns.map((k, n) => [k, cell[n] ?? '']));
    const code = (list: { id: string; code: string }[], value: string, label: string) => {
      if (!value) return '';
      const row = list.find((r) => r.code.toLowerCase() === value.toLowerCase());
      check(row, 'Unknown ' + label + ' code ' + value);
      return row.id;
    };
    try {
      const parsed = ruleSchema.safeParse({
        id: '',
        pin: values.pin,
        city: values.city,
        district: values.district || values.city,
        state: values.state,
        country: values.country || 'India',
        zoneId: code(s.zones, values.zone, 'zone'),
        warehouseId: code(warehouse.dispatchNetwork().warehouses, values.warehouse, 'warehouse'),
        partnerId: code(s.partners, values.partner, 'partner'),
        standard: flag(values.standard, true),
        express: flag(values.express, false),
        cod: flag(values.cod, false),
        reverse: flag(values.reverse, false),
        days: Number(values.days || 0),
        maximumGrams: Number(values.maximum_grams || 30000),
        active: flag(values.active, true),
        reason: values.reason ?? '',
      });
      if (!parsed.success) {
        const [first] = parsed.error.issues;
        throw Error(first.path.join('.') + ': ' + first.message);
      }
      checkRule(s, { ...parsed.data, id: 'new' }, [...s.rules, ...added]);
      added.push(parsed.data);
      return { line: i + 2, values, error: '' };
    } catch (e) {
      return { line: i + 2, values, error: e instanceof Error ? e.message : 'Invalid row' };
    }
  });
  if (c.commit) {
    check(added.length, 'No valid rows to import.');
    for (const r of added) stamped(s.rules, r, 'rule');
    note(s, 'Serviceability Imported', added.length + ' rules', {
      description: rows.length - added.length + ' rows skipped',
    });
  }
  return { id: '', rows, imported: c.commit ? added.length : 0 };
}
function rate({ s }: Context, { data: d }: Input<'rate'>) {
  known(s.partners, [d.partnerId], 'shipping partner');
  known(s.zones, [d.zoneId], 'shipping zone');
  known(warehouse.dispatchNetwork().warehouses, [d.warehouseId], 'warehouse');
  const partner = s.partners.find((p) => p.id === d.partnerId);
  check(
    !partner || !d.service || partner.services.includes(d.service),
    partner?.name + ' does not offer ' + d.service + '.',
  );
  check(
    d.active || s.settings.defaultRateId !== d.id,
    'Choose another default rate before you deactivate this one.',
  );
  const conflict = s.rates.find(
    (r) =>
      r.id !== d.id &&
      r.active &&
      d.active &&
      r.priority === d.priority &&
      sameScope(r, d) &&
      (!r.to || r.to >= d.from) &&
      (!d.to || d.to >= r.from),
  );
  check(
    !conflict,
    'This rate conflicts with ' + conflict?.name + '. Change the scope, dates or priority.',
  );
  const row = stamped(s.rates, d, 'rate');
  note(s, d.id ? 'Rate Updated' : 'Rate Created', row.name);
  return row.id;
}

function checkSlot(s: Store, date: string) {
  const start = today();
  const { pickupCutoff, pickupDays } = s.settings;
  check(
    date >= start && date <= shiftDay(start, pickupDays),
    'Choose a pickup date within the next ' + pickupDays + ' days.',
  );
  const clock = new Date(now()).toTimeString().slice(0, 5);
  check(
    date > start || clock < pickupCutoff,
    "Today's " + pickupCutoff + ' pickup cutoff has passed. Choose a later date.',
  );
}
function pickup(x: Context, c: Input<'pickup'>) {
  const { s } = x;
  check(new Set(c.shipmentIds).size === c.shipmentIds.length, 'Choose distinct shipments.');
  const list = c.shipmentIds.map((id) => shipmentOf(x, id));
  const [first] = list;
  checkSlot(s, c.date);
  for (const t of list) {
    check(!pickupOf(s, t.id), t.id + ' already has an active pickup.');
    check(t.status === 'Awaiting Pickup', t.id + ' is not awaiting pickup.');
    check(
      t.warehouseId === first.warehouseId && t.partnerId === first.partnerId,
      'One pickup needs a single warehouse and shipping partner.',
    );
    if (s.settings.requirePacked) {
      const ids = t.items.map((i) => i.taskId);
      const packing = orderOf(x, t.orderId).shipments.find(
        (k) => ids.includes(k.id) && !['Packed', 'Ready for Dispatch'].includes(k.stage),
      );
      check(!packing, 'Finish packing ' + t.id + ' in the warehouse first.');
    }
  }
  const p: Pickup = {
    id: uid('PKP'),
    shipmentIds: c.shipmentIds,
    warehouseId: first.warehouseId,
    warehouse: first.warehouse,
    sellers: [...new Set(list.map((t) => t.store))],
    partnerId: first.partnerId,
    partner: first.partner,
    address: warehouseAddress(first.warehouseId),
    date: c.date,
    window: c.window,
    collector: c.collector,
    packages: sum(list, (t) => t.packages.length),
    status: c.collector ? 'Assigned' : 'Scheduled',
    pickedAt: '',
    reason: '',
    history: [],
    notes: c.notes,
    createdAt: now(),
    updatedAt: now(),
  };
  s.pickups.unshift(p);
  for (const t of list)
    advance(x, t, 'Pickup Scheduled', { description: c.date + ', ' + c.window, reference: p.id });
  return p.id;
}
function movePickup(s: Store, p: Pickup, status: Pickup['status'], description = '') {
  note(s, 'Pickup ' + status, p.id, { description, previous: p.status, next: status });
  p.status = status;
  p.updatedAt = now();
}
const waiting = (s: Store, id: string) => {
  const p = find(s.pickups, id, 'Pickup');
  check(activePickup(p), 'This pickup is already ' + p.status.toLowerCase() + '.');
  return p;
};
function picked(x: Context, c: Input<'picked'>) {
  const p = waiting(x.s, c.id);
  check(p.status !== 'Failed', 'Reschedule the failed pickup first.');
  check(p.collector, 'Assign a mock collector first.');
  check(c.confirmed || !x.s.settings.confirmPickup, 'Confirm the package hand-over.');
  check(c.packages === p.packages, 'Count all ' + p.packages + ' packages before confirming.');
  movePickup(x.s, p, 'Picked Up', p.collector);
  p.pickedAt = now();
  for (const id of p.shipmentIds) {
    const { reference } = mockProvider.acknowledge('pickup', id);
    advance(x, shipmentOf(x, id), 'Picked Up', {
      description: 'Collected by ' + p.collector,
      reference,
      source: 'Mock provider',
    });
  }
}

function closeAssignment(s: Store, a: Assignment, status: Assignment['status'], reason = '') {
  note(s, 'Assignment ' + status, a.id, {
    shipmentId: a.shipmentId,
    description: reason,
    previous: a.status,
    next: status,
  });
  a.status = status;
  a.updatedAt = now();
  if (status === 'Completed') a.completedAt = a.updatedAt;
  if (reason) a.history.push({ from: a.assignee, to: '', reason, at: a.updatedAt });
}
export const activeCount = (s: Store, agentId: string) =>
  s.assignments.filter((a) => a.agentId === agentId && activeAssignment(a)).length;
/** Returns the assignee. An empty agent means that the partner delivers with its own carrier. */
function assignee(s: Store, t: Shipment, agentId: string) {
  const partner = s.partners.find((p) => p.id === t.partnerId);
  if (!agentId) {
    check(partner, 'This shipment has no recorded partner. Choose a delivery agent.');
    return { type: 'Carrier' as const, agentId: '', assignee: partner.name };
  }
  check(
    !partner || partner.type === 'Platform-owned' || partner.hybrid,
    partner?.name +
      ' delivers with its own carrier. Enable hybrid delivery to use platform agents.',
  );
  const free = s.agents
    .filter(
      (a) =>
        a.status === 'Available' &&
        (!a.zoneIds.length || !t.zoneId || a.zoneIds.includes(t.zoneId)) &&
        activeCount(s, a.id) < s.settings.maximumActive,
    )
    .sort((a, b) => activeCount(s, a.id) - activeCount(s, b.id));
  const agent = agentId === 'auto' ? free[0] : free.find((a) => a.id === agentId);
  check(agent, 'This agent is off duty, outside the zone or at the active delivery limit.');
  return { type: 'Delivery Agent' as const, agentId: agent.id, assignee: agent.name };
}
function assign(x: Context, c: Input<'assign'>) {
  const { s } = x;
  const t = shipmentOf(x, c.shipmentId);
  check(!assignmentOf(s, t.id), t.id + ' already has an active assignment. Reassign it instead.');
  check(
    t.status !== 'Draft' && isOpen(t.status) && t.status !== 'Delivery Failed',
    'This shipment cannot be assigned while it is ' + t.status.toLowerCase() + '.',
  );
  check(c.expected >= today(), 'Choose today or a later delivery date.');
  const a: Assignment = {
    id: uid('ASG'),
    shipmentId: t.id,
    ...assignee(s, t, c.agentId),
    by: actor,
    expected: c.expected,
    status: 'Assigned',
    acceptedAt: '',
    completedAt: '',
    history: [],
    createdAt: now(),
    updatedAt: now(),
  };
  s.assignments.unshift(a);
  note(s, 'Delivery Agent Assigned', a.id, {
    shipmentId: t.id,
    description: a.assignee,
    next: 'Assigned',
  });
  return a.id;
}
function reassign(x: Context, c: Input<'reassign'>) {
  const a = find(x.s.assignments, c.id, 'Assignment');
  check(
    ['Assigned', 'Accepted', 'Reassigned', 'Failed'].includes(a.status),
    'This assignment cannot be reassigned while it is ' + a.status.toLowerCase() + '.',
  );
  const next = assignee(x.s, shipmentOf(x, a.shipmentId), c.agentId);
  check(next.assignee !== a.assignee, 'Choose a different agent.');
  a.history.push({ from: a.assignee, to: next.assignee, reason: c.reason, at: now() });
  note(x.s, 'Delivery Reassigned', a.id, {
    shipmentId: a.shipmentId,
    description: c.reason,
    previous: a.assignee,
    next: next.assignee,
  });
  Object.assign(a, next, { status: 'Reassigned', acceptedAt: '', updatedAt: now() });
}

function track(x: Context, c: Input<'track'>) {
  const { s } = x;
  check(s.settings.mockTracking, 'Mock tracking updates are disabled in settings.');
  const t = shipmentOf(x, c.id);
  const repeated =
    c.reference &&
    s.shipments
      .flatMap((r) => r.events.map((e) => ({ r, e })))
      .find(({ e }) => e.reference === c.reference);
  if (repeated) {
    check(
      repeated.r === t && repeated.e.type === c.status,
      'This provider reference is already used by ' + repeated.r.id + '.',
    );
    return;
  }
  check(
    nextEvents(t).includes(c.status),
    'A shipment that is ' + t.status.toLowerCase() + ' cannot record ' + c.status + '.',
  );
  const a = assignmentOf(s, t.id);
  if (c.status === 'Out for Delivery') {
    check(a?.status === 'Accepted', 'Assign the delivery and accept it before it goes out.');
    a.status = 'In Progress';
    a.updatedAt = now();
  }
  advance(x, t, c.status, {
    location: c.location,
    description: c.description,
    reference: c.reference || mockProvider.acknowledge('tracking', t.id).reference,
    date: c.date || now(),
    source: 'Mock provider',
  });
  if (a && (c.status === 'Lost' || c.status === 'Damaged'))
    closeAssignment(s, a, 'Failed', c.status);
}
function deliver(x: Context, c: Input<'deliver'>) {
  const { s } = x;
  const cfg = s.settings;
  const t = shipmentOf(x, c.id);
  check(
    !t.proof && t.status === 'Out for Delivery',
    'Only an out-for-delivery shipment can be delivered, and only once.',
  );
  check(
    c.units === sum(t.items, (i) => i.quantity),
    'Confirm every delivered unit. Record a failed attempt for a refused delivery.',
  );
  if (c.method === 'Simulated OTP Verification')
    check(c.otp === cfg.otp, 'The simulated OTP does not match.');
  else if (c.method === 'Authorized Manual Confirmation')
    check(c.notes || !cfg.requireProof, 'Explain the manual confirmation.');
  else check(c.media || !cfg.requireProof, 'Enter a mock signature or photo reference.');
  const a = assignmentOf(s, t.id);
  const number = t.attempts.length + 1;
  const { reference } = mockProvider.acknowledge('delivery', t.id);
  advance(x, t, 'Delivered', {
    location: t.city,
    description: c.method,
    reference,
    source: 'Mock provider',
  });
  t.deliveredAt = now();
  t.actualCost = t.quote?.carrier ?? null;
  t.proof = {
    id: uid('POD'),
    assignmentId: a?.id ?? '',
    method: c.method,
    recipient: c.recipient,
    media: c.media,
    notes: c.notes,
    status: 'Confirmed',
    date: t.deliveredAt,
  };
  t.attempts.push({
    id: uid('ATP'),
    assignmentId: a?.id ?? '',
    number,
    date: t.deliveredAt,
    status: 'Delivered',
    reason: '',
    notes: c.notes,
    next: '',
    evidence: t.proof.id,
    by: a?.assignee ?? actor,
  });
  note(s, 'Proof of Delivery Added', t.proof.id, { shipmentId: t.id, description: c.method });
  if (a) closeAssignment(s, a, 'Completed');
  const share = cashShare(readPayments(), s, orderOf(x, t.orderId), t.id);
  if (!share?.due) {
    check(!c.collected, 'No cash is due for this shipment.');
    return;
  }
  check(
    c.collected > 0,
    money(share.due) + ' cash is due. Record a failed attempt when the customer does not pay.',
  );
  // Payment Management reads the saved order, and stays the only ledger for cash.
  saveOrders(x.orders);
  executePayment({
    action: 'collect',
    id: t.orderId,
    amount: c.collected,
    collector: a?.assignee ?? 'Demo Collector',
    reason: c.collectionReason,
    confirmed: c.cashConfirmed,
    key: crypto.randomUUID(),
    shipmentId: t.id,
    due: share.due,
  });
  x.orders = readOrders();
  note(s, 'COD Collected', t.id, { shipmentId: t.id, description: money(c.collected) });
}
function fail(x: Context, c: Input<'fail'>) {
  const { s } = x;
  const t = shipmentOf(x, c.id);
  check(
    t.status === 'Out for Delivery',
    'Only an out-for-delivery shipment can record a failed attempt.',
  );
  check(c.notes || !s.settings.requireFailureNotes, 'Describe the failed attempt.');
  const a = assignmentOf(s, t.id);
  const number = t.attempts.length + 1;
  const status: ShipmentStatus =
    c.reason === 'Package Lost'
      ? 'Lost'
      : c.reason === 'Package Damaged'
        ? 'Damaged'
        : 'Delivery Failed';
  t.attempts.push({
    id: uid('ATP'),
    assignmentId: a?.id ?? '',
    number,
    date: now(),
    status: 'Failed',
    reason: c.reason,
    notes: c.notes,
    next:
      status !== 'Delivery Failed' || number >= s.settings.maximumAttempts
        ? 'Return to origin'
        : c.reason === 'Incorrect Address'
          ? 'Review address, then reschedule'
          : 'Reschedule',
    evidence: c.evidence,
    by: a?.assignee ?? actor,
  });
  if (a) closeAssignment(s, a, 'Failed', c.reason);
  advance(x, t, status, {
    location: t.city,
    description: c.reason + (c.notes ? '. ' + c.notes : ''),
    reference: mockProvider.acknowledge('failure', t.id).reference,
    source: 'Mock provider',
  });
}
function reschedule(x: Context, c: Input<'reschedule'>) {
  const { s } = x;
  const t = s.shipments.find((r) => r.id === c.id || r.attempts.some((a) => a.id === c.id));
  check(t, 'Failed delivery not found.');
  const { reattempt, maximumAttempts, rescheduleDays } = s.settings;
  check(reattempt, 'Reattempts are disabled in settings.');
  check(t.status === 'Delivery Failed', 'Only a failed delivery can be rescheduled.');
  check(
    t.attempts.length < maximumAttempts,
    'The maximum of ' + maximumAttempts + ' attempts is reached. Return the shipment to origin.',
  );
  const start = today();
  check(
    c.date > start && c.date <= shiftDay(start, rescheduleDays),
    'Choose a date within the next ' + rescheduleDays + ' days.',
  );
  const a = assignmentOf(s, t.id);
  if (a?.status === 'Failed') {
    a.status = 'Accepted';
    a.expected = c.date;
    a.updatedAt = now();
  }
  t.promised = c.date;
  advance(x, t, 'Delivery Rescheduled', {
    location: t.city,
    description: c.date + '. ' + c.reason,
  });
  return t.id;
}

export const returnSite = (id: string) => {
  const { warehouses, locations } = warehouse.dispatchNetwork();
  const site = warehouses.find((w) => w.id === id && w.active && w.canReceive);
  const receiving = locations.find(
    (l) => l.warehouseId === id && l.type === 'receiving' && l.active && l.stockLocationId,
  );
  check(site && receiving, 'Choose an active return warehouse with a receiving location.');
  return { site, receiving, locations: locations.filter((l) => l.warehouseId === id) };
};
/** Storage for accepted returned stock. A location the units came from is preferred. */
export function returnShelf(warehouseId: string, sellerId: string, used: string[] = []) {
  const { receiving, locations } = returnSite(warehouseId);
  const shelf = locations
    .filter(
      (l) =>
        l.active &&
        l.sellable &&
        l.stockLocationId &&
        l.id !== receiving.id &&
        l.type !== 'receiving' &&
        (!l.sellerId || l.sellerId === sellerId),
    )
    .sort((a, b) => Number(used.includes(b.id)) - Number(used.includes(a.id)))[0];
  check(shelf, 'The return warehouse has no storage location for accepted stock.');
  return shelf;
}
function rto(x: Context, c: Input<'rto'>) {
  const { s } = x;
  const cfg = s.settings;
  check(cfg.rto, 'Return to origin is disabled in settings.');
  const t = shipmentOf(x, c.shipmentId);
  check(
    ['Delivery Failed', 'Lost', 'Damaged'].includes(t.status),
    'Only a failed, lost or damaged shipment can return to origin.',
  );
  check(
    c.reason !== 'Maximum Delivery Attempts Reached' || t.attempts.length >= cfg.maximumAttempts,
    'The shipment still has delivery attempts left.',
  );
  check(
    t.outbounds.length,
    'This shipment has no warehouse dispatch record, so stock cannot be returned.',
  );
  const p = s.partners.find((r) => r.id === t.partnerId);
  check(
    !p || p.reverse || t.status !== 'Delivery Failed',
    p?.name + ' does not support reverse delivery.',
  );
  const { site, receiving } = returnSite(c.warehouseId);
  const items = new Map<string, Rto['items'][number]>();
  for (const i of t.items) {
    const row = items.get(i.skuId) ?? {
      skuId: i.skuId,
      sku: i.sku,
      name: i.name,
      expected: 0,
      received: 0,
      accepted: 0,
      damaged: 0,
      missing: 0,
    };
    row.expected += i.quantity;
    items.set(i.skuId, row);
  }
  const r: Rto = {
    id: uid('RTO'),
    shipmentId: t.id,
    orderId: t.orderId,
    sellerOrderId: t.sellerOrderId,
    sellerId: t.sellerId,
    originWarehouseId: t.warehouseId,
    warehouseId: site.id,
    warehouse: site.name,
    locationId: receiving.id,
    reason: c.reason,
    notes: c.notes,
    items: [...items.values()],
    cost: t.quote?.carrier ?? 0,
    inspection: 'Not Started',
    status: cfg.requireRtoApproval ? 'Requested' : 'Initiated',
    inboundId: '',
    restocked: false,
    discrepancy: '',
    resolution: '',
    refundId: '',
    receivedAt: '',
    completedAt: '',
    createdAt: now(),
    updatedAt: now(),
  };
  s.rtos.unshift(r);
  const a = assignmentOf(s, t.id);
  if (a) closeAssignment(s, a, 'Cancelled', 'Returned to origin');
  advance(x, t, 'RTO Initiated', { location: t.city, description: c.reason, reference: r.id });
  return r.id;
}
function moveRto(s: Store, r: Rto, status: Rto['status'], description = '') {
  note(s, 'RTO ' + status, r.id, {
    shipmentId: r.shipmentId,
    description,
    previous: r.status,
    next: status,
  });
  r.status = status;
  r.updatedAt = now();
}
const rtoOf = (x: Context, id: string, ...allowed: Rto['status'][]) => {
  const r = find(x.s.rtos, id, 'RTO');
  check(
    allowed.includes(r.status),
    'This step is not available while the RTO is ' + r.status.toLowerCase() + '.',
  );
  return r;
};
function rtoDispatch(x: Context, { id }: Input<'rtoDispatch'>) {
  const r = rtoOf(x, id, 'Approved', 'Initiated');
  const t = shipmentOf(x, r.shipmentId);
  const { receiving } = returnSite(r.warehouseId);
  const used = t.outbounds.map((o) => warehouse.outboundDetail(o).lines[0].locationId);
  const shelf = returnShelf(r.warehouseId, r.sellerId, used);
  r.inboundId = warehouse.createInbound({
    warehouseId: r.warehouseId,
    sellerId: r.sellerId || null,
    type: 'return',
    sourceReference: r.id,
    transferId: null,
    expectedAt: shiftDay(today(), 5),
    lines: r.items.map((i) => ({
      skuId: i.skuId,
      expected: i.expected,
      received: 0,
      accepted: 0,
      damaged: 0,
      rejected: 0,
      putAway: 0,
      receivingLocationId: receiving.id,
      destinationLocationId: shelf.id,
      unitCostMinor: null,
    })),
    notes: 'Return to origin of ' + t.id,
  }).id;
  moveRto(x.s, r, 'In Transit');
  advance(x, t, 'RTO In Transit', {
    location: t.city,
    description: 'Returning to ' + r.warehouse,
    reference: mockProvider.acknowledge('rto', t.id).reference,
    source: 'Mock provider',
  });
}
/** Every SKU of the return must be counted once. */
function counts<T extends { skuId: string }>(r: Rto, lines: T[]) {
  check(
    lines.length === r.items.length && r.items.every((i) => lines.some((l) => l.skuId === i.skuId)),
    'Count every returned SKU once.',
  );
  return r.items.map((item) => ({ item, line: lines.find((l) => l.skuId === item.skuId)! }));
}
function rtoReceive(x: Context, c: Input<'rtoReceive'>) {
  const { s } = x;
  const r = rtoOf(x, c.id, 'In Transit');
  const rows = counts(r, c.lines);
  for (const { item, line } of rows) {
    check(
      line.quantity <= item.expected,
      'Received units cannot exceed the ' + item.expected + ' expected.',
    );
    item.received = line.quantity;
    item.missing = item.expected - line.quantity;
  }
  const missing = sum(r.items, (i) => i.missing);
  check(!missing || c.reason, 'Explain the ' + missing + ' missing units.');
  warehouse.arriveInbound(
    r.inboundId,
    c.lines.map((l) => ({ skuId: l.skuId, received: l.quantity })),
  );
  r.receivedAt = now();
  if (missing) r.discrepancy = missing + ' missing. ' + c.reason;
  const t = shipmentOf(x, r.shipmentId);
  advance(x, t, 'RTO Received', {
    location: r.warehouse,
    description: missing ? r.discrepancy : 'All units received',
  });
  t.actualCost = (t.quote?.carrier ?? 0) + r.cost;
  const received = sum(r.items, (i) => i.received);
  r.inspection = 'Pending';
  moveRto(
    s,
    r,
    received && s.settings.rtoInspection ? 'Inspection Pending' : 'Received',
    r.discrepancy,
  );
  if (!received || !s.settings.rtoInspection)
    inspect(
      x,
      r,
      r.items.map((i) => ({ skuId: i.skuId, accepted: i.received, damaged: 0 })),
    );
}
function inspect(x: Context, r: Rto, lines: Input<'rtoInspect'>['lines']) {
  for (const { item, line } of counts(r, lines)) {
    check(
      line.accepted + line.damaged === item.received,
      'Accepted and damaged units must equal the ' + item.received + ' received.',
    );
    Object.assign(item, { accepted: line.accepted, damaged: line.damaged });
  }
  warehouse.inspectInbound(
    r.inboundId,
    lines.map((l) => ({ ...l, rejected: 0 })),
  );
  r.inspection = 'Completed';
  const damaged = sum(r.items, (i) => i.damaged);
  if (damaged) r.discrepancy = [damaged + ' damaged.', r.discrepancy].filter(Boolean).join(' ');
  const nothing = !sum(r.items, (i) => i.received);
  moveRto(x.s, r, nothing ? 'Exception' : 'Inspected', r.discrepancy);
  if (nothing) r.restocked = true;
  else if (x.s.settings.restock) restock(x, r);
}
function restock(x: Context, r: Rto) {
  check(!r.restocked, 'These units are already restocked.');
  const { locations } = returnSite(r.warehouseId);
  const quarantine = locations.some((l) => l.type === 'quarantine' && l.stockLocationId);
  warehouse.putawayInbound(
    r.inboundId,
    // Without a quarantine location, damaged units stay unavailable in the receiving area.
    r.items.map((i) => ({
      skuId: i.skuId,
      acceptedQuantity: i.accepted,
      damagedQuantity: quarantine ? i.damaged : 0,
    })),
  );
  r.restocked = true;
  note(x.s, 'Stock Restocked', r.inboundId, {
    shipmentId: r.shipmentId,
    description: sum(r.items, (i) => i.accepted) + ' units available again',
  });
  if (r.discrepancy) moveRto(x.s, r, 'Partially Restocked', r.discrepancy);
  else complete(x, r, '');
}
function complete(x: Context, r: Rto, resolution: string) {
  check(r.restocked, 'Restock the accepted units first.');
  check(
    resolution || !r.discrepancy || !x.s.settings.requireResolution,
    'Describe how the discrepancy was resolved.',
  );
  const t = shipmentOf(x, r.shipmentId);
  r.resolution = resolution;
  r.completedAt = now();
  r.refundId = returnTasks(
    x.orders,
    r.orderId,
    t.items.map((i) => i.taskId),
    r.id,
  );
  moveRto(x.s, r, 'Completed', resolution);
}

function run(x: Context, c: Command): Outcome {
  const { s } = x;
  const done = (id: string | void) => ({ id: id || ('id' in c ? c.id : '') });
  switch (c.action) {
    case 'create':
      return done(create(x, c));
    case 'submit': {
      const t = shipmentOf(x, c.id);
      check(t.status === 'Draft', 'Only a draft can be submitted.');
      return done(submit(x, t));
    }
    case 'cancel':
      return done(cancel(x, c));
    case 'partner':
      return done(partner(x, c));
    case 'zone':
      return done(zone(x, c));
    case 'rule':
      return done(rule(x, c));
    case 'rules':
      return done(rules(x, c));
    case 'import':
      return importRules(s, c);
    case 'rate':
      return done(rate(x, c));
    case 'pickup':
      return done(pickup(x, c));
    case 'collector': {
      const p = waiting(s, c.id);
      check(p.status !== 'Failed', 'Reschedule the failed pickup first.');
      p.collector = c.collector;
      return done(movePickup(s, p, 'Assigned', c.collector));
    }
    case 'picked':
      return done(picked(x, c));
    case 'pickupFailed': {
      const p = waiting(s, c.id);
      check(p.status !== 'Failed', 'This pickup already failed.');
      p.reason = c.reason;
      return done(movePickup(s, p, 'Failed', c.reason));
    }
    case 'pickupLater': {
      const p = waiting(s, c.id);
      checkSlot(s, c.date);
      p.history.push({ date: p.date, window: p.window, reason: c.reason, at: now() });
      Object.assign(p, { date: c.date, window: c.window, reason: c.reason });
      return done(movePickup(s, p, 'Rescheduled', c.reason));
    }
    case 'pickupCancel': {
      const p = waiting(s, c.id);
      p.reason = c.reason;
      movePickup(s, p, 'Cancelled', c.reason);
      for (const id of p.shipmentIds)
        advance(x, shipmentOf(x, id), 'Awaiting Pickup', {
          description: 'Pickup cancelled. ' + c.reason,
        });
      return done();
    }
    case 'assign':
      return done(assign(x, c));
    case 'accept': {
      const a = find(s.assignments, c.id, 'Assignment');
      check(
        ['Assigned', 'Reassigned'].includes(a.status),
        'This assignment is already ' + a.status.toLowerCase() + '.',
      );
      note(s, 'Delivery Accepted', a.id, {
        shipmentId: a.shipmentId,
        description: a.assignee,
        previous: a.status,
        next: 'Accepted',
      });
      a.status = 'Accepted';
      a.acceptedAt = a.updatedAt = now();
      return done();
    }
    case 'reassign':
      return done(reassign(x, c));
    case 'unassign': {
      const a = find(s.assignments, c.id, 'Assignment');
      check(
        activeAssignment(a) && a.status !== 'In Progress',
        'This assignment is in progress or closed.',
      );
      return done(closeAssignment(s, a, 'Cancelled', c.reason));
    }
    case 'track':
      return done(track(x, c));
    case 'deliver':
      return done(deliver(x, c));
    case 'fail':
      return done(fail(x, c));
    case 'reschedule':
      return done(reschedule(x, c));
    case 'exception': {
      const t = shipmentOf(x, c.id);
      const id = issue(orderOf(x, t.orderId), c.kind, c.description, c.severity, t.items[0].taskId);
      note(s, 'Exception Reported', id, {
        shipmentId: t.id,
        description: c.kind + '. ' + c.description,
      });
      return done(id);
    }
    case 'rto':
      return done(rto(x, c));
    case 'rtoApprove':
      return done(moveRto(s, rtoOf(x, c.id, 'Requested'), 'Approved'));
    case 'rtoDispatch':
      return done(rtoDispatch(x, c));
    case 'rtoReceive':
      return done(rtoReceive(x, c));
    case 'rtoInspect':
      return done(inspect(x, rtoOf(x, c.id, 'Inspection Pending'), c.lines));
    case 'rtoRestock':
      return done(restock(x, rtoOf(x, c.id, 'Inspected')));
    case 'rtoComplete':
      return done(complete(x, rtoOf(x, c.id, 'Partially Restocked', 'Exception'), c.resolution));
    case 'rtoCancel': {
      const r = rtoOf(x, c.id, 'Requested', 'Approved', 'Initiated');
      const t = shipmentOf(x, r.shipmentId);
      moveRto(s, r, 'Cancelled', c.reason);
      return done(
        advance(x, t, t.events.at(-1)!.previous as ShipmentStatus, {
          location: t.city,
          description: 'RTO cancelled. ' + c.reason,
        }),
      );
    }
    case 'settings': {
      const next = settingsSchema.parse(c.settings);
      check(
        s.partners.some((p) => p.active && p.id === next.defaultPartnerId),
        'Choose an active default partner.',
      );
      check(
        s.rates.some((r) => r.active && r.id === next.defaultRateId),
        'Choose an active default rate.',
      );
      returnSite(next.returnWarehouseId);
      s.settings = next;
      note(s, 'Settings Updated', 'Shipping settings');
      return done();
    }
  }
}
/** Runs commands on one snapshot. Every store is restored when one of them fails. */
export function executeAll<T>(work: (run: (c: Command) => Outcome, x: Context) => T): T {
  return transaction(() => {
    const x: Context = { s: readShipping(), orders: readOrders() };
    const before = JSON.stringify(x.orders);
    const result = work((c) => run(x, commandSchema.parse(c)), x);
    // An unchanged order store keeps its version, so cached projections stay valid.
    if (JSON.stringify(x.orders) !== before) saveOrders(x.orders);
    saveShipping(x.s);
    return result;
  });
}
export const executeShipping = (command: unknown) =>
  executeAll((perform) => perform(commandSchema.parse(command)));
