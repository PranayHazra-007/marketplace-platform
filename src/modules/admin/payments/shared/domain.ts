import { z } from 'zod';
import { paymentMethods } from '../../dashboard/types';
import { sum, type Order } from '../../orders/shared/domain';

export const root = '/admin/payments/';
export const paymentStatuses = [
  'Unpaid',
  'Pending',
  'Authorized',
  'Partially Paid',
  'Paid',
  'Failed',
  'Partially Refunded',
  'Refunded',
] as const;
export const attemptStatuses = [
  'Initiated',
  'Pending',
  'Authorized',
  'Successful',
  'Failed',
  'Expired',
  'Cancelled',
] as const;
export const transactionStatuses = [
  'Initiated',
  'Pending',
  'Successful',
  'Failed',
  'Cancelled',
  'Reversed',
] as const;
export const transactionTypes = [
  'Authorization',
  'Capture',
  'Authorization Void',
  'Payment Collection',
  'Wallet Debit',
  'Refund Reference',
  'Corrective Reversal',
  'Dispute Adjustment',
] as const;
export const reconciliationStatuses = [
  'Not Reconciled',
  'Matched',
  'Partially Matched',
  'Mismatch',
  'Under Review',
  'Reconciled',
] as const;
export const collectionStatuses = [
  'Awaiting Delivery',
  'Awaiting Collection',
  'Partially Collected',
  'Collected',
  'Collection Failed',
  'Collection Exception',
] as const;
export const remittanceStatuses = [
  'Not Applicable',
  'Pending Remittance',
  'Partially Remitted',
  'Remitted',
  'Remittance Exception',
] as const;
export const disputeStatuses = [
  'Open',
  'Under Review',
  'Evidence Required',
  'Resolved',
  'Closed',
] as const;
export const disputeTypes = [
  'Customer Reports Duplicate Payment',
  'Payment Collected but Order Unconfirmed',
  'Incorrect Payment Amount',
  'Unauthorized Payment Report',
  'Wallet Debit Discrepancy',
  'COD Collection Discrepancy',
  'Provider Statement Mismatch',
  'Mock Chargeback',
  'Refund Not Received',
  'Other Payment Issue',
] as const;
export const remedies = ['No financial change', 'Refund requirement'] as const;
export const severities = ['Low', 'Medium', 'High', 'Critical'] as const;
export const failures = {
  INSUFFICIENT_BALANCE: 'Simulated Insufficient Balance',
  DECLINED: 'Payment Declined',
  AUTHENTICATION: 'Authentication Failure',
  TIMEOUT: 'Mock Gateway Timeout',
  CANCELLED: 'Transaction Cancelled',
  EXPIRED: 'Payment Session Expired',
  CONFIGURATION: 'Invalid Payment Configuration',
  PROVIDER: 'Mock Provider Error',
} as const;
export type FailureCode = keyof typeof failures;
export const outcomes = [
  'Success',
  'Authorized',
  'Pending',
  'Failed',
  'Expired',
  'Timeout',
] as const;
export type Outcome = (typeof outcomes)[number];
export const sources = [
  'Mock UPI Provider',
  'Mock Card Provider',
  'Mock Net Banking Provider',
  'Wallet Ledger',
  'COD Remittance',
] as const;
export const reports = [
  'Payment transactions',
  'Successful payments',
  'Pending payments',
  'Failed payments',
  'Payment attempts',
  'Payment methods',
  'Payment providers',
  'COD collections',
  'COD remittances',
  'Wallet payments',
  'Reconciliation',
  'Payment discrepancies',
  'Payment disputes',
  'Processing fees',
  'Seller allocations',
  'Refund requirements',
] as const;
export const icons = ['Phone', 'Card', 'Bank', 'Cash', 'Wallet'] as const;

const id = z.string().trim().min(1, 'Required');
const text = z.string().trim();
const minor = z.number().int().nonnegative().max(1e10);
const bool = z.boolean();

export const methodSchema = z
  .object({
    id: z.string(),
    name: id,
    code: id.regex(/^[A-Z0-9_]+$/, 'Use uppercase letters, digits and underscores'),
    type: z.enum(paymentMethods),
    description: text,
    icon: z.enum(icons),
    currency: z.literal('INR'),
    minimum: minor,
    maximum: minor.positive(),
    feeBasisPoints: z.number().int().min(0).max(10000),
    feeFixed: minor,
    groups: z.array(id),
    locations: z.array(id),
    order: z.number().int().nonnegative(),
    active: bool,
  })
  .refine((m) => m.minimum <= m.maximum, {
    path: ['minimum'],
    message: 'Minimum must not exceed maximum',
  });
export type MethodInput = z.infer<typeof methodSchema>;
export type Method = MethodInput & { createdAt: string; updatedAt: string };

export const settingsSchema = z
  .object({
    currency: z.literal('INR'),
    defaultMethod: id,
    minimum: minor,
    maximum: minor.positive(),
    referenceFormat: id.regex(
      /^[A-Z0-9-]*\{ORDER\}[A-Z0-9-]*$/,
      'Include {ORDER} once, using uppercase letters, digits and hyphens',
    ),
    online: bool,
    capturePolicy: z.enum(['Automatic', 'Manual']),
    expiryMinutes: z.number().int().positive().max(43200),
    retryLimit: z.number().int().nonnegative().max(50),
    partial: bool,
    confirmCollection: bool,
    confirmRemittance: bool,
    walletPartial: bool,
    walletSplit: bool,
    walletRule: z.enum(['Active customers', 'Verified customers']),
    frequency: z.enum(['Manual', 'Daily', 'Weekly', 'Monthly']),
    tolerance: minor,
    requireReason: bool,
    requireReview: bool,
    defaultOutcome: z.enum(outcomes),
    latency: z.number().int().min(0).max(5000),
    simulateFailure: bool,
    simulatePending: bool,
  })
  .refine((s) => s.minimum <= s.maximum, {
    path: ['minimum'],
    message: 'Minimum must not exceed maximum',
  });
export type Settings = z.infer<typeof settingsSchema>;
/** allowCOD belongs to Order settings and wallet to Customer settings. They are edited here, never copied. */
export type SettingsView = Settings & { allowCOD: boolean; wallet: boolean };

export type Provider = {
  id: string;
  name: string;
  types: string[];
  active: boolean;
  outcome: Outcome;
  mock: true;
};
export type Payment = {
  id: string;
  reference: string;
  orderId: string;
  customerId: string;
  currency: 'INR';
  method: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  paidAt: string;
};
export type Attempt = {
  id: string;
  paymentId: string;
  orderId: string;
  number: number;
  methodId: string;
  method: string;
  type: string;
  provider: string;
  requested: number;
  status: (typeof attemptStatuses)[number];
  failureCode: FailureCode | '';
  failureReason: string;
  initiatedAt: string;
  completedAt: string;
  expiresAt: string;
  key: string;
};
export type Transaction = {
  id: string;
  reference: string;
  paymentId: string;
  orderId: string;
  customerId: string;
  attemptId: string;
  type: (typeof transactionTypes)[number];
  method: string;
  methodType: string;
  provider: string;
  providerReference: string;
  amount: number;
  currency: 'INR';
  status: (typeof transactionStatuses)[number];
  fee: number;
  failureCode: FailureCode | '';
  failureReason: string;
  sourceReference: string;
  by: string;
  date: string;
  createdAt: string;
  key?: string;
  refund?: RefundInfo;
};
export type Allocation = {
  id: string;
  paymentId: string;
  transactionReference: string;
  orderId: string;
  sellerOrderId: string;
  sellerId: string;
  store: string;
  amount: number;
  type: 'Collection' | 'Reversal' | 'Refund';
  createdAt: string;
};
export type CodEvent = {
  id: string;
  kind: 'collect' | 'fail' | 'remit' | 'exception';
  amount: number;
  collector: string;
  reference: string;
  reason: string;
  by: string;
  date: string;
  key: string;
  shipmentId?: string;
};
export type Collection = {
  id: string;
  shipment: string;
  expected: number;
  eligible: number;
  collected: number;
  remitted: number;
  outstanding: number;
  status: (typeof collectionStatuses)[number];
  remittance: (typeof remittanceStatuses)[number];
  collector: string;
  collectedAt: string;
  remittedAt: string;
  discrepancy: string;
  events: CodEvent[];
};
export type StatementRecord = {
  reference: string;
  amount: number;
  fee: number;
  currency: string;
  status: string;
};
export const discrepancies = [
  'Missing Internal Transaction',
  'Missing Statement Transaction',
  'Duplicate Statement Record',
  'Already Reconciled',
  'Currency Mismatch',
  'Amount Mismatch',
  'Fee Mismatch',
  'Status Mismatch',
] as const;
export type Item = {
  id: string;
  internal: string;
  statement: string;
  expected: number;
  amount: number;
  expectedFee: number;
  fee: number;
  match: 'Matched' | 'Partially Matched' | 'Mismatch' | 'Unmatched';
  type: (typeof discrepancies)[number] | '';
  notes: string;
  linked: boolean;
};
export type Batch = {
  id: string;
  source: (typeof sources)[number];
  origin: 'Synthetic statement' | 'Uploaded CSV';
  from: string;
  to: string;
  status: 'Draft' | 'In Review' | 'Completed';
  records: StatementRecord[];
  items: Item[];
  by: string;
  createdAt: string;
  completedAt: string;
};
export type Dispute = {
  id: string;
  paymentId: string;
  transactionReference: string;
  orderId: string;
  customerId: string;
  type: (typeof disputeTypes)[number];
  amount: number;
  description: string;
  severity: (typeof severities)[number];
  reviewer: string;
  evidence: string[];
  notes: { id: string; content: string; by: string; date: string }[];
  status: (typeof disputeStatuses)[number];
  resolution: string;
  remedy: (typeof remedies)[number] | '';
  createdAt: string;
  resolvedAt: string;
};
export const refundStatuses = [
  'Pending Review',
  'Approved',
  'Processing',
  'Partially Refunded',
  'Refunded',
  'Failed',
  'Rejected',
  'Cancelled',
] as const;
/** A financial commitment. Returns & Refunds reviews it and posts the refund transactions here. */
export type Requirement = {
  id: string;
  source: 'Cancellation' | 'Dispute' | 'Return' | 'Compensation' | 'Correction';
  sourceId: string;
  paymentId: string;
  orderId: string;
  amount: number;
  /** Order value the customer no longer owes, because the goods came back or were compensated. */
  credit?: number;
  sellerOrderId?: string;
  key?: string;
  reason?: string;
  status: string;
  createdAt: string;
};
/** The decision on one requirement. Amounts sent come from the transactions, never from here. */
export type RefundReview = {
  approved: number;
  closed: '' | 'Rejected' | 'Cancelled' | 'Released';
  reason: string;
  reviewer: string;
  decidedAt: string;
  notes: { id: string; content: string; by: string; date: string }[];
};
export type RefundRequirement = Requirement &
  RefundReview & {
    status: (typeof refundStatuses)[number];
    completed: number;
    processing: number;
    /** Still committed: neither sent nor closed. */
    remaining: number;
  };
/** Set on 'Refund Reference' transactions that this application posted. */
export type RefundInfo = {
  requirementId: string;
  /** The collected payment that this part returns. */
  source: string;
  mode: string;
  attempt: number;
  retryOf: string;
  walletEntryId: string;
};
export type PaymentEvent = {
  id: string;
  paymentId: string;
  type: string;
  reference: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  date: string;
};
export type Store = {
  version: 1;
  payments: Payment[];
  attempts: Attempt[];
  transactions: Transaction[];
  allocations: Allocation[];
  cod: Record<string, CodEvent[]>;
  batches: Batch[];
  disputes: Dispute[];
  requirements: Requirement[];
  /** Reviews by requirement. Absent in stores saved before Returns & Refunds. */
  refunds?: Record<string, RefundReview>;
  events: PaymentEvent[];
  methods: Method[];
  providers: Provider[];
  settings: Settings;
  revision: number;
};

export const statementSchema = z
  .array(
    z.object({
      reference: id,
      amount: minor.positive(),
      fee: minor,
      currency: id,
      status: id,
    }),
  )
  .max(400, 'Use at most 400 statement records in a batch');
const key = z.uuid();
export const commandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('initiate'),
    orderId: id,
    methodId: id,
    amount: minor.positive(),
    outcome: z.enum(outcomes),
    failure: z.enum(Object.keys(failures) as [FailureCode, ...FailureCode[]]),
    key,
  }),
  z.object({ action: z.literal('wallet'), orderId: id, amount: minor.positive(), key }),
  z.object({
    action: z.literal('simulate'),
    id,
    outcome: z.enum(outcomes),
    failure: z.enum(Object.keys(failures) as [FailureCode, ...FailureCode[]]),
  }),
  z.object({ action: z.literal('capture'), id, amount: minor.positive(), fail: bool }),
  z.object({ action: z.enum(['cancel', 'void', 'reverse']), id, reason: id }),
  z.object({ action: z.literal('method'), data: methodSchema }),
  z.object({ action: z.literal('move'), id, up: bool }),
  z.object({ action: z.literal('provider'), id, active: bool, outcome: z.enum(outcomes) }),
  z.object({
    action: z.literal('collect'),
    id,
    amount: minor,
    collector: id,
    reason: text,
    confirmed: bool,
    key,
    // Shipping Management collects the share of one shipment.
    shipmentId: id.optional(),
    due: minor.optional(),
  }),
  z.object({
    action: z.literal('remit'),
    id,
    amount: minor,
    reference: text,
    reason: text,
    confirmed: bool,
    key,
  }),
  z.object({
    action: z.literal('batch'),
    source: z.enum(sources),
    from: z.iso.date(),
    to: z.iso.date(),
    records: statementSchema.optional(),
  }),
  z.object({ action: z.enum(['match', 'complete']), id }),
  z.object({ action: z.literal('item'), id, notes: text, link: text }),
  z.object({
    action: z.literal('dispute'),
    reference: id,
    type: z.enum(disputeTypes),
    amount: minor.positive(),
    description: id,
    severity: z.enum(severities),
    evidence: text,
  }),
  z.object({
    action: z.literal('review'),
    id,
    status: z.enum(disputeStatuses),
    reviewer: text,
    note: text,
    evidence: text,
    resolution: text,
    remedy: z.enum(remedies),
    refund: minor,
  }),
  z.object({
    action: z.literal('settings'),
    settings: settingsSchema.and(z.object({ allowCOD: bool, wallet: bool })),
  }),
]);
export type Command = z.infer<typeof commandSchema>;

/** Money received against an order. Authorizations and failures are never included. */
export const collects = (t: Transaction) =>
  t.status === 'Successful' && ['Capture', 'Payment Collection', 'Wallet Debit'].includes(t.type);
export const openAttempt = (a: Attempt) =>
  ['Initiated', 'Pending', 'Authorized'].includes(a.status);
export const lapsed = (a: Attempt) =>
  openAttempt(a) && !!a.expiresAt && a.expiresAt < new Date().toISOString();
export const attemptTransitions: Record<Attempt['status'], Attempt['status'][]> = {
  Initiated: ['Pending', 'Authorized', 'Successful', 'Failed', 'Expired', 'Cancelled'],
  Pending: ['Authorized', 'Successful', 'Failed', 'Expired', 'Cancelled'],
  Authorized: ['Successful', 'Expired', 'Cancelled'],
  Successful: [],
  Failed: [],
  Expired: [],
  Cancelled: [],
};
export const disputeTransitions: Record<Dispute['status'], Dispute['status'][]> = {
  Open: ['Under Review', 'Evidence Required'],
  'Under Review': ['Evidence Required', 'Resolved'],
  'Evidence Required': ['Under Review', 'Resolved'],
  Resolved: ['Closed'],
  Closed: [],
};

/**
 * All balances come from posted transactions. `obligation` is the order total less approved
 * cancellations (and less returned value for imported orders).
 */
export function figures(
  transactions: Transaction[],
  attempts: Attempt[],
  obligation: number,
  committed = 0,
) {
  const total = (type: Transaction['type'], from = transactions) =>
    sum(
      from.filter((t) => t.type === type && t.status === 'Successful'),
      (t) => t.amount,
    );
  const captured = sum(transactions.filter(collects), (t) => t.amount);
  const reversed = total('Corrective Reversal');
  const refunded = total('Refund Reference');
  const net = captured - reversed - refunded;
  const held = new Set(attempts.filter((a) => a.status === 'Authorized').map((a) => a.id));
  const authorized = total(
    'Authorization',
    transactions.filter((t) => held.has(t.attemptId)),
  );
  const outstanding = Math.max(0, obligation - net);
  const last = attempts.at(-1);
  const status: (typeof paymentStatuses)[number] =
    refunded > 0
      ? net > 0
        ? 'Partially Refunded'
        : 'Refunded'
      : net > 0
        ? outstanding
          ? 'Partially Paid'
          : 'Paid'
        : authorized
          ? 'Authorized'
          : attempts.some(openAttempt)
            ? 'Pending'
            : last && ['Failed', 'Expired'].includes(last.status)
              ? 'Failed'
              : 'Unpaid';
  return {
    obligation,
    authorized,
    captured,
    reversed,
    refunded,
    net,
    outstanding,
    committed,
    refundable: Math.max(0, net - committed),
    fees: sum(transactions.filter(collects), (t) => t.fee),
    status,
  };
}
export type Figures = ReturnType<typeof figures>;
/** Order Management has no separate Unpaid state. */
export const orderStatus = (s: Figures['status']): Order['payment'] =>
  s === 'Unpaid' ? 'Pending' : s;

/** Splits an amount by weight. Floors cumulative shares, so the parts always add up to the amount. */
export function split(amount: number, weights: number[]) {
  const whole = BigInt(sum(weights, (w) => w));
  let cursor = 0n;
  let used = 0;
  return weights.map((w) => {
    cursor += BigInt(w);
    const share = (whole ? Number((BigInt(amount) * cursor) / whole) : 0) - used;
    used += share;
    return share;
  });
}
export const feeFor = (amount: number, m: Pick<Method, 'feeBasisPoints' | 'feeFixed'>) =>
  Math.min(amount, Math.round((amount * m.feeBasisPoints) / 10000) + m.feeFixed);

export type PaymentDetail = {
  payment: Payment;
  order: Order;
  figures: Figures;
  transaction?: Transaction;
  attempts: Attempt[];
  transactions: (Transaction & { reconciliation: (typeof reconciliationStatuses)[number] })[];
  allocations: Allocation[];
  requirements: RefundRequirement[];
  disputes: Dispute[];
  items: (Item & { batchId: string })[];
  events: PaymentEvent[];
  collection?: Collection;
  editable: boolean;
};
export type Config = {
  settings: SettingsView;
  methods: Method[];
  providers: Provider[];
  groups: { id: string; name: string }[];
  locations: { id: string; name: string }[];
};

/** One table keeps the client service and the mock handlers on the same URLs. */
export const endpoints: Record<Command['action'], [method: 'POST' | 'PATCH', path: string]> = {
  initiate: ['POST', 'payments/:orderId/attempts'],
  simulate: ['POST', 'payment-attempts/:id/simulate'],
  capture: ['POST', 'payment-attempts/:id/capture'],
  cancel: ['POST', 'payment-attempts/:id/cancel'],
  void: ['POST', 'payment-attempts/:id/void'],
  reverse: ['POST', 'payment-transactions/:id/reverse'],
  wallet: ['POST', 'wallet-payments'],
  method: ['POST', 'payment-methods'],
  move: ['POST', 'payment-methods/:id/move'],
  provider: ['PATCH', 'payment-providers/:id'],
  collect: ['POST', 'cod-collections/:id/collect'],
  remit: ['POST', 'cod-collections/:id/remit'],
  batch: ['POST', 'payment-reconciliations'],
  match: ['POST', 'payment-reconciliations/:id/match'],
  complete: ['POST', 'payment-reconciliations/:id/complete'],
  item: ['PATCH', 'reconciliation-items/:id'],
  dispute: ['POST', 'payment-disputes'],
  review: ['PATCH', 'payment-disputes/:id'],
  settings: ['PATCH', 'payment-settings'],
};
export const lists = {
  overview: 'payments/analytics',
  payments: 'payments',
  transactions: 'payment-transactions',
  pending: 'payments/pending',
  failed: 'payments/failed',
  methods: 'payment-methods',
  cod: 'cod-collections',
  wallet: 'wallet-payments',
  reconciliation: 'payment-reconciliations',
  items: 'reconciliation-items',
  disputes: 'payment-disputes',
  refunds: 'payment-refund-requirements',
  reports: 'payment-reports',
} as const;
export type Section = keyof typeof lists;
