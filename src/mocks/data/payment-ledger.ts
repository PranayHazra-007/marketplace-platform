import {
  aggregate,
  check,
  groups,
  money,
  sum,
  type Order,
} from '@/modules/admin/orders/shared/domain';
import {
  attemptTransitions,
  collects,
  feeFor,
  figures,
  openAttempt,
  orderStatus,
  split,
  type Attempt,
  type CodEvent,
  type Method,
  type RefundInfo,
  type RefundRequirement,
  type Requirement,
  type Store,
  type Transaction,
} from '@/modules/admin/payments/shared/domain';
import type { ProviderResult } from '@/modules/admin/payments/shared/provider';
import { now } from './clock';

// Every live payment change goes through these functions. They mutate an in-memory store that
// the caller saves inside a transaction together with the order.
const actor = 'Super Admin';
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 12).toUpperCase();

export const paymentOf = (p: Store, orderId: string) => {
  const payment = p.payments.find((x) => x.orderId === orderId);
  check(payment, 'Payment record not found for ' + orderId);
  return payment;
};
export const own = <T extends { orderId: string }>(rows: T[], orderId: string) =>
  rows.filter((x) => x.orderId === orderId);
export const refundsOf = (p: Store, r: Pick<Requirement, 'id' | 'orderId'>) =>
  own(p.transactions, r.orderId).filter((t) => t.refund?.requirementId === r.id);
export const openRefund = (t: Transaction) => t.status === 'Pending' || t.status === 'Initiated';
/** Adds the review and the amounts that the transactions prove. */
function reviewed(p: Store, r: Requirement): RefundRequirement {
  const review = p.refunds?.[r.id] ?? {
    approved: 0,
    closed: '' as const,
    reason: r.reason ?? '',
    reviewer: '',
    decidedAt: '',
    notes: [],
  };
  const rows = refundsOf(p, r);
  const completed = sum(
    rows.filter((t) => t.status === 'Successful'),
    (t) => t.amount,
  );
  const processing = sum(rows.filter(openRefund), (t) => t.amount);
  const status =
    completed >= r.amount
      ? 'Refunded'
      : review.closed === 'Rejected' || review.closed === 'Cancelled'
        ? review.closed
        : processing
          ? 'Processing'
          : completed
            ? 'Partially Refunded'
            : !review.approved
              ? 'Pending Review'
              : rows.at(-1)?.status === 'Failed'
                ? 'Failed'
                : 'Approved';
  return {
    ...r,
    ...review,
    status,
    completed,
    processing,
    remaining: review.closed ? processing : r.amount - completed,
  };
}
export function requirements(p: Store, o: Order): RefundRequirement[] {
  return [
    ...o.cancellations.flatMap((c) =>
      c.refund
        ? [
            {
              id: c.refund.id,
              source: 'Cancellation' as const,
              sourceId: c.id,
              paymentId: 'PAY-' + o.id,
              orderId: o.id,
              amount: c.refund.amount,
              status: c.refund.status,
              createdAt: c.resolved || c.date,
            },
          ]
        : [],
    ),
    ...own(p.requirements, o.id),
  ].map((r) => reviewed(p, r));
}
/** A closed requirement only credits what was sent before it was closed. */
const creditOf = (r: RefundRequirement) =>
  r.closed ? Math.min(r.credit ?? 0, r.completed) : (r.credit ?? 0);
export function liveFigures(p: Store, o: Order) {
  const a = aggregate(o);
  const due = requirements(p, o);
  return figures(
    own(p.transactions, o.id),
    own(p.attempts, o.id),
    a.total - a.adjustment - sum(due, creditOf),
    sum(due, (r) => r.remaining),
  );
}
export function record(
  p: Store,
  orderId: string,
  type: string,
  reference: string,
  description = '',
  previous = '',
  next = '',
  date = now(),
  by = actor,
) {
  p.events.unshift({
    id: uid('PEV'),
    paymentId: 'PAY-' + orderId,
    type,
    reference,
    description,
    previous,
    next,
    by,
    date,
  });
}
/** Copies the derived status and net paid amount to the order. Nothing else may set them. */
export function sync(p: Store, o: Order) {
  const payment = paymentOf(p, o.id);
  const f = liveFigures(p, o);
  const due = requirements(p, o);
  o.credit = sum(due, creditOf);
  o.refunded = sum(due, (r) => Math.min(creditOf(r), r.completed));
  for (const c of o.cancellations)
    if (c.refund) c.refund.status = due.find((r) => r.id === c.refund!.id)!.status;
  const next = orderStatus(f.status);
  const at = now();
  payment.updatedAt = at;
  payment.paidAt = f.net > 0 && !f.outstanding ? payment.paidAt || at : '';
  if (o.payment !== next || o.paid !== f.net) {
    o.events.unshift({
      id: uid('EV'),
      type: 'Mock payment updated',
      description: money(f.net) + ' paid · ' + money(f.outstanding) + ' outstanding',
      reference: payment.reference,
      previous: o.payment,
      next,
      by: actor,
      date: at,
    });
    o.updated = at;
  }
  o.payment = next;
  o.paid = f.net;
  return f;
}
function allocate(p: Store, o: Order, t: Transaction, atOrder: boolean) {
  const previous = own(p.allocations, o.id);
  const sellers = groups(o);
  const weights = sellers.map((g) =>
    atOrder
      ? g.total
      : Math.max(
          0,
          g.total -
            g.adjustment -
            sum(
              previous.filter((x) => x.sellerOrderId === g.id),
              (x) => x.amount,
            ),
        ),
  );
  split(t.amount, weights).forEach((amount, i) => {
    const g = sellers[i];
    if (amount)
      p.allocations.push({
        id: 'ALC-' + t.id + '-' + (i + 1),
        paymentId: t.paymentId,
        transactionReference: t.id,
        orderId: o.id,
        sellerOrderId: g.id,
        sellerId: g.items[0].sellerId,
        store: g.items[0].store,
        amount,
        type: 'Collection',
        createdAt: t.date,
      });
  });
  record(
    p,
    o.id,
    'Payment Allocation Created',
    t.id,
    sellers.length + ' seller order(s)',
    '',
    '',
    t.date,
    t.by,
  );
}
type Posting = {
  type: Transaction['type'];
  amount: number;
  status?: Transaction['status'];
  attempt?: Attempt;
  method: Method;
  source?: string;
  result?: Partial<ProviderResult>;
  date?: string;
  by?: string;
  atOrder?: boolean;
  key?: string;
  refund?: RefundInfo;
};
export function post(
  p: Store,
  o: Order,
  {
    type,
    amount,
    status = 'Successful',
    attempt,
    method,
    source = '',
    result,
    date = now(),
    by = actor,
    atOrder = false,
    key,
    refund,
  }: Posting,
) {
  check(Number.isSafeInteger(amount) && amount > 0, 'Enter a positive amount.');
  const id = 'TXN-' + o.id + '-' + (own(p.transactions, o.id).length + 1);
  const t: Transaction = {
    id,
    reference: id,
    paymentId: 'PAY-' + o.id,
    orderId: o.id,
    customerId: o.customerId,
    attemptId: attempt?.id ?? '',
    type,
    method: method.name,
    methodType: method.type,
    provider: providerFor(p, method.type),
    providerReference: result?.reference ?? '',
    amount,
    currency: o.currency,
    status,
    fee: 0,
    failureCode: result?.failureCode ?? '',
    failureReason: result?.failureReason ?? '',
    sourceReference: source,
    by,
    date,
    createdAt: date,
    key,
    refund,
  };
  p.transactions.push(t);
  settled(p, o, t, method, atOrder);
  return t;
}
function settled(p: Store, o: Order, t: Transaction, method: Method, atOrder = false) {
  if (!collects(t)) return;
  t.fee = feeFor(t.amount, method);
  allocate(p, o, t, atOrder);
}
export function providerFor(p: Store, type: string) {
  const provider = p.providers.find((x) => x.types.includes(type));
  check(provider, 'No mock provider supports ' + type);
  return provider.name;
}
export function methodFor(p: Store, type: string) {
  const method = p.methods.find(
    (m) => m.id === 'method-' + type.toLowerCase().replaceAll(' ', '-'),
  );
  check(method, 'Payment method is not configured: ' + type);
  return method;
}
export function openAttemptFor(
  p: Store,
  o: Order,
  method: Method,
  amount: number,
  key: string,
  date = now(),
  expiresAt = '',
) {
  const number = own(p.attempts, o.id).length + 1;
  const a: Attempt = {
    id: 'ATT-' + o.id + '-' + number,
    paymentId: 'PAY-' + o.id,
    orderId: o.id,
    number,
    methodId: method.id,
    method: method.name,
    type: method.type,
    provider: providerFor(p, method.type),
    requested: amount,
    status: 'Initiated',
    failureCode: '',
    failureReason: '',
    initiatedAt: date,
    completedAt: '',
    expiresAt,
    key,
  };
  p.attempts.push(a);
  record(
    p,
    o.id,
    number > 1 ? 'Payment Retried' : 'Payment Attempt Initiated',
    a.id,
    method.name + ' · ' + money(amount),
    '',
    'Initiated',
    date,
  );
  return a;
}
function move(
  p: Store,
  a: Attempt,
  status: Attempt['status'],
  event: string,
  description = '',
  date = now(),
) {
  check(
    attemptTransitions[a.status].includes(status),
    'A ' + a.status.toLowerCase() + ' attempt cannot become ' + status.toLowerCase() + '.',
  );
  record(p, a.orderId, event, a.id, description, a.status, status, date);
  a.status = status;
  if (!openAttempt(a)) a.completedAt = date;
}
/** Applies one provider response. The attempt state machine makes repeated responses fail. */
export function applyResult(
  p: Store,
  o: Order,
  a: Attempt,
  method: Method,
  r: ProviderResult,
  date = now(),
  atOrder = false,
) {
  const pending = p.transactions.find((t) => t.attemptId === a.id && t.status === 'Pending');
  if (r.status === 'Pending') {
    move(p, a, 'Pending', 'Payment Pending', 'Awaiting mock provider confirmation', date);
    post(p, o, {
      type: 'Payment Collection',
      amount: a.requested,
      status: 'Pending',
      attempt: a,
      method,
      result: r,
      date,
    });
    return;
  }
  a.failureCode = r.failureCode;
  a.failureReason = r.failureReason;
  if (r.status === 'Authorized') {
    if (pending) pending.status = 'Cancelled';
    move(
      p,
      a,
      'Authorized',
      'Payment Authorized',
      money(a.requested) + ' held, not captured',
      date,
    );
    post(p, o, { type: 'Authorization', amount: a.requested, attempt: a, method, result: r, date });
    return;
  }
  const success = r.status === 'Successful';
  move(
    p,
    a,
    r.status,
    success ? 'Payment Captured' : 'Payment Failed',
    success ? money(a.requested) : r.failureReason,
    date,
  );
  const status = success ? 'Successful' : 'Failed';
  if (pending) {
    // The amount never changes. Only the unresolved status settles.
    Object.assign(pending, {
      status,
      failureCode: r.failureCode,
      failureReason: r.failureReason,
      providerReference: r.reference,
      date,
    });
    settled(p, o, pending, method, atOrder);
  } else
    post(p, o, {
      type: 'Payment Collection',
      amount: a.requested,
      status,
      attempt: a,
      method,
      result: r,
      date,
      atOrder,
    });
}
export function capture(
  p: Store,
  o: Order,
  a: Attempt,
  method: Method,
  amount: number,
  r: ProviderResult,
) {
  check(
    a.status === 'Authorized',
    'Only an authorized attempt can be captured. It may already be captured.',
  );
  const held = sum(
    p.transactions.filter(
      (t) => t.attemptId === a.id && t.type === 'Authorization' && t.status === 'Successful',
    ),
    (t) => t.amount,
  );
  check(amount > 0 && amount <= held, 'Capture cannot exceed the authorized ' + money(held) + '.');
  check(amount <= liveFigures(p, o).outstanding, 'Capture cannot exceed the outstanding amount.');
  if (r.status !== 'Successful') {
    const t = post(p, o, {
      type: 'Capture',
      amount,
      status: 'Failed',
      attempt: a,
      method,
      result: r,
    });
    record(p, o.id, 'Payment Failed', t.id, 'Capture failed. The authorization is still held.');
    return;
  }
  post(p, o, { type: 'Capture', amount, attempt: a, method, result: r });
  move(p, a, 'Successful', 'Payment Captured', money(amount));
  if (amount < held) {
    const t = post(p, o, { type: 'Authorization Void', amount: held - amount, attempt: a, method });
    record(p, o.id, 'Authorization Voided', t.id, 'Uncaptured remainder released');
  }
}
export function close(
  p: Store,
  o: Order,
  a: Attempt,
  method: Method,
  status: 'Cancelled' | 'Expired',
  reason: string,
) {
  const authorized = a.status === 'Authorized';
  a.failureCode = status === 'Expired' ? 'EXPIRED' : 'CANCELLED';
  a.failureReason = reason;
  for (const t of p.transactions)
    if (t.attemptId === a.id && t.status === 'Pending') t.status = 'Cancelled';
  move(p, a, status, authorized ? 'Authorization Voided' : 'Payment Attempt ' + status, reason);
  if (authorized)
    post(p, o, { type: 'Authorization Void', amount: a.requested, attempt: a, method });
}
export function collectCash(p: Store, o: Order, method: Method, e: CodEvent, atOrder = false) {
  const t = post(p, o, {
    type: 'Payment Collection',
    amount: e.amount,
    method,
    source: 'COD-' + o.id,
    date: e.date,
    by: e.by,
    atOrder,
  });
  (p.cod[o.id] ??= []).push({ ...e, reference: t.id });
  record(
    p,
    o.id,
    'COD Collection Recorded',
    t.id,
    money(e.amount) + ' by ' + e.collector,
    '',
    '',
    e.date,
    e.by,
  );
}
export const codEvent = (e: Partial<CodEvent> & Pick<CodEvent, 'kind'>): CodEvent => ({
  id: uid('COE'),
  amount: 0,
  collector: '',
  reference: '',
  reason: '',
  by: actor,
  date: now(),
  key: '',
  ...e,
});
/** After an approved cancellation: returns the new refund commitment and releases unused holds. */
export function refundDue(p: Store, o: Order) {
  const f = liveFigures(p, o);
  return Math.max(0, Math.min(f.refundable, f.net - f.committed - f.obligation));
}
export function releaseAttempts(p: Store, o: Order) {
  const f = liveFigures(p, o);
  for (const a of own(p.attempts, o.id).filter(openAttempt))
    if (!f.obligation || (a.status !== 'Authorized' && a.requested > f.outstanding))
      close(
        p,
        o,
        a,
        p.methods.find((m) => m.id === a.methodId)!,
        'Cancelled',
        'Order value reduced by cancellation',
      );
}
