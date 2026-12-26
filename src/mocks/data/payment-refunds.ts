import { check, money, sum, type Order } from '@/modules/admin/orders/shared/domain';
import {
  collects,
  split,
  type Method,
  type RefundRequirement,
  type RefundReview,
  type Store,
  type Transaction,
} from '@/modules/admin/payments/shared/domain';
import type { Outcome, RefundMode, Settings } from '@/modules/admin/returns-refunds/shared/domain';
import { now } from './clock';
import { commit } from './customer-actions';
import { customerData } from './customers';
import {
  liveFigures,
  methodFor,
  openRefund,
  own,
  post,
  record,
  refundsOf,
  requirements,
} from './payment-ledger';

// Refunds are 'Refund Reference' transactions in the payment ledger. There is no second repository.
const cash = 'Cash on Delivery';
const wallet: RefundMode = 'Customer Wallet';
const offline: RefundMode = 'Mock Offline COD Refund';

export function requirementOf(p: Store, o: Order, id: string) {
  const r = requirements(p, o).find((x) => x.id === id);
  check(r, 'Refund requirement not found.');
  return r;
}
export function saveReview(p: Store, r: RefundRequirement, next: Partial<RefundReview>) {
  const { approved, closed, reason, reviewer, decidedAt, notes } = r;
  (p.refunds ??= {})[r.id] = { approved, closed, reason, reviewer, decidedAt, notes, ...next };
}
/** What each collected payment can still give back. */
export function refundSources(p: Store, o: Order) {
  const rows = own(p.transactions, o.id);
  return rows
    .filter(collects)
    .map((t) => ({
      source: t.id,
      method: t.method,
      type: t.methodType,
      captured: t.amount,
      available:
        t.amount -
        sum(
          rows.filter(
            (r) =>
              (r.type === 'Corrective Reversal' &&
                r.sourceReference === t.id &&
                r.status === 'Successful') ||
              (r.refund?.source === t.id && (r.status === 'Successful' || openRefund(r))),
          ),
          (r) => r.amount,
        ),
    }))
    .filter((s) => s.available > 0);
}
export function refundModes(p: Store, o: Order, allowWallet: boolean): RefundMode[] {
  const sources = refundSources(p, o);
  const { settings } = customerData().state;
  return [
    ...(sources.some((s) => s.type !== cash) ? ['Original payment method' as const] : []),
    ...(allowWallet && settings.wallet && settings.refunds ? [wallet] : []),
    ...(sources.some((s) => s.type === cash) ? [offline] : []),
  ];
}
/** The highest amount that may be sent now. It is calculated again right before every posting. */
export function payable(p: Store, o: Order, r: RefundRequirement) {
  if (r.closed) return 0;
  return Math.max(
    0,
    Math.min(
      r.approved - r.completed - r.processing,
      sum(refundSources(p, o), (s) => s.available),
      liveFigures(p, o).net,
    ),
  );
}
/**
 * Divides a refund across the collected payments in proportion to what each of them can return. The
 * parts always add up to the amount and never exceed their payment.
 */
export function allocateRefund(p: Store, o: Order, amount: number, mode: RefundMode) {
  const sources = refundSources(p, o).filter((s) => mode !== offline || s.type === cash);
  const total = sum(sources, (s) => s.available);
  check(amount <= total, 'Only ' + money(total) + ' can be refunded with this method.');
  return split(
    amount,
    sources.map((s) => s.available),
  )
    .map((part, i) => ({ ...sources[i], amount: part }))
    .filter((s) => s.amount > 0);
}

/** Seller shares of one refund, stored as negative allocations. */
function allocateSellers(p: Store, o: Order, r: RefundRequirement, t: Transaction) {
  const rows = own(p.allocations, o.id);
  const ids = [...new Set(o.items.map((i) => i.groupId))];
  const cancellation = o.cancellations.find((c) => c.id === r.sourceId);
  const weights = ids.map((id) =>
    r.sellerOrderId
      ? Number(id === r.sellerOrderId)
      : cancellation
        ? sum(cancellation.lines, (l) => {
            const item = o.items.find((i) => i.id === l.itemId)!;
            return item.groupId === id ? Math.round((item.total * l.quantity) / item.quantity) : 0;
          })
        : Math.max(
            0,
            sum(
              rows.filter((a) => a.sellerOrderId === id),
              (a) => a.amount,
            ),
          ),
  );
  split(t.amount, weights).forEach((amount, i) => {
    const item = o.items.find((x) => x.groupId === ids[i])!;
    if (amount)
      p.allocations.push({
        id: 'ALC-' + t.id + '-' + (i + 1),
        paymentId: t.paymentId,
        transactionReference: t.id,
        orderId: o.id,
        sellerOrderId: ids[i],
        sellerId: item.sellerId,
        store: item.store,
        amount: -amount,
        type: 'Refund',
        createdAt: now(),
      });
  });
}
/** Money leaves only here. A wallet refund adds exactly one ledger credit, named after its transaction. */
function complete(p: Store, o: Order, r: RefundRequirement, t: Transaction) {
  t.status = 'Successful';
  t.failureCode = '';
  t.failureReason = '';
  t.date = now();
  if (t.methodType === 'Wallet')
    t.refund!.walletEntryId = commit({
      action: 'adjust',
      id: o.customerId,
      data: {
        type: 'Mock refund credit',
        ledger: 'Wallet',
        amount: t.amount,
        reference: t.id,
        reason: 'Refund for ' + o.id,
        notes: r.id,
        expires: '',
      },
    }).id;
  allocateSellers(p, o, r, t);
  record(
    p,
    o.id,
    'Refund Completed',
    t.id,
    money(t.amount) + ' · ' + t.refund!.mode,
    '',
    'Successful',
  );
}
function fail(p: Store, o: Order, t: Transaction) {
  t.status = 'Failed';
  t.failureCode = 'PROVIDER';
  t.failureReason = 'Simulated refund failure';
  t.date = now();
  record(p, o.id, 'Refund Failed', t.id, t.failureReason, '', 'Failed');
}
type Part = { source: string; method: string; type: string; amount: number };
function send(
  p: Store,
  o: Order,
  r: RefundRequirement,
  part: Part,
  {
    mode,
    outcome,
    key,
    attempt,
    retryOf = '',
  }: {
    mode: RefundMode;
    outcome: Outcome;
    key: string;
    attempt: number;
    retryOf?: string;
  },
) {
  const back = mode === wallet ? 'Wallet' : part.type;
  const method: Method =
    p.methods.find((m) => m.type === back && m.name === part.method) ?? methodFor(p, back);
  const t = post(p, o, {
    type: 'Refund Reference',
    amount: part.amount,
    status: 'Pending',
    method,
    source: r.id,
    key,
    refund: {
      requirementId: r.id,
      source: part.source,
      // Cash cannot go back through a provider, so that part is always an offline refund.
      mode: back === cash ? offline : mode,
      attempt,
      retryOf,
      walletEntryId: '',
    },
  });
  record(
    p,
    o.id,
    'Refund Initiated',
    t.id,
    money(t.amount) + ' · attempt ' + attempt,
    '',
    'Pending',
  );
  if (outcome === 'Success') complete(p, o, r, t);
  if (outcome === 'Failed') fail(p, o, t);
  return t;
}
const fresh = (p: Store, key: string) =>
  check(!p.transactions.some((t) => t.key === key), 'This refund was already submitted.');
function attempts(p: Store, r: RefundRequirement, limit: number) {
  const rows = refundsOf(p, r);
  const failures = new Set(rows.filter((t) => t.status === 'Failed').map((t) => t.refund!.attempt))
    .size;
  check(failures <= limit, 'The retry limit of ' + limit + ' is reached for this refund.');
  return Math.max(0, ...rows.map((t) => t.refund!.attempt)) + 1;
}
export function startRefund(
  p: Store,
  o: Order,
  id: string,
  c: { amount: number; mode: RefundMode; outcome: Outcome; key: string },
  s: Settings,
) {
  fresh(p, c.key);
  check(s.refunds, 'Refunds are disabled in settings.');
  const r = requirementOf(p, o, id);
  check(!r.closed, 'This refund request is ' + r.closed.toLowerCase() + '.');
  check(r.approved, 'Approve the refund first.');
  const most = payable(p, o, r);
  check(c.amount <= most, 'Only ' + money(most) + ' can be refunded now.');
  check(s.partialRefunds || c.amount === most, 'Partial refunds are disabled.');
  check(refundModes(p, o, s.wallet).includes(c.mode), c.mode + ' is not available for this order.');
  const attempt = attempts(p, r, s.retryLimit);
  return allocateRefund(p, o, c.amount, c.mode).map((part) =>
    send(p, o, r, part, { ...c, attempt }),
  );
}
const refundOf = (p: Store, id: string) => {
  const t = p.transactions.find((x) => x.id === id && x.refund);
  check(t?.refund, 'Refund transaction not found, or it is an imported read-only record.');
  return t as Transaction & { refund: NonNullable<Transaction['refund']> };
};
export function settleRefund(p: Store, o: Order, id: string, success: boolean) {
  const t = refundOf(p, id);
  check(openRefund(t), 'This refund transaction is already ' + t.status.toLowerCase() + '.');
  const r = requirementOf(p, o, t.refund.requirementId);
  if (success) complete(p, o, r, t);
  else fail(p, o, t);
}
/** A retry is a new transaction. The failed one is never changed. */
export function retryRefund(
  p: Store,
  o: Order,
  c: { id: string; outcome: Outcome; key: string },
  s: Settings,
) {
  fresh(p, c.key);
  const old = refundOf(p, c.id);
  check(old.status === 'Failed', 'Only a failed refund can be retried.');
  const r = requirementOf(p, o, old.refund.requirementId);
  check(
    !refundsOf(p, r).some((t) => t.refund!.retryOf === old.id),
    'This refund was already retried.',
  );
  check(old.amount <= payable(p, o, r), 'The refundable amount changed. Start a new refund.');
  const source = refundSources(p, o).find((x) => x.source === old.refund.source);
  check(source && source.available >= old.amount, 'The original payment has no refundable amount.');
  return send(
    p,
    o,
    r,
    { ...source, amount: old.amount },
    {
      mode: old.refund.mode as RefundMode,
      outcome: c.outcome,
      key: c.key,
      attempt: attempts(p, r, s.retryLimit),
      retryOf: old.id,
    },
  );
}
export function cancelRefund(p: Store, o: Order, id: string, reason: string) {
  const t = refundOf(p, id);
  check(openRefund(t), 'Only a pending refund can be cancelled.');
  t.status = 'Cancelled';
  t.failureReason = reason;
  record(p, o.id, 'Refund Cancelled', t.id, reason, 'Pending', 'Cancelled');
}
