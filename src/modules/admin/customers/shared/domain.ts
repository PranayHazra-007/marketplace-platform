import { z } from 'zod';
import { todayKey, dayNumber } from '@/modules/admin/dashboard/utils/dates';
export const statuses = ['Active', 'Inactive', 'Suspended', 'Blocked', 'Closed'] as const;
export const checks = ['Unverified', 'Pending', 'Verified'] as const;
export const capabilities = [
  'New orders',
  'Mock login',
  'Promotions',
  'Wallet spending',
  'Profile changes',
] as const;
export const required = z.string().trim().min(1, 'Required');
const phone = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{7,14}$/, 'Use 8–15 digits, optionally starting with +');
const natural = z.number().int().nonnegative();
const toggle = z.boolean();
const text = z.string();
export const profileSchema = z
  .object({
    firstName: required,
    lastName: required,
    email: z.email(),
    phone,
    image: text.refine(
      (v) => !v || (/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(v) && v.length < 350000),
      'Choose a PNG, JPEG or WebP under 250 KB',
    ),
    birth: z.union([
      z.literal(''),
      z.iso.date().refine((x) => x <= todayKey(), 'Choose a past date'),
    ]),
    gender: text,
    language: required,
    source: required,
    type: required,
    tags: text,
    groups: z.array(required),
    emailCheck: z.enum(checks),
    phoneCheck: z.enum(checks),
    status: z.enum(statuses),
    payment: required,
    channel: required,
    emailAlerts: toggle,
    sms: toggle,
    consent: toggle,
    marketing: toggle,
  })
  .refine((x) => !x.marketing || x.consent, {
    path: ['marketing'],
    message: 'Marketing requires consent',
  });
export const addressSchema = z
  .object({
    id: text,
    customerId: text,
    label: required,
    recipient: required,
    phone,
    line1: required,
    line2: text,
    landmark: text,
    city: required,
    district: required,
    state: required,
    pin: required,
    country: z.enum(['India', 'United States', 'United Kingdom']),
    type: z.enum(['Home', 'Work', 'Other']),
    shipping: toggle,
    billing: toggle,
    defaultShipping: toggle,
    defaultBilling: toggle,
    active: toggle,
  })
  .refine(
    (a) =>
      ({
        India: /^[1-9]\d{5}$/,
        'United States': /^\d{5}(-\d{4})?$/,
        'United Kingdom': /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i,
      })[a.country].test(a.pin),
    { path: ['pin'], message: 'Invalid postal code for this country' },
  )
  .refine(
    (a) =>
      (!a.defaultShipping || (a.active && a.shipping)) &&
      (!a.defaultBilling || (a.active && a.billing)),
    { path: ['active'], message: 'Defaults must be active and eligible' },
  );
const named = { id: text, name: required, active: toggle };
const ranked = { ...named, order: natural, multiplier: z.number().positive() };
export const groupSchema = z.object({
  ...ranked,
  code: required.regex(/^[\w-]+$/),
  color: z.string().regex(/^#[a-f\d]{6}$/i),
  description: text,
  membership: required,
  discount: text,
  coupon: text,
  shipping: text,
  priority: text,
});
export const tierSchema = z.object({
  ...ranked,
  points: natural,
  spending: natural,
  benefits: text,
});
export const metrics = [
  'registered',
  'lastActivity',
  'lastPurchase',
  'orders',
  'completed',
  'spending',
  'average',
  'returnRate',
  'groups',
  'status',
  'emailCheck',
  'phoneCheck',
  'state',
  'city',
  'balance',
  'points',
  'tier',
  'daysRegistered',
  'daysSincePurchase',
] as const;
export const operators = ['=', '!=', '>', '>=', '<', '<='] as const;
export const isDate = (s: string) => ['registered', 'lastActivity', 'lastPurchase'].includes(s);
export const categorical = (s: string) =>
  ['groups', 'status', 'emailCheck', 'phoneCheck', 'state', 'city', 'tier'].includes(s);
export const segmentSchema = z.object({
  ...named,
  description: text,
  join: z.enum(['AND', 'OR']),
  rules: z
    .array(
      z
        .object({ field: z.enum(metrics), op: z.enum(operators), value: required })
        .refine(
          (r) =>
            categorical(r.field)
              ? ['=', '!='].includes(r.op)
              : isDate(r.field)
                ? z.iso.date().safeParse(r.value).success
                : Number.isFinite(Number(r.value)) && Number(r.value) >= 0,
          'Check comparison and value',
        ),
    )
    .min(1),
});
export const settingsSchema = z
  .object({
    registration: toggle,
    requireBirth: toggle,
    requireGender: toggle,
    requireEmail: toggle,
    requirePhone: toggle,
    sources: required.refine((s) => s.split(',').every((x) => x.trim())),
    defaultGroup: text,
    updates: toggle,
    maxAddresses: natural.positive(),
    restrictions: toggle,
    closure: toggle,
    multipleGroups: toggle,
    benefitPriority: z.enum(['Display order', 'Highest multiplier']),
    wallet: toggle,
    promotions: toggle,
    refunds: toggle,
    manual: toggle,
    freezeOnRestriction: toggle,
    rewards: toggle,
    defaultTier: required,
    pointsPer100: natural,
    minRedemption: natural.positive(),
    expiryDays: natural,
    emailAlerts: toggle,
    sms: toggle,
    consent: toggle,
    language: required,
    newDays: natural,
    frequentOrders: natural.positive(),
    loyalOrders: natural.positive(),
    riskDays: natural.positive(),
    dormantDays: natural.positive(),
  })
  .refine(
    (s) => s.riskDays < s.dormantDays && s.frequentOrders <= s.loyalOrders,
    'Check engagement thresholds',
  );
export const walletTypes = [
  'Promotional credit',
  'Mock refund credit',
  'Mock purchase debit',
  'Manual credit adjustment',
  'Manual debit adjustment',
  'Expiry adjustment',
];
export const rewardTypes = [
  'Welcome points',
  'Mock purchase reward',
  'Promotional points',
  'Manual credit',
  'Manual debit',
  'Redemption',
  'Expired points',
];
export type Profile = z.infer<typeof profileSchema>;
export type Stamps = { createdAt: string; updatedAt: string };
export type Customer = Profile &
  Stamps & {
    id: string;
    code: string;
    registered: string;
    createdBy: string;
    closedAt: string;
    lastLogin: string;
    lastActivity: string;
    unknown: boolean;
    frozen: boolean;
  };
export type Address = z.infer<typeof addressSchema> & Stamps;
export type Group = z.infer<typeof groupSchema> & Stamps;
export type Segment = z.infer<typeof segmentSchema> &
  Stamps & { createdBy: string; evaluated: string };
export type Tier = z.infer<typeof tierSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Restriction = {
  status: Customer['status'];
  reason: string;
  effective: string;
  review: string;
  notes: string;
  capabilities: string[];
};
export type EventRecord = {
  id: string;
  customerId: string;
  event: string;
  description: string;
  reference: string;
  before: string;
  after: string;
  source: string;
  by: string;
  date: string;
};
export type Note = Stamps & {
  id: string;
  customerId: string;
  category: string;
  content: string;
  by: string;
};
export type Adjustment = {
  ledger: 'Wallet' | 'Rewards';
  type: string;
  amount: number;
  reference: string;
  reason: string;
  notes: string;
  expires: string;
  reverse?: string;
};
export type Entry = Adjustment & {
  referenceType: 'Order' | 'Correction' | 'Adjustment';
  referenceId: string;
  id: string;
  customerId: string;
  walletId: string;
  date: string;
  by: string;
  before: number;
  after: number;
  status: 'Posted';
};
export type State = {
  customers: Record<string, Customer>;
  addresses: Address[];
  groups: Group[];
  segments: Segment[];
  tiers: Tier[];
  settings: Settings;
  events: EventRecord[];
  entries: Entry[];
  notes: Note[];
  restrictions: Record<string, Restriction>;
  start: string;
};
export type Command =
  | { action: 'profile'; id: string; data: Profile; address?: z.infer<typeof addressSchema> }
  | { action: 'address'; data: z.infer<typeof addressSchema> }
  | { action: 'deleteAddress' | 'deleteGroup' | 'deleteSegment'; id: string }
  | { action: 'group'; data: z.infer<typeof groupSchema> }
  | { action: 'segment'; data: z.infer<typeof segmentSchema> }
  | { action: 'tier'; data: Tier }
  | { action: 'settings'; data: Settings }
  | {
      action: 'bulk';
      ids: string[];
      operation: 'Assign' | 'Remove' | 'Tag' | 'Activate' | 'Deactivate';
      value: string;
    }
  | { action: 'status'; id: string; data: Restriction }
  | { action: 'note'; id: string; noteId: string; category: string; content: string }
  | { action: 'freeze'; id: string; reason: string; frozen: boolean }
  | { action: 'adjust'; id: string; data: Adjustment };
export type Stats = {
  orders: number | null;
  completed: number | null;
  cancelled: number | null;
  returned: number | null;
  pending: number | null;
  spending: number | null;
  average: number | null;
  returnRate: number | null;
  firstPurchase: string;
  lastPurchase: string;
};
export type Person = Customer &
  Stats & {
    name: string;
    city: string;
    state: string;
    points: number;
    balance: number;
    tier: string;
    engagement: string;
    segments: string[];
    daysRegistered: number;
    daysSincePurchase: number | null;
  };
export function matches(p: Person, s: Pick<Segment, 'rules' | 'join'>) {
  return s.rules[s.join === 'AND' ? 'every' : 'some'](({ field, op, value }) => {
    const v = p[field];
    if (v == null || v === '') return false;
    const n = Array.isArray(v)
      ? v.includes(value)
        ? 0
        : 1
      : typeof v === 'number'
        ? v - Number(value)
        : v
            .slice(0, isDate(field) ? 10 : undefined)
            .toLowerCase()
            .localeCompare(value.toLowerCase());
    return { '=': n === 0, '!=': n !== 0, '>': n > 0, '<': n < 0, '>=': n >= 0, '<=': n <= 0 }[op];
  });
}
export function tierFor(tiers: Tier[], points: number, spending: number | null, fallback: string) {
  return (
    tiers
      .filter(
        (t) =>
          t.active &&
          t.points <= points &&
          (t.spending === 0 || (spending !== null && spending >= t.spending)),
      )
      .sort((a, b) => b.order - a.order || a.id.localeCompare(b.id))[0]?.id ?? fallback
  );
}
export const transitions: Record<Customer['status'], Customer['status'][]> = {
  Active: ['Inactive', 'Suspended', 'Blocked', 'Closed'],
  Inactive: ['Active', 'Suspended', 'Blocked', 'Closed'],
  Suspended: ['Active', 'Blocked', 'Closed'],
  Blocked: ['Active', 'Closed'],
  Closed: [],
};
export function eligible(c: Customer, s: Settings) {
  return (
    c.status === 'Active' &&
    (!s.requireEmail || c.emailCheck === 'Verified') &&
    (!s.requirePhone || c.phoneCheck === 'Verified')
  );
}
export const daysAgo = (date: string) => dayNumber(todayKey()) - dayNumber(date.slice(0, 10));
export const money = (v: number | null) =>
  v === null ? 'Unavailable' : v.toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export const label = (s: string) =>
  s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (v) => v.toUpperCase());
export const root = '/admin/customers/';
export const emptyAddress: z.infer<typeof addressSchema> = {
  id: '',
  customerId: '',
  label: 'Home',
  recipient: '',
  phone: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  district: '',
  state: '',
  pin: '',
  country: 'India',
  type: 'Home',
  shipping: true,
  billing: true,
  defaultShipping: true,
  defaultBilling: true,
  active: true,
};
