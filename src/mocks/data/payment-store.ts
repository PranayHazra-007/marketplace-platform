import { paymentMethods } from '@/modules/admin/dashboard/types';
import { dayNumber, shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  aggregate,
  check,
  groups,
  portion,
  sum,
  type Order,
} from '@/modules/admin/orders/shared/domain';
import { productSellers } from '@/modules/admin/products/constants';
import {
  failures,
  figures,
  feeFor,
  type Allocation,
  type Attempt,
  type Collection,
  type Dispute,
  type FailureCode,
  type Figures,
  type Method,
  type Payment,
  type Store,
  type Transaction,
} from '@/modules/admin/payments/shared/domain';
import { mockProvider } from '@/modules/admin/payments/shared/provider';
import { commit } from './customer-actions';
import { customerData } from './customers';
import { historical, readOrders } from './order-store';
import {
  applyResult,
  codEvent,
  collectCash,
  liveFigures,
  methodFor,
  openAttemptFor,
  own,
  paymentOf,
  post,
  providerFor,
  record,
  requirements,
} from './payment-ledger';
import {
  hash,
  matchBatch,
  reconciliationMap,
  syntheticStatement,
  type InternalRow,
} from './payment-reconcile';
import type { OrderRecord } from './purchases';

export const paymentKey = 'commerce-admin-payments-v1';
export const paymentVersion = () => localStorage.getItem(paymentKey) ?? '';
// Imported cash older than this is treated as remitted, and imported provider payments as reconciled.
const remittedAfter = 5;
const reconciledAfter = 7;
const age = (date: string) => dayNumber(todayKey()) - dayNumber(date.slice(0, 10));

function builtInMethods(date: string): Method[] {
  const fees = [20, 190, 100, 0, 120, 0];
  const icons = ['Phone', 'Card', 'Card', 'Cash', 'Bank', 'Wallet'] as const;
  return paymentMethods.map((type, order) => ({
    id: 'method-' + type.toLowerCase().replaceAll(' ', '-'),
    name: type,
    code: type.toUpperCase().replaceAll(' ', '_'),
    type,
    description: 'Simulated ' + type + ' payments',
    icon: icons[order],
    currency: 'INR',
    minimum: 0,
    maximum: type === 'Cash on Delivery' ? 10_000_000 : 1_000_000_000,
    feeBasisPoints: fees[order],
    feeFixed: 0,
    groups: [],
    locations: [],
    order,
    active: true,
    createdAt: date,
    updatedAt: date,
  }));
}
// Imported payments keep these rates even when the configured fees change later.
const importedFees = new Map(builtInMethods('').map((m) => [m.type as string, m]));

function initial(): Store {
  const now = new Date().toISOString();
  return {
    version: 1,
    payments: [],
    attempts: [],
    transactions: [],
    allocations: [],
    cod: {},
    batches: [],
    disputes: [],
    requirements: [],
    events: [],
    methods: builtInMethods(now),
    providers: [
      ['upi', 'Mock UPI Provider', ['UPI']],
      ['card', 'Mock Card Provider', ['Credit Card', 'Debit Card']],
      ['bank', 'Mock Net Banking Provider', ['Net Banking']],
      ['wallet', 'Internal Wallet', ['Wallet']],
      ['cod', 'Cash on Delivery', ['Cash on Delivery']],
    ].map(([id, name, types]) => ({
      id: 'provider-' + id,
      name: String(name),
      types: types as string[],
      active: true,
      outcome: 'Success',
      mock: true,
    })),
    settings: {
      currency: 'INR',
      defaultMethod: 'method-upi',
      minimum: 100,
      maximum: 1_000_000_000,
      referenceFormat: 'MOCK-{ORDER}',
      online: true,
      capturePolicy: 'Automatic',
      expiryMinutes: 1440,
      retryLimit: 5,
      partial: true,
      confirmCollection: true,
      confirmRemittance: true,
      walletPartial: true,
      walletSplit: true,
      walletRule: 'Active customers',
      frequency: 'Weekly',
      tolerance: 0,
      requireReason: true,
      requireReview: true,
      defaultOutcome: 'Success',
      latency: 130,
      simulateFailure: true,
      simulatePending: true,
    },
    revision: 0,
  };
}

/** Creates the payment record for a new order, or migrates the reference an older order already has. */
export function register(p: Store, o: Order, fresh = false) {
  if (p.payments.some((x) => x.orderId === o.id)) return;
  const method = methodFor(p, o.method);
  const total = aggregate(o).total;
  const date = o.created;
  p.payments.push({
    id: 'PAY-' + o.id,
    reference: o.paymentRef,
    orderId: o.id,
    customerId: o.customerId,
    currency: o.currency,
    method: method.name,
    provider: providerFor(p, method.type),
    createdAt: date,
    updatedAt: o.updated,
    paidAt: o.payment === 'Paid' ? date : '',
  });
  record(
    p,
    o.id,
    'Payment Record Created',
    o.paymentRef,
    fresh ? 'Created with the order' : 'Migrated from the existing order payment reference',
    '',
    '',
    date,
    fresh ? undefined : 'Demo migration',
  );
  for (const r of requirements(p, o))
    record(
      p,
      o.id,
      'Refund Requirement Linked',
      r.id,
      r.sourceId,
      '',
      'Pending',
      r.createdAt || date,
      'Demo migration',
    );
  const fixture = !fresh && fixtures[o.id];
  if (fixture) return fixture(p, o, method, total);
  if (o.method === 'Cash on Delivery') {
    if (o.payment === 'Paid')
      collectCash(
        p,
        o,
        method,
        codEvent({
          kind: 'collect',
          amount: total,
          collector: 'Not recorded',
          reason: 'Migrated paid COD order',
          date,
        }),
        true,
      );
    return;
  }
  if (o.method === 'Wallet') {
    const entry = customerData().state.entries.find(
      (e) => e.ledger === 'Wallet' && e.reference === o.id && e.amount < 0,
    );
    if (!entry) return;
    post(p, o, {
      type: 'Wallet Debit',
      amount: total,
      method,
      source: entry.id,
      date,
      atOrder: true,
    });
    record(p, o.id, 'Wallet Payment Posted', entry.id, '', '', '', date);
    return;
  }
  const outcome = o.payment === 'Paid' ? 'Success' : o.payment;
  if (
    outcome !== 'Success' &&
    outcome !== 'Pending' &&
    outcome !== 'Authorized' &&
    outcome !== 'Failed'
  )
    return;
  const expires = fresh
    ? new Date(Date.parse(date) + p.settings.expiryMinutes * 60000).toISOString()
    : '';
  const a = openAttemptFor(p, o, method, total, 'ORDER-' + o.id, date, expires);
  applyResult(
    p,
    o,
    a,
    method,
    mockProvider.charge({ reference: a.id, outcome, failure: 'DECLINED' }),
    date,
    true,
  );
}

type Fixture = (p: Store, o: Order, method: Method, total: number) => void;
function attempt(
  p: Store,
  o: Order,
  method: Method,
  amount: number,
  outcome: 'Success' | 'Failed',
  atOrder = false,
) {
  const a = openAttemptFor(
    p,
    o,
    method,
    amount,
    'DEMO-' + o.id + '-' + own(p.attempts, o.id).length,
    o.created,
  );
  applyResult(
    p,
    o,
    a,
    method,
    mockProvider.charge({ reference: a.id, outcome, failure: 'TIMEOUT' }),
    o.created,
    atOrder,
  );
}
const fixtures: Record<string, Fixture | undefined> = {
  'PAY-DEMO-RETRY'(p, o, method, total) {
    attempt(p, o, method, total, 'Failed');
    attempt(p, o, method, total, 'Success', true);
  },
  'PAY-DEMO-PARTIAL': (p, o, method, total) =>
    attempt(p, o, method, portion(total, 1, 2), 'Success', true),
  'PAY-DEMO-WALLET'(p, o, method, total) {
    const reference = o.id + '-W1';
    let paid = 0;
    // A wallet the user has since frozen, spent or disabled leaves the full amount on UPI.
    try {
      const old = customerData().state.entries.find(
        (e) => e.ledger === 'Wallet' && e.reference === reference,
      );
      const entry =
        old?.id ??
        commit({
          action: 'adjust',
          id: o.customerId,
          data: {
            type: 'Mock purchase debit',
            ledger: 'Wallet',
            amount: 10000,
            reference,
            reason: 'Demo split payment',
            notes: '',
            expires: '',
          },
        }).id;
      paid = 10000;
      post(p, o, {
        type: 'Wallet Debit',
        amount: paid,
        method: methodFor(p, 'Wallet'),
        source: entry,
        date: o.created,
      });
      record(p, o.id, 'Wallet Payment Posted', entry, '', '', '', o.created);
    } catch (error) {
      if (paid) throw error;
    }
    attempt(p, o, method, total - paid, 'Success');
  },
  'PAY-DEMO-COD-SHORT'(p, o, method, total) {
    const reason = 'Customer paid in part. Balance promised at the next visit.';
    collectCash(
      p,
      o,
      method,
      codEvent({
        kind: 'collect',
        amount: portion(total, 1, 2),
        collector: 'Demo Collector 02',
        reason,
        date: o.created,
        by: 'Demo',
      }),
      true,
    );
    p.cod[o.id].push(
      codEvent({
        kind: 'exception',
        collector: 'Demo Collector 02',
        reason,
        date: o.created,
        by: 'Demo',
      }),
    );
    record(p, o.id, 'Discrepancy Identified', 'COD-' + o.id, reason, '', '', o.created);
  },
};
function demoRecords(p: Store) {
  const dispute = (
    orderId: string,
    n: number,
    data: Pick<Dispute, 'type' | 'description' | 'severity' | 'status' | 'reviewer' | 'evidence'>,
  ) => {
    const payment = p.payments.find((x) => x.orderId === orderId);
    const t = p.transactions.find((x) => x.orderId === orderId);
    if (!payment || !t) return;
    p.disputes.push({
      ...data,
      id: 'DSP-DEMO-' + n,
      paymentId: payment.id,
      transactionReference: t.id,
      orderId,
      customerId: payment.customerId,
      amount: t.amount,
      notes: [],
      resolution: '',
      remedy: '',
      createdAt: payment.createdAt,
      resolvedAt: '',
    });
    record(
      p,
      orderId,
      'Dispute Created',
      'DSP-DEMO-' + n,
      data.type,
      '',
      'Open',
      payment.createdAt,
      'Demo',
    );
  };
  dispute('PAY-DEMO-RETRY', 1, {
    type: 'Customer Reports Duplicate Payment',
    description: 'Customer saw two attempts in a fictional bank app.',
    severity: 'High',
    status: 'Open',
    reviewer: '',
    evidence: ['mock-bank-screenshot.png'],
  });
  dispute('PAY-DEMO-COD-SHORT', 2, {
    type: 'COD Collection Discrepancy',
    description: 'Half of the cash was collected at the door.',
    severity: 'Medium',
    status: 'Under Review',
    reviewer: 'Super Admin',
    evidence: ['mock-collector-note.pdf'],
  });
  const to = shiftDay(todayKey(), -1);
  const from = shiftDay(to, -2);
  const now = new Date().toISOString();
  p.batches.push({
    id: 'REC-DEMO-1',
    source: 'Mock Card Provider',
    origin: 'Synthetic statement',
    from,
    to,
    status: 'Draft',
    records: [],
    items: [],
    by: 'Demo',
    createdAt: now,
    completedAt: '',
  });
  const batch = p.batches[0];
  const rows = internalRows(p, batch);
  batch.records = syntheticStatement(rows);
  matchBatch(batch, rows, new Set(), p.settings.tolerance);
}

export function readPayments(): Store {
  const raw = localStorage.getItem(paymentKey);
  const p: Store = raw ? JSON.parse(raw) : initial();
  const known = new Set(p.payments.map((x) => x.orderId));
  const missing = readOrders().orders.filter((o) => !known.has(o.id));
  for (const o of missing) {
    register(p, o);
    for (const t of own(p.transactions, o.id)) t.by = 'Demo';
  }
  if (!raw) demoRecords(p);
  if (!raw || missing.length) savePayments(p);
  return p;
}
export function savePayments(p: Store) {
  p.revision++;
  localStorage.setItem(paymentKey, JSON.stringify(p));
}

export type Seller = { id: string; sellerId: string; store: string };
export type Bundle = {
  payment: Payment;
  customer: string;
  code: string;
  orderDate: string;
  orderStatus: string;
  open: boolean;
  editable: boolean;
  delivered: number;
  shipment: string;
  sellers: Seller[];
  attempts: Attempt[];
  transactions: Transaction[];
  allocations: Allocation[];
  figures: Figures;
};
const failureCodes = Object.keys(failures) as FailureCode[];
/** Derives payments for generated orders on demand. They are too many to persist in browser storage. */
function imported(r: OrderRecord): Bundle {
  const { id, date } = r;
  const total = r.total * 100;
  const n = hash(id);
  const cod = r.paymentMethod === 'Cash on Delivery';
  const paid = r.paymentStatus !== 'Awaiting payment';
  const cancelled = r.status === 'Cancelled';
  const provider = cod
    ? 'Cash on Delivery'
    : r.paymentMethod === 'Wallet'
      ? 'Internal Wallet'
      : r.paymentMethod === 'UPI'
        ? 'Mock UPI Provider'
        : r.paymentMethod === 'Net Banking'
          ? 'Mock Net Banking Provider'
          : 'Mock Card Provider';
  const customerId = String(r.customerId);
  const paymentId = 'PAY-' + id;
  const attempts: Attempt[] = [];
  const transactions: Transaction[] = [];
  function transaction(type: Transaction['type'], status: Transaction['status'], a?: Attempt) {
    const reference = 'TXN-' + id + '-' + (transactions.length + 1);
    transactions.push({
      id: reference,
      reference,
      paymentId,
      orderId: id,
      customerId,
      attemptId: a?.id ?? '',
      type,
      method: r.paymentMethod,
      methodType: r.paymentMethod,
      provider,
      providerReference: a ? 'SIM-' + a.id : '',
      amount: total,
      currency: 'INR',
      status,
      fee:
        status === 'Successful' && type !== 'Refund Reference'
          ? feeFor(total, importedFees.get(r.paymentMethod)!)
          : 0,
      failureCode: a?.failureCode ?? '',
      failureReason: a?.failureReason ?? '',
      sourceReference: type === 'Wallet Debit' ? 'Not recorded (imported)' : cod ? 'COD-' + id : '',
      by: 'Demo migration',
      date,
      createdAt: date,
    });
  }
  function charge(status: Attempt['status'], failureCode: FailureCode | '' = '') {
    const number = attempts.length + 1;
    const a: Attempt = {
      id: 'ATT-' + id + '-' + number,
      paymentId,
      orderId: id,
      number,
      methodId: '',
      method: r.paymentMethod,
      type: r.paymentMethod,
      provider,
      requested: total,
      status,
      failureCode,
      failureReason: failureCode && failures[failureCode],
      initiatedAt: date,
      completedAt: date,
      expiresAt: '',
      key: '',
    };
    attempts.push(a);
    transaction('Payment Collection', status === 'Successful' ? 'Successful' : 'Failed', a);
  }
  if (r.paymentMethod === 'Wallet') {
    if (paid) transaction('Wallet Debit', 'Successful');
  } else if (cod) {
    if (paid) transaction('Payment Collection', 'Successful');
  } else if (paid) {
    if (n % 19 === 0) charge('Failed', failureCodes[n % 4]);
    charge('Successful');
  } else if (cancelled) {
    if (n % 3) charge('Failed', failureCodes[n % 8]);
    else charge('Expired', 'EXPIRED');
  }
  if (r.refund) transaction('Refund Reference', 'Successful');
  const sellerId = productSellers.find((s) => s.store === r.store)?.id ?? '';
  const allocations = transactions
    .filter((t) => t.status === 'Successful')
    .map((t): Allocation => {
      const refund = t.type === 'Refund Reference';
      return {
        id: 'ALC-' + t.id,
        paymentId,
        transactionReference: t.id,
        orderId: id,
        sellerOrderId: id + '-S1',
        sellerId,
        store: r.store,
        amount: refund ? -t.amount : t.amount,
        type: refund ? 'Refund' : 'Collection',
        createdAt: date,
      };
    });
  return {
    payment: {
      id: paymentId,
      reference: 'MOCK-' + id,
      orderId: id,
      customerId,
      currency: 'INR',
      method: r.paymentMethod,
      provider,
      createdAt: date,
      updatedAt: date,
      paidAt: paid ? date : '',
    },
    customer: r.customer,
    code: 'CUS-' + customerId,
    orderDate: date,
    orderStatus: r.status,
    open: !cancelled && !r.refund,
    editable: false,
    delivered: r.status === 'Delivered' || r.refund ? total : 0,
    shipment: ['Shipped', 'Out for Delivery', 'Delivered', 'Returned'].includes(r.status)
      ? id + '-F1'
      : '',
    sellers: [{ id: id + '-S1', sellerId, store: r.store }],
    attempts,
    transactions,
    allocations,
    figures: figures(transactions, attempts, cancelled || r.refund ? 0 : total),
  };
}
export function live(p: Store, o: Order): Bundle {
  const a = aggregate(o);
  return {
    payment: paymentOf(p, o.id),
    customer: o.customer,
    code: o.code,
    orderDate: o.created,
    orderStatus: a.status,
    open: a.count > 0,
    editable: o.source === 'Admin' && a.count > 0,
    // Only delivered units make cash collectable.
    delivered: sum(o.items, (i) =>
      portion(
        i.total,
        sum(
          o.shipments.filter((t) => t.itemId === i.id && t.stage === 'Delivered'),
          (t) => t.quantity,
        ),
        i.quantity,
      ),
    ),
    shipment: o.shipments
      .filter((t) => t.stage === 'Delivered')
      .map((t) => t.tracking || t.id)
      .join(', '),
    sellers: groups(o).map((g) => ({
      id: g.id,
      sellerId: g.items[0].sellerId,
      store: g.items[0].store,
    })),
    attempts: own(p.attempts, o.id),
    transactions: own(p.transactions, o.id),
    allocations: own(p.allocations, o.id),
    figures: liveFigures(p, o),
  };
}
export function* bundles(p: Store, from = '', to = ''): Generator<Bundle> {
  for (const o of readOrders().orders) yield live(p, o);
  for (const r of customerData().orders)
    if (!r.managed && (!from || r.date >= from) && (!to || r.date <= to)) yield imported(r);
}
export const localDay = (date: string) => (date.length === 10 ? date : todayKey(new Date(date)));
export const inside = (date: string, from = '', to = '') =>
  (!from || localDay(date) >= from) && (!to || localDay(date) <= to);

export function collection(p: Store, b: Bundle): Collection | null {
  const cash = b.transactions.filter(
    (t) =>
      t.status === 'Successful' &&
      t.methodType === 'Cash on Delivery' &&
      t.type === 'Payment Collection',
  );
  const collected = sum(cash, (t) => t.amount);
  const other = b.figures.net - collected + b.figures.refunded;
  const expected = Math.max(collected, b.figures.obligation - Math.max(0, other));
  if (b.payment.method !== 'Cash on Delivery' || (!collected && !b.open)) return null;
  const id = 'COD-' + b.payment.orderId;
  let events = p.cod[b.payment.orderId] ?? [];
  if (!b.editable && !events.some((e) => e.kind === 'collect'))
    events = [
      ...cash.map((t) => ({
        ...codEvent({
          kind: 'collect',
          amount: t.amount,
          collector: 'Demo Collector',
          reference: t.id,
          date: t.date,
          by: 'Demo migration',
        }),
        id: 'COE-' + t.id,
      })),
      ...(events.length || !collected || age(b.payment.createdAt) <= remittedAfter
        ? []
        : [
            {
              ...codEvent({
                kind: 'remit',
                amount: collected,
                collector: 'Demo Collector',
                reference: 'REM-' + b.payment.orderId,
                date: shiftDay(b.payment.createdAt.slice(0, 10), remittedAfter),
                by: 'Demo migration',
              }),
              id: 'REM-' + b.payment.orderId,
            },
          ]),
      ...events,
    ];
  const remitted = sum(
    events.filter((e) => e.kind === 'remit'),
    (e) => e.amount,
  );
  const outstanding = expected - collected;
  const last = (kinds: string[]) => events.filter((e) => kinds.includes(e.kind)).at(-1);
  const visit = last(['collect', 'fail', 'exception']);
  const handover = events.filter((e) => e.kind === 'remit').at(-1);
  const short = visit?.kind === 'exception';
  const remitIssue = !!handover?.reason && remitted < collected;
  return {
    id,
    shipment: b.shipment,
    expected,
    eligible: Math.max(0, Math.min(outstanding, b.delivered - collected)),
    collected,
    remitted,
    outstanding,
    status:
      !outstanding && collected
        ? 'Collected'
        : visit?.kind === 'fail'
          ? 'Collection Failed'
          : short
            ? 'Collection Exception'
            : collected
              ? 'Partially Collected'
              : b.delivered
                ? 'Awaiting Collection'
                : 'Awaiting Delivery',
    remittance: !collected
      ? 'Not Applicable'
      : remitted >= collected
        ? 'Remitted'
        : remitIssue
          ? 'Remittance Exception'
          : remitted
            ? 'Partially Remitted'
            : 'Pending Remittance',
    collector: last(['collect', 'fail'])?.collector ?? '',
    collectedAt: last(['collect'])?.date ?? '',
    remittedAt: handover?.date ?? '',
    discrepancy: remitIssue
      ? handover.reason
      : outstanding || visit?.kind === 'fail'
        ? (visit?.reason ?? '')
        : '',
    events,
  };
}
export function reconciler(p: Store) {
  const map = reconciliationMap(p);
  const baseline = (date: string) => age(date) > reconciledAfter;
  const remittance = (id: string, date: string) =>
    map.get(id) ??
    (id.startsWith('REM-') && age(date) > reconciledAfter - remittedAfter
      ? 'Reconciled'
      : 'Not Reconciled');
  return {
    /** Status of one internal row. Live rows are never reconciled by age. */
    row: (source: string, row: InternalRow) =>
      source === 'COD Remittance'
        ? remittance(row.reference, row.date)
        : (map.get(row.reference) ??
          (row.imported && row.status === 'Successful' && baseline(row.date)
            ? 'Reconciled'
            : 'Not Reconciled')),
    remittance,
    of(t: Transaction, b: Bundle) {
      if (t.methodType !== 'Cash on Delivery')
        return (
          map.get(t.id) ??
          (t.status === 'Successful' &&
          t.by === 'Demo migration' &&
          baseline(t.date) &&
          t.type !== 'Refund Reference'
            ? 'Reconciled'
            : 'Not Reconciled')
        );
      const c = collection(p, b);
      const last = c?.events.filter((e) => e.kind === 'remit').at(-1);
      return last && c!.remitted >= c!.collected
        ? remittance(last.id, last.date)
        : 'Not Reconciled';
    },
  };
}
/** Internal side of a reconciliation: provider or wallet payments, or COD hand-overs. */
export function internalRows(
  p: Store,
  { source, from, to }: { source: string; from: string; to: string },
): InternalRow[] {
  const rows: InternalRow[] = [];
  const cash = source === 'COD Remittance';
  const provider = source === 'Wallet Ledger' ? 'Internal Wallet' : source;
  // Cash is remitted days after its order, so the earlier orders must be read too.
  for (const b of bundles(p, cash ? '' : from, to)) {
    if (cash) {
      for (const e of collection(p, b)?.events ?? [])
        if (e.kind === 'remit' && inside(e.date, from, to))
          rows.push({
            reference: e.id,
            provider: e.reference,
            amount: e.amount,
            fee: 0,
            status: 'Successful',
            date: e.date,
            imported: e.by === 'Demo migration',
          });
    } else
      for (const t of b.transactions)
        if (
          t.provider === provider &&
          ['Capture', 'Payment Collection', 'Wallet Debit'].includes(t.type) &&
          inside(t.date, from, to)
        )
          rows.push({
            reference: t.id,
            provider:
              t.type === 'Wallet Debit' && !t.sourceReference.startsWith('Not')
                ? t.sourceReference
                : t.providerReference,
            amount: t.amount,
            fee: t.fee,
            status: t.status,
            date: t.date,
            imported: t.by === 'Demo migration',
          });
  }
  return rows;
}
/** Accepts an order, payment, transaction, attempt or COD reference. */
export function findPayment(p: Store, id: string): { order: Order; bundle: Bundle } {
  const orderId = [p.payments, p.transactions, p.attempts]
    .flatMap((rows) => rows.filter((x) => x.id === id || ('reference' in x && x.reference === id)))
    .at(0)?.orderId;
  const candidates = [
    orderId,
    id,
    id.replace(/^(TXN|ATT|PAY|COD|MOCK|REM)-/, ''),
    id.replace(/^(TXN|ATT)-/, '').replace(/-\d+$/, ''),
  ];
  const order = readOrders().orders.find((o) => candidates.includes(o.id));
  if (order) return { order, bundle: live(p, order) };
  const row = customerData().orders.find((o) => !o.managed && candidates.includes(o.id));
  check(row, 'Payment reference not found.');
  return { order: historical(row), bundle: imported(row) };
}
/** Throws when a method cannot be used for a new payment. */
export function checkMethod(
  p: Store,
  m: Method,
  orderValue: number,
  groupIds: string[],
  cod: boolean,
) {
  check(m.active, m.name + ' is inactive for new payments.');
  check(
    p.providers.some((x) => x.active && x.types.includes(m.type)),
    'The mock provider for ' + m.name + ' is inactive.',
  );
  check(
    orderValue >= m.minimum && orderValue <= m.maximum,
    m.name + ' does not support this order value.',
  );
  check(
    !m.groups.length || m.groups.some((g) => groupIds.includes(g)),
    m.name + ' is not available to this customer group.',
  );
  if (m.type === 'Cash on Delivery') check(cod, 'Cash on Delivery is disabled.');
  else if (m.type !== 'Wallet') check(p.settings.online, 'Mock online payments are disabled.');
}
export const linkedWalletPayment = (entryId: string) =>
  readPayments().transactions.some(
    (t) => t.type === 'Wallet Debit' && t.sourceReference === entryId,
  );
