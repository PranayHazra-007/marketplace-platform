import { z } from 'zod';
import type { Address } from '../../customers/shared/domain';
import { check, portion, sum, type Item } from '../../orders/shared/domain';
import type { RefundRequirement, Transaction } from '../../payments/shared/domain';
import { packageSchema, services, windows, type Service } from '../../shipping/shared/domain';

export const root = '/admin/returns-refunds/';
export const returnStatuses = [
  'Requested',
  'Under Review',
  'Approved',
  'Rejected',
  'Awaiting Pickup',
  'Pickup Scheduled',
  'Picked Up',
  'In Transit',
  'Received',
  'Inspection Pending',
  'Inspection Completed',
  'Resolution Pending',
  'Completed',
  'Exception',
  'Cancelled',
] as const;
export type ReturnStatus = (typeof returnStatuses)[number];
export const approvalStatuses = [
  'Pending',
  'Under Review',
  'Changes Required',
  'Approved',
  'Partially Approved',
  'Rejected',
] as const;
export const inspectionStatuses = [
  'Pending',
  'In Progress',
  'Passed',
  'Partially Passed',
  'Failed',
  'Exception',
] as const;
export const replacementStatuses = [
  'Requested',
  'Approved',
  'Awaiting Stock',
  'Allocated',
  'Processing',
  'Packed',
  'Dispatched',
  'Delivered',
  'Completed',
  'Cancelled',
  'Exception',
] as const;
export type ReplacementStatus = (typeof replacementStatuses)[number];
export const pickupStatuses = [
  'Scheduled',
  'Assigned',
  'Rescheduled',
  'Failed',
  'Picked Up',
  'In Transit',
  'Arrived',
  'Received',
  'Cancelled',
] as const;
export type PickupStatus = (typeof pickupStatuses)[number];
export const reasons = [
  'Incorrect Product Received',
  'Product Damaged',
  'Product Defective',
  'Size or Fit Issue',
  'Missing Accessories',
  'Product Not as Described',
  'Quality Issue',
  'Customer Changed Mind',
  'Other',
] as const;
export type Reason = (typeof reasons)[number];
/** Reasons where the seller sent the wrong or a faulty product. */
export const sellerFault: readonly Reason[] = [
  'Incorrect Product Received',
  'Product Damaged',
  'Product Defective',
  'Missing Accessories',
  'Product Not as Described',
  'Quality Issue',
];
export const resolutions = ['Refund', 'Replacement', 'Exchange'] as const;
export type Resolution = (typeof resolutions)[number];
export const conditions = [
  'Unopened',
  'Opened and Resellable',
  'Used but Functional',
  'Damaged',
  'Defective',
  'Incorrect Product',
  'Missing Components',
  'Unidentified Product',
] as const;
/** Only these conditions may go back to sellable stock. */
export const resellable: readonly string[] = ['Unopened', 'Opened and Resellable'];
export const packaging = ['Intact', 'Opened', 'Damaged', 'Missing'] as const;
export const dispositions = [
  'Restock as Sellable',
  'Remain Unavailable',
  'Quarantine',
  'Refurbishment Required',
  'Return to Seller',
  'Authorized Disposal',
  'Investigation Required',
] as const;
export type Disposition = (typeof dispositions)[number];
/** Units that left the warehouse stock. */
export const issued: readonly string[] = ['Return to Seller', 'Authorized Disposal'];
/** Units that stay in stock but cannot be sold, so they can get a later decision. */
export const held = dispositions.filter((d) => d !== 'Restock as Sellable' && !issued.includes(d));
export const adjustmentTypes = [
  'Seller Gross Earnings Reversal',
  'Platform Commission Reversal',
  'Promotion Funding Reversal',
  'Eligible Shipping Cost Adjustment',
  'Seller-funded Refund',
  'Platform-funded Compensation',
  'Post-settlement Adjustment',
  'Corrective Adjustment',
] as const;
export type AdjustmentType = (typeof adjustmentTypes)[number];
export const disputeTypes = [
  'Return Request Rejected',
  'Product Condition Disagreement',
  'Incorrect Inspection Result',
  'Missing Returned Product',
  'Reverse Pickup Failure',
  'Refund Amount Disagreement',
  'Refund Not Received',
  'Replacement Not Received',
  'Incorrect Replacement',
  'Seller Financial Adjustment Dispute',
] as const;
export const disputeStatuses = [
  'Open',
  'Under Review',
  'Information Required',
  'Resolved',
  'Closed',
] as const;
export const severities = ['Low', 'Medium', 'High', 'Critical'] as const;
export const outcomes = ['Success', 'Pending', 'Failed'] as const;
export type Outcome = (typeof outcomes)[number];
export const refundModes = [
  'Original payment method',
  'Customer Wallet',
  'Mock Offline COD Refund',
] as const;
export type RefundMode = (typeof refundModes)[number];
export const refundSources = [
  'Customer Return',
  'Order Cancellation',
  'Partial Cancellation',
  'RTO',
  'Payment Dispute',
  'Duplicate Payment',
  'Authorized Financial Correction',
  'Compensation',
] as const;
export type RefundSource = (typeof refundSources)[number];
export const scopes = ['Default', 'Category', 'Product', 'Seller'] as const;
export const reports = [
  'Return requests',
  'Approved returns',
  'Rejected returns',
  'Return reasons',
  'Category-wise returns',
  'Product-wise returns',
  'Seller-wise returns',
  'Reverse pickups',
  'Quality inspections',
  'Damaged returns',
  'Restocked inventory',
  'Replacements',
  'Pending refunds',
  'Completed refunds',
  'Refund methods',
  'Failed refunds',
  'Seller adjustments',
  'Return disputes',
] as const;

/** The only allowed return status changes. Commands decide which of them an administrator can request. */
export const transitions: Record<ReturnStatus, ReturnStatus[]> = {
  Requested: ['Under Review', 'Approved', 'Rejected', 'Cancelled'],
  'Under Review': ['Approved', 'Rejected', 'Cancelled'],
  Approved: ['Awaiting Pickup', 'Resolution Pending', 'Cancelled'],
  Rejected: ['Under Review'],
  'Awaiting Pickup': ['Pickup Scheduled', 'Cancelled'],
  'Pickup Scheduled': ['Picked Up', 'Awaiting Pickup', 'Exception'],
  'Picked Up': ['In Transit', 'Exception'],
  'In Transit': ['Received', 'Exception'],
  Received: ['Inspection Pending', 'Exception'],
  'Inspection Pending': ['Inspection Completed', 'Exception'],
  'Inspection Completed': ['Resolution Pending', 'Completed'],
  'Resolution Pending': ['Completed', 'Exception'],
  Completed: [],
  Exception: ['Awaiting Pickup', 'Resolution Pending', 'Completed', 'Cancelled'],
  Cancelled: [],
};
export const replacementTransitions: Record<ReplacementStatus, ReplacementStatus[]> = {
  Requested: ['Approved', 'Cancelled'],
  Approved: ['Awaiting Stock', 'Allocated', 'Cancelled'],
  'Awaiting Stock': ['Allocated', 'Cancelled'],
  Allocated: ['Processing', 'Exception', 'Cancelled'],
  Processing: ['Packed', 'Exception', 'Cancelled'],
  Packed: ['Dispatched', 'Exception', 'Cancelled'],
  Dispatched: ['Delivered', 'Exception'],
  Delivered: ['Completed', 'Exception'],
  Completed: [],
  Cancelled: [],
  Exception: ['Approved', 'Dispatched', 'Delivered', 'Cancelled'],
};
export const pickupTransitions: Record<PickupStatus, PickupStatus[]> = {
  Scheduled: ['Assigned', 'Rescheduled', 'Failed', 'Picked Up', 'Cancelled'],
  Assigned: ['Assigned', 'Rescheduled', 'Failed', 'Picked Up', 'Cancelled'],
  Rescheduled: ['Assigned', 'Rescheduled', 'Failed', 'Picked Up', 'Cancelled'],
  Failed: ['Rescheduled', 'Cancelled'],
  'Picked Up': ['In Transit'],
  'In Transit': ['Arrived'],
  Arrived: ['Received'],
  Received: [],
  Cancelled: [],
};
export const disputeTransitions: Record<Dispute['status'], Dispute['status'][]> = {
  Open: ['Under Review', 'Information Required'],
  'Under Review': ['Information Required', 'Resolved'],
  'Information Required': ['Under Review', 'Resolved'],
  Resolved: ['Closed', 'Under Review'],
  Closed: [],
};
export function assertMove<T extends string>(table: Record<T, T[]>, from: T, to: T) {
  check(
    table[from].includes(to),
    'A record that is ' + from.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
  );
}
export const closed: readonly ReturnStatus[] = ['Rejected', 'Completed', 'Cancelled'];
export const reviewable: readonly ReturnStatus[] = ['Requested', 'Under Review'];
export const collectable: readonly PickupStatus[] = ['Scheduled', 'Assigned', 'Rescheduled'];
export const activePickup = (p: Pick<Pickup, 'status'>) =>
  p.status !== 'Cancelled' && p.status !== 'Received';

const id = z.string().trim().min(1, 'Required');
const text = z.string().trim().max(1000);
const reason = text.min(3, 'Give a reason.');
const minor = z.number().int('Use at most two decimals').nonnegative().max(1e10);
const units = z.number().int('Use whole units').nonnegative().max(1e6);
const days = z.number().int().nonnegative().max(365);
const bool = z.boolean();
const day = z.iso.date();
const key = z.uuid();
export const evidenceSchema = z.object({
  id,
  kind: z.enum(['Image', 'Mock video reference']),
  name: text.min(1),
  ref: text.min(1),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export const policySchema = z
  .object({
    id: text,
    name: text.min(2, 'Enter a policy name'),
    code: text.min(2).regex(/^[A-Z0-9-]+$/, 'Use uppercase letters, digits and hyphens'),
    scope: z.enum(scopes),
    targetId: text,
    returnable: bool,
    returnDays: days,
    replacementDays: days,
    exchange: bool,
    reasons: z.array(z.enum(reasons)).min(1, 'Allow at least one reason'),
    evidence: bool,
    inspection: bool,
    reversePickup: bool,
    refundShipping: bool,
    methods: z.array(z.enum(refundModes)).min(1, 'Allow at least one refund method'),
    restock: bool,
    from: day,
    to: z.union([z.literal(''), day]),
    priority: z.number().int().min(1).max(999),
    active: bool,
  })
  .refine((p) => p.scope === 'Default' || p.targetId, {
    path: ['targetId'],
    message: 'Choose the category, product or seller',
  })
  .refine((p) => !p.to || p.from <= p.to, {
    path: ['to'],
    message: 'End date must follow the start date',
  });
export type PolicyInput = z.infer<typeof policySchema>;
export type Policy = PolicyInput & {
  /** Older versions, so an edit never changes the rules of an earlier order. */
  versions: { data: PolicyInput; until: string }[];
  createdAt: string;
  updatedAt: string;
};
export type PolicySnapshot = PolicyInput & { source: string };
export const settingsSchema = z.object({
  enabled: bool,
  defaultPolicyId: id,
  referenceFormat: text.regex(/^[A-Z0-9-]*\{SEQ\}[A-Z0-9-]*$/, 'Include {SEQ} once'),
  partial: bool,
  multipleItems: bool,
  adminApproval: bool,
  returnDays: days,
  replacementDays: days,
  reasons: z.array(z.enum(reasons)).min(1, 'Allow at least one reason'),
  exceptions: bool,
  requireEvidence: bool,
  reversePickup: bool,
  defaultPartnerId: text,
  returnWarehouseId: text,
  maximumAttempts: z.number().int().min(1).max(10),
  rescheduling: bool,
  inspection: bool,
  requireChecklist: bool,
  rejectionEvidence: bool,
  quarantineHeld: bool,
  restock: bool,
  replacements: bool,
  inspectFirst: bool,
  sameSku: bool,
  exchange: bool,
  reserveStock: bool,
  refunds: bool,
  refundApproval: bool,
  defaultMode: z.enum(refundModes),
  partialRefunds: bool,
  wallet: bool,
  retryLimit: z.number().int().nonnegative().max(20),
  processingDays: days,
  commissionReversal: z.enum(['Proportional', 'None']),
  responsibility: z.enum(['By reason', 'Seller', 'Platform']),
  shippingResponsibility: z.enum(['By reason', 'Seller', 'Platform']),
  postSettlement: bool,
  latency: z.number().int().nonnegative().max(5000),
});
export type Settings = z.infer<typeof settingsSchema>;
const line = z.object({ itemId: id, quantity: units });
export const draftSchema = z.object({
  token: key,
  orderId: id,
  sellerOrderId: id,
  lines: z
    .array(z.object({ itemId: id, quantity: units.positive() }))
    .min(1, 'Choose at least one item'),
  reason: z.enum(reasons),
  description: text.min(3, 'Describe the problem'),
  notes: text,
  resolution: z.enum(resolutions),
  exchangeSkus: z.record(z.string(), z.string()),
  evidence: z.array(evidenceSchema).max(8, 'Attach at most 8 files'),
  exception: text,
});
export type ReturnDraft = z.infer<typeof draftSchema>;
export const eligibilitySchema = draftSchema
  .pick({ orderId: true, sellerOrderId: true, reason: true, resolution: true })
  .extend({ lines: z.array(line) });
export type EligibilityInput = z.infer<typeof eligibilitySchema>;
const inspectionLine = z.object({
  itemId: id,
  accepted: units,
  damaged: units,
  rejected: units,
  refundable: units,
  condition: z.enum(conditions),
  packaging: z.enum(packaging),
  accessories: bool,
  serial: z.enum(['Not applicable', 'Verified', 'Mismatch']),
  notes: text,
});
export type InspectionLine = z.infer<typeof inspectionLine>;
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), draft: draftSchema }),
  z.object({ action: z.literal('review'), id }),
  z.object({
    action: z.literal('approve'),
    id,
    lines: z.array(line).min(1),
    notes: text,
    withoutReturn: bool,
  }),
  z.object({ action: z.literal('reject'), id, reason }),
  z.object({ action: z.literal('request'), id, reason }),
  z.object({
    action: z.literal('respond'),
    id,
    message: reason,
    evidence: z.array(evidenceSchema),
  }),
  z.object({ action: z.literal('reopen'), id, reason }),
  z.object({ action: z.literal('cancel'), id, reason }),
  z.object({ action: z.literal('note'), id, note: reason }),
  z.object({
    action: z.literal('dispose'),
    id,
    lines: z
      .array(
        z.object({ itemId: id, disposition: z.enum(dispositions), quantity: units.positive() }),
      )
      .min(1),
    notes: text,
  }),
  z.object({
    action: z.literal('release'),
    id,
    itemId: id,
    from: z.enum(dispositions),
    to: z.enum(dispositions),
    quantity: units.positive(),
    reason,
  }),
  z.object({ action: z.literal('resolve'), id, reason }),
  z.object({
    action: z.literal('pickup'),
    returnId: id,
    partnerId: id,
    service: z.enum(services),
    warehouseId: id,
    date: day,
    window: z.enum(windows),
    collector: text,
    notes: text,
    parcel: packageSchema,
  }),
  z.object({ action: z.literal('assign'), id, collector: text.min(2) }),
  z.object({ action: z.literal('schedule'), id, date: day, window: z.enum(windows), reason }),
  z.object({ action: z.literal('collect'), id, lines: z.array(line).min(1), reason: text }),
  z.object({ action: z.literal('fail'), id, reason }),
  z.object({ action: z.literal('cancelPickup'), id, reason }),
  z.object({
    action: z.literal('track'),
    id,
    status: z.enum(['In Transit', 'Arrived']),
    location: text.min(2, 'Enter a simulated location label'),
  }),
  z.object({ action: z.literal('receive'), id, lines: z.array(line).min(1), reason: text }),
  z.object({ action: z.literal('inspect'), id }),
  z.object({
    action: z.literal('completeInspection'),
    id,
    lines: z.array(inspectionLine).min(1),
    checklist: z.array(text),
    evidence: z.array(evidenceSchema),
    notes: text,
  }),
  z.object({
    action: z.literal('replace'),
    returnId: id,
    lines: z.array(z.object({ itemId: id, skuId: id, quantity: units.positive() })).min(1),
  }),
  z.object({ action: z.literal('allocate'), id, warehouseId: text }),
  z.object({ action: z.enum(['pick', 'pack', 'delivered', 'finish']), id }),
  z.object({ action: z.literal('ship'), id, partnerId: id, service: z.enum(services) }),
  z.object({ action: z.literal('hold'), id, reason }),
  z.object({ action: z.literal('recover'), id, reason }),
  z.object({ action: z.literal('cancelReplacement'), id, reason, refund: bool }),
  z.object({
    action: z.literal('require'),
    orderId: id,
    kind: z.enum(['Compensation', 'Correction']),
    amount: minor.positive(),
    reason,
    key,
  }),
  z.object({ action: z.literal('approveRefund'), id, amount: minor.positive(), notes: text }),
  z.object({ action: z.enum(['rejectRefund', 'closeRefund']), id, reason }),
  z.object({ action: z.literal('noteRefund'), id, note: reason }),
  z.object({
    action: z.literal('refund'),
    requirementId: id,
    amount: minor.positive(),
    mode: z.enum(refundModes),
    outcome: z.enum(outcomes),
    key,
  }),
  z.object({ action: z.literal('settleRefund'), id, outcome: z.enum(['Success', 'Failed']) }),
  z.object({ action: z.literal('retryRefund'), id, outcome: z.enum(outcomes), key }),
  z.object({ action: z.literal('cancelRefund'), id, reason }),
  z.object({
    action: z.literal('adjust'),
    returnId: id,
    type: z.enum([
      'Platform-funded Compensation',
      'Post-settlement Adjustment',
      'Corrective Adjustment',
    ]),
    amount: z.number().int('Use at most two decimals').min(-1e10).max(1e10),
    reverses: text,
    reason,
    key,
  }),
  z.object({
    action: z.literal('dispute'),
    returnId: id,
    type: z.enum(disputeTypes),
    severity: z.enum(severities),
    description: reason,
    evidence: z.array(evidenceSchema),
  }),
  z.object({
    action: z.literal('updateDispute'),
    id,
    status: z.enum(disputeStatuses),
    severity: z.enum(severities),
    reviewer: text,
    note: text,
    resolution: text,
    evidence: z.array(evidenceSchema),
  }),
  z.object({ action: z.literal('policy'), data: policySchema }),
  z.object({ action: z.literal('activate'), id, active: bool }),
  z.object({ action: z.literal('settings'), settings: settingsSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
export const calculateSchema = z.object({
  requirementId: id,
  amount: minor.positive(),
  mode: z.enum(refundModes),
});

type Stamps = { createdAt: string; updatedAt: string };
export type Inspected = {
  accepted: number;
  damaged: number;
  rejected: number;
  refundable: number;
  condition: string;
  packaging: string;
  accessories: boolean;
  serial: string;
  notes: string;
};
export type ReturnItem = {
  itemId: string;
  productId: string;
  skuId: string;
  sku: string;
  name: string;
  variant: string;
  image: string;
  index: number;
  category: string;
  categoryId: string;
  delivered: number;
  previous: number;
  requested: number;
  approved: number;
  collected: number;
  received: number;
  missing: number;
  /** Order-time price data. Later catalog prices never change a refund. */
  price: number;
  value: RefundValue;
  inspection: Inspected | null;
  dispositions: { disposition: Disposition; quantity: number }[];
  policy: PolicySnapshot;
};
export type RefundValue = {
  /** Platform-paid part of the promotions on these units. Older records have none. */
  subsidy?: number;
  gross: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  commission: number;
};
export type Decision = {
  id: string;
  type: string;
  status: string;
  notes: string;
  by: string;
  date: string;
};
export type ReturnRequest = {
  id: string;
  token: string;
  orderId: string;
  sellerOrderId: string;
  sellerId: string;
  seller: string;
  store: string;
  customerId: string;
  customer: string;
  code: string;
  avatar: string;
  shipments: string[];
  items: ReturnItem[];
  reason: Reason;
  description: string;
  notes: { id: string; content: string; by: string; date: string }[];
  resolution: Resolution;
  exchangeSkus: Record<string, string>;
  evidence: Evidence[];
  address: Address | null;
  city: string;
  eligibility: Eligibility | null;
  exception: string;
  status: ReturnStatus;
  approval: (typeof approvalStatuses)[number];
  decisions: Decision[];
  withoutReturn: boolean;
  warehouseId: string;
  inboundId: string;
  /** The refund requirement kept by Payment Management. */
  requirementId: string;
  disposed: boolean;
  reviewer: string;
  origin: 'Admin' | 'Demo' | 'Imported';
  by: string;
  approvedAt: string;
  completedAt: string;
} & Stamps;
export type PickupEvent = {
  id: string;
  type: string;
  location: string;
  description: string;
  reference: string;
  by: string;
  date: string;
};
export type Pickup = {
  id: string;
  returnId: string;
  orderId: string;
  partnerId: string;
  partner: string;
  service: Service;
  awb: string;
  tracking: string;
  warehouseId: string;
  warehouse: string;
  address: string;
  date: string;
  window: (typeof windows)[number];
  collector: string;
  lines: { itemId: string; skuId: string; approved: number; collected: number; received: number }[];
  cost: number;
  /** Failed visits stay on the record. */
  failures: { number: number; date: string; reason: string; by: string }[];
  events: PickupEvent[];
  status: PickupStatus;
  inboundId: string;
  notes: string;
} & Stamps;
export type Inspection = {
  id: string;
  returnId: string;
  orderId: string;
  inboundId: string;
  warehouse: string;
  status: (typeof inspectionStatuses)[number];
  inspector: string;
  checklist: string[];
  evidence: Evidence[];
  notes: string;
  startedAt: string;
  completedAt: string;
} & Stamps;
export const checklist = [
  'Matches the ordered SKU',
  'Quantity counted',
  'Accessories checked',
  'Packaging checked',
  'Condition photographed or described',
] as const;
export type Replacement = {
  id: string;
  returnId: string;
  orderId: string;
  sellerOrderId: string;
  customerId: string;
  customer: string;
  store: string;
  lines: {
    itemId: string;
    originalSku: string;
    skuId: string;
    sku: string;
    name: string;
    variant: string;
    image: string;
    index: number;
    quantity: number;
  }[];
  status: ReplacementStatus;
  warehouseId: string;
  warehouse: string;
  outboundId: string;
  partner: string;
  service: string;
  awb: string;
  tracking: string;
  cost: number;
  events: PickupEvent[];
  exception: string;
  completedAt: string;
} & Stamps;
export type Adjustment = {
  id: string;
  /** One financial event creates each adjustment once. */
  key: string;
  returnId: string;
  requirementId: string;
  orderId: string;
  sellerOrderId: string;
  sellerId: string;
  store: string;
  type: AdjustmentType;
  /** Effect on the seller. Negative reduces earnings. */
  amount: number;
  /** Effect on the marketplace. */
  platform: number;
  rule: string;
  settlement: 'Before settlement' | 'After settlement';
  reverses: string;
  reason: string;
  status: 'Posted';
  by: string;
  createdAt: string;
};
export type Dispute = {
  id: string;
  returnId: string;
  orderId: string;
  customerId: string;
  customer: string;
  store: string;
  type: (typeof disputeTypes)[number];
  severity: (typeof severities)[number];
  description: string;
  reviewer: string;
  evidence: Evidence[];
  notes: { id: string; content: string; by: string; date: string }[];
  resolution: string;
  status: (typeof disputeStatuses)[number];
  resolvedAt: string;
} & Stamps;
/** Reward points that could not be taken back. The balance is never made negative. */
export type RewardGap = {
  id: string;
  returnId: string;
  orderId: string;
  customerId: string;
  points: number;
  reason: string;
  date: string;
};
export type Activity = {
  id: string;
  returnId: string;
  orderId: string;
  reference: string;
  type: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  date: string;
};
export type Store = {
  version: 1;
  seeded: boolean;
  sequence: number;
  revision: number;
  returns: ReturnRequest[];
  pickups: Pickup[];
  inspections: Inspection[];
  replacements: Replacement[];
  adjustments: Adjustment[];
  disputes: Dispute[];
  gaps: RewardGap[];
  policies: Policy[];
  activity: Activity[];
  settings: Settings;
};

/** Units of one item that earlier returns already used or still hold. */
export const committedUnits = (i: ReturnItem, r: Pick<ReturnRequest, 'status'>) =>
  r.status === 'Rejected' || r.status === 'Cancelled'
    ? 0
    : i.inspection
      ? // Units rejected in the inspection go back to the customer and may be claimed again.
        Math.max(i.inspection.refundable, i.inspection.accepted + i.inspection.damaged)
      : reviewable.includes(r.status)
        ? i.requested
        : i.approved;
export function usedUnits(s: Pick<Store, 'returns'>, orderId: string, itemId: string, except = '') {
  return sum(
    s.returns.filter((r) => r.orderId === orderId && r.id !== except),
    (r) =>
      sum(
        r.items.filter((i) => i.itemId === itemId),
        (i) => committedUnits(i, r),
      ),
  );
}
/** Units the refund or the replacement is owed for. */
export const entitled = (i: ReturnItem) => i.inspection?.refundable ?? i.approved;

/**
 * Refundable value of `units` of one order line, after `prior` units that were cancelled or returned
 * before. Cumulative floors make every partial refund add up to exactly the full line.
 */
export function lineValue(
  item: Item,
  prior: number,
  count: number,
  refundShipping: boolean,
): RefundValue {
  const end = Math.min(item.quantity, prior + count);
  const start = Math.min(prior, end);
  const part = (amount: number) =>
    portion(amount, end, item.quantity) - portion(amount, start, item.quantity);
  const shipping = refundShipping ? part(item.shipping) : 0;
  return {
    gross: item.price * (end - start),
    discount: part(item.discount),
    // Included tax is part of the price, so it is shown but never added again.
    tax: part(item.tax),
    shipping,
    total: part(item.total - item.shipping) + shipping,
    commission: part(item.commission),
    subsidy: part(sum(item.offers ?? [], (o) => o.platform)),
  };
}
export const addValues = (rows: RefundValue[]): RefundValue => ({
  gross: sum(rows, (v) => v.gross),
  discount: sum(rows, (v) => v.discount),
  tax: sum(rows, (v) => v.tax),
  shipping: sum(rows, (v) => v.shipping),
  total: sum(rows, (v) => v.total),
  commission: sum(rows, (v) => v.commission),
  subsidy: sum(rows, (v) => v.subsidy ?? 0),
});

/** The version of a policy that was in force on a date. */
export function policyAt(p: Policy, at: string): PolicyInput {
  const old = p.versions.find((v) => at < v.until);
  if (old) return old.data;
  const { versions, createdAt, updatedAt, ...data } = p;
  void versions;
  void createdAt;
  void updatedAt;
  return data;
}
export type PolicyTarget = {
  productId: string;
  categoryIds: string[];
  sellerId: string;
};
/**
 * Product policy, then category policy, then seller policy, then the default policy. The nearest
 * category wins, then the lowest priority number. Validation forbids an equal overlap.
 */
export function resolvePolicy(policies: Policy[], t: PolicyTarget, at: string, fallback: string) {
  const date = at.slice(0, 10);
  const rows = policies
    .map((p) => policyAt(p, at))
    .filter((p) => p.active && p.from <= date && (!p.to || p.to >= date));
  const rank = (p: PolicyInput) =>
    p.scope === 'Product' && p.targetId === t.productId
      ? 0
      : p.scope === 'Category' && t.categoryIds.includes(p.targetId)
        ? 1 + t.categoryIds.indexOf(p.targetId)
        : p.scope === 'Seller' && p.targetId === t.sellerId
          ? 50
          : 99;
  const [best] = rows
    .filter((p) => rank(p) < 99)
    .sort((a, b) => rank(a) - rank(b) || a.priority - b.priority);
  return best ?? rows.find((p) => p.scope === 'Default' && p.id === fallback);
}
/** Two active policies must never apply to the same target with the same priority and dates. */
export const overlaps = (a: PolicyInput, b: PolicyInput) =>
  a.id !== b.id &&
  a.active &&
  b.active &&
  a.scope === b.scope &&
  a.targetId === b.targetId &&
  a.priority === b.priority &&
  (!a.to || a.to >= b.from) &&
  (!b.to || b.to >= a.from);

export type EligibilityCheck = {
  name: string;
  ok: boolean;
  detail: string;
  /** An authorized exception can set aside a time or policy rule, never a quantity rule. */
  exempt: boolean;
};
export type EligibleItem = {
  itemId: string;
  sku: string;
  name: string;
  delivered: number;
  used: number;
  remaining: number;
  requested: number;
  deliveredAt: string;
  returnBy: string;
  replaceBy: string;
  policy: PolicySnapshot;
  checks: EligibilityCheck[];
  value: RefundValue;
};
export type Eligibility = {
  eligible: boolean;
  /** Not eligible by policy, but an authorized exception can approve it. */
  exemptible: boolean;
  refund: boolean;
  replacement: boolean;
  exchange: boolean;
  evidence: boolean;
  checks: EligibilityCheck[];
  items: EligibleItem[];
  estimate: number;
  date: string;
};
export const failed = (e: Eligibility) =>
  [
    ...e.checks,
    ...e.items.flatMap((i) => i.checks.map((c) => ({ ...c, name: i.sku + ': ' + c.name }))),
  ].filter((c) => !c.ok);

export type RefundCase = RefundRequirement & {
  kind: RefundSource;
  customerId: string;
  customer: string;
  code: string;
  method: string;
  returnId: string;
  store: string;
  /** Highest amount that may still be sent now. */
  payable: number;
  modes: RefundMode[];
};
export type RefundQuote = {
  payable: number;
  parts: { source: string; method: string; captured: number; available: number; amount: number }[];
};
export type RefundDetail = {
  refund: RefundCase;
  transactions: Transaction[];
  sources: { source: string; method: string; captured: number; available: number }[];
  returned: ReturnRequest | null;
  value: RefundValue | null;
  adjustments: Adjustment[];
  editable: boolean;
  /** Why the refund cannot be processed now. */
  block: string;
};
export type ReturnDetail = {
  request: ReturnRequest;
  pickup: Pickup | null;
  pickups: Pickup[];
  inspection: Inspection | null;
  replacement: Replacement | null;
  replacements: Replacement[];
  refund: RefundDetail | null;
  adjustments: Adjustment[];
  disputes: Dispute[];
  gaps: RewardGap[];
  activity: Activity[];
  can: Can;
  paymentMethod: string;
  estimate: number;
};
/** Commands that the engine accepts for a return in its present state. */
export type Can = Record<
  | 'review'
  | 'approve'
  | 'respond'
  | 'reopen'
  | 'cancel'
  | 'pickup'
  | 'inspect'
  | 'dispose'
  | 'replace'
  | 'resolve',
  boolean
>;
export type ReversePartner = {
  partnerId: string;
  partner: string;
  service: Service;
  days: number;
  cost: number;
};
export type OrderChoice = {
  id: string;
  sellerOrderId: string;
  customer: string;
  code: string;
  store: string;
  date: string;
  method: string;
  address: string;
  pin: string;
  items: (EligibleItem & {
    image: string;
    index: number;
    variant: string;
    productId: string;
    price: number;
    exchanges: { id: string; name: string; available: number }[];
  })[];
};
export type Config = {
  settings: Settings;
  policies: Policy[];
  partners: { id: string; name: string; reverse: boolean; services: readonly Service[] }[];
  warehouses: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  products: { id: string; name: string }[];
  sellers: { id: string; name: string }[];
};

/** One table keeps the client service and the mock handlers on the same URLs. */
export const endpoints: Record<Command['action'], [method: 'POST' | 'PATCH', path: string]> = {
  create: ['POST', 'returns'],
  review: ['POST', 'returns/:id/review'],
  approve: ['POST', 'returns/:id/approve'],
  reject: ['POST', 'returns/:id/reject'],
  request: ['POST', 'returns/:id/request-information'],
  respond: ['POST', 'returns/:id/respond'],
  reopen: ['POST', 'returns/:id/reopen'],
  cancel: ['POST', 'returns/:id/cancel'],
  note: ['POST', 'returns/:id/notes'],
  dispose: ['POST', 'returns/:id/disposition'],
  release: ['POST', 'returns/:id/disposition/release'],
  resolve: ['POST', 'returns/:id/resolve'],
  pickup: ['POST', 'reverse-pickups'],
  assign: ['POST', 'reverse-pickups/:id/assign'],
  schedule: ['POST', 'reverse-pickups/:id/schedule'],
  collect: ['POST', 'reverse-pickups/:id/collect'],
  fail: ['POST', 'reverse-pickups/:id/fail'],
  cancelPickup: ['POST', 'reverse-pickups/:id/cancel'],
  track: ['POST', 'reverse-pickups/:id/track'],
  receive: ['POST', 'reverse-pickups/:id/receive'],
  inspect: ['POST', 'return-inspections/:id/start'],
  completeInspection: ['POST', 'return-inspections/:id/complete'],
  replace: ['POST', 'replacements'],
  allocate: ['POST', 'replacements/:id/allocate'],
  pick: ['POST', 'replacements/:id/pick'],
  pack: ['POST', 'replacements/:id/pack'],
  ship: ['POST', 'replacements/:id/ship'],
  delivered: ['POST', 'replacements/:id/deliver'],
  finish: ['POST', 'replacements/:id/complete'],
  hold: ['POST', 'replacements/:id/exception'],
  recover: ['POST', 'replacements/:id/recover'],
  cancelReplacement: ['POST', 'replacements/:id/cancel'],
  require: ['POST', 'refund-requirements'],
  approveRefund: ['POST', 'refund-requirements/:id/approve'],
  rejectRefund: ['POST', 'refund-requirements/:id/reject'],
  closeRefund: ['POST', 'refund-requirements/:id/close'],
  noteRefund: ['POST', 'refund-requirements/:id/notes'],
  refund: ['POST', 'refund-transactions'],
  settleRefund: ['POST', 'refund-transactions/:id/simulate'],
  retryRefund: ['POST', 'refund-transactions/:id/retry'],
  cancelRefund: ['POST', 'refund-transactions/:id/cancel'],
  adjust: ['POST', 'seller-return-adjustments'],
  dispute: ['POST', 'return-disputes'],
  updateDispute: ['PATCH', 'return-disputes/:id'],
  policy: ['POST', 'return-policies'],
  activate: ['POST', 'return-policies/:id/activate'],
  settings: ['PATCH', 'return-settings'],
};
export const lists = {
  overview: 'returns/analytics',
  requests: 'returns',
  approvals: 'returns/approvals',
  pickups: 'reverse-pickups',
  inspections: 'return-inspections',
  replacements: 'replacements',
  refunds: 'refund-requirements',
  transactions: 'refund-transactions',
  adjustments: 'seller-return-adjustments',
  disputes: 'return-disputes',
  policies: 'return-policies',
  reports: 'return-reports',
} as const;
export type Section = keyof typeof lists;
