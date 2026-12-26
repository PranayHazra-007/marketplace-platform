import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import type { CheckInput, Parcel, Service } from '@/modules/admin/shipping/shared/domain';
import { mockProvider } from '@/modules/admin/shipping/shared/provider';
import {
  check,
  money,
  portion,
  progress,
  sum,
  type Item,
  type Order,
  type Store as OrderStore,
} from '@/modules/admin/orders/shared/domain';
import { listEarnings } from '@/modules/admin/sellers/shared/services/repository';
import type { Store as PaymentStore } from '@/modules/admin/payments/shared/domain';
import {
  addValues,
  assertMove,
  checklist,
  closed,
  collectable,
  commandSchema,
  disputeTransitions,
  eligibilitySchema,
  entitled,
  failed,
  held,
  issued,
  lineValue,
  overlaps,
  pickupTransitions,
  replacementTransitions,
  resellable,
  reviewable,
  sellerFault,
  transitions,
  usedUnits,
  type Activity,
  type Adjustment,
  type AdjustmentType,
  type Can,
  type Command,
  type Disposition,
  type Eligibility,
  type EligibilityCheck,
  type EligibilityInput,
  type EligibleItem,
  type Inspection,
  type Pickup,
  type PickupEvent,
  type PickupStatus,
  type PolicyInput,
  type Replacement,
  type RefundMode,
  type RefundQuote,
  type ReplacementStatus,
  type ReturnItem,
  type ReturnRequest,
  type ReturnStatus,
  type ReversePartner,
  type Store,
} from '@/modules/admin/returns-refunds/shared/domain';
import {
  classifyInboundInventory,
  moveInventory,
} from '@/modules/admin/inventory/shared/services/repository';
import * as warehouse from '@/modules/admin/warehouses/shared/services/repository';
import { now } from './clock';
import { commit } from './customer-actions';
import { customerData } from './customers';
import { log, transaction } from './order-actions';
import { catalog } from './order-catalog';
import { syncOrder } from './promotion-actions';
import { readOrders, saveOrders } from './order-store';
import { record, refundDue, requirements, sync } from './payment-ledger';
import {
  allocateRefund,
  cancelRefund,
  payable,
  requirementOf,
  retryRefund,
  saveReview,
  settleRefund,
  startRefund,
} from './payment-refunds';
import { readPayments, savePayments } from './payment-store';
import { policyFor, readReturns, saveReturns } from './returns-store';
import { returnShelf, returnSite } from './shipping-actions';
import { readShipping } from './shipping-store';

const actor = 'Super Admin';
const today = () => todayKey(new Date(now()));
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
/** One snapshot of the three stores. It is saved once, after every rule has passed. */
export type Context = { s: Store; orders: OrderStore; p: PaymentStore };
type Input<A extends Command['action']> = Extract<Command, { action: A }>;

function find<T extends { id: string }>(rows: T[], id: string, label: string) {
  const row = rows.find((x) => x.id === id);
  check(row, label + ' not found.');
  return row;
}
const orderOf = (x: Pick<Context, 'orders'>, id: string): Order => {
  const o = x.orders.orders.find((r) => r.id === id);
  check(o, 'Order not found, or it is an imported read-only order.');
  return o;
};
const itemOf = (o: Order, id: string): Item => find(o.items, id, 'Order item');
export const returnOf = (s: Store, id: string) => {
  const r = s.returns.find((t) => t.id === id);
  check(r, 'Return not found, or it is an imported read-only record.');
  return r;
};
function note(
  s: Store,
  type: string,
  reference: string,
  {
    r,
    orderId = r?.orderId ?? '',
    description = '',
    previous = '',
    next = '',
  }: {
    r?: ReturnRequest;
    orderId?: string;
    description?: string;
    previous?: string;
    next?: string;
  } = {},
) {
  const row: Activity = {
    id: uid('ACT'),
    returnId: r?.id ?? '',
    orderId,
    reference,
    type,
    description,
    previous,
    next,
    by: actor,
    date: now(),
  };
  s.activity.push(row);
}
/** The only place that changes a return status. */
function move(x: Context, r: ReturnRequest, status: ReturnStatus, description = '') {
  assertMove(transitions, r.status, status);
  note(x.s, 'Return ' + status, r.id, { r, description, previous: r.status, next: status });
  log(orderOf(x, r.orderId), 'Return ' + status, description, r.id, r.status, status);
  r.status = status;
  r.updatedAt = now();
  if (status === 'Completed') r.completedAt = r.updatedAt;
}
const decide = (r: ReturnRequest, type: string, notes: string) =>
  r.decisions.unshift({ id: uid('DEC'), type, status: r.approval, notes, by: actor, date: now() });

// Eligibility

const deliveredAt = (o: Order, itemId: string) =>
  o.shipments
    .filter((t) => t.itemId === itemId && t.stage === 'Delivered')
    .map((t) => t.updated)
    .sort()
    .at(-1) ?? '';
/** Units of a line that were cancelled, or valued by an earlier return. */
function priorUnits(s: Store, o: Order, item: Item, r?: ReturnRequest) {
  const index = r ? s.returns.indexOf(r) : -1;
  const returns = index < 0 ? s.returns : s.returns.slice(0, index);
  return progress(o, item).cancelled + usedUnits({ returns }, o.id, item.id);
}
export function eligibleItem(
  s: Store,
  o: Order,
  item: Item,
  requested: number,
  input: Pick<EligibilityInput, 'reason' | 'resolution'>,
  r?: ReturnRequest,
): EligibleItem {
  const policy =
    r?.items.find((i) => i.itemId === item.id)?.policy ??
    (item.policy
      ? { ...item.policy, source: 'Order snapshot · ' + item.policy.source }
      : policyFor(s, item, o.created));
  const { delivered } = progress(o, item);
  const used = usedUnits(s, o.id, item.id, r?.id);
  const remaining = Math.max(0, delivered - used);
  const date = deliveredAt(o, item.id);
  const until = (days: number) => (date ? shiftDay(todayKey(new Date(date)), days) : '');
  const refund = input.resolution === 'Refund';
  const returnBy = until(policy.returnDays);
  const replaceBy = until(policy.replacementDays);
  const limit = refund ? returnBy : replaceBy;
  // A request that was made in time stays in time while it is reviewed.
  const at = r ? todayKey(new Date(r.createdAt)) : today();
  const checks: EligibilityCheck[] = [
    { name: 'Delivered', ok: delivered > 0, detail: delivered + ' delivered', exempt: false },
    {
      name: 'Units left',
      ok: requested > 0 && requested <= remaining,
      detail: requested + ' requested, ' + remaining + ' of ' + delivered + ' left',
      exempt: false,
    },
    {
      name: 'Returnable product',
      ok: policy.returnable,
      detail: policy.returnable ? policy.source : 'Not returnable under ' + policy.source,
      exempt: true,
    },
    {
      name: refund ? 'Return window' : 'Replacement window',
      ok: !!limit && at <= limit,
      detail: limit ? 'Until ' + limit : 'Starts at delivery',
      exempt: !!date,
    },
    {
      name: 'Accepted reason',
      ok: policy.reasons.includes(input.reason),
      detail: input.reason,
      exempt: true,
    },
    ...(input.resolution === 'Exchange'
      ? [{ name: 'Exchange', ok: policy.exchange, detail: 'Variant exchange', exempt: true }]
      : []),
  ];
  return {
    itemId: item.id,
    sku: item.sku,
    name: item.name,
    delivered,
    used,
    remaining,
    requested,
    deliveredAt: date,
    returnBy,
    replaceBy,
    policy,
    checks,
    value: lineValue(item, priorUnits(s, o, item, r), requested, policy.refundShipping),
  };
}
export function checkEligibility(
  x: Pick<Context, 's' | 'orders'>,
  input: EligibilityInput,
  r?: ReturnRequest,
): Eligibility {
  const { s } = x;
  const cfg = s.settings;
  const o = orderOf(x, input.orderId);
  const lines = input.lines.filter((l) => l.quantity > 0);
  const group = o.items.filter((i) => i.groupId === input.sellerOrderId);
  const total = sum(group, (i) => Math.max(0, progress(o, i).delivered));
  const feature =
    input.resolution === 'Refund'
      ? cfg.refunds
      : cfg.replacements && (input.resolution === 'Exchange' ? cfg.exchange : cfg.sameSku);
  const checks: EligibilityCheck[] = [
    { name: 'Returns enabled', ok: cfg.enabled, detail: 'Return settings', exempt: false },
    {
      name: 'Live order',
      ok: o.source === 'Admin',
      detail: o.source === 'Admin' ? o.id : 'Imported orders are read-only',
      exempt: false,
    },
    {
      name: 'One seller order',
      ok:
        group.length > 0 &&
        lines.every((l) => group.some((i) => i.id === l.itemId)) &&
        new Set(lines.map((l) => l.itemId)).size === lines.length,
      detail: input.sellerOrderId,
      exempt: false,
    },
    { name: 'Items chosen', ok: lines.length > 0, detail: lines.length + ' items', exempt: false },
    {
      name: 'Several items',
      ok: cfg.multipleItems || lines.length <= 1,
      detail: 'Return settings',
      exempt: false,
    },
    {
      name: 'Partial return',
      ok: cfg.partial || sum(lines, (l) => l.quantity) === total,
      detail: 'Return settings',
      exempt: false,
    },
    {
      name: input.resolution + ' available',
      ok: feature,
      detail: 'Return settings',
      exempt: false,
    },
    {
      name: 'Accepted reason',
      ok: cfg.reasons.includes(input.reason),
      detail: input.reason,
      exempt: true,
    },
  ];
  const items = lines
    .filter((l) => group.some((i) => i.id === l.itemId))
    .map((l) => eligibleItem(s, o, itemOf(o, l.itemId), l.quantity, input, r));
  const all = [...checks, ...items.flatMap((i) => i.checks)].filter((c) => !c.ok);
  const window = (days: 'returnBy' | 'replaceBy') =>
    items.length > 0 && items.every((i) => i.policy.returnable && i[days] >= today());
  return {
    eligible: !all.length,
    exemptible: cfg.exceptions && all.length > 0 && all.every((c) => c.exempt),
    refund: cfg.refunds && window('returnBy'),
    replacement: cfg.replacements && cfg.sameSku && window('replaceBy'),
    exchange:
      cfg.replacements &&
      cfg.exchange &&
      window('replaceBy') &&
      items.every((i) => i.policy.exchange),
    evidence: cfg.requireEvidence || items.some((i) => i.policy.evidence),
    checks,
    items,
    estimate: sum(items, (i) => i.value.total),
    date: now(),
  };
}
export const eligibility = (input: unknown) =>
  checkEligibility({ s: readReturns(), orders: readOrders() }, eligibilitySchema.parse(input));
/** SKUs that can replace a delivered item without a price difference. */
export function exchanges(item: Pick<Item, 'productId' | 'skuId' | 'price'>, list = catalog()) {
  const original = list.find((c) => c.skuId === item.skuId);
  const limit = Math.max(item.price, original?.price ?? 0);
  return list.filter((c) => c.productId === item.productId && c.price <= limit);
}

// Requests and approval

function create(x: Context, { draft: d }: Input<'create'>) {
  const { s } = x;
  check(!s.returns.some((r) => r.token === d.token), 'This return is already created.');
  const o = orderOf(x, d.orderId);
  const result = checkEligibility(x, d);
  if (!result.eligible) {
    check(
      d.exception.length >= 3 && result.exemptible,
      failed(result)
        .map((c) => c.name + ': ' + c.detail)
        .join('. ') + '.',
    );
  }
  check(!result.evidence || d.evidence.length, 'The return policy needs customer evidence.');
  const list = d.resolution === 'Exchange' ? catalog() : [];
  if (d.resolution === 'Exchange')
    for (const l of d.lines) {
      const item = itemOf(o, l.itemId);
      const skuId = d.exchangeSkus[l.itemId];
      check(
        skuId && skuId !== item.skuId && exchanges(item, list).some((c) => c.skuId === skuId),
        'Choose another variant of ' + item.name + ' at no extra price.',
      );
    }
  const id = s.settings.referenceFormat.replace('{SEQ}', String(++s.sequence));
  check(!s.returns.some((r) => r.id === id), 'Return reference already exists.');
  const [first] = d.lines.map((l) => itemOf(o, l.itemId));
  const r: ReturnRequest = {
    id,
    token: d.token,
    orderId: o.id,
    sellerOrderId: d.sellerOrderId,
    sellerId: first.sellerId,
    seller: first.seller,
    store: first.store,
    customerId: o.customerId,
    customer: o.customer,
    code: o.code,
    avatar: o.avatar.length < 300 ? o.avatar : '',
    shipments: [
      ...new Set(
        o.shipments
          .filter((t) => t.stage === 'Delivered' && d.lines.some((l) => l.itemId === t.itemId))
          .map((t) => t.shipmentId ?? t.id),
      ),
    ],
    items: result.items.map((e): ReturnItem => {
      const i = itemOf(o, e.itemId);
      return {
        itemId: i.id,
        productId: i.productId,
        skuId: i.skuId,
        sku: i.sku,
        name: i.name,
        variant: i.variant,
        image: i.image.startsWith('data:') ? '' : i.image,
        index: i.index,
        category: i.category,
        categoryId: i.categoryId,
        delivered: e.delivered,
        previous: e.used,
        requested: e.requested,
        approved: 0,
        collected: 0,
        received: 0,
        missing: 0,
        price: i.price,
        value: e.value,
        inspection: null,
        dispositions: [],
        policy: e.policy,
      };
    }),
    reason: d.reason,
    description: d.description,
    notes: d.notes ? [{ id: uid('NOTE'), content: d.notes, by: actor, date: now() }] : [],
    resolution: d.resolution,
    exchangeSkus: d.resolution === 'Exchange' ? d.exchangeSkus : {},
    evidence: d.evidence,
    address: o.shipping,
    city: o.city,
    eligibility: result,
    exception: result.eligible ? '' : d.exception,
    status: 'Requested',
    approval: 'Pending',
    decisions: [],
    withoutReturn: false,
    warehouseId: '',
    inboundId: '',
    requirementId: '',
    disposed: false,
    reviewer: '',
    origin: 'Admin',
    by: actor,
    approvedAt: '',
    completedAt: '',
    createdAt: now(),
    updatedAt: now(),
  };
  s.returns.push(r);
  note(s, 'Return Requested', id, { r, description: d.reason, next: 'Requested' });
  note(s, 'Eligibility Evaluated', id, {
    r,
    description: result.eligible ? 'Eligible' : 'Authorized exception: ' + d.exception,
  });
  log(o, 'Return requested', d.reason, id, '', 'Requested');
  if (!s.settings.adminApproval && result.eligible)
    approve(x, {
      action: 'approve',
      id,
      lines: d.lines,
      notes: 'Approved automatically by the return settings',
      withoutReturn: false,
    });
  return id;
}
const pending = (x: Context, id: string) => {
  const r = returnOf(x.s, id);
  check(reviewable.includes(r.status), 'This return is already ' + r.status.toLowerCase() + '.');
  return r;
};
function approve(x: Context, c: Input<'approve'>) {
  const { s } = x;
  const r = pending(x, c.id);
  const o = orderOf(x, r.orderId);
  check(
    c.lines.every((l) => r.items.some((i) => i.itemId === l.itemId)) &&
      new Set(c.lines.map((l) => l.itemId)).size === c.lines.length,
    'Choose items of this return.',
  );
  const units = (i: ReturnItem) => c.lines.find((l) => l.itemId === i.itemId)?.quantity ?? 0;
  check(sum(r.items, units) > 0, 'Approve at least one unit, or reject the return.');
  const partial = r.items.some((i) => units(i) < i.requested);
  check(!partial || s.settings.partial, 'Partial returns are disabled.');
  for (const i of r.items) {
    const item = itemOf(o, i.itemId);
    const left = progress(o, item).delivered - usedUnits(s, o.id, i.itemId, r.id);
    check(units(i) <= i.requested, 'Approve at most ' + i.requested + ' units of ' + i.sku + '.');
    check(units(i) <= left, 'Only ' + left + ' delivered units of ' + i.sku + ' can be returned.');
  }
  if (c.withoutReturn) {
    check(r.resolution === 'Refund', 'Only a refund can be approved without a return.');
    check(s.settings.exceptions, 'Authorized exceptions are disabled in settings.');
    check(c.notes.length >= 3, 'Explain why the product does not have to come back.');
  }
  for (const i of r.items) {
    i.approved = units(i);
    if (i.approved) {
      const item = itemOf(o, i.itemId);
      i.value = lineValue(item, priorUnits(s, o, item, r), i.approved, i.policy.refundShipping);
    }
  }
  r.approval = partial ? 'Partially Approved' : 'Approved';
  r.reviewer = actor;
  r.approvedAt = now();
  r.withoutReturn = c.withoutReturn;
  decide(r, r.approval, c.notes);
  move(x, r, 'Approved', partial ? 'Partially approved' : c.notes);
  if (c.withoutReturn) {
    r.disposed = true;
    move(x, r, 'Resolution Pending', 'Authorized refund without a return');
    requireReturnRefund(x, r);
    finish(x, r);
    return;
  }
  move(x, r, 'Awaiting Pickup');
  if (r.resolution !== 'Refund' && !s.settings.inspectFirst) createReplacement(x, r);
}
function cancelReturn(x: Context, c: Input<'cancel'>) {
  const r = returnOf(x.s, c.id);
  check(!pickupOf(x.s, r.id), 'Cancel the reverse pickup first.');
  check(!replacementOf(x.s, r.id), 'Cancel the replacement first.');
  check(!r.inboundId, 'The products are already collected. Finish the return instead.');
  move(x, r, 'Cancelled', c.reason);
}

// Reverse pickup

const pickupOf = (s: Store, returnId: string) =>
  s.pickups.find((p) => p.returnId === returnId && !['Cancelled', 'Received'].includes(p.status));
function movePickup(x: Context, p: Pickup, status: PickupStatus, description = '', location = '') {
  assertMove(pickupTransitions, p.status, status);
  const r = returnOf(x.s, p.returnId);
  note(x.s, 'Reverse Pickup ' + status, p.id, { r, description, previous: p.status, next: status });
  p.status = status;
  p.updatedAt = now();
  p.events.push(event(status, description, location || p.address, p.id));
}
const event = (
  type: string,
  description: string,
  location: string,
  source: string,
): PickupEvent => ({
  id: uid('TRK'),
  type,
  location,
  description,
  reference: mockProvider.acknowledge('tracking', source).reference,
  by: actor,
  date: now(),
});
const place = (r: Pick<ReturnRequest, 'address'>) => {
  const a = r.address;
  check(a, 'The order has no customer address.');
  return { pin: a.pin, country: a.country, city: a.city, state: a.state };
};
const defaultParcel: Parcel = {
  type: 'Box',
  grams: 900,
  length: 30,
  width: 20,
  height: 15,
  fragile: false,
};
/** Partners that serve the customer address, checked with the Shipping Management rules. */
export function partnersFor(
  r: Pick<ReturnRequest, 'address' | 'items'>,
  warehouseId: string,
  reverse: boolean,
  parcel = defaultParcel,
): ReversePartner[] {
  const s = readShipping();
  const input: Omit<CheckInput, 'partnerId'> = {
    ...place(r),
    warehouseId,
    service: '',
    method: 'UPI',
    value: sum(r.items, (i) => i.value.total),
    packages: [parcel],
  };
  return s.partners.flatMap((partner) => {
    const result = mockProvider.check(
      { ...s, allowCOD: true },
      { ...input, partnerId: partner.id },
      today(),
    );
    return reverse && !result.reverse
      ? []
      : result.options.map((o) => ({
          partnerId: o.partnerId,
          partner: o.partner,
          service: o.service,
          days: o.days,
          cost: o.quote.carrier,
        }));
  });
}
function slot(date: string) {
  const { pickupDays } = readShipping().settings;
  check(
    date >= today() && date <= shiftDay(today(), pickupDays),
    'Choose a pickup date within the next ' + pickupDays + ' days.',
  );
}
/** The partner registration that Shipping Management uses, with a return prefix. */
function register(partnerId: string, id: string) {
  const s = readShipping();
  const partner = find(s.partners, partnerId, 'Shipping partner');
  const made = mockProvider.register(partner, Number(id.replace(/\D/g, '')), s.settings);
  return { partner: partner.name, awb: 'R' + made.awb, tracking: 'R' + made.tracking };
}
function pickup(x: Context, c: Input<'pickup'>) {
  const { s } = x;
  const r = returnOf(s, c.returnId);
  check(s.settings.reversePickup, 'Reverse pickup is disabled in settings.');
  check(
    r.items.every((i) => !i.approved || i.policy.reversePickup),
    'The return policy does not offer reverse pickup.',
  );
  check(!pickupOf(s, r.id), 'This return already has an active reverse pickup.');
  check(
    ['Awaiting Pickup', 'Exception'].includes(r.status),
    'Approve the return before you schedule a pickup.',
  );
  check(!r.inboundId, 'The products of this return were already collected.');
  slot(c.date);
  const { site } = returnSite(c.warehouseId);
  const option = partnersFor(r, site.id, true, c.parcel).find(
    (o) => o.partnerId === c.partnerId && o.service === c.service,
  );
  check(option, 'This partner cannot collect a return at the customer address.');
  const id = 'RVP-' + (1001 + s.pickups.length + s.replacements.length);
  const a = r.address!;
  const p: Pickup = {
    id,
    returnId: r.id,
    orderId: r.orderId,
    partnerId: option.partnerId,
    service: option.service,
    ...register(option.partnerId, id),
    warehouseId: site.id,
    warehouse: site.name,
    address: [a.line1, a.city, a.pin].filter(Boolean).join(', '),
    date: c.date,
    window: c.window,
    collector: c.collector,
    lines: r.items
      .filter((i) => i.approved)
      .map((i) => ({
        itemId: i.itemId,
        skuId: i.skuId,
        approved: i.approved,
        collected: 0,
        received: 0,
      })),
    cost: option.cost,
    failures: [],
    events: [],
    status: 'Scheduled',
    inboundId: '',
    notes: c.notes,
    createdAt: now(),
    updatedAt: now(),
  };
  s.pickups.push(p);
  r.warehouseId = site.id;
  p.events.push(event('Scheduled', c.date + ', ' + c.window, p.address, p.id));
  note(s, 'Reverse Pickup Created', id, { r, description: p.partner, next: 'Scheduled' });
  if (c.collector) movePickup(x, p, 'Assigned', c.collector);
  if (r.status === 'Exception') move(x, r, 'Awaiting Pickup');
  move(x, r, 'Pickup Scheduled', c.date + ', ' + c.window);
  return id;
}
/** Every line must be counted once. */
function counted<T extends { itemId: string }, L extends { itemId: string }>(
  rows: T[],
  lines: L[],
) {
  check(
    lines.length === rows.length && rows.every((r) => lines.some((l) => l.itemId === r.itemId)),
    'Count every item once.',
  );
  return rows.map((row) => ({ row, line: lines.find((l) => l.itemId === row.itemId)! }));
}
function collect(x: Context, c: Input<'collect'>) {
  const p = find(x.s.pickups, c.id, 'Reverse pickup');
  const r = returnOf(x.s, p.returnId);
  check(collectable.includes(p.status), 'This pickup is ' + p.status.toLowerCase() + '.');
  check(p.collector, 'Assign a mock collector first.');
  for (const { row, line } of counted(p.lines, c.lines)) {
    check(line.quantity <= row.approved, 'Only ' + row.approved + ' units are approved.');
    row.collected = line.quantity;
    r.items.find((i) => i.itemId === row.itemId)!.collected = line.quantity;
  }
  const lines = p.lines.filter((l) => l.collected);
  check(lines.length, 'Collect at least one unit, or record a failed pickup.');
  check(
    c.reason || p.lines.every((l) => l.collected === l.approved),
    'Explain why some units were not collected.',
  );
  const { receiving } = returnSite(p.warehouseId);
  const shelf = returnShelf(p.warehouseId, r.sellerId);
  p.inboundId = r.inboundId = warehouse.createInbound({
    warehouseId: p.warehouseId,
    sellerId: r.sellerId || null,
    type: 'return',
    sourceReference: r.id,
    transferId: null,
    expectedAt: shiftDay(today(), 5),
    lines: lines.map((l) => ({
      skuId: l.skuId,
      expected: l.collected,
      received: 0,
      accepted: 0,
      damaged: 0,
      rejected: 0,
      putAway: 0,
      receivingLocationId: receiving.id,
      destinationLocationId: shelf.id,
      unitCostMinor: null,
    })),
    notes: 'Customer return ' + r.id + ' collected by ' + p.id,
  }).id;
  movePickup(x, p, 'Picked Up', c.reason || 'Collected by ' + p.collector);
  note(x.s, 'Warehouse Inbound Created', r.inboundId, { r, description: p.warehouse });
  move(x, r, 'Picked Up', p.collector);
}
function failPickup(x: Context, c: Input<'fail'>) {
  const p = find(x.s.pickups, c.id, 'Reverse pickup');
  movePickup(x, p, 'Failed', c.reason);
  p.failures.push({ number: p.failures.length + 1, date: now(), reason: c.reason, by: actor });
  if (p.failures.length >= x.s.settings.maximumAttempts)
    move(x, returnOf(x.s, p.returnId), 'Exception', 'Maximum pickup attempts reached');
}
function schedule(x: Context, c: Input<'schedule'>) {
  const p = find(x.s.pickups, c.id, 'Reverse pickup');
  const { rescheduling, maximumAttempts } = x.s.settings;
  check(rescheduling, 'Pickup rescheduling is disabled in settings.');
  check(
    p.failures.length < maximumAttempts,
    'The maximum of ' + maximumAttempts + ' attempts is reached. Cancel this pickup.',
  );
  slot(c.date);
  movePickup(x, p, 'Rescheduled', c.date + ', ' + c.window + '. ' + c.reason);
  Object.assign(p, { date: c.date, window: c.window });
}
function cancelPickup(x: Context, c: Input<'cancelPickup'>) {
  const p = find(x.s.pickups, c.id, 'Reverse pickup');
  const r = returnOf(x.s, p.returnId);
  movePickup(x, p, 'Cancelled', c.reason);
  move(x, r, 'Awaiting Pickup', 'Pickup cancelled. ' + c.reason);
}
function receive(x: Context, c: Input<'receive'>) {
  const { s } = x;
  const p = find(s.pickups, c.id, 'Reverse pickup');
  const r = returnOf(s, p.returnId);
  check(
    p.status === 'Arrived',
    p.status === 'Received'
      ? 'This return was already received.'
      : 'Confirm the arrival at the warehouse first.',
  );
  const rows = counted(
    p.lines.filter((l) => l.collected),
    c.lines,
  );
  for (const { row, line } of rows) {
    check(line.quantity <= row.collected, 'Only ' + row.collected + ' units were collected.');
    row.received = line.quantity;
    const item = r.items.find((i) => i.itemId === row.itemId)!;
    item.received = line.quantity;
    item.missing = row.collected - line.quantity;
  }
  const missing = sum(r.items, (i) => i.missing);
  check(!missing || c.reason, 'Explain the ' + missing + ' missing units.');
  warehouse.arriveInbound(
    p.inboundId,
    rows.map(({ row }) => ({ skuId: row.skuId, received: row.received })),
  );
  const description = missing ? missing + ' missing. ' + c.reason : 'All collected units received';
  movePickup(x, p, 'Received', description, p.warehouse);
  move(x, r, 'Received', description);
  shippingCost(x, r, p);
  const inspection: Inspection = {
    id: 'INS-' + r.id,
    returnId: r.id,
    orderId: r.orderId,
    inboundId: p.inboundId,
    warehouse: p.warehouse,
    status: 'Pending',
    inspector: '',
    checklist: [],
    evidence: [],
    notes: '',
    startedAt: '',
    completedAt: '',
    createdAt: now(),
    updatedAt: now(),
  };
  s.inspections.push(inspection);
  move(x, r, 'Inspection Pending');
  if (!s.settings.inspection && r.items.every((i) => !i.policy.inspection)) {
    // Without inspection the units are accepted, but stock still needs a disposition.
    inspection.status = 'In Progress';
    conclude(x, inspection, r, {
      lines: r.items
        .filter((i) => i.approved)
        .map((i) => ({
          itemId: i.itemId,
          accepted: i.received,
          damaged: 0,
          rejected: 0,
          refundable: i.received,
          condition: 'Opened and Resellable',
          packaging: 'Opened',
          accessories: true,
          serial: 'Not applicable',
          notes: 'Inspection disabled in settings',
        })),
      checklist: [],
      evidence: [],
      notes: 'Accepted without inspection',
    });
  }
}

// Inspection and stock

function inspect(x: Context, c: Input<'inspect'>) {
  const i = find(x.s.inspections, c.id, 'Inspection');
  check(i.status === 'Pending', 'This inspection is already ' + i.status.toLowerCase() + '.');
  i.status = 'In Progress';
  i.inspector = actor;
  i.startedAt = i.updatedAt = now();
  note(x.s, 'Inspection Started', i.id, {
    r: returnOf(x.s, i.returnId),
    previous: 'Pending',
    next: i.status,
  });
}
function conclude(
  x: Context,
  i: Inspection,
  r: ReturnRequest,
  c: Omit<Input<'completeInspection'>, 'action' | 'id'>,
) {
  const { s } = x;
  const cfg = s.settings;
  check(
    i.status === 'In Progress',
    i.completedAt ? 'This inspection is already completed.' : 'Start the inspection first.',
  );
  const o = orderOf(x, r.orderId);
  const rows = counted(
    r.items.filter((t) => t.approved),
    c.lines,
  );
  const rejected = sum(c.lines, (l) => l.rejected);
  check(
    !cfg.requireChecklist || !cfg.inspection || checklist.every((v) => c.checklist.includes(v)),
    'Complete the inspection checklist.',
  );
  check(
    !rejected || !cfg.rejectionEvidence || c.evidence.length || c.notes,
    'Rejected units need evidence or notes.',
  );
  for (const { row, line } of rows) {
    check(
      line.accepted + line.damaged + line.rejected === row.received,
      row.sku +
        ': accepted, damaged and rejected units must equal the ' +
        row.received +
        ' received.',
    );
    check(
      line.refundable <= row.approved,
      row.sku + ': at most ' + row.approved + ' units were approved.',
    );
    check(
      line.refundable === line.accepted || line.notes,
      row.sku + ': explain why the refundable units differ from the accepted units.',
    );
    const { itemId, ...result } = line;
    void itemId;
    row.inspection = result;
    if (line.refundable) {
      const item = itemOf(o, row.itemId);
      row.value = lineValue(
        item,
        priorUnits(s, o, item, r),
        line.refundable,
        row.policy.refundShipping,
      );
    }
    itemOf(o, row.itemId).returned += line.accepted + line.damaged;
  }
  syncOrder(o);
  const received = sum(r.items, (t) => t.received);
  const accepted = sum(c.lines, (l) => l.accepted);
  const status = !received
    ? 'Exception'
    : accepted === received && !r.items.some((t) => t.missing)
      ? 'Passed'
      : accepted
        ? 'Partially Passed'
        : 'Failed';
  note(s, 'Inspection Completed', i.id, {
    r,
    previous: i.status,
    next: status,
    description: c.notes,
  });
  Object.assign(i, {
    status,
    checklist: c.checklist,
    evidence: c.evidence,
    notes: c.notes,
    inspector: i.inspector || actor,
    completedAt: now(),
    updatedAt: now(),
  });
  move(x, r, 'Inspection Completed', status);
  move(x, r, 'Resolution Pending');
  if (!received) {
    warehouse.inspectInbound(r.inboundId, zero(r));
    warehouse.putawayInbound(
      r.inboundId,
      zero(r).map((l) => ({ skuId: l.skuId, acceptedQuantity: 0 })),
    );
    r.disposed = true;
  }
  if (r.resolution === 'Refund') requireReturnRefund(x, r);
  else if (!replacementOf(s, r.id) && sum(r.items, entitled)) createReplacement(x, r);
  finish(x, r);
}
const inboundLines = (r: ReturnRequest) => warehouse.inboundDetail(r.inboundId).lines;
const zero = (r: ReturnRequest) =>
  inboundLines(r).map((l) => ({ skuId: l.skuId, accepted: 0, damaged: 0, rejected: 0 }));
function dispose(x: Context, c: Input<'dispose'>) {
  const { s } = x;
  const r = returnOf(s, c.id);
  check(!r.disposed, 'The stock decision for this return is already recorded.');
  check(
    r.items.some((i) => i.inspection),
    'Complete the inspection first.',
  );
  const units = (i: ReturnItem, match: (d: Disposition) => boolean) =>
    sum(
      c.lines.filter((l) => l.itemId === i.itemId && match(l.disposition)),
      (l) => l.quantity,
    );
  const restock = (d: Disposition) => d === 'Restock as Sellable';
  const rows = r.items.filter((i) => i.received);
  check(
    c.lines.every((l) => rows.some((i) => i.itemId === l.itemId)),
    'Choose received items of this return.',
  );
  for (const i of rows) {
    const good = units(i, restock);
    check(
      units(i, () => true) === i.received,
      'Decide on all ' + i.received + ' units of ' + i.sku + '.',
    );
    if (!good) continue;
    check(
      s.settings.restock && i.policy.restock,
      'The return policy does not allow restocking ' + i.sku + '.',
    );
    check(good <= i.inspection!.accepted, 'Only accepted units of ' + i.sku + ' can be restocked.');
    check(
      resellable.includes(i.inspection!.condition),
      i.sku + ' is "' + i.inspection!.condition + '" and cannot go back to sellable stock.',
    );
  }
  const out = (d: Disposition) => issued.includes(d);
  const site = warehouse.dispatchNetwork();
  const quarantine =
    s.settings.quarantineHeld &&
    site.locations.some(
      (l) =>
        l.warehouseId === r.warehouseId && l.type === 'quarantine' && l.active && l.stockLocationId,
    );
  const plan = inboundLines(r).map((l) => {
    const i = rows.find((t) => t.skuId === l.skuId);
    const accepted = i ? units(i, restock) : 0;
    const rejected = i ? units(i, out) : 0;
    return { skuId: l.skuId, accepted, rejected, damaged: l.received - accepted - rejected };
  });
  // Receipt already added the units as unavailable. This only reclassifies or issues them.
  warehouse.inspectInbound(r.inboundId, plan);
  warehouse.putawayInbound(
    r.inboundId,
    plan.map((l) => ({
      skuId: l.skuId,
      acceptedQuantity: l.accepted,
      damagedQuantity: quarantine ? l.damaged : 0,
    })),
  );
  for (const i of rows) {
    const merged = new Map<Disposition, number>();
    for (const l of c.lines)
      if (l.itemId === i.itemId)
        merged.set(l.disposition, (merged.get(l.disposition) ?? 0) + l.quantity);
    i.dispositions = [...merged].map(([disposition, quantity]) => ({ disposition, quantity }));
    for (const d of i.dispositions)
      note(s, 'Inventory Disposition Recorded', r.inboundId, {
        r,
        description: d.quantity + ' × ' + i.sku + (c.notes ? '. ' + c.notes : ''),
        next: d.disposition,
      });
  }
  r.disposed = true;
  r.updatedAt = now();
  finish(x, r);
}
/** A later decision on units that are still held as unavailable stock. */
function release(x: Context, c: Input<'release'>) {
  const r = returnOf(x.s, c.id);
  const i = r.items.find((t) => t.itemId === c.itemId);
  const row = i?.dispositions.find((d) => d.disposition === c.from);
  check(i && row && held.includes(c.from) && c.to !== c.from, 'Choose units that are still held.');
  check(c.quantity <= row.quantity, 'Only ' + row.quantity + ' units have this status.');
  const inbound = warehouse.inboundDetail(r.inboundId);
  const line = inbound.lines.find((l) => l.skuId === i.skuId)!;
  const { locations } = warehouse.dispatchNetwork();
  const stock = (id: string) => locations.find((l) => l.id === id)!.stockLocationId!;
  const quarantine = locations.find(
    (l) => l.warehouseId === r.warehouseId && l.type === 'quarantine' && l.stockLocationId,
  );
  const locationId =
    inbound.status === 'completed' && quarantine
      ? quarantine.stockLocationId!
      : stock(line.receivingLocationId);
  if (!held.includes(c.to)) {
    const good = c.to === 'Restock as Sellable';
    classifyInboundInventory({
      skuId: i.skuId,
      locationId,
      accepted: good ? c.quantity : 0,
      rejected: good ? 0 : c.quantity,
      reference: inbound.reference,
      inboundId: inbound.id,
    });
    if (good)
      moveInventory({
        skuId: i.skuId,
        fromLocationId: locationId,
        toLocationId: stock(line.destinationLocationId!),
        quantity: c.quantity,
        reference: inbound.reference,
        sourceType: 'warehouse-inbound',
        sourceId: inbound.id,
        reason: 'Held return released. ' + c.reason,
      });
  }
  row.quantity -= c.quantity;
  const target = i.dispositions.find((d) => d.disposition === c.to);
  if (target) target.quantity += c.quantity;
  else i.dispositions.push({ disposition: c.to, quantity: c.quantity });
  i.dispositions = i.dispositions.filter((d) => d.quantity);
  r.updatedAt = now();
  note(x.s, 'Inventory Disposition Changed', r.inboundId, {
    r,
    description: c.quantity + ' × ' + i.sku + '. ' + c.reason,
    previous: c.from,
    next: c.to,
  });
}

// Replacement

const replacementOf = (s: Store, returnId: string) =>
  s.replacements.find((p) => p.returnId === returnId && p.status !== 'Cancelled');
function moveReplacement(x: Context, p: Replacement, status: ReplacementStatus, description = '') {
  assertMove(replacementTransitions, p.status, status);
  const r = returnOf(x.s, p.returnId);
  note(x.s, 'Replacement ' + status, p.id, { r, description, previous: p.status, next: status });
  if (['Dispatched', 'Delivered'].includes(status))
    log(
      orderOf(x, r.orderId),
      'Replacement ' + status.toLowerCase(),
      description,
      p.id,
      p.status,
      status,
    );
  p.status = status;
  p.updatedAt = now();
  p.events.push(event(status, description, p.warehouse || r.city, p.id));
}
function createReplacement(x: Context, r: ReturnRequest, chosen?: Input<'replace'>['lines']) {
  const { s } = x;
  const cfg = s.settings;
  check(cfg.replacements, 'Replacements are disabled in settings.');
  check(!replacementOf(s, r.id), 'This return already has a replacement.');
  const due = r.requirementId && requirementOf(x.p, orderOf(x, r.orderId), r.requirementId);
  check(
    !due || (due.closed && !due.completed),
    'This return already has a refund. The same units cannot be refunded and replaced.',
  );
  check(
    !closed.includes(r.status) && !reviewable.includes(r.status),
    'Only an approved, open return can be replaced.',
  );
  check(
    !cfg.inspectFirst || r.items.some((i) => i.inspection),
    'Inspect the returned products first.',
  );
  const list = catalog();
  const lines =
    chosen ??
    r.items.filter(entitled).map((i) => ({
      itemId: i.itemId,
      skuId: r.exchangeSkus[i.itemId] || i.skuId,
      quantity: entitled(i),
    }));
  check(new Set(lines.map((l) => l.itemId)).size === lines.length, 'Choose each item once.');
  const p: Replacement = {
    id: 'RPL-' + (1001 + s.replacements.length),
    returnId: r.id,
    orderId: r.orderId,
    sellerOrderId: r.sellerOrderId,
    customerId: r.customerId,
    customer: r.customer,
    store: r.store,
    lines: lines.map((l) => {
      const i = r.items.find((t) => t.itemId === l.itemId);
      check(i, 'Choose items of this return.');
      check(
        l.quantity <= entitled(i),
        'Only ' + entitled(i) + ' units of ' + i.sku + ' can be replaced.',
      );
      const same = l.skuId === i.skuId;
      check(
        same ? cfg.sameSku : cfg.exchange,
        (same ? 'Same-SKU' : 'Variant') + ' replacement is disabled.',
      );
      check(
        same || i.policy.exchange,
        'The return policy does not allow an exchange for ' + i.sku + '.',
      );
      const option = exchanges(i, list).find((c) => c.skuId === l.skuId);
      check(option, 'The replacement SKU is not on sale, or it costs more than ' + i.sku + '.');
      return {
        itemId: i.itemId,
        originalSku: i.sku,
        skuId: option.skuId,
        sku: option.sku,
        name: option.name,
        variant: option.variant,
        image: option.image.startsWith('data:') ? '' : option.image,
        index: option.index,
        quantity: l.quantity,
      };
    }),
    status: 'Requested',
    warehouseId: '',
    warehouse: '',
    outboundId: '',
    partner: '',
    service: '',
    awb: '',
    tracking: '',
    cost: 0,
    events: [],
    exception: '',
    completedAt: '',
    createdAt: now(),
    updatedAt: now(),
  };
  s.replacements.push(p);
  if (r.resolution === 'Refund') r.resolution = 'Replacement';
  note(s, 'Replacement Requested', p.id, { r, next: 'Requested' });
  moveReplacement(x, p, 'Approved', 'Return approved. No payment is charged.');
  if (cfg.reserveStock) allocate(x, { action: 'allocate', id: p.id, warehouseId: '' });
  return p.id;
}
function allocate(x: Context, c: Input<'allocate'>) {
  const p = find(x.s.replacements, c.id, 'Replacement');
  check(!p.outboundId, 'Stock is already reserved for this replacement.');
  const list = catalog();
  const sites = p.lines.map((l) => ({
    l,
    sites: (list.find((k) => k.skuId === l.skuId)?.sites ?? []).filter(
      (t) => t.available >= l.quantity && (!c.warehouseId || t.warehouseId === c.warehouseId),
    ),
  }));
  const site = sites[0].sites.find((t) =>
    sites.every((r) => r.sites.some((k) => k.warehouseId === t.warehouseId)),
  );
  if (!site) {
    check(p.status !== 'Awaiting Stock', 'No single warehouse has the stock yet.');
    moveReplacement(x, p, 'Awaiting Stock', 'No single warehouse has the stock');
    return;
  }
  const task = warehouse.createOutbound({
    warehouseId: site.warehouseId,
    sellerId: returnOf(x.s, p.returnId).sellerId || null,
    type: 'other',
    sourceReference: p.id,
    transferId: null,
    assignedStaffId: null,
    packageCount: 1,
    weightKg: null,
    notes: 'Replacement for ' + p.returnId,
    lines: sites.map(({ l, sites: options }) => ({
      skuId: l.skuId,
      locationId: options.find((t) => t.warehouseId === site.warehouseId)!.locationId,
      required: l.quantity,
      allocated: 0,
      picked: 0,
      packed: 0,
      dispatched: 0,
      reservationId: null,
    })),
  });
  warehouse.allocateOutbound(task.id);
  Object.assign(p, {
    outboundId: task.id,
    warehouseId: site.warehouseId,
    warehouse: site.warehouse,
  });
  moveReplacement(x, p, 'Allocated', site.warehouse);
}
function ship(x: Context, c: Input<'ship'>) {
  const p = find(x.s.replacements, c.id, 'Replacement');
  check(p.status === 'Packed', 'Pack the replacement first.');
  const option = partnersFor(returnOf(x.s, p.returnId), p.warehouseId, false).find(
    (o) => o.partnerId === c.partnerId && o.service === c.service,
  );
  check(option, 'This partner does not deliver to the customer address.');
  // Stock leaves here, once. The reservation is fulfilled in the same step.
  warehouse.dispatchOutbound(p.outboundId);
  Object.assign(p, {
    ...register(option.partnerId, p.id),
    service: option.service satisfies Service,
    cost: option.cost,
  });
  moveReplacement(x, p, 'Dispatched', p.partner + ' · ' + p.tracking);
}
function stepReplacement(x: Context, c: Input<'pick' | 'pack' | 'delivered' | 'finish'>) {
  const p = find(x.s.replacements, c.id, 'Replacement');
  if (c.action === 'pick' || c.action === 'pack') {
    assertMove(replacementTransitions, p.status, c.action === 'pick' ? 'Processing' : 'Packed');
    warehouse.processOutbound(
      p.outboundId,
      c.action,
      p.lines.map((l) => ({ skuId: l.skuId, quantity: l.quantity })),
    );
    moveReplacement(x, p, c.action === 'pick' ? 'Processing' : 'Packed');
    return;
  }
  moveReplacement(x, p, c.action === 'delivered' ? 'Delivered' : 'Completed');
  if (c.action === 'finish') {
    p.completedAt = now();
    finish(x, returnOf(x.s, p.returnId));
  }
}
function recover(x: Context, c: Input<'recover'>) {
  const p = find(x.s.replacements, c.id, 'Replacement');
  check(p.status === 'Exception', 'This replacement has no open exception.');
  const last = p.events.filter((e) => e.type !== 'Exception').at(-1)?.type;
  p.exception = '';
  if (last === 'Dispatched' || last === 'Delivered') return moveReplacement(x, p, last, c.reason);
  // Before dispatch the reservation is released, and the stock is allocated again.
  if (p.outboundId) warehouse.cancelOutbound(p.outboundId);
  Object.assign(p, { outboundId: '', warehouse: '', warehouseId: '' });
  moveReplacement(x, p, 'Approved', c.reason);
}
function cancelReplacement(x: Context, c: Input<'cancelReplacement'>) {
  const p = find(x.s.replacements, c.id, 'Replacement');
  const r = returnOf(x.s, p.returnId);
  assertMove(replacementTransitions, p.status, 'Cancelled');
  // A replacement that was lost after dispatch keeps its stock deduction.
  if (p.outboundId && !p.tracking) warehouse.cancelOutbound(p.outboundId);
  moveReplacement(x, p, 'Cancelled', c.reason);
  if (!c.refund) return;
  r.resolution = 'Refund';
  note(x.s, 'Resolution Changed', r.id, { r, previous: 'Replacement', next: 'Refund' });
  if (r.status === 'Resolution Pending') requireReturnRefund(x, r);
}

// Refunds

/** Adds the refund requirement to Payment Management. It moves no money. */
function requireReturnRefund(x: Context, r: ReturnRequest) {
  const { p } = x;
  const o = orderOf(x, r.orderId);
  check(!replacementOf(x.s, r.id), 'This return is already replaced.');
  const old = requirements(p, o).find((q) => q.sourceId === r.id);
  check(!old, 'This return already has a refund requirement.');
  const value = addValues(r.items.filter(entitled).map((i) => i.value));
  if (!value.total) return;
  const id = 'RFR-' + r.id;
  p.requirements.push({
    id,
    source: 'Return',
    sourceId: r.id,
    paymentId: 'PAY-' + o.id,
    orderId: o.id,
    // The returned value lowers what the order costs. Only money above that can go back.
    credit: value.total,
    amount: 0,
    sellerOrderId: r.sellerOrderId,
    status: 'Pending',
    createdAt: now(),
  });
  const row = p.requirements.at(-1)!;
  row.amount = Math.min(value.total, refundDue(p, o));
  r.requirementId = id;
  record(p, o.id, 'Refund Requirement Linked', id, money(row.amount), '', 'Pending Review');
  note(x.s, 'Refund Requested', id, { r, description: money(row.amount), next: 'Pending Review' });
  if (!x.s.settings.refundApproval && row.amount)
    saveReview(p, requirementOf(p, o, id), {
      approved: row.amount,
      reviewer: actor,
      decidedAt: now(),
      reason: 'Approved automatically by the return settings',
    });
  sync(p, o);
}
/** The order behind a requirement or a refund transaction. */
function refundOrder(x: Context, id: string) {
  const t = x.p.transactions.find((r) => r.id === id);
  const o = t
    ? orderOf(x, t.orderId)
    : x.orders.orders.find((r) => requirements(x.p, r).some((q) => q.id === id));
  check(o, 'Refund requirement not found.');
  return { o, id: t?.refund?.requirementId ?? id };
}
function review(
  x: Context,
  c: Input<'approveRefund' | 'rejectRefund' | 'closeRefund' | 'noteRefund'>,
) {
  const { p, s } = x;
  const { o } = refundOrder(x, c.id);
  const q = requirementOf(p, o, c.id);
  const r = s.returns.find((t) => t.requirementId === q.id);
  if (c.action === 'noteRefund') {
    saveReview(p, q, {
      notes: [{ id: uid('NOTE'), content: c.note, by: actor, date: now() }, ...q.notes],
    });
    return;
  }
  check(!q.closed && q.remaining, 'This refund request is already closed.');
  const by = { reviewer: actor, decidedAt: now() };
  let type = 'Refund Approved';
  let text: string;
  if (c.action === 'approveRefund') {
    check(c.amount <= q.amount, 'The maximum refund is ' + money(q.amount) + '.');
    check(
      c.amount > q.approved,
      q.approved
        ? money(q.approved) + ' is already approved. Enter a higher total.'
        : 'Enter a positive amount.',
    );
    check(
      c.amount === q.amount || s.settings.partialRefunds,
      'Partial refunds are disabled in settings.',
    );
    if (q.source === 'Dispute' && q.credit === undefined) {
      // Money above the order value goes back first. Anything more is a credit on the order.
      const own = p.requirements.find((t) => t.id === q.id)!;
      own.credit = 0;
      own.credit = Math.max(0, q.amount - overpaid(x, o, q.remaining));
    }
    text = money(c.amount) + (c.notes ? '. ' + c.notes : '');
    saveReview(p, q, { ...by, approved: c.amount, reason: c.notes });
  } else {
    check(!q.processing, 'Settle or cancel the pending refund transaction first.');
    if (c.action === 'rejectRefund')
      check(!q.completed, 'Money was already refunded. Close the remaining balance instead.');
    else check(q.completed, 'Nothing was refunded yet. Reject the request instead.');
    type = c.action === 'rejectRefund' ? 'Refund Rejected' : 'Refund Balance Closed';
    text = c.reason;
    saveReview(p, q, {
      ...by,
      closed: c.action === 'rejectRefund' ? 'Rejected' : 'Released',
      reason: c.reason,
    });
  }
  const next = requirementOf(p, o, q.id);
  record(p, o.id, type, q.id, text, q.status, next.status);
  note(s, type, q.id, {
    r,
    orderId: o.id,
    description: text,
    previous: q.status,
    next: next.status,
  });
  sync(p, o);
  if (r) finish(x, r);
}
/** Previews a refund with the allocation that the posting will use. Nothing is saved. */
export function refundQuote(input: {
  requirementId: string;
  amount: number;
  mode: RefundMode;
}): RefundQuote {
  const x: Context = { s: readReturns(), orders: readOrders(), p: readPayments() };
  const { o, id } = refundOrder(x, input.requirementId);
  const most = payable(x.p, o, requirementOf(x.p, o, id));
  check(input.amount <= most, 'Only ' + money(most) + ' can be refunded now.');
  return {
    payable: most,
    parts: allocateRefund(x.p, o, input.amount, input.mode).map(
      ({ source, method, captured, available, amount }) => ({
        source,
        method: input.mode === 'Customer Wallet' ? 'Customer Wallet' : method,
        captured,
        available,
        amount,
      }),
    ),
  };
}
const overpaid = (x: Context, o: Order, own: number) => {
  const f = refundFigures(x, o);
  return Math.max(0, f.net - (f.committed - own) - f.obligation);
};
const refundFigures = (x: Context, o: Order) => sync(x.p, o);
function require(x: Context, c: Input<'require'>) {
  const { p } = x;
  const o = orderOf(x, c.orderId);
  check(!p.requirements.some((q) => q.key === c.key), 'This request was already submitted.');
  const f = refundFigures(x, o);
  check(c.amount <= f.refundable, 'Only ' + money(f.refundable) + ' is refundable on this order.');
  const id = uid('RFR');
  p.requirements.push({
    id,
    source: c.kind,
    sourceId: o.id,
    paymentId: 'PAY-' + o.id,
    orderId: o.id,
    amount: c.amount,
    credit: Math.max(0, c.amount - overpaid(x, o, 0)),
    key: c.key,
    reason: c.reason,
    status: 'Pending',
    createdAt: now(),
  });
  record(p, o.id, 'Refund Requirement Linked', id, c.kind + '. ' + c.reason, '', 'Pending Review');
  note(x.s, 'Refund Requested', id, {
    orderId: o.id,
    description: c.reason,
    next: 'Pending Review',
  });
  sync(p, o);
  return id;
}
/** Runs a refund step, then posts everything that depends on the money that really moved. */
function refund(x: Context, c: Input<'refund' | 'settleRefund' | 'retryRefund' | 'cancelRefund'>) {
  const { p, s } = x;
  const found = refundOrder(x, c.action === 'refund' ? c.requirementId : c.id);
  const { o } = found;
  const before = requirementOf(p, o, found.id);
  const r = s.returns.find((t) => t.requirementId === found.id);
  let id = 'id' in c ? c.id : '';
  if (c.action === 'refund') {
    if (r)
      check(
        r.items.every((i) => !i.approved || i.policy.methods.includes(c.mode)),
        'The return policy does not allow ' + c.mode + '.',
      );
    id = startRefund(p, o, c.requirementId, c, s.settings)[0].id;
  } else if (c.action === 'retryRefund') id = retryRefund(p, o, c, s.settings).id;
  else if (c.action === 'settleRefund') settleRefund(p, o, c.id, c.outcome === 'Success');
  else cancelRefund(p, o, c.id, c.reason);
  sync(p, o);
  const after = requirementOf(p, o, found.id);
  const sent = after.completed - before.completed;
  const type = sent
    ? 'Refund Completed'
    : c.action === 'cancelRefund'
      ? 'Refund Cancelled'
      : after.processing
        ? 'Refund Initiated'
        : 'Refund Failed';
  note(s, type, id, {
    r,
    orderId: o.id,
    description: sent ? money(sent) : found.id,
    previous: before.status,
    next: after.status,
  });
  if (sent) {
    log(o, 'Refund completed', money(sent), id, before.status, after.status);
    if (r) {
      adjustSeller(x, r, before.completed, after.completed);
      reverseRewards(x, o, r, id);
      finish(x, r);
    }
  }
  return id;
}

// Seller and reward adjustments

function post(
  x: Context,
  r: ReturnRequest,
  type: AdjustmentType,
  key: string,
  amount: number,
  platform: number,
  reason: string,
  reverses = '',
) {
  const { s } = x;
  if (!r.sellerId || (!amount && !platform)) return '';
  check(!s.adjustments.some((a) => a.key === key), 'This adjustment was already posted.');
  const o = orderOf(x, r.orderId);
  const item = o.items.find((i) => i.groupId === r.sellerOrderId)!;
  const a: Adjustment = {
    id: 'ADJ-' + (1001 + s.adjustments.length),
    key,
    returnId: r.id,
    requirementId: r.requirementId,
    orderId: r.orderId,
    sellerOrderId: r.sellerOrderId,
    sellerId: r.sellerId,
    store: r.store,
    type,
    amount,
    platform,
    rule: item.rule ? item.rule.name + ' (order snapshot)' : 'No commission rule recorded',
    settlement: listEarnings(r.sellerId).some(
      (e) => e.orderReference === r.orderId && e.status === 'settled',
    )
      ? 'After settlement'
      : 'Before settlement',
    reverses,
    reason,
    status: 'Posted',
    by: actor,
    createdAt: now(),
  };
  s.adjustments.push(a);
  note(s, 'Seller Adjustment Posted', a.id, { r, description: type + ' ' + money(amount) });
  return a.id;
}
/** Cumulative shares, so several partial refunds reverse exactly the returned earnings. */
function adjustSeller(x: Context, r: ReturnRequest, before: number, after: number) {
  const { settings: cfg } = x.s;
  const v = addValues(r.items.filter(entitled).map((i) => i.value));
  const step = (part: number) => portion(part, after, v.total) - portion(part, before, v.total);
  const goods = step(v.total - v.shipping);
  const shipping = after - before - goods;
  const fault = sellerFault.includes(r.reason);
  // Goods that came back leave the seller sale. Goods the customer kept can be a platform cost.
  const seller =
    cfg.responsibility === 'By reason'
      ? !r.withoutReturn || fault
      : cfg.responsibility === 'Seller';
  const key = r.requirementId + ':' + after + ':';
  if (seller) {
    post(x, r, 'Seller Gross Earnings Reversal', key + 'gross', -goods, 0, r.reason);
    // The platform paid its share of the discount to the seller for these units.
    const subsidy = step(v.subsidy ?? 0);
    post(x, r, 'Promotion Funding Reversal', key + 'promotion', -subsidy, subsidy, r.reason);
    if (cfg.commissionReversal === 'Proportional') {
      const commission = step(v.commission);
      post(
        x,
        r,
        'Platform Commission Reversal',
        key + 'commission',
        commission,
        -commission,
        r.reason,
      );
      if (r.sellerId) {
        const o = orderOf(x, r.orderId);
        o.commissionReversed = (o.commissionReversed ?? 0) + commission;
      }
    }
  } else
    post(
      x,
      r,
      'Platform-funded Compensation',
      key + 'platform',
      0,
      -goods,
      'Refund without a return',
    );
  if (seller && fault)
    post(x, r, 'Seller-funded Refund', key + 'shipping', -shipping, 0, 'Refunded shipping charge');
  else
    post(
      x,
      r,
      'Platform-funded Compensation',
      key + 'shipping',
      0,
      -shipping,
      'Refunded shipping charge',
    );
}
function shippingCost(x: Context, r: ReturnRequest, p: Pickup) {
  const rule = x.s.settings.shippingResponsibility;
  const seller = rule === 'By reason' ? sellerFault.includes(r.reason) : rule === 'Seller';
  post(
    x,
    r,
    'Eligible Shipping Cost Adjustment',
    p.id + ':cost',
    seller ? -p.cost : 0,
    seller ? 0 : -p.cost,
    'Reverse pickup ' + p.id,
  );
}
function adjust(x: Context, c: Input<'adjust'>) {
  const { s } = x;
  const r = returnOf(s, c.returnId);
  check(r.sellerId, 'This return has no marketplace seller.');
  if (c.type === 'Corrective Adjustment') {
    const old = find(s.adjustments, c.reverses, 'Adjustment to correct');
    check(old.returnId === r.id && !old.reverses, 'Choose an original adjustment of this return.');
    check(
      !s.adjustments.some((a) => a.reverses === old.id),
      'This adjustment is already corrected.',
    );
    if (old.type === 'Platform Commission Reversal') {
      const o = orderOf(x, r.orderId);
      o.commissionReversed = Math.max(0, (o.commissionReversed ?? 0) - old.amount);
    }
    return post(x, r, c.type, c.key, -old.amount, -old.platform, c.reason, old.id);
  }
  check(c.amount, 'Enter an amount other than zero.');
  if (c.type === 'Post-settlement Adjustment') {
    check(s.settings.postSettlement, 'Post-settlement adjustments are disabled in settings.');
    return post(x, r, c.type, c.key, c.amount, -c.amount, c.reason);
  }
  check(c.amount > 0, 'Compensation must be positive.');
  return post(x, r, c.type, c.key, c.amount, -c.amount, c.reason);
}
/** Takes back only the points this order earned, in proportion to the refunded value. */
function reverseRewards(x: Context, o: Order, r: ReturnRequest, reference: string) {
  const { entries } = customerData().state;
  const rows = entries.filter((e) => e.ledger === 'Rewards' && e.customerId === o.customerId);
  const earned = rows.find(
    (e) =>
      e.type === 'Mock purchase reward' &&
      e.reference === o.id &&
      !rows.some((t) => t.reverse === e.id),
  );
  if (!earned) return;
  const prefix = 'RWD-' + o.id + '-';
  const total = sum(o.items, (i) => i.total);
  const done =
    -sum(
      rows.filter((e) => e.reference.startsWith(prefix)),
      (e) => e.amount,
    ) +
    sum(
      x.s.gaps.filter((g) => g.orderId === o.id),
      (g) => g.points,
    );
  const due = portion(earned.amount, Math.min(o.refunded ?? 0, total), total) - done;
  if (due <= 0) return;
  let left = due;
  let reason = 'The customer has already spent the points.';
  const take = Math.min(
    due,
    sum(rows, (e) => e.amount),
  );
  if (take > 0)
    try {
      commit({
        action: 'adjust',
        id: o.customerId,
        data: {
          type: 'Manual debit',
          ledger: 'Rewards',
          amount: take,
          reference: prefix + reference,
          reason: 'Points for returned products',
          notes: r.id,
          expires: '',
        },
      });
      left -= take;
      note(x.s, 'Reward Points Reversed', o.id, { r, description: take + ' points' });
    } catch (e) {
      reason = e instanceof Error ? e.message : reason;
    }
  if (left > 0) {
    x.s.gaps.push({
      id: uid('GAP'),
      returnId: r.id,
      orderId: o.id,
      customerId: o.customerId,
      points: left,
      reason,
      date: now(),
    });
    note(x.s, 'Reward Reversal Unresolved', o.id, { r, description: left + ' points. ' + reason });
  }
}

/** Closes a return when its stock and its refund or replacement are both settled. */
function finish(x: Context, r: ReturnRequest) {
  if (r.status !== 'Resolution Pending' || !r.disposed) return;
  const due = sum(r.items, entitled);
  const rep = replacementOf(x.s, r.id);
  const q = r.requirementId && requirementOf(x.p, orderOf(x, r.orderId), r.requirementId);
  const settled = rep
    ? rep.status === 'Completed'
    : q
      ? !q.remaining
      : !due || (r.resolution === 'Refund' && !addValues(r.items.map((i) => i.value)).total);
  if (settled)
    move(
      x,
      r,
      'Completed',
      rep ? 'Replacement delivered' : q ? 'Refund ' + q.status.toLowerCase() : 'Nothing is owed',
    );
}
function resolve(x: Context, c: Input<'resolve'>) {
  const r = returnOf(x.s, c.id);
  check(
    ['Exception', 'Resolution Pending'].includes(r.status) && !pickupOf(x.s, r.id),
    'Cancel the open pickup, or finish the present step first.',
  );
  check(!r.inboundId || r.disposed, 'Record the stock decision first.');
  check(!replacementOf(x.s, r.id), 'Finish or cancel the replacement first.');
  const q = r.requirementId && requirementOf(x.p, orderOf(x, r.orderId), r.requirementId);
  check(!q || !q.remaining, 'Finish or reject the refund first.');
  move(x, r, 'Completed', c.reason);
}

// Disputes, policies and settings

function dispute(x: Context, c: Input<'dispute'>) {
  const { s } = x;
  const r = returnOf(s, c.returnId);
  check(
    !s.disputes.some((d) => d.returnId === r.id && d.type === c.type && d.status !== 'Closed'),
    'An open dispute of this type already exists.',
  );
  const id = 'RDS-' + (1001 + s.disputes.length);
  s.disputes.push({
    id,
    returnId: r.id,
    orderId: r.orderId,
    customerId: r.customerId,
    customer: r.customer,
    store: r.store,
    type: c.type,
    severity: c.severity,
    description: c.description,
    reviewer: '',
    evidence: c.evidence,
    notes: [],
    resolution: '',
    status: 'Open',
    resolvedAt: '',
    createdAt: now(),
    updatedAt: now(),
  });
  note(s, 'Dispute Created', id, { r, description: c.type, next: 'Open' });
  return id;
}
function updateDispute(x: Context, c: Input<'updateDispute'>) {
  const { s } = x;
  const d = find(s.disputes, c.id, 'Dispute');
  check(d.status !== 'Closed', 'Closed disputes are read-only.');
  const changed = c.status !== d.status;
  if (changed) assertMove(disputeTransitions, d.status, c.status);
  check(c.status === 'Open' || c.reviewer, 'Assign a reviewer.');
  check(
    c.status !== 'Information Required' || !changed || c.note,
    'Say which information is needed.',
  );
  if (changed && c.status === 'Resolved') {
    check(c.resolution, 'Enter resolution notes.');
    d.resolvedAt = now();
  }
  if (c.note) d.notes.unshift({ id: uid('NOTE'), content: c.note, by: actor, date: now() });
  note(s, changed ? 'Dispute ' + c.status : 'Dispute Updated', d.id, {
    r: returnOf(s, d.returnId),
    description: c.note || c.resolution,
    previous: d.status,
    next: c.status,
  });
  Object.assign(d, {
    status: c.status,
    severity: c.severity,
    reviewer: c.reviewer,
    resolution: c.resolution,
    evidence: [...d.evidence, ...c.evidence],
    updatedAt: now(),
  });
}
function checkPolicy(s: Store, d: PolicyInput) {
  const others = s.policies.filter((p) => p.id !== d.id);
  check(!others.some((p) => p.code === d.code), 'Policy code ' + d.code + ' is already used.');
  const clash = others.find((p) => overlaps({ ...d, id: d.id || 'new' }, p));
  check(!clash, 'This policy overlaps ' + clash?.name + '. Change the priority or the dates.');
  check(
    d.id !== s.settings.defaultPolicyId || (d.active && d.scope === 'Default' && !d.to),
    'The default policy must stay active, without an end date.',
  );
}
function policy({ s }: Context, { data: d }: Input<'policy'>) {
  const old = d.id ? find(s.policies, d.id, 'Policy') : undefined;
  checkPolicy(s, d);
  const at = now();
  if (!old) {
    const id = uid('policy').toLowerCase();
    s.policies.push({ ...d, id, versions: [], createdAt: at, updatedAt: at });
    note(s, 'Policy Created', d.code, { next: d.active ? 'Active' : 'Inactive' });
    return id;
  }
  const { versions, createdAt, updatedAt, ...data } = old;
  void updatedAt;
  s.policies[s.policies.indexOf(old)] = {
    ...d,
    versions: [...versions, { data, until: at }],
    createdAt,
    updatedAt: at,
  };
  note(s, 'Policy Updated', d.code, { description: 'Earlier orders keep the previous version' });
  return d.id;
}

/** What an administrator can do next. The engine checks every command again. */
export function abilities(s: Store, r: ReturnRequest): Can {
  const live = s.returns.includes(r);
  const active = pickupOf(s, r.id);
  const rep = replacementOf(s, r.id);
  const inspection = s.inspections.find((i) => i.returnId === r.id);
  return {
    review: live && r.approval === 'Pending' && r.status === 'Requested',
    approve: live && reviewable.includes(r.status),
    respond: live && r.approval === 'Changes Required',
    reopen: live && r.status === 'Rejected',
    cancel:
      live &&
      !active &&
      !rep &&
      !r.inboundId &&
      [...reviewable, 'Awaiting Pickup', 'Exception'].includes(r.status),
    pickup: live && !active && !r.inboundId && ['Awaiting Pickup', 'Exception'].includes(r.status),
    inspect: live && !!inspection && !inspection.completedAt,
    dispose: live && !r.disposed && !!inspection?.completedAt,
    replace:
      live &&
      !rep &&
      !r.requirementId &&
      s.settings.replacements &&
      sum(r.items, entitled) > 0 &&
      !closed.includes(r.status) &&
      !reviewable.includes(r.status) &&
      (!s.settings.inspectFirst || !!inspection?.completedAt),
    resolve:
      live &&
      !active &&
      !rep &&
      (!r.inboundId || r.disposed) &&
      ['Exception', 'Resolution Pending'].includes(r.status),
  };
}

function run(x: Context, c: Command): string {
  const { s } = x;
  const done = (id: string | void) => id || ('id' in c ? c.id : '');
  switch (c.action) {
    case 'create':
      return create(x, c);
    case 'review': {
      const r = pending(x, c.id);
      check(r.status === 'Requested', 'This return is already under review.');
      r.approval = 'Under Review';
      r.reviewer = actor;
      decide(r, 'Review started', '');
      return done(move(x, r, 'Under Review'));
    }
    case 'approve':
      return done(approve(x, c));
    case 'reject': {
      const r = pending(x, c.id);
      r.approval = 'Rejected';
      r.reviewer = actor;
      decide(r, 'Rejected', c.reason);
      return done(move(x, r, 'Rejected', c.reason));
    }
    case 'request': {
      const r = pending(x, c.id);
      check(r.approval !== 'Changes Required', 'Information was already requested.');
      if (r.status === 'Requested') move(x, r, 'Under Review');
      const previous = r.approval;
      r.approval = 'Changes Required';
      r.reviewer = actor;
      decide(r, 'Information requested', c.reason);
      note(s, 'Information Requested', r.id, {
        r,
        description: c.reason,
        previous,
        next: r.approval,
      });
      return done();
    }
    case 'respond': {
      const r = pending(x, c.id);
      check(r.approval === 'Changes Required', 'No information was requested.');
      check(r.evidence.length + c.evidence.length <= 8, 'Attach at most 8 files.');
      r.evidence.push(...c.evidence);
      r.approval = 'Under Review';
      decide(r, 'Information received', c.message);
      note(s, 'Information Received', r.id, {
        r,
        description: c.message,
        previous: 'Changes Required',
        next: r.approval,
      });
      return done();
    }
    case 'reopen': {
      const r = returnOf(s, c.id);
      check(r.status === 'Rejected', 'Only a rejected return can be reviewed again.');
      const o = orderOf(x, r.orderId);
      for (const i of r.items)
        check(
          i.requested <=
            progress(o, itemOf(o, i.itemId)).delivered - usedUnits(s, o.id, i.itemId, r.id),
          'A later return already uses the units of ' + i.sku + '.',
        );
      r.approval = 'Under Review';
      decide(r, 'Review reopened', c.reason);
      return done(move(x, r, 'Under Review', c.reason));
    }
    case 'cancel':
      return done(cancelReturn(x, c));
    case 'note': {
      const r = returnOf(s, c.id);
      r.notes.unshift({ id: uid('NOTE'), content: c.note, by: actor, date: now() });
      return done(note(s, 'Internal Note Added', r.id, { r }));
    }
    case 'dispose':
      return done(dispose(x, c));
    case 'release':
      return done(release(x, c));
    case 'resolve':
      return done(resolve(x, c));
    case 'pickup':
      return done(pickup(x, c));
    case 'assign': {
      const p = find(s.pickups, c.id, 'Reverse pickup');
      check(
        p.collector !== c.collector || p.status !== 'Assigned',
        'Choose a different collector.',
      );
      p.collector = c.collector;
      return done(movePickup(x, p, 'Assigned', c.collector));
    }
    case 'schedule':
      return done(schedule(x, c));
    case 'collect':
      return done(collect(x, c));
    case 'fail':
      return done(failPickup(x, c));
    case 'cancelPickup':
      return done(cancelPickup(x, c));
    case 'track': {
      const p = find(s.pickups, c.id, 'Reverse pickup');
      movePickup(x, p, c.status, 'Simulated tracking event', c.location);
      if (c.status === 'In Transit') move(x, returnOf(s, p.returnId), 'In Transit', c.location);
      return done();
    }
    case 'receive':
      return done(receive(x, c));
    case 'inspect':
      return done(inspect(x, c));
    case 'completeInspection': {
      const i = find(s.inspections, c.id, 'Inspection');
      return done(conclude(x, i, returnOf(s, i.returnId), c));
    }
    case 'replace':
      return done(createReplacement(x, returnOf(s, c.returnId), c.lines));
    case 'allocate':
      return done(allocate(x, c));
    case 'pick':
    case 'pack':
    case 'delivered':
    case 'finish':
      return done(stepReplacement(x, c));
    case 'ship':
      return done(ship(x, c));
    case 'hold': {
      const p = find(s.replacements, c.id, 'Replacement');
      p.exception = c.reason;
      return done(moveReplacement(x, p, 'Exception', c.reason));
    }
    case 'recover':
      return done(recover(x, c));
    case 'cancelReplacement':
      return done(cancelReplacement(x, c));
    case 'require':
      return done(require(x, c));
    case 'approveRefund':
    case 'rejectRefund':
    case 'closeRefund':
    case 'noteRefund':
      return done(review(x, c));
    case 'refund':
    case 'settleRefund':
    case 'retryRefund':
    case 'cancelRefund':
      return done(refund(x, c));
    case 'adjust':
      return done(adjust(x, c));
    case 'dispute':
      return done(dispute(x, c));
    case 'updateDispute':
      return done(updateDispute(x, c));
    case 'policy':
      return done(policy(x, c));
    case 'activate': {
      const { versions, createdAt, updatedAt, ...data } = find(s.policies, c.id, 'Policy');
      void versions;
      void createdAt;
      void updatedAt;
      check(data.active !== c.active, 'The policy already has this status.');
      return done(policy(x, { action: 'policy', data: { ...data, active: c.active } }));
    }
    case 'settings': {
      const next = c.settings;
      const base = s.policies.find((p) => p.id === next.defaultPolicyId);
      check(
        base?.active && base.scope === 'Default' && !base.to,
        'Choose an active default policy.',
      );
      const partner = readShipping().partners.find((p) => p.id === next.defaultPartnerId);
      check(partner?.active && partner.reverse, 'Choose an active partner that collects returns.');
      returnSite(next.returnWarehouseId);
      s.settings = next;
      note(s, 'Settings Updated', 'Return settings');
      return done();
    }
  }
}
/** Runs commands on one snapshot. Every store is restored when one of them fails. */
export function executeAll<T>(work: (run: (c: Command) => string, x: Context) => T): T {
  // The first read creates the examples of earlier modules, outside this transaction.
  readShipping();
  readReturns();
  return transaction(() => {
    const x: Context = { s: readReturns(), orders: readOrders(), p: readPayments() };
    const before = JSON.stringify([x.orders, x.p]);
    const result = work((c) => run(x, commandSchema.parse(c)), x);
    // Unchanged stores keep their version, so cached projections stay valid.
    if (JSON.stringify([x.orders, x.p]) !== before) {
      saveOrders(x.orders);
      savePayments(x.p);
    }
    saveReturns(x.s);
    return result;
  });
}
export const executeReturn = (command: unknown) => ({
  id: executeAll((perform) => perform(commandSchema.parse(command))),
});
