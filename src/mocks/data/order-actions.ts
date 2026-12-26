import * as warehouse from '@/modules/admin/warehouses/shared/services/repository';
import {
  totals,
  activeIssue,
  advance,
  aggregate,
  check,
  issues,
  portion,
  progress,
  reasons,
  reviewing,
  unsent,
  settingsSchema,
  sum,
  type Command,
  type Order,
  type Store,
  type Shipment,
  type Exception,
  type Cancellation,
} from '@/modules/admin/orders/shared/domain';
import { quote, catalog, buyer } from './order-catalog';
import { readOrders, saveOrders, orderKey } from './order-store';
import { commit } from './customer-actions';
import { now } from './clock';
import { customerData } from './customers';
import { promotionKey } from './promotion-store';
import { redeemOrder, reserveOrder, syncOrder } from './promotion-actions';
import { readPayments, savePayments, paymentKey, register } from './payment-store';
import {
  applyResult,
  capture,
  liveFigures,
  openAttemptFor,
  own,
  record,
  refundDue,
  releaseAttempts,
  sync,
} from './payment-ledger';
import {
  lapsed,
  openAttempt,
  type Store as PaymentStore,
} from '@/modules/admin/payments/shared/domain';
import { mockProvider } from '@/modules/admin/payments/shared/provider';
const actor = 'Super Admin';
const ref = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 12).toUpperCase();
export function transaction<T>(fn: () => T) {
  const keys = [
    paymentKey,
    orderKey,
    'commerce-admin-inventory-v1',
    'commerce-admin-warehouses-v1',
    'commerce-admin-customers-v1',
    'commerce-admin-shipping-v1',
    'commerce-admin-returns-v1',
    'commerce-admin-reviews-v1',
    promotionKey,
  ];
  const prior = keys.map((key) => localStorage.getItem(key));
  try {
    return fn();
  } catch (error) {
    keys.forEach((key, i) => {
      const old = prior[i];
      if (old !== localStorage.getItem(key)) {
        if (old === null) localStorage.removeItem(key);
        else localStorage.setItem(key, old);
      }
    });
    throw error;
  }
}
export function log(
  o: Order,
  type: string,
  description = '',
  reference = o.id,
  previous = '',
  next = '',
) {
  o.updated = now();
  o.events.unshift({
    id: ref('EV'),
    type,
    description,
    reference,
    previous,
    next,
    by: actor,
    date: o.updated,
  });
}
export function issue(
  o: Order,
  type: Exception['type'],
  description: string,
  severity: Exception['severity'] = 'High',
  shipmentId = '',
) {
  check(
    issues.includes(type) &&
      description.trim() &&
      ['Low', 'Medium', 'High', 'Critical'].includes(severity),
    'Specify an exception type, severity and description.',
  );
  const task = o.shipments.find((t) => t.id === shipmentId);
  check(!shipmentId || task, 'Unknown fulfillment reference.');
  const x: Exception = {
    id: ref('EX'),
    type,
    description,
    severity,
    shipmentId,
    groupId: o.items.find((i) => i.id === task?.itemId)?.groupId ?? '',
    status: 'Open',
    assignee: '',
    notes: '',
    date: now(),
    resolved: '',
  };
  o.exceptions.unshift(x);
  log(o, 'Exception opened', type, x.id);
  return x.id;
}
function withPayments<T>(fn: (p: PaymentStore) => T) {
  const p = readPayments(),
    result = fn(p);
  savePayments(p);
  return result;
}
/** Settles the outstanding amount through Payment Management. Holds are captured, everything else gets a successful mock charge. */
function settlePayment(o: Order) {
  check(
    !['Wallet', 'Cash on Delivery'].includes(o.method),
    o.method === 'Wallet'
      ? 'Post wallet payments from Payment Management.'
      : 'Record cash on the COD Payments page after delivery.',
  );
  withPayments((p) => {
    const due = liveFigures(p, o).outstanding,
      key = 'ORDER-PAID-' + crypto.randomUUID();
    check(due > 0, 'Payment already posted.');
    const open = own(p.attempts, o.id).find(openAttempt);
    check(
      !open || !lapsed(open),
      'The payment session has expired. Cancel it from Pending Payments and retry.',
    );
    const method = p.methods.find((m) =>
      open ? m.id === open.methodId : m.type === o.method && m.active,
    );
    check(method, 'No active payment method supports ' + o.method + '.');
    if (open?.status === 'Authorized')
      capture(
        p,
        o,
        open,
        method,
        Math.min(open.requested, due),
        mockProvider.capture({ reference: open.id, fail: false }),
      );
    else {
      check(
        !open || open.requested <= due,
        'Cancel the open attempt. It exceeds the outstanding amount.',
      );
      const a = open ?? openAttemptFor(p, o, method, due, key);
      applyResult(
        p,
        o,
        a,
        method,
        mockProvider.charge({ reference: a.id, outcome: 'Success', failure: 'DECLINED' }),
      );
    }
    sync(p, o);
  });
}
function paymentOK(o: Order, s: Store) {
  return o.method === 'Cash on Delivery'
    ? s.settings.allowCOD
    : o.payment === 'Paid' ||
        (o.payment === 'Partially Refunded' && !liveFigures(readPayments(), o).outstanding) ||
        (!s.settings.requirePrepaidSuccess && o.payment !== 'Failed');
}
function validate(o: Order, s: Store) {
  const { snap } = buyer(o.customerId, s.settings);
  check(snap.orderEligible || !s.settings.requireCustomer, 'Customer no longer eligible.');
  check(paymentOK(o, s), 'Review payment or COD confirmation policy.');
  const available = catalog();
  for (const i of o.items.filter((i) => {
    const p = progress(o, i);
    return i.quantity > p.cancelled + p.dispatched;
  })) {
    check(
      available.some(
        (c) => c.skuId === i.skuId && c.productId === i.productId && c.sellerId === i.sellerId,
      ),
      'SKU or seller is no longer eligible for ' + i.sku,
    );
  }
  return available;
}
function allocate(o: Order, s: Store, warehouseId = '', itemId = '', quantity?: number) {
  check(
    o.confirmed && !o.hold && !reviewing(o),
    'Confirm order and clear holds and reviews first.',
  );
  const choices = validate(o, s),
    cfg = s.settings,
    network = warehouse.dispatchNetwork();
  const before = aggregate(o);
  check(before.unallocated > 0, 'No unallocated items.');
  const forced = o.shipments[0]?.warehouseId;
  if (quantity !== undefined)
    check(
      itemId && Number.isSafeInteger(quantity) && quantity > 0,
      'Choose a line and positive quantity.',
    );
  const lines = o.items.filter(
    (i) => progress(o, i).unallocated > 0 && (!itemId || itemId === i.id),
  );
  check(lines.length, 'No matching unallocated items.');
  let selected = warehouseId;
  if (!cfg.multipleLocations) {
    check(!forced || !selected || forced === selected, 'Use the already assigned warehouse.');
    selected =
      forced ||
      selected ||
      network.warehouses.find((w) =>
        lines.every(
          (i) =>
            sum(
              choices.find((x) => x.skuId === i.skuId)!.sites.filter((t) => t.warehouseId === w.id),
              (t) => t.available,
            ) >= progress(o, i).unallocated,
        ),
      )?.id ||
      '';
  }
  let created = 0;
  for (const i of lines) {
    const x = choices.find((c) => c.skuId === i.skuId)!;
    let left = quantity ?? progress(o, i).unallocated;
    check(left <= progress(o, i).unallocated, 'Allocation exceeds remaining quantity.');
    const sites = x.sites
      .filter((t) => t.available && (!selected || selected === t.warehouseId))
      .sort((a, b) =>
        cfg.strategy === 'Default first'
          ? Number(b.warehouseId === network.settings.defaultWarehouseId) -
            Number(a.warehouseId === network.settings.defaultWarehouseId)
          : b.available - a.available,
      );
    for (const site of sites) {
      if (!left) break;
      if (!cfg.multipleLocations) {
        selected ||= site.warehouseId;
        if (site.warehouseId !== selected) continue;
      }
      const units = Math.min(site.available, left);
      const task = warehouse.createOutbound({
        warehouseId: site.warehouseId,
        sellerId: i.sellerId || null,
        type: 'order',
        sourceReference: o.id,
        transferId: null,
        assignedStaffId: null,
        packageCount: 1,
        weightKg: null,
        notes: i.id,
        lines: [
          {
            skuId: i.skuId,
            locationId: site.locationId,
            required: units,
            allocated: 0,
            picked: 0,
            packed: 0,
            dispatched: 0,
            reservationId: null,
          },
        ],
      });
      const allocated = warehouse.allocateOutbound(task.id, i.id);
      const t: Shipment = {
        id: ref('FUL'),
        itemId: i.id,
        warehouseId: site.warehouseId,
        warehouse: site.warehouse,
        outboundId: task.id,
        reservationId: allocated.lines[0].reservationId!,
        quantity: units,
        picked: 0,
        packed: 0,
        stage: 'Allocated',
        tracking: '',
        updated: now(),
      };
      o.shipments.push(t);
      left -= units;
      created++;
      log(o, 'Warehouse assigned', site.warehouse, t.id);
      log(o, 'Outbound task created', task.reference, task.id);
      log(o, 'Inventory reserved', units + ' × ' + i.sku, t.reservationId);
    }
    if (left)
      check(
        cfg.partialAllocation && ((cfg.allowBackorders && x.backorder) || created > 0),
        'Insufficient stock at eligible locations for ' + i.sku,
      );
  }
  check(created > 0, 'No stock at eligible locations. Check inventory and retry.');
  const remaining = aggregate(o).unallocated;
  check(cfg.partialAllocation || remaining === 0, 'Partial allocation disabled.');
  if (remaining && !o.exceptions.some((x) => activeIssue(x) && x.type === 'Insufficient Stock'))
    issue(o, 'Insufficient Stock', remaining + ' units still require allocation.', 'Medium');
}
function confirmOrder(o: Order, s: Store) {
  check(
    !o.confirmed && !o.hold && !reviewing(o) && aggregate(o).count,
    'Only eligible pending orders can be confirmed.',
  );
  validate(o, s);
  redeemOrder(o);
  o.confirmed = true;
  log(o, 'Order confirmed', '', '', 'Pending', 'Confirmed');
  if (s.settings.reserveAt === 'Confirmation') allocate(o, s);
}
function move(o: Order, t: Shipment, action: string, s: Store, quantity?: number) {
  check(
    !o.hold && !reviewing(o) && advance(t.stage) === action,
    'Invalid stage, active hold or pending cancellation.',
  );
  check(
    !t.shipmentId || ['pick', 'pack', 'ready'].includes(action),
    'Shipping Management controls this shipment. Open ' + t.shipmentId + ' to update it.',
  );
  const i = o.items.find((i) => i.id === t.itemId)!;
  const before = t.stage;
  if (action === 'pick' || action === 'pack') {
    const units = quantity ?? t.quantity - (action === 'pick' ? t.picked : t.packed);
    const task = warehouse.processOutbound(t.outboundId, action, [
      { skuId: i.skuId, quantity: units },
    ]);
    t.picked = task.lines[0].picked;
    t.packed = task.lines[0].packed;
    t.stage =
      action === 'pick'
        ? t.picked === t.quantity
          ? 'Picked'
          : 'Picking'
        : t.packed === t.quantity
          ? 'Packed'
          : 'Packing';
  } else if (action === 'ready') t.stage = 'Ready for Dispatch';
  else if (action === 'dispatch') {
    validate(o, s);
    check(
      warehouse
        .dispatchNetwork()
        .warehouses.some(
          (w) =>
            w.id === t.warehouseId &&
            w.active &&
            w.canDispatch &&
            w.operationalStatus === 'operational',
        ),
      'Warehouse is unavailable.',
    );
    const tasks =
      s.settings.partialFulfillment && warehouse.settings().allowPartialDispatch
        ? [t]
        : o.shipments.filter(unsent);
    if (
      tasks.length !== 1 ||
      !s.settings.partialFulfillment ||
      !warehouse.settings().allowPartialDispatch
    )
      check(
        !aggregate(o).unallocated &&
          tasks.every((x) => x.stage === 'Ready for Dispatch' && !x.shipmentId),
        'Prepare all shipments before dispatch.',
      );
    for (const task of tasks) {
      warehouse.dispatchOutbound(task.outboundId);
      task.stage = 'Dispatched';
      task.tracking = ref('SHIP');
      task.updated = now();
      log(o, 'Order dispatched', task.tracking, task.id, 'Ready for Dispatch', 'Dispatched');
    }
    return;
  } else if (action === 'transit') t.stage = 'In Transit';
  else if (action === 'out') t.stage = 'Out for Delivery';
  else if (action === 'deliver') t.stage = 'Delivered';
  else throw Error('Unsupported shipment event');
  t.updated = now();
  log(o, t.stage, quantity ? String(quantity) + ' units' : '', t.id, before, t.stage);
}
function review(o: Order, c: Cancellation, action: string, reason = '') {
  check(c.status === 'Requested' || c.status === 'Under Review', 'Cancellation is already closed.');
  c.reviewer = actor;
  if (action === 'review') {
    check(c.status === 'Requested', 'Already under review');
    c.status = 'Under Review';
    log(o, 'Cancellation under review', '', c.id);
    return;
  }
  c.resolved = now();
  if (action === 'reject') {
    check(reason.trim(), 'Rejection reason required.');
    c.status = 'Rejected';
    c.rejection = reason;
    log(o, 'Cancellation rejected', reason, c.id);
    return;
  }
  for (const l of c.lines) {
    const item = o.items.find((i) => i.id === l.itemId)!;
    const p = progress(o, item);
    check(
      l.quantity <= p.eligible,
      'Quantity exceeds undispatched units. Cancel their shipment first.',
    );
    c.adjustment +=
      portion(item.total, p.cancelled + l.quantity, item.quantity) -
      portion(item.total, p.cancelled, item.quantity);
    let release = Math.max(0, l.quantity - p.unallocated);
    for (const t of o.shipments
      .filter((t) => t.itemId === l.itemId && unsent(t) && !t.shipmentId)
      .reverse()) {
      if (!release) break;
      const n = Math.min(release, t.quantity);
      const updated = warehouse.reduceOrderOutbound(t.outboundId, n);
      release -= n;
      t.quantity -= n;
      t.picked = updated.lines[0].picked;
      t.packed = updated.lines[0].packed;
      t.updated = now();
      if (t.quantity)
        t.stage =
          t.packed === t.quantity
            ? 'Packed'
            : t.picked === t.quantity
              ? 'Picked'
              : t.picked
                ? 'Picking'
                : 'Allocated';
      log(o, 'Reservation released', n + ' × ' + item.sku, t.reservationId);
    }
    check(!release, 'Could not release requested reservation.');
  }
  o.shipments = o.shipments.filter((t) => t.quantity > 0);
  c.status = 'Completed';
  log(o, 'Cancellation approved', c.reason, c.id, 'Under Review', 'Completed');
  syncOrder(o);
  settleRefund(o, c);
  if (!aggregate(o).count) o.hold = '';
}
/** Creates the pending refund requirement for units the customer will not receive. */
function settleRefund(o: Order, c: Cancellation) {
  withPayments((p) => {
    releaseAttempts(p, o);
    const due = refundDue(p, o);
    if (due) {
      c.refund = { id: ref('RF'), amount: due, status: 'Pending' };
      log(o, 'Refund required', 'Pending financial review', c.refund.id);
      record(p, o.id, 'Refund Requirement Linked', c.refund.id, c.id, '', 'Pending');
    }
    sync(p, o);
  });
}
function cancel(o: Order, cmd: Extract<Command, { action: 'cancel' }>, s: Store) {
  const a = aggregate(o),
    cfg = s.settings;
  check(
    cfg.cancellation &&
      !reviewing(o) &&
      cmd.lines.length &&
      new Set(cmd.lines.map((l) => l.itemId)).size === cmd.lines.length,
    'Cancellation unavailable or already requested.',
  );
  check(!cfg.requireReason || cmd.reason.trim(), 'Give a cancellation reason.');
  check(
    cfg.partialCancellation || sum(cmd.lines, (l) => l.quantity) === a.count,
    'Partial cancellation disabled.',
  );
  const ids = new Set(
    cmd.lines.map((l) => {
      const i = o.items.find((x) => x.id === l.itemId);
      check(
        i &&
          Number.isSafeInteger(l.quantity) &&
          l.quantity > 0 &&
          l.quantity <= progress(o, i).eligible,
        'Only undispatched units outside a shipment may be cancelled.',
      );
      return i.groupId;
    }),
  );
  const c: Cancellation = {
    id: ref('CAN'),
    groupId: ids.size === 1 ? [...ids][0] : '',
    lines: cmd.lines,
    reason: cmd.reason || reasons.at(-1)!,
    date: now(),
    by: actor,
    status: 'Requested',
    reviewer: '',
    resolved: '',
    rejection: '',
    adjustment: 0,
  };
  o.cancellations.unshift(c);
  log(o, 'Cancellation requested', c.reason, c.id);
  if (!cfg.review) review(o, c, 'approve');
  return c.id;
}

function run(s: Store, cmd: Command): string {
  if (cmd.action === 'settings') {
    s.settings = settingsSchema.parse(cmd.settings);
    return '';
  }
  if (cmd.action === 'create') {
    check(!s.orders.some((x) => x.token === cmd.draft.token), 'Submission already recorded.');
    const id = s.settings.numberFormat.replace('{SEQ}', String(++s.sequence));
    check(
      !s.orders.some((x) => x.id === id || x.items.some((i) => i.groupId === id)) &&
        !customerData().orders.some((o) => o.id === id),
      'Duplicate order number.',
    );
    const order = quote(cmd.draft, s.settings, id);
    check(
      cmd.draft.expected === undefined || cmd.draft.expected === totals(order.items).total,
      'The order total changed since your review. Check the promotions again.',
    );
    reserveOrder(order, cmd.draft.token);
    log(order, 'Order created');
    log(
      order,
      'Seller orders generated',
      [...new Set(order.items.map((i) => i.groupId))].join(', '),
    );
    log(order, 'Mock payment updated', order.payment, order.paymentRef);
    if (order.method === 'Wallet')
      commit({
        action: 'adjust',
        id: order.customerId,
        data: {
          type: 'Mock purchase debit',
          ledger: 'Wallet',
          amount: totals(order.items).total,
          reference: id,
          reason: 'Mock order purchase',
          notes: '',
          expires: '',
        },
      });
    withPayments((p) => {
      register(p, order, true);
      sync(p, order);
    });
    if (order.payment === 'Failed')
      issue(order, 'Payment Failure', 'Mock payment failed. Retry payment before confirmation.');
    if (!s.settings.manualConfirmation && paymentOK(order, s)) confirmOrder(order, s);
    s.orders.push(order);
    return id;
  }
  if ('ids' in cmd) {
    check(cmd.ids.length && new Set(cmd.ids).size === cmd.ids.length, 'Select distinct orders.');
    if (cmd.ids.length > 1)
      check(
        ['allocate', 'confirm', 'hold'].includes(cmd.action),
        'Action requires individual review.',
      );
    for (const id of cmd.ids) {
      const o = s.orders.find((o) => o.id === id);
      check(o && o.source === 'Admin', 'Historical orders are read-only.');
      const a = aggregate(o);
      check(a.count && a.status !== 'Completed', 'Order is closed.');
      if (cmd.action === 'confirm') confirmOrder(o, s);
      else if (cmd.action === 'allocate') allocate(o, s, cmd.warehouseId, cmd.itemId, cmd.quantity);
      else if (cmd.action === 'hold') {
        check(!o.hold && cmd.reason?.trim(), 'Give a hold reason for an open order.');
        o.hold = cmd.reason!;
        log(o, 'Order placed on hold', o.hold);
      } else if (cmd.action === 'release-hold') {
        check(
          o.hold && !o.exceptions.some((x) => activeIssue(x) && x.severity === 'Critical'),
          'Resolve critical exceptions before releasing a hold.',
        );
        o.hold = '';
        log(o, 'Hold released');
      } else if (cmd.action === 'paid') {
        settlePayment(o);
      } else throw Error('Unknown order action');
    }
    return cmd.ids[0];
  }
  const o = s.orders.find(
    (o) =>
      o.id === cmd.id ||
      o.shipments.some((x) => x.id === cmd.id) ||
      o.cancellations.some((x) => x.id === cmd.id) ||
      o.exceptions.some((x) => x.id === cmd.id),
  );
  check(o && o.source === 'Admin', 'Order not found or archived snapshot.');
  if (cmd.action === 'note') {
    const old = o.notes.find((n) => n.id === cmd.noteId);
    check(
      cmd.content.trim() && cmd.category.trim() && (!cmd.noteId || old?.by === actor),
      'Enter a category and content for an editable note.',
    );
    const note = {
      id: old?.id ?? ref('NOTE'),
      content: cmd.content,
      category: cmd.category,
      by: actor,
      created: old?.created ?? now(),
      updated: now(),
    };
    o.notes = [note, ...o.notes.filter((n) => n !== old)];
    log(
      o,
      old ? 'Internal note edited' : 'Internal note added',
      cmd.category,
      note.id,
      old?.content,
      cmd.content,
    );
  } else if (cmd.action === 'exception')
    return issue(o, cmd.type, cmd.description, cmd.severity, cmd.shipmentId);
  else if (cmd.action === 'cancel') return cancel(o, cmd, s);
  else if (cmd.action === 'update' || cmd.action === 'resolve') {
    const x = o.exceptions.find((x) => x.id === cmd.id);
    check(
      x &&
        activeIssue(x) &&
        ['Under Review', 'Awaiting Resolution', 'Resolved', 'Dismissed'].includes(cmd.status),
      'Select an open exception and valid status.',
    );
    check(cmd.assignee.trim() && cmd.notes.trim(), 'Add reviewer and notes.');
    if (cmd.status === 'Resolved' && aggregate(o).count) {
      if (x.type === 'Payment Failure') check(o.payment === 'Paid', 'Payment is still incomplete.');
      if (['Allocation Failure', 'Insufficient Stock'].includes(x.type))
        check(!aggregate(o).unallocated, 'Retry allocation first.');
      if (x.type === 'Failed Delivery')
        check(
          !o.shipments.some((t) => t.stage === 'Failed Delivery'),
          'Retry the failed shipment first.',
        );
      if (
        ['Invalid SKU', 'Restricted Customer', 'Restricted Seller', 'Invalid Address'].includes(
          x.type,
        )
      )
        validate(o, s);
    }
    log(o, 'Exception ' + cmd.status, cmd.notes, x.id, x.status, cmd.status);
    x.assignee = cmd.assignee;
    x.status = cmd.status;
    x.notes = cmd.notes;
    if (!activeIssue(x)) x.resolved = now();
  } else if (cmd.action === 'review' || cmd.action === 'approve' || cmd.action === 'reject') {
    const c = o.cancellations.find((c) => c.id === cmd.id);
    check(c, 'Unknown cancellation');
    review(o, c, cmd.action, cmd.reason);
  } else {
    const task = o.shipments.find((t) => t.id === cmd.id);
    check(task, 'Unknown fulfillment.');
    if (cmd.action === 'fail') {
      check(!task.shipmentId, 'Record the failed attempt in Shipping Management.');
      check(
        !o.hold && task.stage === 'Out for Delivery',
        'Only out-for-delivery shipments can fail.',
      );
      task.stage = 'Failed Delivery';
      task.updated = now();
      issue(o, 'Failed Delivery', 'Review address and retry shipment.', 'High', task.id);
      log(o, 'Failed delivery', '', task.id);
    } else move(o, task, cmd.action, s, 'quantity' in cmd ? cmd.quantity : undefined);
  }
  return o.id;
}
export function execute(cmd: Command) {
  return transaction(() => {
    const s = readOrders();
    const id = run(s, cmd);
    saveOrders(s);
    return { id };
  });
}
/** Runs several order commands on one snapshot and saves once. */
export function executeAll(fn: (run: (cmd: Command) => string, s: Store) => void) {
  transaction(() => {
    const s = readOrders();
    fn((cmd) => run(s, cmd), s);
    saveOrders(s);
  });
}
const linked = (s: Store, orderId: string, ids: string[]) => {
  const o = s.orders.find((x) => x.id === orderId);
  check(o?.source === 'Admin', 'Archived orders are read-only.');
  return { o, tasks: o.shipments.filter((t) => ids.includes(t.id)) };
};
/** The open order behind a new shipment. */
export function shippableOrder(s: Store, orderId: string) {
  const { o } = linked(s, orderId, []);
  check(
    o.confirmed && !o.hold && !reviewing(o),
    'Confirm the order and clear holds and pending cancellations first.',
  );
  check(paymentOK(o, s), 'Review payment or COD confirmation policy.');
  return o;
}
/** Keeps `quantity` units in the task and moves the rest, with its reservation, to a new task. */
export function splitTask(o: Order, t: Shipment, quantity: number) {
  check(
    !['Picking', 'Packing'].includes(t.stage),
    'Finish picking or packing ' + t.id + ' before splitting it.',
  );
  const rest = t.quantity - quantity,
    item = o.items.find((i) => i.id === t.itemId)!,
    old = warehouse.outboundDetail(t.outboundId),
    line = old.lines[0];
  const kept = warehouse.reduceOrderOutbound(t.outboundId, rest);
  const made = warehouse.createOutbound({
    warehouseId: old.warehouseId,
    sellerId: old.sellerId,
    type: 'order',
    sourceReference: o.id,
    transferId: null,
    assignedStaffId: old.assignedStaffId,
    packageCount: 1,
    weightKg: null,
    notes: item.id,
    lines: [
      {
        skuId: line.skuId,
        locationId: line.locationId,
        required: rest,
        allocated: 0,
        picked: 0,
        packed: 0,
        dispatched: 0,
        reservationId: null,
      },
    ],
  });
  const reservationId = warehouse.allocateOutbound(made.id, item.id).lines[0].reservationId!;
  const picked = t.picked === t.quantity,
    packed = t.packed === t.quantity;
  if (picked) warehouse.processOutbound(made.id, 'pick', [{ skuId: line.skuId, quantity: rest }]);
  if (packed) warehouse.processOutbound(made.id, 'pack', [{ skuId: line.skuId, quantity: rest }]);
  Object.assign(t, {
    quantity,
    picked: kept.lines[0].picked,
    packed: kept.lines[0].packed,
    updated: now(),
  });
  const extra: Shipment = {
    ...t,
    id: ref('FUL'),
    outboundId: made.id,
    reservationId,
    quantity: rest,
    picked: picked ? rest : 0,
    packed: packed ? rest : 0,
    shipmentId: undefined,
  };
  o.shipments.push(extra);
  log(o, 'Fulfillment split', rest + ' × ' + item.sku + ' moved from ' + t.id, extra.id);
}
/** Mirrors a shipment status on its order tasks. The first dispatch is the only one that issues stock. */
export function moveTasks(
  s: Store,
  orderId: string,
  ids: string[],
  stage: Shipment['stage'],
  tracking: string,
  note = '',
) {
  const { o, tasks } = linked(s, orderId, ids);
  if (stage === 'Dispatched' && tasks.some(unsent)) {
    check(!o.hold && !reviewing(o), 'Order ' + o.id + ' is on hold or has a pending cancellation.');
    validate(o, s);
    check(
      (s.settings.partialFulfillment && warehouse.settings().allowPartialDispatch) ||
        (!aggregate(o).unallocated &&
          o.shipments
            .filter(unsent)
            .every((t) => ['Packed', 'Ready for Dispatch'].includes(t.stage))),
      'Prepare every item of ' + o.id + ' before dispatch.',
    );
    for (const t of tasks.filter(unsent)) {
      check(
        ['Packed', 'Ready for Dispatch'].includes(t.stage),
        'Finish picking and packing ' + t.id + ' first.',
      );
      check(
        warehouse
          .dispatchNetwork()
          .warehouses.some(
            (w) =>
              w.id === t.warehouseId &&
              w.active &&
              w.canDispatch &&
              w.operationalStatus === 'operational',
          ),
        'Warehouse is unavailable.',
      );
      warehouse.dispatchOutbound(t.outboundId);
    }
  }
  const changed = tasks.filter((t) => t.stage !== stage),
    before = changed[0]?.stage;
  for (const t of tasks) Object.assign(t, { stage, tracking, updated: now() });
  if (changed.length)
    log(
      o,
      stage === 'Dispatched' ? 'Order dispatched' : stage,
      note,
      tasks[0].shipmentId,
      before,
      stage,
    );
  const failures = o.exceptions.filter(
    (x) => x.type === 'Failed Delivery' && activeIssue(x) && ids.includes(x.shipmentId),
  );
  if (stage === 'Failed Delivery' && changed.length && !failures.length)
    issue(o, 'Failed Delivery', note || 'Review address and retry shipment.', 'High', tasks[0].id);
  if (stage === 'Delivered')
    for (const x of failures) {
      Object.assign(x, {
        status: 'Resolved',
        assignee: x.assignee || actor,
        notes: 'Delivered on a later attempt.',
        resolved: now(),
      });
      log(o, 'Exception Resolved', x.notes, x.id);
    }
}
/** Closes returned units as a completed cancellation, so refunds and commission use the same contract. */
export function returnTasks(s: Store, orderId: string, ids: string[], reference: string) {
  const { o, tasks } = linked(s, orderId, ids);
  const c: Cancellation = {
    id: ref('CAN'),
    groupId: o.items.find((i) => i.id === tasks[0]?.itemId)?.groupId ?? '',
    lines: [],
    reason: 'Returned to Origin',
    date: now(),
    by: actor,
    status: 'Completed',
    reviewer: actor,
    resolved: now(),
    rejection: '',
    adjustment: 0,
  };
  for (const item of o.items) {
    const quantity = sum(
        tasks.filter((t) => t.itemId === item.id),
        (t) => t.quantity,
      ),
      { cancelled } = progress(o, item);
    if (!quantity) continue;
    c.lines.push({ itemId: item.id, quantity });
    c.adjustment +=
      portion(item.total, cancelled + quantity, item.quantity) -
      portion(item.total, cancelled, item.quantity);
  }
  check(c.lines.length, 'No order units belong to this shipment.');
  for (const t of tasks) {
    t.stage = 'Returned to Origin';
    t.updated = now();
  }
  o.cancellations.unshift(c);
  log(o, 'Returned to Origin', reference, c.id);
  syncOrder(o);
  for (const x of o.exceptions.filter(
    (x) => x.type === 'Failed Delivery' && activeIssue(x) && ids.includes(x.shipmentId),
  )) {
    Object.assign(x, {
      status: 'Resolved',
      assignee: x.assignee || actor,
      notes: 'Returned to origin.',
      resolved: now(),
    });
    log(o, 'Exception Resolved', x.notes, x.id);
  }
  settleRefund(o, c);
  return c.refund?.id ?? '';
}
export function linkedOutbound(
  id: string,
  action: 'pick' | 'pack' | 'dispatch' | 'cancel',
  lines: { skuId: string; quantity: number }[] = [],
) {
  const o = readOrders().orders.find((o) => o.shipments.some((x) => x.outboundId === id)),
    t = o?.shipments.find((x) => x.outboundId === id);
  if (!o || !t)
    return action === 'dispatch'
      ? warehouse.dispatchOutbound(id)
      : action === 'cancel'
        ? warehouse.cancelOutbound(id)
        : warehouse.processOutbound(id, action, lines);
  check(action !== 'cancel', 'Request cancellation from the linked customer order.');
  if (action !== 'dispatch')
    check(
      lines.length === 1 && lines[0].skuId === o.items.find((i) => i.id === t.itemId)?.skuId,
      'Check linked SKU.',
    );
  if (action === 'dispatch' && t.stage === 'Packed') {
    transaction(() => {
      const s = readOrders();
      run(s, { id: t.id, action: 'ready' });
      run(s, { id: t.id, action: 'dispatch' });
      saveOrders(s);
    });
  } else execute({ id: t.id, action, quantity: lines[0]?.quantity });
  return warehouse.outboundDetail(id);
}
