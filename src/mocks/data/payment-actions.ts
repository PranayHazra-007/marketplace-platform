import { aggregate, check, money, type Order } from '@/modules/admin/orders/shared/domain';
import {
  attemptTransitions,
  collects,
  commandSchema,
  disputeTransitions,
  lapsed,
  openAttempt,
  type Command,
  type Store,
} from '@/modules/admin/payments/shared/domain';
import { mockProvider } from '@/modules/admin/payments/shared/provider';
import { dayNumber, isValidRange, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { commit } from './customer-actions';
import { customerData } from './customers';
import { execute as executeOrder, issue, transaction } from './order-actions';
import { readOrders, saveOrders } from './order-store';
import {
  applyResult,
  capture,
  close,
  codEvent,
  collectCash,
  liveFigures,
  methodFor,
  openAttemptFor,
  own,
  post,
  record,
  requirements,
  sync,
} from './payment-ledger';
import { linkItem, matchBatch, syntheticStatement } from './payment-reconcile';
import {
  checkMethod,
  collection,
  findPayment,
  internalRows,
  readPayments,
  reconciler,
  savePayments,
} from './payment-store';

const actor = 'Super Admin';
const now = () => new Date().toISOString();
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
type Input<A extends Command['action']> = Extract<Command, { action: A }>;

function editable(o: Order | undefined): asserts o is Order {
  check(o && o.source === 'Admin', 'Imported payments are read-only.');
  check(aggregate(o).count, 'The order is cancelled and cannot accept payments.');
}
function ensureNew(p: Store, key: string) {
  check(
    ![...p.attempts, ...Object.values(p.cod).flat()].some((x) => x.key === key),
    'This submission is already recorded.',
  );
}
function prepare(p: Store, o: Order, methodId: string, amount: number) {
  const s = p.settings;
  const method = p.methods.find((m) => m.id === methodId);
  check(method, 'Choose a payment method.');
  const person = customerData().people.get(o.customerId);
  check(person, 'The order customer no longer exists.');
  checkMethod(p, method, aggregate(o).total, person.groups, readOrders().settings.allowCOD);
  for (const a of own(p.attempts, o.id))
    if (lapsed(a))
      close(
        p,
        o,
        a,
        p.methods.find((m) => m.id === a.methodId)!,
        'Expired',
        'Payment session expired',
      );
  check(
    !own(p.attempts, o.id).some(openAttempt),
    'Complete, capture or cancel the open payment attempt first.',
  );
  const { outstanding } = liveFigures(p, o);
  check(outstanding > 0, 'This order is already fully paid.');
  check(amount <= outstanding, 'Amount exceeds the outstanding ' + money(outstanding) + '.');
  check(
    amount === outstanding || amount >= s.minimum,
    'Minimum payment is ' + money(s.minimum) + '.',
  );
  check(amount <= s.maximum, 'Maximum payment is ' + money(s.maximum) + '.');
  return { method, outstanding, person };
}
function initiate(p: Store, o: Order, c: Input<'initiate'>) {
  const s = p.settings;
  ensureNew(p, c.key);
  const { method, outstanding } = prepare(p, o, c.methodId, c.amount);
  check(
    method.type !== 'Cash on Delivery',
    'Record cash from the COD Payments page after delivery.',
  );
  check(method.type !== 'Wallet', 'Post wallet payments from the Wallet Payments page.');
  check(s.partial || c.amount === outstanding, 'Partial payments are disabled.');
  check(
    s.walletSplit ||
      !own(p.transactions, o.id).some((t) => collects(t) && t.type === 'Wallet Debit'),
    'Splitting a wallet payment with an online payment is disabled.',
  );
  const failed = own(p.attempts, o.id).filter((a) =>
    ['Failed', 'Expired'].includes(a.status),
  ).length;
  check(failed <= s.retryLimit, 'The retry limit is reached for this order.');
  checkOutcome(p, c.outcome);
  const a = openAttemptFor(
    p,
    o,
    method,
    c.amount,
    c.key,
    now(),
    new Date(Date.now() + s.expiryMinutes * 60000).toISOString(),
  );
  respond(p, o, a, c, s.capturePolicy === 'Manual');
  return a.id;
}
function checkOutcome(p: Store, outcome: string) {
  check(
    p.settings.simulateFailure || !['Failed', 'Expired', 'Timeout'].includes(outcome),
    'Failure simulation is disabled.',
  );
  check(
    p.settings.simulatePending || outcome !== 'Pending',
    'Pending payment simulation is disabled.',
  );
}
function respond(
  p: Store,
  o: Order,
  a: Store['attempts'][number],
  c: Pick<Input<'simulate'>, 'outcome' | 'failure'>,
  manual: boolean,
) {
  const method = p.methods.find((m) => m.id === a.methodId)!;
  // Manual capture turns an immediate success into a hold.
  const outcome = c.outcome === 'Success' && manual ? 'Authorized' : c.outcome;
  applyResult(
    p,
    o,
    a,
    method,
    mockProvider.charge({ reference: a.id, outcome, failure: c.failure }),
  );
  if (
    a.status === 'Failed' &&
    !o.exceptions.some(
      (x) => x.type === 'Payment Failure' && !['Resolved', 'Dismissed'].includes(x.status),
    )
  )
    issue(o, 'Payment Failure', a.id + ': ' + a.failureReason);
}
function wallet(p: Store, o: Order, c: Input<'wallet'>) {
  const s = p.settings;
  check(!p.transactions.some((t) => t.key === c.key), 'This submission is already recorded.');
  const method = methodFor(p, 'Wallet');
  const { outstanding, person } = prepare(p, o, method.id, c.amount);
  check(s.walletPartial || c.amount === outstanding, 'Partial wallet payments are disabled.');
  check(
    s.walletSplit ||
      !own(p.transactions, o.id).some((t) => collects(t) && t.type !== 'Wallet Debit'),
    'Splitting a wallet payment with an online payment is disabled.',
  );
  check(
    s.walletRule === 'Active customers'
      ? person.status === 'Active'
      : person.emailCheck === 'Verified' && person.phoneCheck === 'Verified',
    'This customer does not meet the wallet eligibility rule.',
  );
  // The existing ledger enforces balance, freeze and restriction rules.
  const reference = o.id + '-W' + (own(p.transactions, o.id).length + 1);
  const entry = commit({
    action: 'adjust',
    id: o.customerId,
    data: {
      type: 'Mock purchase debit',
      ledger: 'Wallet',
      amount: c.amount,
      reference,
      reason: 'Order payment',
      notes: '',
      expires: '',
    },
  });
  const t = post(p, o, { type: 'Wallet Debit', amount: c.amount, method, source: entry.id });
  t.key = c.key;
  record(p, o.id, 'Wallet Payment Posted', t.id, reference);
  return t.id;
}
function reverse(p: Store, o: Order, id: string, reason: string) {
  const t = p.transactions.find((x) => x.id === id);
  check(
    t && t.type === 'Wallet Debit' && t.status === 'Successful',
    'Only a posted wallet payment can be reversed.',
  );
  check(
    !p.transactions.some((x) => x.type === 'Corrective Reversal' && x.sourceReference === t.id),
    'This payment is already reversed.',
  );
  check(!aggregate(o).dispatched, 'Dispatched orders need a return, not a payment correction.');
  check(!requirements(p, o).length, 'This order has a refund requirement. Use Returns & Refunds.');
  commit({
    action: 'adjust',
    id: o.customerId,
    data: {
      type: 'Corrective reversal',
      ledger: 'Wallet',
      amount: 0,
      reference: 'REV-' + t.sourceReference,
      reverse: t.sourceReference,
      reason,
      notes: '',
      expires: '',
    },
  });
  const r = post(p, o, {
    type: 'Corrective Reversal',
    amount: t.amount,
    method: methodFor(p, 'Wallet'),
    source: t.id,
  });
  for (const x of p.allocations.filter((x) => x.transactionReference === t.id))
    p.allocations.push({
      ...x,
      id: 'ALC-' + r.id + '-' + x.sellerOrderId,
      transactionReference: r.id,
      amount: -x.amount,
      type: 'Reversal',
      createdAt: r.date,
    });
  record(p, o.id, 'Corrective Transaction Posted', r.id, reason);
}
function cash(p: Store, c: Input<'collect'> | Input<'remit'>, orders: Order[]) {
  ensureNew(p, c.key);
  const { order, bundle } = findPayment(p, c.id);
  const view = collection(p, bundle);
  check(view, 'This order has no COD collection.');
  const events = (p.cod[order.id] ??= []);
  const reason = c.reason;
  if (c.action === 'collect') {
    const o = orders.find((x) => x.id === order.id);
    editable(o);
    check(c.confirmed || !p.settings.confirmCollection, 'Confirm the cash count.');
    check(
      view.eligible > 0,
      view.outstanding
        ? 'Record cash only after a delivery event.'
        : 'This collection is already complete.',
    );
    const { shipmentId } = c;
    const due = Math.min(view.eligible, c.due ?? view.eligible);
    check(c.amount <= due, 'Amount exceeds the collectable ' + money(due) + '.');
    if (!c.amount) {
      check(reason, 'Give a reason for the failed collection.');
      events.push(
        codEvent({ kind: 'fail', collector: c.collector, reason, key: c.key, shipmentId }),
      );
      record(p, o.id, 'COD Collection Failed', view.id, reason);
    } else {
      const short = c.amount < due;
      check(!short || reason || !p.settings.requireReason, 'Give a reason for the shortage.');
      collectCash(
        p,
        o,
        methodFor(p, 'Cash on Delivery'),
        codEvent({
          kind: 'collect',
          amount: c.amount,
          collector: c.collector,
          reason,
          key: c.key,
          shipmentId,
        }),
      );
      if (short) {
        events.push(
          codEvent({
            kind: 'exception',
            collector: c.collector,
            reason: reason || 'Shortage',
            shipmentId,
          }),
        );
        record(
          p,
          o.id,
          'Discrepancy Identified',
          view.id,
          money(due - c.amount) + ' short. ' + reason,
        );
      }
    }
    sync(p, o);
    return;
  }
  const due = view.collected - view.remitted;
  check(c.confirmed || !p.settings.confirmRemittance, 'Confirm the cash hand-over.');
  check(due > 0, 'There is no collected cash to remit.');
  check(
    c.amount > 0 && c.amount <= due,
    'Remittance must be between ₹0.01 and the held ' + money(due) + '.',
  );
  check(
    c.amount === due || reason || !p.settings.requireReason,
    'Give a reason for the remaining cash.',
  );
  const reference = c.reference || uid('SLIP');
  check(
    !Object.values(p.cod)
      .flat()
      .some((e) => e.kind === 'remit' && e.reference === reference),
    'This remittance reference is already used.',
  );
  // Custody moves to the marketplace. No customer payment is posted.
  events.push(
    codEvent({
      kind: 'remit',
      amount: c.amount,
      collector: view.collector,
      reference,
      reason: c.amount < due ? reason : '',
      key: c.key,
    }),
  );
  record(p, order.id, 'COD Remittance Recorded', view.id, money(c.amount) + ' · ' + reference);
}
function batch(p: Store, c: Input<'batch'>) {
  check(
    isValidRange(c) && c.to <= todayKey() && dayNumber(c.to) - dayNumber(c.from) < 31,
    'Choose up to 31 days, ending today or earlier.',
  );
  check(
    !p.batches.some(
      (b) => b.status !== 'Completed' && b.source === c.source && b.from <= c.to && c.from <= b.to,
    ),
    'An open batch already covers this source and period.',
  );
  const done = reconciledSet(p, c);
  const records =
    c.records ?? syntheticStatement(internalRows(p, c).filter((r) => !done.has(r.reference)));
  check(records.length, 'There are no statement records for this period.');
  check(
    records.length <= 400,
    'This statement has ' + records.length + ' records. Choose a shorter period (limit 400).',
  );
  const id = uid('REC');
  p.batches.push({
    id,
    source: c.source,
    origin: c.records ? 'Uploaded CSV' : 'Synthetic statement',
    from: c.from,
    to: c.to,
    status: 'Draft',
    records,
    items: [],
    by: actor,
    createdAt: now(),
    completedAt: '',
  });
  return id;
}
/** Imported items inside the baseline age count as reconciled too. */
function reconciledSet(
  p: Store,
  { source, from, to }: { source: string; from: string; to: string },
) {
  const r = reconciler(p);
  return new Set(
    internalRows(p, { source, from, to })
      .filter((row) => r.row(source, row) === 'Reconciled')
      .map((row) => row.reference),
  );
}
function events(
  p: Store,
  reference: string,
  type: string,
  id: string,
  description = '',
  previous = '',
  next = '',
) {
  // Statement items for COD use hand-over references, which findPayment resolves only when imported.
  const orderId = p.transactions.find((t) => t.id === reference)?.orderId;
  if (orderId) record(p, orderId, type, id, description, previous, next);
}
function dispute(p: Store, c: Input<'dispute'>) {
  const { bundle } = findPayment(p, c.reference);
  const { payment, transactions, figures: f } = bundle;
  const t = transactions.find((x) => x.id === c.reference) ?? transactions.at(-1);
  const limit = t?.amount ?? f.obligation;
  check(c.amount <= limit, 'Disputed amount cannot exceed ' + money(limit) + '.');
  check(
    !p.disputes.some(
      (d) =>
        d.paymentId === payment.id &&
        d.type === c.type &&
        !['Resolved', 'Closed'].includes(d.status),
    ),
    'An open dispute of this type already exists for the payment.',
  );
  const id = uid('DSP');
  p.disputes.push({
    id,
    paymentId: payment.id,
    transactionReference: t?.id ?? '',
    orderId: payment.orderId,
    customerId: payment.customerId,
    type: c.type,
    amount: c.amount,
    description: c.description,
    severity: c.severity,
    reviewer: '',
    evidence: c.evidence ? [c.evidence] : [],
    notes: [],
    status: 'Open',
    resolution: '',
    remedy: '',
    createdAt: now(),
    resolvedAt: '',
  });
  record(p, payment.orderId, 'Dispute Created', id, c.type, '', 'Open');
  return id;
}
function review(p: Store, c: Input<'review'>) {
  const d = p.disputes.find((x) => x.id === c.id);
  check(d && d.status !== 'Closed', 'Closed disputes are read-only.');
  const changed = c.status !== d.status;
  check(
    !changed || disputeTransitions[d.status].includes(c.status),
    'A ' + d.status.toLowerCase() + ' dispute cannot move to ' + c.status.toLowerCase() + '.',
  );
  check(c.status === 'Open' || c.reviewer, 'Assign a reviewer.');
  if (changed && c.status === 'Resolved') {
    check(c.resolution, 'Enter resolution notes.');
    if (c.remedy === 'Refund requirement') {
      const { figures: f } = findPayment(p, d.orderId).bundle;
      check(
        c.refund > 0 && c.refund <= Math.min(f.refundable, d.amount),
        'Refund requirement must be between ₹0.01 and ' +
          money(Math.min(f.refundable, d.amount)) +
          '.',
      );
      const id = uid('RFQ');
      p.requirements.push({
        id,
        source: 'Dispute',
        sourceId: d.id,
        paymentId: d.paymentId,
        orderId: d.orderId,
        amount: c.refund,
        status: 'Pending',
        createdAt: now(),
      });
      record(p, d.orderId, 'Refund Requirement Linked', id, money(c.refund), '', 'Pending');
    }
    Object.assign(d, { resolution: c.resolution, remedy: c.remedy, resolvedAt: now() });
  }
  if (c.note) d.notes.unshift({ id: uid('NOTE'), content: c.note, by: actor, date: now() });
  if (c.evidence) d.evidence.push(c.evidence);
  record(
    p,
    d.orderId,
    changed ? 'Dispute ' + c.status : 'Dispute Updated',
    d.id,
    c.reviewer !== d.reviewer ? 'Assigned to ' + c.reviewer : '',
    d.status,
    c.status,
  );
  d.reviewer = c.reviewer;
  d.status = c.status;
}

function run(p: Store, c: Command, orders: Order[]): string {
  const orderOf = (id: string) => {
    const o = orders.find((x) => x.id === id);
    editable(o);
    return o;
  };
  switch (c.action) {
    case 'initiate':
    case 'wallet': {
      const o = orderOf(c.orderId);
      const id = c.action === 'wallet' ? wallet(p, o, c) : initiate(p, o, c);
      sync(p, o);
      return id;
    }
    case 'simulate':
    case 'capture':
    case 'cancel':
    case 'void': {
      const a = p.attempts.find((x) => x.id === c.id);
      check(a, 'Payment attempt not found.');
      const o = orderOf(a.orderId);
      const method = p.methods.find((m) => m.id === a.methodId)!;
      if ('reason' in c) {
        check(openAttempt(a), 'This attempt is already closed.');
        check(
          (a.status === 'Authorized') === (c.action === 'void'),
          c.action === 'void'
            ? 'Only an authorization can be voided.'
            : 'Void the authorization instead.',
        );
        close(p, o, a, method, lapsed(a) ? 'Expired' : 'Cancelled', c.reason);
      } else {
        check(!lapsed(a), 'This payment session has expired. Cancel it and retry.');
        if ('fail' in c)
          capture(
            p,
            o,
            a,
            method,
            c.amount,
            mockProvider.capture({ reference: a.id, fail: c.fail }),
          );
        else {
          checkOutcome(p, c.outcome);
          check(
            a.status !== 'Authorized' && attemptTransitions[a.status].length,
            'This attempt is not awaiting confirmation.',
          );
          check(c.outcome !== 'Pending', 'The attempt is already pending.');
          check(
            ['Failed', 'Expired', 'Timeout'].includes(c.outcome) ||
              a.requested <= liveFigures(p, o).outstanding,
            'The requested amount now exceeds the outstanding amount.',
          );
          respond(p, o, a, c, p.settings.capturePolicy === 'Manual');
        }
      }
      sync(p, o);
      return a.id;
    }
    case 'reverse': {
      const t = p.transactions.find((x) => x.id === c.id);
      const o = orderOf(t?.orderId ?? '');
      reverse(p, o, c.id, c.reason);
      sync(p, o);
      return c.id;
    }
    case 'collect':
    case 'remit':
      cash(p, c, orders);
      return c.id;
    case 'method': {
      const old = p.methods.find((m) => m.id === c.data.id);
      check(!c.data.id || old, 'Payment method not found.');
      check(
        !p.methods.some(
          (m) =>
            m !== old &&
            (m.code === c.data.code || m.name.toLowerCase() === c.data.name.toLowerCase()),
        ),
        'Method name and code must be unique.',
      );
      check(!old || old.type === c.data.type, 'The type of an existing method cannot change.');
      check(
        old || !['Wallet', 'Cash on Delivery'].includes(c.data.type),
        'Wallet and Cash on Delivery each have one built-in method.',
      );
      check(
        c.data.active || p.settings.defaultMethod !== c.data.id,
        'Choose another default method before deactivating this one.',
      );
      const id = old?.id ?? 'method-' + crypto.randomUUID().slice(0, 8);
      const next = { ...c.data, id, createdAt: old?.createdAt ?? now(), updatedAt: now() };
      p.methods = old ? p.methods.map((m) => (m === old ? next : m)) : [...p.methods, next];
      return id;
    }
    case 'move': {
      const list = [...p.methods].sort((a, b) => a.order - b.order);
      const i = list.findIndex((m) => m.id === c.id);
      const j = c.up ? i - 1 : i + 1;
      check(i >= 0 && list[j], 'This method cannot move further.');
      [list[i], list[j]] = [list[j], list[i]];
      p.methods = list.map((m, order) => ({ ...m, order }));
      return c.id;
    }
    case 'provider': {
      const x = p.providers.find((v) => v.id === c.id);
      check(x, 'Mock provider not found.');
      Object.assign(x, { active: c.active, outcome: c.outcome });
      return x.id;
    }
    case 'batch':
      return batch(p, c);
    case 'match': {
      const b = p.batches.find((x) => x.id === c.id);
      check(b, 'Reconciliation batch not found.');
      matchBatch(b, internalRows(p, b), reconciledSet(p, b), p.settings.tolerance);
      for (const i of b.items)
        events(
          p,
          i.internal,
          i.match === 'Matched' ? 'Transaction Matched' : 'Discrepancy Identified',
          b.id,
          i.type,
          'Not Reconciled',
          i.match,
        );
      return b.id;
    }
    case 'item': {
      const b = p.batches.find((x) => x.items.some((i) => i.id === c.id));
      check(b?.status === 'In Review', 'Only items in an open, matched batch can change.');
      const item = b.items.find((i) => i.id === c.id)!;
      check(c.link || c.notes, 'Add resolution notes or link a transaction.');
      if (c.link) linkItem(b, item, c.link, p.settings.tolerance);
      item.notes = c.notes || item.notes;
      events(
        p,
        item.internal,
        c.link ? 'Transaction Matched' : 'Discrepancy Reviewed',
        b.id,
        c.notes,
      );
      return b.id;
    }
    case 'complete': {
      const b = p.batches.find((x) => x.id === c.id);
      check(b?.status === 'In Review', 'Match the batch before completing it.');
      const open = b.items.filter(
        (i) =>
          i.match !== 'Matched' &&
          !i.notes &&
          (i.match === 'Unmatched' ? p.settings.requireReview : p.settings.requireReason),
      );
      check(!open.length, open.length + ' discrepancies still need resolution notes.');
      Object.assign(b, { status: 'Completed', completedAt: now() });
      return b.id;
    }
    case 'dispute':
      return dispute(p, c);
    case 'review':
      review(p, c);
      return c.id;
    case 'settings': {
      const { allowCOD, wallet: walletOn, ...settings } = c.settings;
      check(
        p.methods.some((m) => m.id === settings.defaultMethod && m.active),
        'Choose an active default method.',
      );
      p.settings = settings;
      const order = readOrders().settings;
      if (order.allowCOD !== allowCOD)
        executeOrder({ action: 'settings', settings: { ...order, allowCOD } });
      const customer = customerData().state.settings;
      if (customer.wallet !== walletOn)
        commit({ action: 'settings', data: { ...customer, wallet: walletOn } });
      return '';
    }
  }
}
export function executePayment(input: unknown) {
  const c = commandSchema.parse(input);
  let paidOrder = '';
  const id = transaction(() => {
    const p = readPayments();
    const s = readOrders();
    const before = JSON.stringify(s.orders);
    const result = run(p, c, s.orders);
    // Settings are written by their owner and must not be overwritten here.
    if (JSON.stringify(s.orders) !== before) {
      saveOrders(s);
      const o =
        'orderId' in c ? c.orderId : p.attempts.find((a) => 'id' in c && a.id === c.id)?.orderId;
      paidOrder =
        s.orders.find((x) => x.id === o && x.payment === 'Paid' && !x.confirmed)?.id ?? '';
    }
    savePayments(p);
    return result;
  });
  // The payment is final even when stock or a review blocks automatic confirmation.
  if (paidOrder && !readOrders().settings.manualConfirmation)
    try {
      executeOrder({ action: 'confirm', ids: [paidOrder] });
    } catch {
      return { id, warning: 'Payment recorded. The order needs manual confirmation.' };
    }
  return { id };
}
