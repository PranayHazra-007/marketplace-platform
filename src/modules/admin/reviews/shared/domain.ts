import { z } from 'zod';

export const root = '/admin/reviews/';

// Statuses. Moderation and visibility are separate on purpose: approval does not publish by itself.
export const moderationStatuses = [
  'Pending Review',
  'Under Review',
  'Approved',
  'Rejected',
  'Escalated',
] as const;
export const visibilityStatuses = [
  'Not Published',
  'Published',
  'Hidden',
  'Withdrawn',
  'Archived',
] as const;
export const reportStatuses = ['Open', 'Under Review', 'Resolved', 'Dismissed'] as const;
export const replyStatuses = [
  'Draft',
  'Pending Moderation',
  'Published',
  'Hidden',
  'Archived',
] as const;
export type Moderation = (typeof moderationStatuses)[number];
export type Visibility = (typeof visibilityStatuses)[number];
export type ReportStatus = (typeof reportStatuses)[number];
export type ReplyStatus = (typeof replyStatuses)[number];

export const moderationReasons = [
  'Spam',
  'Harassment',
  'Offensive Content',
  'Private Personal Information',
  'Unrelated Content',
  'Duplicate Submission',
  'Promotional Spam',
  'Suspected Manipulation',
  'Inappropriate Media',
  'Other Documented Policy Violation',
] as const;
export const reportReasons = [
  'Spam or Advertisement',
  'Fake Review Suspected',
  'Duplicate Review',
  'Offensive Language',
  'Harassment',
  'Personal Information Exposure',
  'Inappropriate Image',
  'Unrelated Review',
  'Conflict of Interest',
  'Other',
] as const;
export const severities = ['Low', 'Medium', 'High', 'Critical'] as const;
export const deliveryTags = [
  'On-time Delivery',
  'Late Delivery',
  'Professional Service',
  'Poor Communication',
  'Package Damaged',
  'Improper Handling',
  'Incorrect Delivery',
  'Satisfactory Experience',
] as const;
/** Tags that count as a complaint in the delivery figures. */
export const complaintTags: readonly string[] = [
  'Late Delivery',
  'Poor Communication',
  'Package Damaged',
  'Improper Handling',
  'Incorrect Delivery',
];
export const mediaTypes = [
  'Review Image',
  'Packaging Image',
  'Product Condition Image',
  'Review Video',
] as const;
export const fits = ['', 'Too small', 'True to size', 'Too large'] as const;
export const replyAuthors = ['Seller', 'Seller Staff', 'Admin', 'Customer Support'] as const;
export const kinds = ['product', 'seller', 'delivery'] as const;
export type Kind = (typeof kinds)[number];
export const prefixes: Record<Kind, string> = { product: 'REV-', seller: 'SRT-', delivery: 'DLF-' };
export const kindOf = (id: string): Kind | undefined =>
  kinds.find((k) => id.startsWith(prefixes[k]));
export const kindLabel: Record<Kind, string> = {
  product: 'Product review',
  seller: 'Seller rating',
  delivery: 'Delivery feedback',
};

/** Central transition table. Hiding and restoring are visibility changes, not moderation changes. */
export const moderationFlow: Record<Moderation, readonly Moderation[]> = {
  'Pending Review': ['Under Review', 'Approved', 'Rejected', 'Escalated'],
  'Under Review': ['Approved', 'Rejected', 'Escalated'],
  Escalated: ['Under Review', 'Approved', 'Rejected'],
  Approved: ['Under Review', 'Rejected'],
  Rejected: ['Under Review'],
};
export const visibilityFlow: Record<Visibility, readonly Visibility[]> = {
  'Not Published': ['Published', 'Withdrawn'],
  Published: ['Hidden', 'Withdrawn', 'Not Published'],
  Hidden: ['Published', 'Archived', 'Not Published', 'Withdrawn'],
  Withdrawn: ['Archived'],
  Archived: [],
};
export const reportFlow: Record<ReportStatus, readonly ReportStatus[]> = {
  Open: ['Under Review', 'Dismissed', 'Resolved'],
  'Under Review': ['Resolved', 'Dismissed'],
  Resolved: ['Under Review'],
  Dismissed: ['Under Review'],
};
export const replyFlow: Record<ReplyStatus, readonly ReplyStatus[]> = {
  Draft: ['Published', 'Pending Moderation', 'Archived'],
  'Pending Moderation': ['Published', 'Hidden', 'Archived'],
  Published: ['Hidden', 'Archived'],
  Hidden: ['Published', 'Archived'],
  Archived: [],
};

// Records

export type Content = {
  title: string;
  text: string;
  rating: number;
  quality: number | null;
  value: number | null;
  accuracy: number | null;
  fit: (typeof fits)[number];
  recommend: boolean | null;
};
export type Revision = Content & {
  n: number;
  at: string;
  by: string;
  status: 'Original' | 'Awaiting moderation' | 'Published' | 'Rejected' | 'Replaced';
};
export type Note = { id: string; content: string; by: string; at: string };
type Base = {
  id: string;
  kind: Kind;
  customerId: string;
  customer: string;
  code: string;
  orderId: string;
  sellerId: string;
  store: string;
  title: string;
  text: string;
  rating: number;
  /** Derived from the order and shipment records. Nobody can set it by hand. */
  verified: boolean;
  deliveredAt: string;
  shipmentId: string;
  moderation: Moderation;
  visibility: Visibility;
  reason: string;
  moderator: string;
  moderatedAt: string;
  submittedAt: string;
  publishedAt: string;
  updatedAt: string;
  origin: 'Demo' | 'Mock submission';
  /** A participation reward was recorded for this review. */
  incentivized: boolean;
  rewardId: string;
  notes: Note[];
};
export type ProductReview = Base &
  Content & {
    kind: 'product';
    productId: string;
    skuId: string;
    sku: string;
    itemId: string;
    productName: string;
    variant: string;
    category: string;
    categoryId: string;
    brand: string;
    image: string;
    index: number;
    returned: boolean;
    revisions: Revision[];
    /** A customer edit that waits for moderation while the earlier version stays public. */
    pending: (Content & { at: string }) | null;
    infoRequested: string;
  };
export type SellerRating = Base & {
  kind: 'seller';
  sellerOrderId: string;
  communication: number | null;
  fulfillment: number | null;
  accuracy: number | null;
  service: number | null;
};
export type DeliveryFeedback = Base & {
  kind: 'delivery';
  partnerId: string;
  partner: string;
  agentId: string;
  agent: string;
  assignmentId: string;
  timeliness: number | null;
  handling: number | null;
  experience: number | null;
  tags: string[];
};
export type AnyReview = ProductReview | SellerRating | DeliveryFeedback;
export type ReviewMedia = {
  id: string;
  reviewId: string;
  customerId: string;
  productId: string;
  type: (typeof mediaTypes)[number];
  ref: string;
  name: string;
  size: number;
  mime: string;
  seconds: number | null;
  description: string;
  moderation: 'Pending Review' | 'Approved' | 'Rejected';
  visibility: 'Not Published' | 'Published' | 'Hidden';
  reason: string;
  uploadedAt: string;
  updatedAt: string;
  synthetic: boolean;
};
export type Reply = {
  id: string;
  reviewId: string;
  kind: Kind;
  author: (typeof replyAuthors)[number];
  authorRef: string;
  authorName: string;
  message: string;
  status: ReplyStatus;
  moderation: 'Not Required' | 'Pending Review' | 'Approved' | 'Rejected';
  reason: string;
  revisions: { message: string; at: string; by: string }[];
  createdAt: string;
  updatedAt: string;
  publishedAt: string;
};
export type Report = {
  id: string;
  reviewId: string;
  kind: Kind;
  reporterType: 'Customer' | 'Seller' | 'Admin' | 'System';
  reporterRef: string;
  reason: (typeof reportReasons)[number];
  description: string;
  evidence: string[];
  severity: (typeof severities)[number];
  moderator: string;
  status: ReportStatus;
  resolution: string;
  outcome: '' | 'No action' | 'Hidden' | 'Rejected';
  /** Reserved for the Customer Support module. */
  supportCase: string;
  history: { status: ReportStatus; at: string; by: string; note: string }[];
  createdAt: string;
  updatedAt: string;
  resolvedAt: string;
};
export type Decision = {
  id: string;
  reviewId: string;
  kind: Kind;
  action: string;
  from: string;
  to: string;
  reason: string;
  note: string;
  by: string;
  at: string;
  reportId: string;
};
export type Vote = {
  id: string;
  reviewId: string;
  customerId: string;
  type: 'Helpful' | 'Not helpful';
  createdAt: string;
  updatedAt: string;
};
export type Activity = {
  id: string;
  reviewId: string;
  reference: string;
  type: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  date: string;
};
export type Settings = {
  latency: number;
  productReviews: boolean;
  sellerRatings: boolean;
  deliveryFeedback: boolean;
  scale: 5;
  detailedRatings: boolean;
  recommendations: boolean;
  requireVerified: boolean;
  requireDelivered: boolean;
  windowDays: number;
  maxPerItem: number;
  allowEditing: boolean;
  manualModeration: boolean;
  moderateUpdates: boolean;
  requireReasons: boolean;
  moderateMedia: boolean;
  escalationDays: number;
  policy: string;
  images: boolean;
  videos: boolean;
  fileTypes: string;
  maxImages: number;
  maxFileMb: number;
  maxVideoSeconds: number;
  sellerReplies: boolean;
  adminReplies: boolean;
  moderateSellerReplies: boolean;
  allowReplyEditing: boolean;
  precision: 0 | 1 | 2;
  showVerified: boolean;
  showDistribution: boolean;
  showHelpful: boolean;
  showVariant: boolean;
  defaultSort: (typeof publicSorts)[number];
  rewards: boolean;
  rewardPoints: number;
  blockOwnVotes: boolean;
};
export type Store = {
  version: 1;
  seeded: boolean;
  sequence: number;
  revision: number;
  products: ProductReview[];
  sellers: SellerRating[];
  deliveries: DeliveryFeedback[];
  media: ReviewMedia[];
  replies: Reply[];
  reports: Report[];
  decisions: Decision[];
  votes: Vote[];
  activity: Activity[];
  settings: Settings;
};
export const publicSorts = [
  'Most Recent',
  'Oldest',
  'Highest Rating',
  'Lowest Rating',
  'Most Helpful',
  'Verified Purchase',
  'With Images',
  'With Videos',
] as const;

// Rules shared by the screens and the mock API

/** Only an approved and published record counts anywhere in public figures. */
export const isPublic = (r: { moderation: string; visibility: string }) =>
  r.moderation === 'Approved' && r.visibility === 'Published';
export const canMove = <S extends string>(flow: Record<S, readonly S[]>, from: S, to: S) =>
  flow[from]?.includes(to) ?? false;
export const mediaFiles = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/webm'],
};

export type Summary = {
  count: number;
  total: number;
  /** Raw average, kept for further maths. */
  average: number | null;
  /** The average rounded for display. */
  rounded: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  percent: Record<1 | 2 | 3 | 4 | 5, number>;
};
/**
 * The only rating calculation. Average is the sum of the stars over the number of ratings. No
 * review is weighted, and no ratings means no average.
 */
export function summarize(values: number[], precision = 1): Summary {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  for (const v of values) {
    distribution[v as 1] += 1;
    total += v;
  }
  const count = values.length;
  const factor = 10 ** precision;
  const percent = Object.fromEntries(
    ([1, 2, 3, 4, 5] as const).map((s) => [
      s,
      count ? Math.round((1000 * distribution[s]) / count) / 10 : 0,
    ]),
  ) as Summary['percent'];
  return {
    count,
    total,
    average: count ? total / count : null,
    rounded: count ? Math.round((total / count) * factor) / factor : null,
    distribution,
    percent,
  };
}
export const stars = (value: number | null, precision = 1) =>
  value === null ? 'No ratings yet' : value.toFixed(precision) + ' / 5';

export type Eligibility = {
  eligible: boolean;
  verified: boolean;
  reasons: string[];
  checks: { name: string; passed: boolean; detail: string }[];
  deliveredAt: string;
  windowEnds: string;
  existing: string;
  returned: boolean;
  product?: { name: string; sku: string; variant: string; image: string; index: number };
};
export type EligibilityInput = {
  kind?: Kind;
  customerId: string;
  orderId: string;
  /** Order item for a product review, seller order for a seller rating, shipment for delivery. */
  itemId: string;
};
export type Choice = {
  orderId: string;
  customerId: string;
  customer: string;
  date: string;
  lines: {
    itemId: string;
    name: string;
    sku: string;
    variant: string;
    image: string;
    index: number;
    productId: string;
    sellerOrderId: string;
    store: string;
    shipmentId: string;
    partner: string;
    reviewed: string;
  }[];
};

// Commands

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, 'Enter ' + what + ' of at least ' + min + ' characters.')
    .max(max, what[0].toUpperCase() + what.slice(1) + ' can have up to ' + max + ' characters.');
const star = z
  .number({ message: 'Choose a rating from 1 to 5.' })
  .int('Ratings are whole stars.')
  .min(1, 'Choose a rating from 1 to 5.')
  .max(5, 'Choose a rating from 1 to 5.');
const optional = star.nullable();
const mediaInput = z.object({
  type: z.enum(mediaTypes),
  ref: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  size: z.number().int().nonnegative(),
  mime: z.string().min(1),
  seconds: z.number().nonnegative().nullable(),
  description: z.string().trim().max(200),
});
export const contentSchema = z.object({
  title: text(3, 100, 'a title'),
  text: text(10, 2000, 'a review'),
  rating: star,
  quality: optional,
  value: optional,
  accuracy: optional,
  fit: z.enum(fits),
  recommend: z.boolean().nullable(),
});
const id = z.string().min(1);
const reasoned = z.object({ id, reason: z.string().trim().max(500).default('') });
const withId = <A extends string>(action: A) =>
  z.object({
    action: z.literal(action),
    id,
    reason: z.string().trim().max(500).default(''),
    note: z.string().trim().max(1000).default(''),
  });

export const commandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('submit'),
    token: id,
    customerId: id,
    orderId: id,
    itemId: id,
    content: contentSchema,
    media: z.array(mediaInput).max(20).default([]),
  }),
  z.object({
    action: z.literal('submitSeller'),
    token: id,
    customerId: id,
    orderId: id,
    sellerOrderId: id,
    rating: star,
    communication: optional,
    fulfillment: optional,
    accuracy: optional,
    service: optional,
    text: text(10, 2000, 'feedback'),
  }),
  z.object({
    action: z.literal('submitDelivery'),
    token: id,
    customerId: id,
    orderId: id,
    shipmentId: id,
    rating: star,
    timeliness: optional,
    handling: optional,
    experience: optional,
    tags: z.array(z.enum(deliveryTags)).max(8),
    text: text(10, 2000, 'feedback'),
  }),
  z.object({ action: z.literal('revise'), id, content: contentSchema }),
  z.object({ action: z.literal('withdraw'), id, reason: z.string().trim().max(500).default('') }),
  withId('review'),
  withId('approve'),
  withId('reject'),
  withId('hide'),
  withId('restore'),
  withId('escalate'),
  withId('requestInfo'),
  withId('note'),
  withId('archive'),
  z.object({
    action: z.literal('bulk'),
    op: z.enum(['review', 'approve', 'reject', 'hide']),
    ids: z.array(id).min(1, 'Select at least one record.').max(100),
    reason: z.string().trim().max(500).default(''),
  }),
  z.object({
    action: z.literal('report'),
    reviewId: id,
    reporterType: z.enum(['Customer', 'Seller', 'Admin', 'System']),
    reporterRef: z.string().trim().min(1, 'Enter who reported the review.').max(80),
    reason: z.enum(reportReasons),
    description: text(10, 1000, 'a description'),
    severity: z.enum(severities),
    evidence: z.array(z.string().trim().min(1).max(200)).max(5).default([]),
  }),
  z.object({
    action: z.literal('reportStep'),
    id,
    op: z.enum(['assign', 'investigate', 'resolve', 'dismiss', 'reopen']),
    moderator: z.string().trim().max(80).default(''),
    notes: z.string().trim().max(1000).default(''),
    outcome: z.enum(['No action', 'Hidden', 'Rejected']).default('No action'),
    reason: z.string().trim().max(500).default(''),
    supportCase: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('media'),
    id,
    op: z.enum(['approve', 'hide', 'restore']),
    reason: z.string().trim().max(500).default(''),
  }),
  z.object({
    action: z.literal('reply'),
    reviewId: id,
    author: z.enum(replyAuthors),
    authorRef: z.string().trim().max(80).default(''),
    message: text(5, 1000, 'a reply'),
    publish: z.boolean(),
  }),
  z.object({
    action: z.literal('replyUpdate'),
    id,
    op: z.enum(['edit', 'publish', 'approve', 'reject', 'hide', 'restore', 'archive']),
    message: z.string().trim().max(1000).default(''),
    reason: z.string().trim().max(500).default(''),
  }),
  z.object({
    action: z.literal('vote'),
    reviewId: id,
    customerId: id,
    type: z.enum(['Helpful', 'Not helpful', 'Remove']),
  }),
  z.object({ action: z.literal('settings'), data: z.record(z.string(), z.unknown()) }),
]);
export type Command = z.input<typeof commandSchema>;
export type Action = Command['action'];
void reasoned;

/** One table for the client and the mock API, so the paths cannot differ. */
const step = (action: string): [string, string] => ['POST', 'reviews/:id/' + action];
export const endpoints: Record<Action, [string, string]> = {
  submit: ['POST', 'reviews/mock-submit'],
  submitSeller: ['POST', 'seller-ratings/mock-submit'],
  submitDelivery: ['POST', 'delivery-feedback/mock-submit'],
  revise: step('revise'),
  withdraw: step('withdraw'),
  review: step('review'),
  approve: step('approve'),
  reject: step('reject'),
  hide: step('hide'),
  restore: step('restore'),
  escalate: step('escalate'),
  requestInfo: step('request-info'),
  note: step('notes'),
  archive: step('archive'),
  bulk: ['POST', 'review-moderation/bulk-actions'],
  report: ['POST', 'review-reports'],
  reportStep: ['POST', 'review-reports/:id/step'],
  media: ['PATCH', 'review-media/:id/moderation'],
  reply: ['POST', 'reviews/:reviewId/replies'],
  replyUpdate: ['PATCH', 'review-replies/:id'],
  vote: ['POST', 'reviews/:reviewId/votes'],
  settings: ['PATCH', 'review-settings'],
};
export const sections = [
  'overview',
  'products',
  'sellers',
  'delivery',
  'moderation',
  'reported',
  'media',
  'replies',
  'reports',
] as const;
export type Section = (typeof sections)[number];
export const lists: Record<Section, string> = {
  overview: 'reviews/summary',
  products: 'product-reviews',
  sellers: 'seller-ratings',
  delivery: 'delivery-feedback',
  moderation: 'review-moderation',
  reported: 'review-reports',
  media: 'review-media',
  replies: 'review-replies',
  reports: 'reviews/reports',
};
export const reportNames = [
  'Product Review Report',
  'Product Rating Distribution Report',
  'Verified Purchase Review Report',
  'Category-wise Rating Report',
  'Brand-wise Rating Report',
  'Seller Rating Report',
  'Delivery Feedback Report',
  'Shipping Partner Rating Report',
  'Moderation Performance Report',
  'Reported Reviews Report',
  'Review Media Report',
  'Review Reply Report',
  'Customer Satisfaction Report',
  'Low-rated Products Report',
  'Review Incentive Report',
] as const;

// Detail contracts

export type Abilities = Record<
  | 'review'
  | 'approve'
  | 'reject'
  | 'hide'
  | 'restore'
  | 'escalate'
  | 'requestInfo'
  | 'archive'
  | 'reply'
  | 'withdraw'
  | 'revise',
  boolean
>;
export type ReviewDetail = {
  review: AnyReview;
  can: Abilities;
  decisions: Decision[];
  media: ReviewMedia[];
  replies: Reply[];
  reports: Report[];
  votes: { helpful: number; notHelpful: number; rows: Vote[] };
  activity: Activity[];
  customerHistory: { total: number; published: number; reported: number };
  order: {
    id: string;
    itemRef: string;
    deliveredAt: string;
    verified: boolean;
    result: string;
    returned: boolean;
    seller: string;
  };
  summary: Summary | null;
  settings: Settings;
  focus?: { type: 'report' | 'media' | 'reply'; id: string };
};
export type ProductReviewSummary = {
  productId: string;
  summary: Summary;
  verified: number;
  withMedia: number;
  pending: number;
  recent: { id: string; title: string; rating: number; customer: string; date: string }[];
  variants: { skuId: string; sku: string; variant: string; summary: Summary }[];
};
export type SellerRatingSummary = {
  sellerId: string;
  summary: Summary;
  communication: number | null;
  fulfillment: number | null;
  accuracy: number | null;
  service: number | null;
  productReviews: Summary;
  replyRate: number | null;
  unanswered: number;
};
