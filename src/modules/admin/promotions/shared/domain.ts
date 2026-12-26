import { z } from 'zod';
import { paymentMethods } from '../../dashboard/types';
import { services } from '../../shipping/shared/domain';
import type { Evaluation } from './engine/evaluate';

export const root = '/admin/promotions/';
export const benefitTypes = [
  'Percentage',
  'Fixed Amount',
  'Tiered',
  'Flash Sale',
  'Buy X Get Y',
  'Free Shipping',
] as const;
export type BenefitType = (typeof benefitTypes)[number];
export const configuredStatuses = ['Draft', 'Active', 'Paused', 'Archived'] as const;
export const effectiveStatuses = [
  'Draft',
  'Scheduled',
  'Active',
  'Paused',
  'Expired',
  'Usage Limit Reached',
  'Budget Exhausted',
  'Archived',
] as const;
export type EffectiveStatus = (typeof effectiveStatuses)[number];
export const redemptionStatuses = [
  'Reserved',
  'Redeemed',
  'Released',
  'Cancelled',
  'Expired',
  'Adjusted',
] as const;
export const fundingSources = ['Platform-funded', 'Seller-funded', 'Shared-funded'] as const;
export type FundingSource = (typeof fundingSources)[number];
export const timeZones = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'UTC',
] as const;
export const reports = [
  'Coupon usage',
  'Active promotions',
  'Expired promotions',
  'Automatic discounts',
  'Flash sale performance',
  'BOGO offers',
  'Seller promotions',
  'Customer group offers',
  'Free shipping discounts',
  'Campaign performance',
  'Promotion budgets',
  'Platform-funded discounts',
  'Seller-funded discounts',
  'Order-level discount allocation',
] as const;

const bool = z.boolean();
const text = z.string().trim();
const required = text.min(1, 'Required');
const count = z.number('Enter a whole number').int('Enter a whole number').nonnegative().max(1e9);
const minor = z
  .number('Enter an amount with at most two decimals')
  .int('Use at most two decimals')
  .nonnegative('Amounts cannot be negative')
  .max(1e11);
const positive = minor.positive('Enter an amount above zero');
const rate = z
  .number('Enter a percentage')
  .int('Use at most two decimals')
  .positive('The percentage must be above 0')
  .max(10000, 'The percentage cannot exceed 100');
const ids = z
  .array(required)
  .refine((v) => new Set(v).size === v.length, 'The same record is listed twice');
const instant = z.iso.datetime('Choose a date and time');
/** Coupon codes are compared in this form everywhere. */
export const normalizeCode = (code: string) => code.trim().toUpperCase();

export const benefitSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Percentage'), rate, maximum: minor }),
  z.object({ type: z.literal('Fixed Amount'), amount: positive }),
  z.object({
    type: z.literal('Tiered'),
    basis: z.enum(['Order value', 'Quantity']),
    method: z.enum(['Whole eligible subtotal', 'Amount within each tier']),
    /** A tier ends where the next one starts, so ranges cannot overlap or leave a gap. */
    tiers: z
      .array(z.object({ from: count.positive('Start each tier above zero'), rate }))
      .min(1, 'Add at least one tier')
      .max(20),
    maximum: minor,
  }),
  z.object({
    type: z.literal('Flash Sale'),
    items: z
      .array(
        z.object({
          skuId: required,
          original: positive,
          price: minor,
          quota: count.positive('Set the promotional units'),
        }),
      )
      .min(1, 'Add at least one SKU'),
    customerUnits: count,
  }),
  z.object({
    type: z.literal('Buy X Get Y'),
    buy: count.min(1, 'Buy at least one unit').max(100),
    get: count.min(1, 'Give at least one unit').max(100),
    /** Empty means that the reward comes from the buy scope. */
    rewardProductIds: ids,
    rewardSkuIds: ids,
    reward: z.enum(['Free', 'Percentage', 'Fixed Amount']),
    value: count,
    applications: count,
  }),
  z.object({
    type: z.literal('Free Shipping'),
    maximum: minor,
    services: z.array(z.enum(services)),
  }),
]);
export type Benefit = z.infer<typeof benefitSchema>;

export const eligibilitySchema = z.object({
  productIds: ids,
  skuIds: ids,
  categoryIds: ids,
  brandIds: ids,
  sellerIds: ids,
  excludedProductIds: ids,
  excludedSkuIds: ids,
  customerIds: ids,
  groupIds: ids,
  segmentIds: ids,
  tierIds: ids,
  methods: z.array(z.enum(paymentMethods)),
  zoneIds: ids,
  firstOrder: bool,
  newCustomer: bool,
});
export type Eligibility = z.infer<typeof eligibilitySchema>;

export const promotionSchema = z
  .object({
    id: text,
    name: required.max(120),
    code: text.transform(normalizeCode),
    description: text.max(500),
    notes: text.max(2000),
    activation: z.enum(['Coupon', 'Automatic']),
    /** A seller offer waits for approval and can only discount that seller's items. */
    owner: z.enum(['Platform', 'Seller']),
    campaignId: text,
    currency: z.literal('INR'),
    benefit: benefitSchema,
    minimumAmount: minor,
    minimumQuantity: count,
    /** Most units that one order can have discounted. 0 is no limit. */
    maximumQuantity: count,
    priority: count.max(1000),
    eligibility: eligibilitySchema,
    from: instant,
    to: instant,
    timeZone: z.enum(timeZones),
    totalLimit: count,
    customerLimit: count,
    maximumUnits: count,
    budget: minor,
    stacking: z.enum(['Exclusive', 'Combine']),
    exclusiveGroup: text.max(60),
    /** Platform share in basis points. The seller pays the rest. */
    platformShare: z.number('Enter a percentage').int('Use at most two decimals').min(0).max(10000),
    commission: z.enum([
      'Marketplace policy',
      'Before seller-funded discounts',
      'After seller-funded discounts',
    ]),
    status: z.enum(configuredStatuses),
  })
  .superRefine((p, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    const { benefit: b, eligibility: e } = p;
    if (p.from >= p.to) issue(['to'], 'The end must be after the start');
    if (p.activation === 'Coupon' && !/^[A-Z0-9][A-Z0-9_-]{2,29}$/.test(p.code))
      issue(['code'], 'Use 3 to 30 letters, digits, hyphens or underscores');
    if (p.activation === 'Automatic' && p.code)
      issue(['code'], 'Automatic promotions have no coupon code');
    if ('maximum' in b && p.budget && b.maximum > p.budget)
      issue(['benefit', 'maximum'], 'The maximum discount is above the promotion budget');
    if (p.totalLimit && p.customerLimit > p.totalLimit)
      issue(['customerLimit'], 'The customer limit is above the total limit');
    if (e.excludedProductIds.some((id) => e.productIds.includes(id)))
      issue(['eligibility', 'excludedProductIds'], 'A product is both included and excluded');
    if (e.excludedSkuIds.some((id) => e.skuIds.includes(id)))
      issue(['eligibility', 'excludedSkuIds'], 'A SKU is both included and excluded');
    if (e.customerIds.length && (e.groupIds.length || e.segmentIds.length || e.tierIds.length))
      issue(
        ['eligibility', 'customerIds'],
        'Choose either named customers or groups, segments and tiers',
      );
    if (p.owner === 'Seller') {
      if (e.sellerIds.length !== 1)
        issue(['eligibility', 'sellerIds'], 'A seller offer needs exactly one seller');
      if (p.platformShare)
        issue(
          ['platformShare'],
          'A seller offer is paid by the seller. Set the platform share to 0',
        );
    }
    if (b.type === 'Tiered') {
      b.tiers.forEach((t, i) => {
        if (i && t.from <= b.tiers[i - 1].from)
          issue(
            ['benefit', 'tiers', i, 'from'],
            'Tier ranges overlap. Start above the tier before',
          );
      });
      if (b.basis === 'Quantity' && b.method === 'Amount within each tier')
        issue(['benefit', 'method'], 'Quantity tiers apply to the whole eligible subtotal');
    }
    if (b.type === 'Flash Sale') {
      b.items.forEach((i, n) => {
        if (i.price >= i.original)
          issue(['benefit', 'items', n, 'price'], 'The sale price must be below the regular price');
        if (b.customerUnits > i.quota)
          issue(['benefit', 'customerUnits'], 'The customer limit is above the units on sale');
      });
      if (new Set(b.items.map((i) => i.skuId)).size !== b.items.length)
        issue(['benefit', 'items'], 'The same SKU is listed twice');
      if (p.activation === 'Coupon') issue(['activation'], 'Flash sales apply automatically');
    }
    if (b.type === 'Buy X Get Y') {
      if (b.reward === 'Percentage' && (b.value < 1 || b.value > 10000))
        issue(['benefit', 'value'], 'Enter a percentage above 0 and up to 100');
      if (b.reward === 'Fixed Amount' && !b.value)
        issue(['benefit', 'value'], 'Enter an amount above zero');
    }
  });
export type PromotionInput = z.infer<typeof promotionSchema>;
export type Approval = 'Not required' | 'Pending' | 'Approved' | 'Rejected';
export type Promotion = PromotionInput & {
  approval: Approval;
  approvedBy: string;
  reviewNote: string;
  /** Set once the end or a limit was written to the activity history. */
  recorded: EffectiveStatus | '';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export const campaignSchema = z
  .object({
    id: text,
    name: required.max(120),
    code: required.regex(/^[A-Z0-9-]{2,30}$/, 'Use capital letters, digits and hyphens'),
    description: text.max(500),
    from: instant,
    to: instant,
    /** Shared by every promotion in the campaign, on top of their own budgets. 0 is no limit. */
    budget: minor,
    sellerIds: ids,
    categoryIds: ids,
    banner: text.max(200),
    status: z.enum(configuredStatuses),
  })
  .refine((c) => c.from < c.to, { path: ['to'], message: 'The end must be after the start' });
export type CampaignInput = z.infer<typeof campaignSchema>;
export type Campaign = CampaignInput & { createdAt: string; updatedAt: string };

export const settingsSchema = z.object({
  enabled: bool,
  codeFormat: text.regex(/^[A-Z0-9-]*\{RANDOM\}[A-Z0-9-]*$/, 'Include {RANDOM} once'),
  currency: z.literal('INR'),
  timeZone: z.enum(timeZones),
  funding: z.enum(fundingSources),
  coupons: bool,
  maximumCoupons: count.min(1).max(10),
  customerLimit: count,
  caseInsensitive: bool,
  couponApproval: bool,
  automatic: bool,
  stacking: bool,
  /** Share of the merchandise subtotal in basis points. 0 is no limit. */
  maximumCombined: z.number().int().min(0).max(10000),
  priority: count.max(1000),
  conflict: z.enum(['Best eligible discount', 'Priority order']),
  flashSales: bool,
  flashUnits: count,
  scheduledFlashSales: bool,
  quotaPolicy: z.enum(['Reserve when the order is created', 'Count when the order is confirmed']),
  firstOrder: bool,
  groups: bool,
  tiers: bool,
  segments: bool,
  reservationMinutes: count.min(1),
  releaseReservations: bool,
  restoration: z.enum(['Restore usage and budget', 'Restore budget only', 'Keep usage and budget']),
  budgetEnforcement: z.enum(['Reject the promotion', 'Cap at the remaining budget']),
  commission: z.enum(['Before seller-funded discounts', 'After seller-funded discounts']),
  latency: count.max(5000),
});
export type Settings = z.infer<typeof settingsSchema>;

/** One promotion on one order line. The order keeps it, so later edits never reprice an order. */
export type Offer = {
  promotionId: string;
  name: string;
  code: string;
  type: BenefitType;
  units: number;
  discount: number;
  shipping: number;
  /** Platform share of the merchandise and of the shipping discount. The seller pays the rest. */
  platform: number;
  shippingPlatform: number;
  /** The seller-funded part lowers the amount that commission is calculated on. */
  afterDiscount: boolean;
};
export type Applied = {
  promotionId: string;
  name: string;
  code: string;
  type: BenefitType;
  level: Level;
  units: number;
  discount: number;
  shipping: number;
  platform: number;
  seller: number;
};
export type Level = 'Product' | 'Order' | 'Shipping';
export type Rejection = { promotionId: string; name: string; code: string; reason: string };

export type RedemptionLine = {
  itemId: string;
  sellerOrderId: string;
  sellerId: string;
  skuId: string;
  name: string;
  /** Units on the order line, and how many of them the promotion discounted. */
  quantity: number;
  units: number;
  cancelled: number;
  gross: number;
  discount: number;
  shipping: number;
  platform: number;
  shippingPlatform: number;
  /** Discount and platform share given back for cancelled or returned units. */
  restored: number;
  restoredPlatform: number;
};
export type Adjustment = {
  id: string;
  key: string;
  amount: number;
  platform: number;
  seller: number;
  reason: string;
  date: string;
};
export type Redemption = {
  id: string;
  /** One reservation request. Sending it again returns the same records. */
  token: string;
  promotionId: string;
  name: string;
  code: string;
  type: BenefitType;
  campaignId: string;
  customerId: string;
  customer: string;
  orderId: string;
  lines: RedemptionLine[];
  eligible: number;
  discount: number;
  shipping: number;
  platform: number;
  seller: number;
  status: (typeof redemptionStatuses)[number];
  /** False once the use, or the money, was given back to the limits. */
  countsUse: boolean;
  countsBudget: boolean;
  adjustments: Adjustment[];
  /** Why the customer qualified at that moment. */
  customerSnapshot: {
    groups: string[];
    segments: string[];
    tier: string;
    firstOrder: boolean | null;
  };
  rule: string;
  reservedAt: string;
  expiresAt: string;
  redeemedAt: string;
  releasedAt: string;
};
export type Activity = {
  id: string;
  promotionId: string;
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
  revision: number;
  sequence: number;
  promotions: Promotion[];
  campaigns: Campaign[];
  redemptions: Redemption[];
  activity: Activity[];
  settings: Settings;
};

const id = required;
export const cartSchema = z.object({
  customerId: id,
  lines: z
    .array(z.object({ skuId: id, quantity: z.number().int().positive().max(1000) }))
    .min(1, 'Add a product')
    .max(50),
  coupons: z.array(z.string()).max(10),
  automatic: bool,
  method: z.enum(paymentMethods),
  zoneId: text,
  service: z.union([z.literal(''), z.enum(services)]),
  /** Customer shipping charge. Null uses the rate card for a sample 1 kg parcel. */
  shipping: minor.nullable(),
  at: instant,
  /** Also report this promotion when it is not active. */
  promotionId: text,
});
export type CartInput = z.infer<typeof cartSchema>;
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('promotion'), data: promotionSchema }),
  z.object({ action: z.literal('activate'), id, now: bool }),
  z.object({ action: z.literal('pause'), id }),
  z.object({ action: z.literal('archive'), id }),
  z.object({ action: z.literal('duplicate'), id }),
  z.object({ action: z.literal('delete'), id }),
  z.object({ action: z.literal('approve'), id, note: text }),
  z.object({ action: z.literal('reject'), id, note: required }),
  z.object({ action: z.literal('campaign'), data: campaignSchema, promotionIds: ids }),
  z.object({
    action: z.literal('campaignStatus'),
    id,
    status: z.enum(['Active', 'Paused', 'Archived']),
  }),
  z.object({ action: z.literal('settings'), data: settingsSchema }),
  z.object({ action: z.literal('reserve'), token: z.uuid(), cart: cartSchema }),
  z.object({ action: z.literal('redeem'), token: id }),
  z.object({ action: z.literal('release'), token: id, reason: text }),
  z.object({ action: z.literal('expire') }),
]);
export type Command = z.infer<typeof commandSchema>;
export const endpoints: Record<
  Command['action'],
  [method: 'POST' | 'PATCH' | 'DELETE', path: string]
> = {
  promotion: ['POST', 'promotions'],
  activate: ['POST', 'promotions/:id/activate'],
  pause: ['POST', 'promotions/:id/pause'],
  archive: ['POST', 'promotions/:id/archive'],
  duplicate: ['POST', 'promotions/:id/duplicate'],
  delete: ['DELETE', 'promotions/:id'],
  approve: ['POST', 'promotions/:id/approve'],
  reject: ['POST', 'promotions/:id/reject'],
  campaign: ['POST', 'campaigns'],
  campaignStatus: ['POST', 'campaigns/:id/status'],
  settings: ['PATCH', 'promotion-settings'],
  reserve: ['POST', 'promotions/reserve'],
  redeem: ['POST', 'promotions/redeem'],
  release: ['POST', 'promotions/release'],
  expire: ['POST', 'promotions/expire'],
};
/** Read-only commands that need a request body. */
export const checks = {
  evaluate: 'promotions/evaluate',
  validate: 'coupons/validate',
  audience: 'promotions/audience',
} as const;
export const lists = {
  overview: 'promotions/analytics',
  promotions: 'promotions',
  coupons: 'coupons',
  'automatic-discounts': 'automatic-discounts',
  'flash-sales': 'flash-sales',
  bogo: 'bogo-offers',
  'seller-promotions': 'seller-promotions',
  'customer-offers': 'customer-offers',
  'free-shipping': 'free-shipping-offers',
  campaigns: 'campaigns',
  'usage-history': 'promotion-redemptions',
  reports: 'promotion-reports',
} as const;
export type Section = keyof typeof lists;
/** Submodules are filtered views of one promotion list. A promotion can be in several of them. */
export const views = {
  coupons: (p: PromotionInput) => p.activation === 'Coupon',
  'automatic-discounts': (p: PromotionInput) =>
    p.activation === 'Automatic' &&
    ['Percentage', 'Fixed Amount', 'Tiered'].includes(p.benefit.type),
  'flash-sales': (p: PromotionInput) => p.benefit.type === 'Flash Sale',
  bogo: (p: PromotionInput) => p.benefit.type === 'Buy X Get Y',
  'seller-promotions': (p: PromotionInput) =>
    p.owner === 'Seller' || p.eligibility.sellerIds.length > 0,
  'customer-offers': (p: PromotionInput) => targeted(p.eligibility),
  'free-shipping': (p: PromotionInput) => p.benefit.type === 'Free Shipping',
} satisfies Partial<Record<Section, (p: PromotionInput) => boolean>>;
export type View = keyof typeof views;
/** The page that owns a promotion when it is opened from a mixed list. */
export const homeOf = (p: PromotionInput): View =>
  p.benefit.type === 'Flash Sale'
    ? 'flash-sales'
    : p.benefit.type === 'Buy X Get Y'
      ? 'bogo'
      : p.owner === 'Seller'
        ? 'seller-promotions'
        : p.activation === 'Coupon'
          ? 'coupons'
          : p.benefit.type === 'Free Shipping'
            ? 'free-shipping'
            : 'automatic-discounts';
export const targeted = (e: Eligibility) =>
  e.firstOrder ||
  e.newCustomer ||
  [e.customerIds, e.groupIds, e.segmentIds, e.tierIds].some((v) => v.length > 0);
export const scoped = (e: Eligibility) =>
  [e.productIds, e.skuIds, e.categoryIds, e.brandIds, e.sellerIds].some((v) => v.length > 0);
export const fundingOf = (p: Pick<PromotionInput, 'platformShare'>): FundingSource =>
  p.platformShare === 10000
    ? 'Platform-funded'
    : p.platformShare
      ? 'Shared-funded'
      : 'Seller-funded';
export const kindOf = (p: PromotionInput) => {
  const e = p.eligibility;
  if (p.benefit.type !== 'Percentage' && p.benefit.type !== 'Fixed Amount') return p.benefit.type;
  if (e.firstOrder) return 'First-order Discount';
  if (e.groupIds.length) return 'Customer Group Discount';
  if (e.sellerIds.length) return 'Seller-specific Discount';
  if (e.productIds.length || e.skuIds.length) return 'Product-specific Discount';
  if (e.categoryIds.length) return 'Category-specific Discount';
  return p.benefit.type === 'Percentage' ? 'Percentage Discount' : 'Fixed Amount Discount';
};
export const emptyEligibility: Eligibility = {
  productIds: [],
  skuIds: [],
  categoryIds: [],
  brandIds: [],
  sellerIds: [],
  excludedProductIds: [],
  excludedSkuIds: [],
  customerIds: [],
  groupIds: [],
  segmentIds: [],
  tierIds: [],
  methods: [],
  zoneIds: [],
  firstOrder: false,
  newCustomer: false,
};

type Named = { id: string; name: string };
export type SkuChoice = {
  id: string;
  code: string;
  variant: string;
  price: number;
  available: number;
  image: string;
};
export type ProductChoice = Named & {
  image: string;
  index: number;
  sellerId: string;
  categoryId: string;
  brandId: string;
  sellable: boolean;
  skus: SkuChoice[];
};
export type Config = {
  settings: Settings;
  products: ProductChoice[];
  categories: Named[];
  brands: Named[];
  sellers: (Named & { active: boolean })[];
  groups: Named[];
  segments: Named[];
  tiers: Named[];
  zones: Named[];
  campaigns: Campaign[];
  promotions: (Named & { code: string; campaignId: string; status: EffectiveStatus })[];
};
export type Performance = {
  redemptions: number;
  reserved: number;
  customers: number;
  orders: number;
  discount: number;
  platform: number;
  seller: number;
  orderValue: number;
};
export type PromotionDetail = {
  promotion: Promotion;
  status: EffectiveStatus;
  used: number;
  spent: number;
  units: number;
  skuUnits: Record<string, number>;
  reservedUnits: Record<string, number>;
  performance: Performance;
  names: Record<string, string>;
  redemptions: Redemption[];
  activity: Activity[];
};
export type CampaignDetail = {
  campaign: Campaign;
  status: EffectiveStatus;
  spent: number;
  performance: Performance;
  names: Record<string, string>;
  promotions: {
    id: string;
    name: string;
    view: View;
    status: EffectiveStatus;
    spent: number;
    from: string;
    to: string;
  }[];
  activity: Activity[];
};
export type RedemptionDetail = {
  redemption: Redemption;
  view: View;
  campaign: string;
  orderStatus: string;
  activity: Activity[];
};
export type Simulation = {
  evaluation: Evaluation;
  /** What the carrier charges. Free shipping never changes it. */
  carrier: number;
  valid: boolean;
  reason: string;
};
export type Audience = {
  total: number;
  sample: { id: string; name: string; code: string; groups: string; tier: string }[];
};
