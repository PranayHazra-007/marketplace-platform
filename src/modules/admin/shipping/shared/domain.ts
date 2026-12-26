import { z } from 'zod';
import type { Address } from '../../customers/shared/domain';
import { paymentMethods } from '../../dashboard/types';
import { check, sum, type Shipment as Task } from '../../orders/shared/domain';

export const root = '/admin/shipping/';
export const shipmentStatuses = [
  'Draft',
  'Created',
  'Awaiting Pickup',
  'Pickup Scheduled',
  'Picked Up',
  'Dispatched',
  'In Transit',
  'At Destination Hub',
  'Out for Delivery',
  'Delivered',
  'Delivery Failed',
  'Delivery Rescheduled',
  'RTO Initiated',
  'RTO In Transit',
  'RTO Received',
  'Cancelled',
  'Lost',
  'Damaged',
] as const;
export type ShipmentStatus = (typeof shipmentStatuses)[number];
export const pickupStatuses = [
  'Not Scheduled',
  'Scheduled',
  'Assigned',
  'Picked Up',
  'Failed',
  'Rescheduled',
  'Cancelled',
] as const;
export const assignmentStatuses = [
  'Unassigned',
  'Assigned',
  'Accepted',
  'In Progress',
  'Completed',
  'Failed',
  'Reassigned',
  'Cancelled',
] as const;
export const services = [
  'Standard Delivery',
  'Express Delivery',
  'Economy Delivery',
  'Same-day Delivery',
  'Scheduled Delivery',
] as const;
export type Service = (typeof services)[number];
export const failureReasons = [
  'Customer Unavailable',
  'Customer Refused Delivery',
  'Incorrect Address',
  'Unreachable Customer',
  'Delivery Location Inaccessible',
  'COD Collection Issue',
  'Package Damaged',
  'Package Lost',
  'Delivery Attempt Delayed',
  'Other',
] as const;
export const rtoStatuses = [
  'Requested',
  'Approved',
  'Initiated',
  'In Transit',
  'Received',
  'Inspection Pending',
  'Inspected',
  'Exception',
  'Partially Restocked',
  'Completed',
  'Cancelled',
] as const;
export const rtoReasons = [
  'Maximum Delivery Attempts Reached',
  'Customer Refused Delivery',
  'Invalid Delivery Address',
  'Serviceability Issue',
  'COD Collection Failure',
  'Carrier Exception',
  'Other Eligible Reason',
] as const;
export const proofMethods = [
  'Simulated OTP Verification',
  'Mock Customer Signature',
  'Mock Delivery Photo',
  'Authorized Manual Confirmation',
] as const;
export const windows = ['09:00 - 12:00', '12:00 - 15:00', '15:00 - 18:00'] as const;
export const packageTypes = ['Box', 'Envelope', 'Poly bag', 'Tube', 'Crate'] as const;
export const partnerTypes = ['Platform-owned', 'Third-party'] as const;
export const rateTypes = [
  'Flat Rate',
  'Weight-based Rate',
  'Zone-based Rate',
  'Distance-based Mock Rate',
  'Order Value-based Rate',
] as const;
export const reports = [
  'All shipments',
  'Delivered shipments',
  'Pending pickup',
  'In transit',
  'Delayed shipments',
  'Partner performance',
  'Shipping cost',
  'Zone-wise shipments',
  'PIN code serviceability',
  'Delivery assignments',
  'Failed deliveries',
  'Delivery attempts',
  'RTO',
  'COD shipments',
  'Delivery timeline',
] as const;

/** The only allowed status changes. Commands decide which of them an administrator can request. */
export const transitions: Record<ShipmentStatus, ShipmentStatus[]> = {
  Draft: ['Created', 'Awaiting Pickup', 'Cancelled'],
  Created: ['Awaiting Pickup', 'Cancelled'],
  'Awaiting Pickup': ['Pickup Scheduled', 'Cancelled'],
  'Pickup Scheduled': ['Picked Up', 'Awaiting Pickup'],
  'Picked Up': ['Dispatched', 'In Transit', 'Lost', 'Damaged'],
  Dispatched: ['In Transit', 'At Destination Hub', 'Lost', 'Damaged'],
  'In Transit': ['At Destination Hub', 'Out for Delivery', 'Lost', 'Damaged'],
  'At Destination Hub': ['Out for Delivery', 'Lost', 'Damaged'],
  'Out for Delivery': ['Delivered', 'Delivery Failed', 'Lost', 'Damaged'],
  Delivered: [],
  'Delivery Failed': ['Delivery Rescheduled', 'RTO Initiated'],
  'Delivery Rescheduled': ['Out for Delivery', 'Lost', 'Damaged'],
  'RTO Initiated': ['RTO In Transit', 'Delivery Failed', 'Lost', 'Damaged'],
  'RTO In Transit': ['RTO Received'],
  'RTO Received': [],
  Cancelled: [],
  Lost: ['RTO Initiated'],
  Damaged: ['RTO Initiated'],
};
/** Events an administrator may simulate. The others need a pickup, proof, attempt or RTO record. */
export const trackable: ShipmentStatus[] = [
  'Dispatched',
  'In Transit',
  'At Destination Hub',
  'Out for Delivery',
  'Lost',
  'Damaged',
];
export const nextEvents = (s: Pick<Shipment, 'status'>) =>
  transitions[s.status].filter((x) => trackable.includes(x));
export const beforePickup: ShipmentStatus[] = [
  'Draft',
  'Created',
  'Awaiting Pickup',
  'Pickup Scheduled',
];
export const moving: ShipmentStatus[] = [
  'Picked Up',
  'Dispatched',
  'In Transit',
  'At Destination Hub',
  'Out for Delivery',
  'Delivery Rescheduled',
];
export const inRto: ShipmentStatus[] = ['RTO Initiated', 'RTO In Transit', 'RTO Received'];
export const isOpen = (status: ShipmentStatus) =>
  beforePickup.includes(status) || moving.includes(status) || status === 'Delivery Failed';
/** Fulfillment stage that Order Management shows for a shipment status. */
export function stageOf(status: ShipmentStatus): Task['stage'] | '' {
  if (beforePickup.includes(status) || status === 'Cancelled') return '';
  if (status === 'Picked Up' || status === 'Dispatched') return 'Dispatched';
  if (status === 'Out for Delivery' || status === 'Delivered') return status;
  return moving.includes(status) ? 'In Transit' : 'Failed Delivery';
}

const id = z.string().trim().min(1);
const text = z.string().trim().max(1000);
const reason = text.min(3, 'Give a reason.');
const minor = z.number().int('Use at most two decimals').nonnegative().max(1e10);
const grams = z.number().int('Use whole grams').positive().max(1_000_000);
const cm = z.number().positive().max(1000);
const days = z.number().int().nonnegative().max(60);
const bool = z.boolean();
const day = z.iso.date();
const code = text.min(2).regex(/^[A-Z0-9-]+$/, 'Use uppercase letters, digits and hyphens');
const pinRule = z
  .string()
  .regex(/^(\d{3,6}|[1-9]\d{5}-[1-9]\d{5})$/, 'Use a PIN, a prefix such as 700, or a range');
export const pinCode = z.string().regex(/^[1-9]\d{5}$/, 'Enter a six-digit Indian PIN code');

export const partnerSchema = z.object({
  id: text,
  name: text.min(2),
  code,
  logo: text.max(3),
  type: z.enum(partnerTypes),
  hybrid: bool,
  description: text,
  contact: text,
  email: z.union([z.literal(''), z.email()]),
  phone: text,
  services: z.array(z.enum(services)).min(1, 'Choose at least one service'),
  zoneIds: z.array(id),
  pins: z.array(pinRule),
  cod: bool,
  reverse: bool,
  maximumGrams: grams,
  maximumCm: cm,
  divisor: z.number().int().min(1000).max(10000),
  trackingPrefix: code,
  pickupWindow: z.enum(windows),
  deliveryWindow: text,
  active: bool,
});
export const zoneSchema = z.object({
  id: text,
  name: text.min(2),
  code,
  description: text,
  origins: z.array(id),
  country: text.min(2),
  states: z.array(text),
  cities: z.array(text),
  pins: z.array(pinRule),
  partnerIds: z.array(id),
  services: z.array(z.enum(services)),
  cod: bool,
  remote: bool,
  restricted: bool,
  distanceKm: z.number().int().nonnegative().max(10000),
  days,
  priority: z.number().int().min(1).max(999),
  active: bool,
});
export const ruleSchema = z
  .object({
    id: text,
    pin: text,
    city: text.min(2),
    district: text,
    state: text.min(2),
    country: text.min(2),
    zoneId: text,
    warehouseId: text,
    partnerId: text,
    standard: bool,
    express: bool,
    cod: bool,
    reverse: bool,
    days,
    maximumGrams: grams,
    active: bool,
    reason: text,
  })
  .refine((r) => r.country !== 'India' || pinCode.safeParse(r.pin).success, {
    path: ['pin'],
    message: 'Enter a six-digit Indian PIN code',
  })
  .refine((r) => r.active || r.reason, {
    path: ['reason'],
    message: 'Give a restriction reason for a disabled rule',
  });
export const rateSchema = z
  .object({
    id: text,
    name: text.min(2),
    partnerId: text,
    service: z.union([z.literal(''), z.enum(services)]),
    warehouseId: text,
    zoneId: text,
    type: z.enum(rateTypes),
    base: minor,
    includedGrams: grams,
    slabGrams: grams,
    additional: minor,
    perKm: minor,
    valueBasisPoints: z.number().int().nonnegative().max(10000),
    minimum: minor,
    maximum: minor,
    express: minor,
    remote: minor,
    cod: minor,
    taxBasisPoints: z.number().int().nonnegative().max(10000),
    freeAbove: minor,
    from: day,
    to: z.union([z.literal(''), day]),
    priority: z.number().int().min(1).max(999),
    active: bool,
  })
  .refine((r) => !r.maximum || r.minimum <= r.maximum, {
    path: ['maximum'],
    message: 'Maximum must not be below the minimum. Use 0 for no maximum',
  })
  .refine((r) => !r.to || r.from <= r.to, {
    path: ['to'],
    message: 'End date must follow the start date',
  })
  .refine((r) => r.type !== 'Zone-based Rate' || r.zoneId, {
    path: ['zoneId'],
    message: 'Choose a zone for a zone-based rate',
  });
export const settingsSchema = z.object({
  defaultPartnerId: text,
  defaultService: z.enum(services),
  referenceFormat: text.regex(/^[A-Z0-9-]*\{SEQ\}[A-Z0-9-]*$/, 'Include {SEQ} once'),
  awbFormat: text.regex(/^[A-Z0-9-]*\{PARTNER\}[A-Z0-9-]*\{SEQ\}$/, 'Use {PARTNER} then {SEQ}'),
  weightUnit: z.enum(['g', 'kg']),
  dimensionUnit: z.literal('cm'),
  multiPackage: bool,
  partialShipments: bool,
  divisor: z.number().int().min(1000).max(10000),
  rounding: z.enum(['Round up', 'Round to nearest']),
  defaultRateId: text,
  freeAbove: minor,
  codFee: minor,
  pickupWindow: z.enum(windows),
  pickupDays: days.min(1),
  pickupCutoff: z.iso.time({ precision: -1 }),
  requirePacked: bool,
  confirmPickup: bool,
  platformDelivery: bool,
  thirdParty: bool,
  strategy: z.enum(['Manual', 'Least busy agent']),
  maximumActive: z.number().int().min(1).max(100),
  requireProof: bool,
  otp: z.string().regex(/^\d{4,6}$/, 'Use 4 to 6 digits'),
  maximumAttempts: z.number().int().min(1).max(10),
  reattempt: bool,
  rescheduleDays: days.min(1),
  requireFailureNotes: bool,
  rto: bool,
  requireRtoApproval: bool,
  returnWarehouseId: text,
  rtoInspection: bool,
  restock: bool,
  requireResolution: bool,
  mockTracking: bool,
  estimate: z.enum(['PIN rule, then zone', 'Zone only']),
  delayDays: days,
  latency: z.number().int().nonnegative().max(5000),
});
export const packageSchema = z.object({
  type: z.enum(packageTypes),
  grams,
  length: cm,
  width: cm,
  height: cm,
  fragile: bool,
});
export type Parcel = z.infer<typeof packageSchema>;
export const draftSchema = z.object({
  token: z.uuid(),
  orderId: id,
  sellerOrderId: id,
  warehouseId: id,
  partnerId: id,
  service: z.enum(services),
  draft: bool,
  packages: z
    .array(
      packageSchema.extend({
        lines: z
          .array(z.object({ taskId: id, quantity: z.number().int().positive() }))
          .min(1, 'Every package needs an item'),
      }),
    )
    .min(1, 'Add a package')
    .max(20),
});
export const checkSchema = z.object({
  warehouseId: id,
  pin: text,
  country: text,
  city: text,
  state: text,
  partnerId: text,
  service: z.union([z.literal(''), z.enum(services)]),
  method: z.enum(paymentMethods),
  value: minor,
  packages: z.array(packageSchema).min(1),
});
export type CheckInput = z.infer<typeof checkSchema>;
const quantity = z.number().int().nonnegative().max(1e6);
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), draft: draftSchema }),
  z.object({ action: z.literal('submit'), id }),
  z.object({ action: z.literal('cancel'), id, reason }),
  z.object({ action: z.literal('partner'), data: partnerSchema }),
  z.object({ action: z.literal('zone'), data: zoneSchema }),
  z.object({ action: z.literal('rule'), data: ruleSchema }),
  z.object({
    action: z.literal('rules'),
    ids: z.array(id).min(1),
    change: z.enum(['Enable', 'Disable', 'Allow COD', 'Stop COD', 'Allow reverse', 'Stop reverse']),
    reason: text,
  }),
  z.object({ action: z.literal('import'), csv: z.string().max(2_000_000), commit: bool }),
  z.object({ action: z.literal('rate'), data: rateSchema }),
  z.object({
    action: z.literal('pickup'),
    shipmentIds: z.array(id).min(1, 'Choose shipments'),
    date: day,
    window: z.enum(windows),
    collector: text,
    notes: text,
  }),
  z.object({ action: z.literal('collector'), id, collector: text.min(2) }),
  z.object({ action: z.literal('picked'), id, packages: quantity, confirmed: bool }),
  z.object({ action: z.literal('pickupFailed'), id, reason }),
  z.object({
    action: z.literal('pickupLater'),
    id,
    date: day,
    window: z.enum(windows),
    reason,
  }),
  z.object({ action: z.literal('pickupCancel'), id, reason }),
  z.object({ action: z.literal('assign'), shipmentId: id, agentId: text, expected: day }),
  z.object({ action: z.literal('accept'), id }),
  z.object({ action: z.literal('reassign'), id, agentId: text, reason }),
  z.object({ action: z.literal('unassign'), id, reason }),
  z.object({
    action: z.literal('track'),
    id,
    status: z.enum(shipmentStatuses),
    location: text.min(2, 'Enter a simulated location label'),
    description: text,
    reference: text,
    date: z.union([z.literal(''), z.iso.datetime()]),
  }),
  z.object({
    action: z.literal('deliver'),
    id,
    method: z.enum(proofMethods),
    recipient: text.min(2, 'Enter a recipient reference'),
    otp: text,
    media: text,
    notes: text,
    units: quantity,
    collected: minor,
    collectionReason: text,
    cashConfirmed: bool,
  }),
  z.object({
    action: z.literal('fail'),
    id,
    reason: z.enum(failureReasons),
    notes: text,
    evidence: text,
  }),
  z.object({ action: z.literal('reschedule'), id, date: day, reason }),
  z.object({
    action: z.literal('exception'),
    id,
    kind: z.enum(['Invalid Address', 'Dispatch Delay', 'Failed Delivery', 'Packing Discrepancy']),
    severity: z.enum(['Low', 'Medium', 'High', 'Critical']),
    description: reason,
  }),
  z.object({
    action: z.literal('rto'),
    shipmentId: id,
    reason: z.enum(rtoReasons),
    warehouseId: id,
    notes: text,
  }),
  z.object({ action: z.literal('rtoApprove'), id }),
  z.object({ action: z.literal('rtoDispatch'), id }),
  z.object({
    action: z.literal('rtoReceive'),
    id,
    lines: z.array(z.object({ skuId: id, quantity })).min(1),
    reason: text,
  }),
  z.object({
    action: z.literal('rtoInspect'),
    id,
    lines: z.array(z.object({ skuId: id, accepted: quantity, damaged: quantity })).min(1),
  }),
  z.object({ action: z.literal('rtoRestock'), id }),
  z.object({ action: z.literal('rtoComplete'), id, resolution: text }),
  z.object({ action: z.literal('rtoCancel'), id, reason }),
  z.object({ action: z.literal('settings'), settings: settingsSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
export type Settings = z.infer<typeof settingsSchema>;
type Stamps = { createdAt: string; updatedAt: string };
export type PartnerInput = z.infer<typeof partnerSchema>;
export type Partner = PartnerInput & Stamps;
export type ZoneInput = z.infer<typeof zoneSchema>;
export type Zone = ZoneInput & Stamps;
export type RuleInput = z.infer<typeof ruleSchema>;
export type Rule = RuleInput & Stamps;
export type RateInput = z.infer<typeof rateSchema>;
export type Rate = RateInput & Stamps;
export type ShipmentDraft = z.infer<typeof draftSchema>;

export type Quote = {
  rateId: string;
  rate: string;
  zone: string;
  divisor: number;
  actual: number;
  volumetric: number;
  chargeable: number;
  billable: number;
  base: number;
  additional: number;
  distance: number;
  value: number;
  adjustment: number;
  express: number;
  remote: number;
  cod: number;
  tax: number;
  carrier: number;
  customer: number;
};
export type ShipmentItem = {
  id: string;
  taskId: string;
  itemId: string;
  productId: string;
  skuId: string;
  name: string;
  sku: string;
  variant: string;
  image: string;
  index: number;
  quantity: number;
  packageId: string;
};
export type Package = Parcel & {
  id: string;
  volumetric: number;
  chargeable: number;
  status: 'Packed' | 'Handed over' | 'Delivered' | 'Returning' | 'Returned' | 'Exception';
};
export type TrackingEvent = {
  id: string;
  type: string;
  previous: string;
  next: string;
  location: string;
  description: string;
  source: 'Mock provider' | 'Admin' | 'Order Management' | 'Demo migration';
  reference: string;
  by: string;
  date: string;
};
export type Attempt = {
  id: string;
  assignmentId: string;
  number: number;
  date: string;
  status: 'Delivered' | 'Failed';
  reason: string;
  notes: string;
  next: string;
  evidence: string;
  by: string;
};
export type Proof = {
  id: string;
  assignmentId: string;
  method: (typeof proofMethods)[number];
  recipient: string;
  media: string;
  notes: string;
  status: 'Confirmed';
  date: string;
};
export type Shipment = {
  id: string;
  token: string;
  awb: string;
  tracking: string;
  orderId: string;
  sellerOrderId: string;
  sellerId: string;
  store: string;
  customerId: string;
  customer: string;
  code: string;
  warehouseId: string;
  warehouse: string;
  outbounds: string[];
  partnerId: string;
  partner: string;
  service: Service | 'Not recorded';
  items: ShipmentItem[];
  packages: Package[];
  pickupAddress: string;
  address: Address | null;
  city: string;
  zoneId: string;
  zone: string;
  method: (typeof paymentMethods)[number];
  charge: number;
  quote: Quote | null;
  actualCost: number | null;
  status: ShipmentStatus;
  promised: string;
  deliveredAt: string;
  events: TrackingEvent[];
  attempts: Attempt[];
  proof: Proof | null;
  origin: 'Shipping' | 'Order Management' | 'Imported';
  by: string;
  createdAt: string;
  updatedAt: string;
};
export type Pickup = {
  id: string;
  shipmentIds: string[];
  warehouseId: string;
  warehouse: string;
  sellers: string[];
  partnerId: string;
  partner: string;
  address: string;
  date: string;
  window: (typeof windows)[number];
  collector: string;
  packages: number;
  status: Exclude<(typeof pickupStatuses)[number], 'Not Scheduled'>;
  pickedAt: string;
  reason: string;
  history: { date: string; window: string; reason: string; at: string }[];
  notes: string;
} & Stamps;
export type Assignment = {
  id: string;
  shipmentId: string;
  type: 'Delivery Agent' | 'Carrier';
  agentId: string;
  assignee: string;
  by: string;
  expected: string;
  status: Exclude<(typeof assignmentStatuses)[number], 'Unassigned'>;
  acceptedAt: string;
  completedAt: string;
  history: { from: string; to: string; reason: string; at: string }[];
} & Stamps;
/** Minimal contract until Delivery Agent Management exists. The active count is derived. */
export type Agent = {
  id: string;
  name: string;
  status: 'Available' | 'Off duty';
  zoneIds: string[];
};
/** Mock agents until Delivery Agent Management supplies them. */
export const mockAgents = (): Agent[] => [
  { id: 'agent-01', name: 'Demo Agent Rohan', status: 'Available', zoneIds: [] },
  { id: 'agent-02', name: 'Demo Agent Meera', status: 'Available', zoneIds: [] },
  {
    id: 'agent-03',
    name: 'Demo Agent Imran',
    status: 'Available',
    zoneIds: ['zone-kolkata', 'zone-east'],
  },
  { id: 'agent-04', name: 'Demo Agent Lata', status: 'Off duty', zoneIds: [] },
];
export type RtoItem = {
  skuId: string;
  sku: string;
  name: string;
  expected: number;
  received: number;
  accepted: number;
  damaged: number;
  missing: number;
};
export type Rto = {
  id: string;
  shipmentId: string;
  orderId: string;
  sellerOrderId: string;
  sellerId: string;
  originWarehouseId: string;
  warehouseId: string;
  warehouse: string;
  locationId: string;
  reason: (typeof rtoReasons)[number];
  notes: string;
  items: RtoItem[];
  cost: number;
  inspection: 'Not Started' | 'Pending' | 'Completed';
  status: (typeof rtoStatuses)[number];
  inboundId: string;
  restocked: boolean;
  discrepancy: string;
  resolution: string;
  refundId: string;
  receivedAt: string;
  completedAt: string;
} & Stamps;
export type Activity = {
  id: string;
  shipmentId: string;
  reference: string;
  type: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  source: string;
  date: string;
};
export type Store = {
  version: 1;
  seeded: boolean;
  sequence: number;
  revision: number;
  shipments: Shipment[];
  partners: Partner[];
  zones: Zone[];
  rules: Rule[];
  rates: Rate[];
  pickups: Pickup[];
  assignments: Assignment[];
  agents: Agent[];
  rtos: Rto[];
  activity: Activity[];
  settings: Settings;
};

export const activeAssignment = (a: Assignment) => !['Completed', 'Cancelled'].includes(a.status);
export const activePickup = (p: Pickup) =>
  ['Scheduled', 'Assigned', 'Rescheduled', 'Failed'].includes(p.status);
export const isDelayed = (s: Shipment, today: string, graceDays: number) =>
  isOpen(s.status) &&
  !!s.promised &&
  Date.parse(today) - Date.parse(s.promised) > graceDays * 86_400_000;

/** Volumetric weight in grams from centimetres. */
export const volumetric = (p: Pick<Parcel, 'length' | 'width' | 'height'>, divisor: number) =>
  Math.round((p.length * p.width * p.height * 1000) / divisor);
export const pinMatch = (rule: string, pin: string) =>
  rule.includes('-')
    ? pin >= rule.slice(0, 6) && pin <= rule.slice(7) && pin.length === 6
    : pin.startsWith(rule);

type Place = Pick<CheckInput, 'warehouseId' | 'pin' | 'country' | 'city' | 'state'>;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/**
 * Most specific geography wins: PIN rule, city, state, then country. Priority (1 is first) decides
 * within one level. A remaining tie is reported instead of being resolved silently.
 */
export function matchZone(zones: Zone[], p: Place): { zone?: Zone; conflict: string } {
  const ranked = zones
    .filter(
      (z) =>
        z.active &&
        same(z.country, p.country) &&
        (!z.origins.length || z.origins.includes(p.warehouseId)),
    )
    .map((zone) => {
      const listed = zone.pins.length + zone.cities.length + zone.states.length > 0;
      const level = zone.pins.some((x) => pinMatch(x, p.pin))
        ? 4
        : zone.cities.some((x) => same(x, p.city))
          ? 3
          : zone.states.some((x) => same(x, p.state))
            ? 2
            : listed
              ? 0
              : 1;
      return { zone, level };
    })
    .filter((x) => x.level)
    .sort((a, b) => b.level - a.level || a.zone.priority - b.zone.priority);
  const [first, second] = ranked;
  if (second && first.level === second.level && first.zone.priority === second.zone.priority)
    return {
      conflict:
        first.zone.name +
        ' and ' +
        second.zone.name +
        ' match equally. Give them different priorities.',
    };
  return { zone: first?.zone, conflict: '' };
}
export type RateScope = {
  partnerId: string;
  service: string;
  warehouseId: string;
  zoneId: string;
};
const scopeKeys = ['partnerId', 'zoneId', 'service', 'warehouseId'] as const;
export const sameScope = (a: RateScope, b: RateScope) => scopeKeys.every((k) => a[k] === b[k]);
/**
 * Lowest priority number first, then the most specific scope: partner, zone, service, warehouse.
 * Validation forbids two active rules with the same scope and priority, so the result is unique.
 */
export function resolveRate(rates: Rate[], scope: RateScope, today: string, fallbackId = '') {
  const weight = (r: Rate) => scopeKeys.reduce((n, k, i) => n + (r[k] ? 8 >> i : 0), 0);
  const valid = rates.filter((r) => r.active && r.from <= today && (!r.to || r.to >= today));
  return (
    valid
      .filter((r) => r.id !== fallbackId && scopeKeys.every((k) => !r[k] || r[k] === scope[k]))
      .sort((a, b) => a.priority - b.priority || weight(b) - weight(a))[0] ??
    valid.find((r) => r.id === fallbackId)
  );
}
const express = (s: string) => s === 'Express Delivery' || s === 'Same-day Delivery';
export function rateQuote(
  rate: Rate,
  zone: Zone,
  input: Pick<CheckInput, 'packages' | 'method' | 'value'> & { service: string },
  divisor: number,
  settings: Settings,
): Quote {
  const actual = sum(input.packages, (p) => p.grams);
  const volume = sum(input.packages, (p) => volumetric(p, divisor));
  const chargeable = sum(input.packages, (p) => Math.max(p.grams, volumetric(p, divisor)));
  const over = Math.max(0, chargeable - rate.includedGrams) / rate.slabGrams;
  const slabs = settings.rounding === 'Round up' ? Math.ceil(over) : Math.round(over);
  const flat = rate.type === 'Flat Rate';
  const additional = flat ? 0 : slabs * rate.additional;
  const distance = rate.type === 'Distance-based Mock Rate' ? rate.perKm * zone.distanceKm : 0;
  const value =
    rate.type === 'Order Value-based Rate'
      ? Math.round((input.value * rate.valueBasisPoints) / 10000)
      : 0;
  const raw = rate.base + additional + distance + value;
  const freight = Math.max(rate.minimum, rate.maximum ? Math.min(rate.maximum, raw) : raw);
  const extra = express(input.service) ? rate.express : 0;
  const remote = zone.remote ? rate.remote : 0;
  const cod = input.method === 'Cash on Delivery' ? rate.cod || settings.codFee : 0;
  const net = freight + extra + remote + cod;
  const tax = Math.round((net * rate.taxBasisPoints) / 10000);
  const threshold = rate.freeAbove || settings.freeAbove;
  return {
    rateId: rate.id,
    rate: rate.name,
    zone: zone.name,
    divisor,
    actual,
    volumetric: volume,
    chargeable,
    billable: flat ? chargeable : rate.includedGrams + slabs * rate.slabGrams,
    base: rate.base,
    additional,
    distance,
    value,
    adjustment: freight - raw,
    express: extra,
    remote,
    cod,
    tax,
    carrier: net + tax,
    // Free shipping changes what the customer pays. The carrier cost stays.
    customer: threshold && input.value >= threshold ? 0 : net + tax,
  };
}
export type Option = {
  partnerId: string;
  partner: string;
  service: Service;
  days: number;
  quote: Quote;
};
export type Availability = {
  serviceable: boolean;
  reason: string;
  zoneId: string;
  zone: string;
  cod: boolean;
  reverse: boolean;
  options: Option[];
  excluded: { partner: string; reason: string }[];
};
export type Network = Pick<Store, 'partners' | 'zones' | 'rules' | 'rates' | 'settings'> & {
  allowCOD: boolean;
};
export function serviceDays(service: Service, days: number) {
  if (service === 'Same-day Delivery') return 0;
  if (service === 'Express Delivery') return Math.max(1, Math.ceil(days / 2));
  return service === 'Economy Delivery' ? days + 2 : days;
}
/** Applies configured mock rules only. An unlisted PIN code is not serviceable. */
export function availability(n: Network, input: CheckInput, today: string): Availability {
  const none = (reason: string, zone?: Zone): Availability => ({
    serviceable: false,
    reason,
    zoneId: zone?.id ?? '',
    zone: zone?.name ?? '',
    cod: false,
    reverse: false,
    options: [],
    excluded: [],
  });
  if (input.country === 'India' && !pinCode.safeParse(input.pin).success)
    return none('Enter a six-digit Indian PIN code.');
  const local = n.rules.filter(
    (r) =>
      r.pin === input.pin &&
      same(r.country, input.country) &&
      (!r.warehouseId || r.warehouseId === input.warehouseId),
  );
  if (!local.length) return none('No serviceability rule covers this PIN code.');
  const place = { ...input, city: local[0].city, state: local[0].state };
  const matched = matchZone(n.zones, place);
  const cod = input.method === 'Cash on Delivery';
  const options: Option[] = [];
  const excluded: Availability['excluded'] = [];
  let codAllowed = false;
  let reverse = false;
  let zone: Zone | undefined;
  for (const partner of n.partners) {
    if (input.partnerId && partner.id !== input.partnerId) continue;
    // A partner rule beats a general one, then a warehouse rule beats a general one.
    const rule = local
      .filter((r) => !r.partnerId || r.partnerId === partner.id)
      .sort(
        (a, b) =>
          Number(!!b.partnerId) * 2 +
          Number(!!b.warehouseId) -
          Number(!!a.partnerId) * 2 -
          Number(!!a.warehouseId),
      )[0];
    const z = rule?.zoneId ? n.zones.find((x) => x.id === rule.zoneId) : matched.zone;
    const why = !partner.active
      ? 'Partner is inactive'
      : !(partner.type === 'Platform-owned' ? n.settings.platformDelivery : n.settings.thirdParty)
        ? partner.type + ' delivery is disabled in settings'
        : !rule
          ? 'No rule for this partner'
          : !rule.active
            ? rule.reason
            : !rule.zoneId && matched.conflict
              ? matched.conflict
              : !z?.active
                ? 'No active shipping zone matches'
                : z.restricted
                  ? z.name + ' is restricted'
                  : (partner.zoneIds.length && !partner.zoneIds.includes(z.id)) ||
                      (z.partnerIds.length && !z.partnerIds.includes(partner.id))
                    ? 'Does not serve ' + z.name
                    : partner.pins.length && !partner.pins.some((x) => pinMatch(x, input.pin))
                      ? 'Does not serve this PIN code'
                      : input.packages.some(
                            (p) => p.grams > Math.min(partner.maximumGrams, rule.maximumGrams),
                          )
                        ? 'A package exceeds the maximum weight'
                        : input.packages.some(
                              (p) => Math.max(p.length, p.width, p.height) > partner.maximumCm,
                            )
                          ? 'A package exceeds the maximum dimension'
                          : '';
    if (z && !zone) zone = z;
    if (why || !rule || !z) {
      excluded.push({ partner: partner.name, reason: why });
      continue;
    }
    zone = z;
    reverse ||= rule.reverse && partner.reverse;
    const codOK = rule.cod && z.cod && partner.cod && n.allowCOD;
    codAllowed ||= codOK;
    if (cod && !codOK) {
      excluded.push({ partner: partner.name, reason: 'Cash on Delivery is not available' });
      continue;
    }
    const divisor = partner.divisor || n.settings.divisor;
    const days = n.settings.estimate === 'Zone only' ? z.days : rule.days || z.days;
    const offered = partner.services.filter(
      (s) =>
        (!input.service || input.service === s) &&
        (!z.services.length || z.services.includes(s)) &&
        (express(s) ? rule.express : rule.standard),
    );
    if (!offered.length)
      excluded.push({ partner: partner.name, reason: 'Requested service is not available' });
    for (const service of offered) {
      const rate = resolveRate(
        n.rates,
        { partnerId: partner.id, service, warehouseId: input.warehouseId, zoneId: z.id },
        today,
        n.settings.defaultRateId,
      );
      if (rate)
        options.push({
          partnerId: partner.id,
          partner: partner.name,
          service,
          days: serviceDays(service, days),
          quote: rateQuote(rate, z, { ...input, service }, divisor, n.settings),
        });
      else excluded.push({ partner: partner.name, reason: 'No shipping rate for ' + service });
    }
  }
  return {
    serviceable: options.length > 0,
    reason: options.length
      ? ''
      : ([...new Set(excluded.map((x) => x.reason))].join('. ') || 'No shipping partner matches') +
        '.',
    zoneId: zone?.id ?? '',
    zone: zone?.name ?? '',
    cod: codAllowed,
    reverse,
    options,
    excluded,
  };
}
export function assertTransition(from: ShipmentStatus, to: ShipmentStatus) {
  check(
    transitions[from].includes(to),
    'A shipment that is ' + from.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
  );
}

export type CashShare = {
  expected: number;
  collected: number;
  status: string;
  remittance: string;
};
export type ShipmentDetail = {
  shipment: Shipment;
  editable: boolean;
  delayed: boolean;
  pickup: Pickup | null;
  pickupStatus: (typeof pickupStatuses)[number];
  assignment: Assignment | null;
  assignments: Assignment[];
  rto: Rto | null;
  cash: CashShare | null;
  exceptions: { id: string; type: string; severity: string; status: string; description: string }[];
  activity: Activity[];
  /** Which commands the engine will accept now. The row menus use the same flags. */
  context: Record<string, string>;
};
export type EligibleTask = {
  id: string;
  itemId: string;
  name: string;
  sku: string;
  variant: string;
  image: string;
  index: number;
  quantity: number;
  stage: string;
  outboundId: string;
  /** Value of all its units, for the free-shipping and value-based rates. */
  value: number;
  grams: number | null;
  size: { length: number; width: number; height: number } | null;
};
export type Fulfillment = {
  orderId: string;
  customer: string;
  sellerOrderId: string;
  seller: string;
  store: string;
  warehouseId: string;
  warehouse: string;
  warehouseAddress: string;
  method: (typeof paymentMethods)[number];
  address: Address | null;
  tasks: EligibleTask[];
};
/** Rates use the denominators named in each label. A value is null when there is nothing to divide. */
export type Performance = {
  shipments: number;
  delivered: number;
  failedAttempts: number;
  attempts: number;
  returned: number;
  delayed: number;
  /** Delivered on or before the promised date, of deliveries with both dates. */
  onTime: number | null;
  /** Days from creation to delivery, of deliveries with a recorded date. */
  averageDays: number | null;
  cost: number;
};
export type ImportRow = { line: number; values: Record<string, string>; error: string };
export type Config = Pick<Store, 'partners' | 'zones' | 'rates' | 'settings'> & {
  agents: (Agent & { active: number })[];
  warehouses: { id: string; name: string; returns: boolean }[];
};

/** One table keeps the client service and the mock handlers on the same URLs. */
export const endpoints: Record<Command['action'], [method: 'POST' | 'PATCH', path: string]> = {
  create: ['POST', 'shipments'],
  submit: ['POST', 'shipments/:id/submit'],
  cancel: ['POST', 'shipments/:id/cancel'],
  partner: ['POST', 'shipping-partners'],
  zone: ['POST', 'shipping-zones'],
  rule: ['POST', 'shipping-serviceability'],
  rules: ['POST', 'shipping-serviceability/bulk'],
  import: ['POST', 'shipping-serviceability/import'],
  rate: ['POST', 'shipping-rates'],
  pickup: ['POST', 'shipping-pickups'],
  collector: ['POST', 'shipping-pickups/:id/assign'],
  picked: ['POST', 'shipping-pickups/:id/confirm'],
  pickupFailed: ['POST', 'shipping-pickups/:id/fail'],
  pickupLater: ['POST', 'shipping-pickups/:id/reschedule'],
  pickupCancel: ['POST', 'shipping-pickups/:id/cancel'],
  assign: ['POST', 'delivery-assignments'],
  accept: ['POST', 'delivery-assignments/:id/accept'],
  reassign: ['POST', 'delivery-assignments/:id/reassign'],
  unassign: ['POST', 'delivery-assignments/:id/cancel'],
  track: ['POST', 'shipments/:id/tracking-events'],
  deliver: ['POST', 'shipments/:id/deliver'],
  fail: ['POST', 'shipments/:id/delivery-attempts'],
  reschedule: ['POST', 'failed-deliveries/:id/reschedule'],
  exception: ['POST', 'shipments/:id/exceptions'],
  rto: ['POST', 'rto-shipments'],
  rtoApprove: ['POST', 'rto-shipments/:id/approve'],
  rtoDispatch: ['POST', 'rto-shipments/:id/dispatch'],
  rtoReceive: ['POST', 'rto-shipments/:id/receive'],
  rtoInspect: ['POST', 'rto-shipments/:id/inspect'],
  rtoRestock: ['POST', 'rto-shipments/:id/restock'],
  rtoComplete: ['POST', 'rto-shipments/:id/complete'],
  rtoCancel: ['POST', 'rto-shipments/:id/cancel'],
  settings: ['PATCH', 'shipping-settings'],
};
export const lists = {
  overview: 'shipping/analytics',
  shipments: 'shipments',
  tracking: 'shipments/tracking',
  partners: 'shipping-partners',
  zones: 'shipping-zones',
  serviceability: 'shipping-serviceability',
  rates: 'shipping-rates',
  pickups: 'shipping-pickups',
  assignments: 'delivery-assignments',
  failed: 'failed-deliveries',
  rto: 'rto-shipments',
  reports: 'shipping-reports',
} as const;
export type Section = keyof typeof lists;
/** Records saved by one command and updated with PATCH on their own URL. */
export const saved = ['partner', 'zone', 'rule', 'rate'] as const;
export const weight = (g: number, unit: Settings['weightUnit'] = 'kg') =>
  unit === 'kg'
    ? (g / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 }) + ' kg'
    : g.toLocaleString('en-IN') + ' g';
