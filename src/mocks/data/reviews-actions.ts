import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  check,
  progress,
  type Item,
  type Order,
  type Store as OrderStore,
} from '@/modules/admin/orders/shared/domain';
import {
  canMove,
  commandSchema,
  kindOf,
  mediaFiles,
  moderationFlow,
  replyFlow,
  reportFlow,
  visibilityFlow,
  type Abilities,
  type Activity,
  type AnyReview,
  type Choice,
  type Command,
  type Content,
  type DeliveryFeedback,
  type Eligibility,
  type EligibilityInput,
  type Kind,
  type Moderation,
  type ProductReview,
  type Reply,
  type Report,
  type SellerRating,
  type Settings,
  type Store,
  type Visibility,
} from '@/modules/admin/reviews/shared/domain';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import type { Shipment, Store as ShippingStore } from '@/modules/admin/shipping/shared/domain';
import { now } from './clock';
import { commit } from './customer-actions';
import { customerData } from './customers';
import { transaction } from './order-actions';
import { readOrders } from './order-store';
import { readReviews, saveReviews } from './reviews-store';
import { readShipping } from './shipping-store';

const actor = 'Super Admin';
const MB = 1024 * 1024;
export type Context = { s: Store; orders: OrderStore; ship: ShippingStore };
type Input<A extends Command['action']> = Extract<z_Command, { action: A }>;
type z_Command = ReturnType<typeof commandSchema.parse>;

const ref = (s: Store, prefix: string) => prefix + ++s.sequence;
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
const days = (from: string, to: string) =>
  Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
const dayText = (iso: string) => iso.slice(0, 10);

export function note(
  s: Store,
  reviewId: string,
  type: string,
  description = '',
  previous = '',
  next = '',
  reference = reviewId,
) {
  const row: Activity = {
    id: uid('ACT'),
    reviewId,
    reference,
    type,
    description,
    previous,
    next,
    by: actor,
    date: now(),
  };
  s.activity.push(row);
}
export const allReviews = (s: Store): AnyReview[] => [...s.products, ...s.sellers, ...s.deliveries];
export function reviewOf(s: Store, id: string): AnyReview {
  const kind = kindOf(id);
  const list: AnyReview[] | undefined =
    kind === 'product'
      ? s.products
      : kind === 'seller'
        ? s.sellers
        : kind === 'delivery'
          ? s.deliveries
          : undefined;
  const r = list?.find((x) => x.id === id);
  check(r, 'Review not found.');
  return r;
}
function person(customerId: string) {
  const p = customerData().people.get(customerId);
  check(p, 'Customer not found.');
  return { name: p.name, code: p.code };
}
const orderOf = (x: Pick<Context, 'orders'>, id: string, customerId: string): Order => {
  const o = x.orders.orders.find((r) => r.id === id);
  check(o, 'Order not found, or it is an imported read-only order.');
  check(o.customerId === customerId, 'This order does not belong to the selected customer.');
  return o;
};

// Purchase eligibility

/** Delivery facts of one order item, taken from the shipment and order records. */
export function deliveryOf(x: Pick<Context, 'orders' | 'ship'>, o: Order, i: Item) {
  const units = progress(o, i).delivered;
  const t = x.ship.shipments.find(
    (p) =>
      p.orderId === o.id && p.status === 'Delivered' && p.items.some((it) => it.itemId === i.id),
  );
  return { units, at: units ? t?.deliveredAt || o.updated : '', shipmentId: t?.id ?? '' };
}
const activeFor = (
  rows: { id: string; customerId: string; visibility: string; moderation: string }[],
  customerId: string,
  match: (r: never) => boolean,
) =>
  rows.filter(
    (r) =>
      r.customerId === customerId &&
      match(r as never) &&
      !['Withdrawn', 'Archived'].includes(r.visibility) &&
      r.moderation !== 'Rejected',
  );

/**
 * One check for every review type. Verified purchase comes from the order, item and delivery
 * records only. A later return never removes it.
 */
export function eligibility(x: Context, input: EligibilityInput): Eligibility {
  const { s } = x;
  const cfg = s.settings;
  const kind = input.kind ?? 'product';
  const checks: Eligibility['checks'] = [];
  const add = (name: string, passed: boolean, detail: string) =>
    checks.push({ name, passed, detail });
  const out: Eligibility = {
    eligible: false,
    verified: false,
    reasons: [],
    checks,
    deliveredAt: '',
    windowEnds: '',
    existing: '',
    returned: false,
  };
  const enabled = {
    product: cfg.productReviews,
    seller: cfg.sellerRatings,
    delivery: cfg.deliveryFeedback,
  }[kind];
  add(
    'Feature enabled',
    enabled,
    enabled
      ? kindLabelText(kind) + ' are enabled.'
      : kindLabelText(kind) + ' are turned off in the settings.',
  );
  const o = x.orders.orders.find((r) => r.id === input.orderId);
  add('Order exists', !!o, o ? 'Order ' + o.id : 'No editable order with this number.');
  const owns = !!o && o.customerId === input.customerId;
  add(
    'Order belongs to the customer',
    owns,
    owns ? 'Same customer.' : 'The order belongs to another customer.',
  );
  let delivered = false;
  if (o && owns) {
    if (kind === 'product') {
      const i = o.items.find((r) => r.id === input.itemId);
      add(
        'Item belongs to the order',
        !!i,
        i ? i.name + ' · ' + i.sku : 'The order has no such item.',
      );
      if (i) {
        const d = deliveryOf(x, o, i);
        delivered = d.units > 0;
        out.deliveredAt = d.at;
        out.returned = i.returned > 0;
        out.product = {
          name: i.name,
          sku: i.sku,
          variant: i.variant,
          image: i.image,
          index: i.index,
        };
        add(
          'Delivered',
          delivered,
          delivered ? 'Delivered on ' + dayText(d.at) + '.' : 'No unit of this item was delivered.',
        );
        const rows = activeFor(
          s.products,
          input.customerId,
          (r: ProductReview) => r.itemId === i.id,
        );
        out.existing = rows[0]?.id ?? '';
        add(
          'No duplicate review',
          rows.length < cfg.maxPerItem,
          rows.length < cfg.maxPerItem
            ? 'No earlier active review.'
            : 'Review ' + rows[0].id + ' already covers this item.',
        );
      }
    } else if (kind === 'seller') {
      const items = o.items.filter((i) => i.groupId === input.itemId);
      add(
        'Seller order exists',
        !!items.length,
        items.length
          ? items[0].store + ' · ' + input.itemId
          : 'The order has no such seller order.',
      );
      const days_ = items.map((i) => deliveryOf(x, o, i)).filter((d) => d.units);
      delivered = days_.length > 0;
      out.deliveredAt = days_.map((d) => d.at).sort()[0] ?? '';
      add(
        'Delivered',
        delivered,
        delivered
          ? 'Delivered on ' + dayText(out.deliveredAt) + '.'
          : 'Nothing was delivered from this seller order.',
      );
      const rows = activeFor(
        s.sellers,
        input.customerId,
        (r: SellerRating) => r.sellerOrderId === input.itemId,
      );
      out.existing = rows[0]?.id ?? '';
      add(
        'No duplicate rating',
        !rows.length,
        rows.length
          ? rows[0].id + ' already rates this seller order.'
          : 'No earlier active rating.',
      );
    } else {
      const t = x.ship.shipments.find((r) => r.id === input.itemId && r.orderId === o.id);
      add('Shipment exists', !!t, t ? t.id + ' · ' + t.partner : 'The order has no such shipment.');
      delivered = t?.status === 'Delivered';
      out.deliveredAt = t?.deliveredAt ?? '';
      add(
        'Delivered',
        delivered,
        delivered
          ? 'Delivered on ' + dayText(out.deliveredAt) + '.'
          : 'Only a delivered shipment can be rated.',
      );
      const rows = activeFor(
        s.deliveries,
        input.customerId,
        (r: DeliveryFeedback) => r.shipmentId === input.itemId,
      );
      out.existing = rows[0]?.id ?? '';
      add(
        'No duplicate feedback',
        !rows.length,
        rows.length ? rows[0].id + ' already rates this shipment.' : 'No earlier active feedback.',
      );
    }
  }
  out.verified = owns && delivered;
  add(
    'Delivered order required',
    delivered || !cfg.requireDelivered,
    cfg.requireDelivered
      ? 'Settings require a delivered order.'
      : 'Settings do not require delivery.',
  );
  if (out.deliveredAt) {
    const left = cfg.windowDays - days(out.deliveredAt, now());
    out.windowEnds = shiftDay(dayText(out.deliveredAt), cfg.windowDays);
    add(
      'Inside the review window',
      left >= 0,
      left >= 0
        ? left + ' days left in the ' + cfg.windowDays + '-day window.'
        : 'The ' + cfg.windowDays + '-day window ended on ' + out.windowEnds + '.',
    );
  }
  add(
    'Verified purchase',
    out.verified || !cfg.requireVerified,
    out.verified
      ? 'Verified from the order and delivery records.'
      : cfg.requireVerified
        ? 'Settings only accept verified purchases.'
        : 'Not verified. The settings still accept it.',
  );
  out.reasons = checks
    .filter((c) =>
      !c.passed && c.name !== 'Verified purchase' ? true : !c.passed && cfg.requireVerified,
    )
    .map((c) => c.detail);
  out.eligible = checks.every(
    (c) =>
      c.passed ||
      (c.name === 'Delivered' && !cfg.requireDelivered) ||
      (c.name === 'Verified purchase' && !cfg.requireVerified),
  );
  return out;
}
const kindLabelText = (k: Kind) =>
  ({ product: 'Product reviews', seller: 'Seller ratings', delivery: 'Delivery feedback' })[k];

/** Delivered purchases that a customer could still review. The mock form and the checks use it. */
export function choices(x: Context, search: string, customerId = ''): Choice[] {
  const term = search.trim().toLowerCase();
  const people = customerData().people;
  const rows: Choice[] = [];
  for (const o of x.orders.orders.slice().reverse()) {
    if (o.source === 'Dashboard' || (customerId && o.customerId !== customerId)) continue;
    const p = people.get(o.customerId);
    if (
      term &&
      ![o.id, o.customer, p?.code ?? '', o.email].some((v) => v.toLowerCase().includes(term))
    )
      continue;
    const lines = o.items
      .filter((i) => progress(o, i).delivered > 0)
      .map((i) => {
        const d = deliveryOf(x, o, i);
        const mine = x.s.products.find(
          (r) =>
            r.itemId === i.id &&
            !['Withdrawn', 'Archived'].includes(r.visibility) &&
            r.moderation !== 'Rejected',
        );
        return {
          itemId: i.id,
          name: i.name,
          sku: i.sku,
          variant: i.variant,
          image: i.image,
          index: i.index,
          productId: i.productId,
          sellerOrderId: i.groupId,
          store: i.store,
          shipmentId: d.shipmentId,
          partner: x.ship.shipments.find((t) => t.id === d.shipmentId)?.partner ?? '',
          reviewed: mine?.id ?? '',
        };
      });
    if (lines.length)
      rows.push({
        orderId: o.id,
        customerId: o.customerId,
        customer: o.customer,
        date: o.created,
        lines,
      });
    if (rows.length >= 30) break;
  }
  return rows;
}

// Moderation

export function abilities(s: Store, r: AnyReview): Abilities {
  const pending = r.kind === 'product' && !!r.pending;
  const approvedHere = r.moderation === 'Approved';
  const cfg = s.settings;
  return {
    review:
      !pending &&
      canMove(moderationFlow, r.moderation, 'Under Review') &&
      r.moderation !== 'Approved',
    approve:
      pending ||
      (canMove(moderationFlow, r.moderation, 'Approved') &&
        !['Withdrawn', 'Archived'].includes(r.visibility)),
    reject: pending || canMove(moderationFlow, r.moderation, 'Rejected'),
    hide: r.visibility === 'Published',
    restore: r.visibility === 'Hidden' && approvedHere,
    escalate: !pending && canMove(moderationFlow, r.moderation, 'Escalated'),
    requestInfo:
      r.kind === 'product' &&
      ['Pending Review', 'Under Review', 'Escalated'].includes(r.moderation),
    archive: ['Hidden', 'Withdrawn'].includes(r.visibility),
    reply:
      r.kind !== 'delivery' &&
      approvedHere &&
      ['Published', 'Hidden'].includes(r.visibility) &&
      (cfg.adminReplies || cfg.sellerReplies),
    withdraw: ['Not Published', 'Published', 'Hidden'].includes(r.visibility),
    revise:
      r.kind === 'product' &&
      cfg.allowEditing &&
      !['Withdrawn', 'Archived'].includes(r.visibility) &&
      r.moderation !== 'Rejected',
  };
}
function decide(
  x: Context,
  r: AnyReview,
  action: string,
  from: string,
  to: string,
  reason: string,
  noteText = '',
  reportId = '',
) {
  x.s.decisions.push({
    id: uid('DEC'),
    reviewId: r.id,
    kind: r.kind,
    action,
    from,
    to,
    reason,
    note: noteText,
    by: actor,
    at: now(),
    reportId,
  });
}
function moveModeration(
  x: Context,
  r: AnyReview,
  to: Moderation,
  action: string,
  reason: string,
  noteText = '',
  reportId = '',
) {
  check(
    canMove(moderationFlow, r.moderation, to),
    'A review that is ' + r.moderation.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
  );
  const from = r.moderation;
  decide(x, r, action, from, to, reason, noteText, reportId);
  r.moderation = to;
  r.reason = reason;
  r.moderator = actor;
  r.moderatedAt = now();
  r.updatedAt = r.moderatedAt;
  note(x.s, r.id, 'Review ' + to, reason || noteText, from, to);
}
function moveVisibility(x: Context, r: AnyReview, to: Visibility, type: string, reason = '') {
  check(
    canMove(visibilityFlow, r.visibility, to),
    'A review that is ' + r.visibility.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
  );
  const from = r.visibility;
  r.visibility = to;
  r.updatedAt = now();
  if (to === 'Published' && !r.publishedAt) r.publishedAt = r.updatedAt;
  note(x.s, r.id, type, reason, from, to);
}
function reasonFor(x: Context, reason: string, what: string) {
  const text = reason.trim();
  check(text || !x.s.settings.requireReasons, 'Enter the reason for ' + what + '.');
  return text;
}
/** A participation reward never depends on the rating or on the moderation outcome beyond publication. */
function reward(x: Context, r: AnyReview) {
  const cfg = x.s.settings;
  if (!cfg.rewards || r.rewardId || r.kind !== 'product') return;
  const id = commit({
    action: 'adjust',
    id: r.customerId,
    data: {
      ledger: 'Rewards',
      type: 'Review participation reward',
      amount: cfg.rewardPoints,
      reference: r.id,
      reason: 'Incentivized review. The reward does not depend on the rating.',
      notes: '',
      expires: '',
    },
  }) as unknown as { id?: string } | string;
  r.rewardId = typeof id === 'string' ? id : (id?.id ?? 'recorded');
  r.incentivized = true;
  note(x.s, r.id, 'Eligible Review Reward Recorded', cfg.rewardPoints + ' points', '', '');
}
function approveMedia(x: Context, r: AnyReview) {
  if (x.s.settings.moderateMedia) return;
  for (const m of x.s.media.filter(
    (m) => m.reviewId === r.id && m.moderation === 'Pending Review',
  )) {
    m.moderation = 'Approved';
    m.visibility = 'Published';
    m.updatedAt = now();
    note(x.s, r.id, 'Media Approved', m.name, 'Pending Review', 'Approved', m.id);
  }
}
const content = (r: ProductReview | (Content & { at: string })): Content => ({
  title: r.title,
  text: r.text,
  rating: r.rating,
  quality: r.quality,
  value: r.value,
  accuracy: r.accuracy,
  fit: r.fit,
  recommend: r.recommend,
});

function moderate(
  x: Context,
  c: Input<
    | 'review'
    | 'approve'
    | 'reject'
    | 'hide'
    | 'restore'
    | 'escalate'
    | 'requestInfo'
    | 'note'
    | 'archive'
  >,
) {
  const r = reviewOf(x.s, c.id);
  const can = abilities(x.s, r);
  const pending = r.kind === 'product' ? r.pending : null;
  switch (c.action) {
    case 'note': {
      check(c.note, 'Enter the note.');
      r.notes.unshift({ id: uid('NOTE'), content: c.note, by: actor, at: now() });
      note(x.s, r.id, 'Internal note added', c.note);
      return;
    }
    case 'review':
      check(can.review, 'This review cannot be reviewed now.');
      moveModeration(x, r, 'Under Review', 'Start review', '', c.note);
      return;
    case 'escalate':
      check(can.escalate, 'This review cannot be escalated now.');
      moveModeration(x, r, 'Escalated', 'Escalate', c.reason, c.note);
      return;
    case 'requestInfo': {
      check(
        can.requestInfo && r.kind === 'product',
        'Information can only be requested for a review that waits for a decision.',
      );
      check(c.note, 'Write what the customer should add.');
      (r as ProductReview).infoRequested = c.note;
      if (r.moderation === 'Pending Review')
        moveModeration(x, r, 'Under Review', 'Request information', '', c.note);
      else decide(x, r, 'Request information', r.moderation, r.moderation, '', c.note);
      note(x.s, r.id, 'Additional information requested', c.note);
      return;
    }
    case 'approve': {
      check(can.approve, 'This review cannot be approved now.');
      if (pending && r.kind === 'product') {
        const rev = r.revisions.find((v) => v.status === 'Awaiting moderation');
        for (const v of r.revisions) if (v.status === 'Published') v.status = 'Replaced';
        if (rev) rev.status = 'Published';
        Object.assign(r, content(pending));
        r.pending = null;
        decide(x, r, 'Approve revision', 'Approved', 'Approved', '', c.note);
        note(
          x.s,
          r.id,
          'Review Updated',
          'The edited version was approved and is now public.',
          'Awaiting moderation',
          'Published',
        );
        r.updatedAt = now();
        return;
      }
      const wasWaiting = r.moderation;
      moveModeration(x, r, 'Approved', 'Approve', '', c.note);
      if (r.kind === 'product') {
        r.infoRequested = '';
        for (const v of r.revisions) if (v.status === 'Original') v.status = 'Published';
      }
      if (r.visibility === 'Not Published') moveVisibility(x, r, 'Published', 'Review Published');
      approveMedia(x, r);
      if (wasWaiting !== 'Approved' && r.visibility === 'Published') reward(x, r);
      return;
    }
    case 'reject': {
      check(can.reject, 'This review cannot be rejected now.');
      const reason = reasonFor(x, c.reason, 'rejecting a review');
      if (pending && r.kind === 'product') {
        const rev = r.revisions.find((v) => v.status === 'Awaiting moderation');
        if (rev) rev.status = 'Rejected';
        r.pending = null;
        decide(x, r, 'Reject revision', 'Approved', 'Approved', reason, c.note);
        note(
          x.s,
          r.id,
          'Review Updated',
          'The edited version was rejected. The approved version stays public. ' + reason,
        );
        r.updatedAt = now();
        return;
      }
      moveModeration(x, r, 'Rejected', 'Reject', reason, c.note);
      if (r.visibility === 'Published')
        moveVisibility(x, r, 'Not Published', 'Review Unpublished', reason);
      return;
    }
    case 'hide': {
      check(can.hide, 'Only a published review can be hidden.');
      const reason = reasonFor(x, c.reason, 'hiding a review');
      decide(x, r, 'Hide', 'Published', 'Hidden', reason, c.note);
      moveVisibility(x, r, 'Hidden', 'Review Hidden', reason);
      r.reason = reason;
      return;
    }
    case 'restore': {
      check(can.restore, 'Only a hidden review that is still approved can be restored.');
      decide(x, r, 'Restore', 'Hidden', 'Published', '', c.note);
      moveVisibility(x, r, 'Published', 'Review Restored', c.note);
      return;
    }
    case 'archive': {
      check(can.archive, 'Only a hidden or withdrawn review can be archived.');
      decide(x, r, 'Archive', r.visibility, 'Archived', c.reason, c.note);
      moveVisibility(x, r, 'Archived', 'Review Archived', c.reason);
    }
  }
}

// Submission

function checkMedia(cfg: Settings, media: Input<'submit'>['media']) {
  const files = media.filter((m) => m.type !== 'Review Video');
  const videos = media.filter((m) => m.type === 'Review Video');
  check(!files.length || cfg.images, 'Review images are turned off.');
  check(!videos.length || cfg.videos, 'Review videos are turned off.');
  check(files.length <= cfg.maxImages, 'Attach at most ' + cfg.maxImages + ' images.');
  check(videos.length <= 1, 'Attach at most one video.');
  const allowed = cfg.fileTypes.split(',').map((v) => v.trim());
  for (const m of media) {
    const isVideo = m.type === 'Review Video';
    check(
      (isVideo ? mediaFiles.video : mediaFiles.image).includes(m.mime) && allowed.includes(m.mime),
      m.name + ' is not a supported ' + (isVideo ? 'video' : 'image') + ' format.',
    );
    check(m.size <= cfg.maxFileMb * MB, m.name + ' is larger than ' + cfg.maxFileMb + ' MB.');
    check(
      !isVideo || m.seconds === null || m.seconds <= cfg.maxVideoSeconds,
      m.name + ' is longer than ' + cfg.maxVideoSeconds + ' seconds.',
    );
  }
}
function attach(
  x: Context,
  r: AnyReview,
  productId: string,
  media: Input<'submit'>['media'],
  synthetic = false,
) {
  for (const m of media) {
    x.s.media.push({
      id: uid('MED'),
      reviewId: r.id,
      customerId: r.customerId,
      productId,
      type: m.type,
      ref: m.ref,
      name: m.name,
      size: m.size,
      mime: m.mime,
      seconds: m.seconds,
      description: m.description,
      moderation: 'Pending Review',
      visibility: 'Not Published',
      reason: '',
      uploadedAt: now(),
      updatedAt: now(),
      synthetic,
    });
  }
}
function start(x: Context, r: AnyReview, e: Eligibility, label: string) {
  note(x.s, r.id, 'Mock Review Submitted', label);
  note(
    x.s,
    r.id,
    'Purchase Eligibility Verified',
    e.verified ? 'Verified from the order and delivery records.' : 'Not a verified purchase.',
  );
  if (x.s.settings.manualModeration) {
    note(
      x.s,
      r.id,
      'Review Submitted for Moderation',
      'Waiting for a moderator.',
      '',
      'Pending Review',
    );
    return;
  }
  // The settings turn manual moderation off. The star rating plays no part in the decision.
  moveModeration(
    x,
    r,
    'Approved',
    'Automatic approval',
    '',
    'Manual moderation is off in the settings.',
  );
  moveVisibility(x, r, 'Published', 'Review Published');
  approveMedia(x, r);
  reward(x, r);
}
function base(kind: Kind, id: string, customerId: string, e: Eligibility) {
  const who = person(customerId);
  return {
    id,
    kind,
    customerId,
    customer: who.name,
    code: who.code,
    verified: e.verified,
    deliveredAt: e.deliveredAt,
    moderation: 'Pending Review' as Moderation,
    visibility: 'Not Published' as Visibility,
    reason: '',
    moderator: '',
    moderatedAt: '',
    submittedAt: now(),
    publishedAt: '',
    updatedAt: now(),
    origin: 'Mock submission' as const,
    incentivized: false,
    rewardId: '',
    notes: [],
  };
}
function submitProduct(x: Context, c: Input<'submit'>) {
  const e = eligibility(x, { customerId: c.customerId, orderId: c.orderId, itemId: c.itemId });
  check(e.eligible, e.reasons[0] ?? 'This purchase cannot be reviewed.');
  const o = orderOf(x, c.orderId, c.customerId);
  const i = o.items.find((r) => r.id === c.itemId)!;
  const cfg = x.s.settings;
  checkMedia(cfg, c.media);
  const k = c.content;
  const r: ProductReview = {
    ...base('product', ref(x.s, 'REV-'), c.customerId, e),
    kind: 'product',
    orderId: o.id,
    sellerId: i.sellerId,
    store: i.store,
    productId: i.productId,
    skuId: i.skuId,
    sku: i.sku,
    itemId: i.id,
    productName: i.name,
    variant: i.variant,
    category: i.category,
    categoryId: i.categoryId,
    brand: i.brand,
    image: i.image,
    index: i.index,
    returned: i.returned > 0,
    shipmentId: deliveryOf(x, o, i).shipmentId,
    title: k.title,
    text: k.text,
    rating: k.rating,
    quality: cfg.detailedRatings ? k.quality : null,
    value: cfg.detailedRatings ? k.value : null,
    accuracy: cfg.detailedRatings ? k.accuracy : null,
    fit: k.fit,
    recommend: cfg.recommendations ? k.recommend : null,
    revisions: [],
    pending: null,
    infoRequested: '',
  };
  r.revisions.push({
    ...content(r),
    n: 1,
    at: r.submittedAt,
    by: 'Customer (mock)',
    status: 'Original',
  });
  x.s.products.unshift(r);
  attach(x, r, i.productId, c.media);
  start(x, r, e, r.productName);
  return r.id;
}
function submitSeller(x: Context, c: Input<'submitSeller'>) {
  const e = eligibility(x, {
    kind: 'seller',
    customerId: c.customerId,
    orderId: c.orderId,
    itemId: c.sellerOrderId,
  });
  check(e.eligible, e.reasons[0] ?? 'This seller order cannot be rated.');
  const o = orderOf(x, c.orderId, c.customerId);
  const i = o.items.find((r) => r.groupId === c.sellerOrderId)!;
  const cfg = x.s.settings;
  const r: SellerRating = {
    ...base('seller', ref(x.s, 'SRT-'), c.customerId, e),
    kind: 'seller',
    orderId: o.id,
    sellerId: i.sellerId,
    store: i.store,
    sellerOrderId: c.sellerOrderId,
    shipmentId: '',
    title: 'Seller feedback for ' + i.store,
    text: c.text,
    rating: c.rating,
    communication: cfg.detailedRatings ? c.communication : null,
    fulfillment: cfg.detailedRatings ? c.fulfillment : null,
    accuracy: cfg.detailedRatings ? c.accuracy : null,
    service: cfg.detailedRatings ? c.service : null,
  };
  x.s.sellers.unshift(r);
  start(x, r, e, i.store);
  return r.id;
}
function submitDelivery(x: Context, c: Input<'submitDelivery'>) {
  const e = eligibility(x, {
    kind: 'delivery',
    customerId: c.customerId,
    orderId: c.orderId,
    itemId: c.shipmentId,
  });
  check(e.eligible, e.reasons[0] ?? 'This shipment cannot be rated.');
  const o = orderOf(x, c.orderId, c.customerId);
  const t = x.ship.shipments.find((r) => r.id === c.shipmentId)!;
  const a =
    x.ship.assignments.find((r) => r.shipmentId === t.id && r.status === 'Completed') ??
    x.ship.assignments.find((r) => r.shipmentId === t.id && r.status !== 'Cancelled');
  const agent = a?.type === 'Delivery Agent' && a.agentId ? a : undefined;
  const cfg = x.s.settings;
  const r: DeliveryFeedback = {
    ...base('delivery', ref(x.s, 'DLF-'), c.customerId, e),
    kind: 'delivery',
    orderId: o.id,
    sellerId: t.sellerId,
    store: t.store,
    shipmentId: t.id,
    partnerId: t.partnerId,
    partner: t.partner,
    // An external carrier shipment has no internal agent, so no agent is rated.
    agentId: agent?.agentId ?? '',
    agent: agent?.assignee ?? '',
    assignmentId: a?.id ?? '',
    title: 'Delivery of ' + t.id,
    text: c.text,
    rating: c.rating,
    timeliness: cfg.detailedRatings ? c.timeliness : null,
    handling: cfg.detailedRatings ? c.handling : null,
    experience: cfg.detailedRatings ? c.experience : null,
    tags: [...new Set(c.tags)],
  };
  x.s.deliveries.unshift(r);
  start(x, r, e, t.id);
  return r.id;
}
function revise(x: Context, c: Input<'revise'>) {
  const r = reviewOf(x.s, c.id);
  check(r.kind === 'product', 'Only a product review can be edited.');
  check(abilities(x.s, r).revise, 'This review can no longer be edited.');
  const k = c.content;
  const prior = r.pending ?? r;
  check(
    JSON.stringify(content(prior as ProductReview)) !== JSON.stringify(k),
    'Nothing changed. Edit the review before saving.',
  );
  const cfg = x.s.settings;
  const next: Content = {
    ...k,
    quality: cfg.detailedRatings ? k.quality : null,
    value: cfg.detailedRatings ? k.value : null,
    accuracy: cfg.detailedRatings ? k.accuracy : null,
    recommend: cfg.recommendations ? k.recommend : null,
  };
  const at = now();
  // An approved version stays public while the edit waits, if updates are moderated.
  const waits = r.moderation === 'Approved' && cfg.moderateUpdates;
  for (const v of r.revisions) if (v.status === 'Awaiting moderation') v.status = 'Replaced';
  r.revisions.push({
    ...next,
    n: r.revisions.length + 1,
    at,
    by: 'Customer (mock)',
    status: waits ? 'Awaiting moderation' : r.moderation === 'Approved' ? 'Published' : 'Original',
  });
  if (waits) {
    r.pending = { ...next, at };
    note(
      x.s,
      r.id,
      'Review Updated',
      'The edit waits for moderation. The earlier version stays public.',
      'Approved',
      'Awaiting moderation',
    );
  } else {
    if (r.moderation === 'Approved')
      for (const v of r.revisions.slice(0, -1)) if (v.status === 'Published') v.status = 'Replaced';
    Object.assign(r, next);
    r.pending = null;
    note(x.s, r.id, 'Review Updated', 'Customer edited the review.');
  }
  r.updatedAt = at;
  return r.id;
}
function withdraw(x: Context, c: Input<'withdraw'>) {
  const r = reviewOf(x.s, c.id);
  check(abilities(x.s, r).withdraw, 'This review cannot be withdrawn.');
  if (r.kind === 'product') r.pending = null;
  decide(x, r, 'Withdraw', r.visibility, 'Withdrawn', c.reason);
  moveVisibility(x, r, 'Withdrawn', 'Review Withdrawn', c.reason);
}
function bulk(x: Context, c: Input<'bulk'>) {
  for (const id of c.ids) {
    try {
      moderate(x, { action: c.op === 'review' ? 'review' : c.op, id, reason: c.reason, note: '' });
    } catch (e) {
      throw new Error(id + ': ' + (e instanceof Error ? e.message : 'failed'), { cause: e });
    }
  }
}

// Reports

const activeReport = (r: Report) => r.status === 'Open' || r.status === 'Under Review';
function report(x: Context, c: Input<'report'>) {
  const r = reviewOf(x.s, c.reviewId);
  check(!['Archived'].includes(r.visibility), 'An archived review cannot be reported.');
  check(
    !x.s.reports.some(
      (p) =>
        p.reviewId === r.id &&
        p.reporterRef.toLowerCase() === c.reporterRef.toLowerCase() &&
        p.reason === c.reason &&
        activeReport(p),
    ),
    'This reporter already has an open report for the same issue.',
  );
  const id = ref(x.s, 'RPT-');
  x.s.reports.unshift({
    id,
    reviewId: r.id,
    kind: r.kind,
    reporterType: c.reporterType,
    reporterRef: c.reporterRef,
    reason: c.reason,
    description: c.description,
    evidence: c.evidence,
    severity: c.severity,
    moderator: '',
    status: 'Open',
    resolution: '',
    outcome: '',
    supportCase: '',
    history: [{ status: 'Open', at: now(), by: c.reporterRef, note: 'Report created' }],
    createdAt: now(),
    updatedAt: now(),
    resolvedAt: '',
  });
  // A report is an allegation. It never hides or removes the review.
  note(x.s, r.id, 'Review Reported', c.reason + ' · ' + c.severity, '', 'Open', id);
  return id;
}
function stepReport(x: Context, c: Input<'reportStep'>) {
  const p = x.s.reports.find((r) => r.id === c.id);
  check(p, 'Report not found.');
  const move = (to: Report['status'], noteText: string) => {
    check(
      canMove(reportFlow, p.status, to),
      'A report that is ' + p.status.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
    );
    note(x.s, p.reviewId, 'Report ' + to, noteText, p.status, to, p.id);
    p.history.push({ status: to, at: now(), by: actor, note: noteText });
    p.status = to;
    p.updatedAt = now();
  };
  switch (c.op) {
    case 'assign':
      check(c.moderator, 'Enter the moderator.');
      check(activeReport(p), 'Only an open report can be assigned.');
      p.moderator = c.moderator;
      p.history.push({
        status: p.status,
        at: now(),
        by: actor,
        note: 'Assigned to ' + c.moderator,
      });
      p.updatedAt = now();
      return;
    case 'investigate':
      p.moderator ||= actor;
      move('Under Review', 'Investigation started');
      note(x.s, p.reviewId, 'Report Investigation Started', p.reason, '', '', p.id);
      return;
    case 'reopen':
      move('Under Review', c.notes || 'Case reopened');
      p.resolvedAt = '';
      return;
    case 'dismiss':
      check(c.notes.length >= 10, 'Explain why the report is invalid, in at least 10 characters.');
      move('Dismissed', c.notes);
      p.resolution = c.notes;
      p.outcome = 'No action';
      p.resolvedAt = now();
      return;
    case 'resolve': {
      check(c.notes.length >= 10, 'Write the resolution notes, in at least 10 characters.');
      const r = reviewOf(x.s, p.reviewId);
      if (c.outcome === 'Hidden')
        moderate(x, {
          action: 'hide',
          id: r.id,
          reason: c.reason || c.notes,
          note: 'From report ' + p.id,
        });
      if (c.outcome === 'Rejected')
        moderate(x, {
          action: 'reject',
          id: r.id,
          reason: c.reason || c.notes,
          note: 'From report ' + p.id,
        });
      move('Resolved', c.notes);
      p.resolution = c.notes;
      p.outcome = c.outcome;
      p.resolvedAt = now();
      if (c.supportCase) p.supportCase = 'CASE-' + p.id.slice(4);
      note(x.s, r.id, 'Report Resolved', c.outcome + ' · ' + c.notes, '', c.outcome, p.id);
    }
  }
}

// Media, replies and votes

function moderateMedia(x: Context, c: Input<'media'>) {
  const m = x.s.media.find((r) => r.id === c.id);
  check(m, 'Media not found.');
  const r = reviewOf(x.s, m.reviewId);
  const from = m.visibility;
  if (c.op === 'approve') {
    check(m.moderation !== 'Approved', 'This media is already approved.');
    m.moderation = 'Approved';
    m.visibility = 'Published';
  } else if (c.op === 'hide') {
    check(m.visibility === 'Published', 'Only published media can be hidden.');
    check(c.reason.trim(), 'Enter the reason for hiding this media.');
    m.visibility = 'Hidden';
    m.reason = c.reason;
  } else {
    check(
      m.visibility === 'Hidden' && m.moderation === 'Approved',
      'Only hidden, approved media can be restored.',
    );
    m.visibility = 'Published';
  }
  m.updatedAt = now();
  decide(x, r, 'Media ' + c.op, from, m.visibility, c.reason);
  note(
    x.s,
    r.id,
    c.op === 'approve' ? 'Media Approved' : c.op === 'hide' ? 'Media Hidden' : 'Media Restored',
    m.name + (c.reason ? ' · ' + c.reason : ''),
    from,
    m.visibility,
    m.id,
  );
}
const pressure = /\b(remove|delete|change|edit|update)\b.{0,25}\b(review|rating|feedback)\b/i;
const privateText = /[\w.+-]+@[\w-]+\.[\w.]+|\b\d[\d\s-]{8,}\d\b/;
function checkReply(message: string) {
  check(
    !privateText.test(message),
    'A public reply cannot contain an email address or phone number.',
  );
  check(!pressure.test(message), 'A reply must not ask the customer to remove or change a review.');
}
function reply(x: Context, c: Input<'reply'>) {
  const r = reviewOf(x.s, c.reviewId);
  const cfg = x.s.settings;
  check(r.kind !== 'delivery', 'Delivery feedback does not take replies.');
  check(
    !['Rejected'].includes(r.moderation) && !['Withdrawn', 'Archived'].includes(r.visibility),
    'This review cannot take a reply.',
  );
  checkReply(c.message);
  let authorName = actor;
  let status: Reply['status'] = c.publish ? 'Published' : 'Draft';
  let moderation: Reply['moderation'] = 'Not Required';
  if (c.author === 'Admin') {
    check(cfg.adminReplies, 'Admin replies are turned off.');
  } else if (c.author === 'Customer Support') {
    check(false, 'Customer Support replies arrive with the Customer Support module.');
  } else {
    check(cfg.sellerReplies, 'Seller replies are turned off.');
    check(
      c.authorRef === r.sellerId,
      'A seller can only reply to a review about its own products.',
    );
    const seller = sellerOptions().find((o) => o.id === c.authorRef);
    check(seller?.active, 'This seller account is restricted and cannot reply.');
    authorName = (c.author === 'Seller Staff' ? 'Staff of ' : '') + r.store;
    if (c.publish && cfg.moderateSellerReplies) {
      status = 'Pending Moderation';
      moderation = 'Pending Review';
    }
  }
  if (status === 'Published')
    check(r.moderation === 'Approved', 'Approve the review before publishing a reply.');
  const id = ref(x.s, 'RPL-');
  x.s.replies.unshift({
    id,
    reviewId: r.id,
    kind: r.kind,
    author: c.author,
    authorRef: c.author === 'Admin' ? actor : c.authorRef,
    authorName,
    message: c.message,
    status,
    moderation,
    reason: '',
    revisions: [{ message: c.message, at: now(), by: authorName }],
    createdAt: now(),
    updatedAt: now(),
    publishedAt: status === 'Published' ? now() : '',
  });
  note(
    x.s,
    r.id,
    c.author === 'Admin'
      ? status === 'Published'
        ? 'Admin Reply Published'
        : 'Admin Reply Saved'
      : 'Seller Reply Submitted',
    authorName,
    '',
    status,
    id,
  );
  return id;
}
function replyUpdate(x: Context, c: Input<'replyUpdate'>) {
  const p = x.s.replies.find((r) => r.id === c.id);
  check(p, 'Reply not found.');
  const r = reviewOf(x.s, p.reviewId);
  const cfg = x.s.settings;
  const set = (to: Reply['status'], type: string) => {
    check(
      canMove(replyFlow, p.status, to),
      'A reply that is ' + p.status.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
    );
    note(x.s, r.id, type, p.authorName, p.status, to, p.id);
    p.status = to;
    p.updatedAt = now();
    if (to === 'Published') p.publishedAt ||= p.updatedAt;
  };
  const seller = p.author === 'Seller' || p.author === 'Seller Staff';
  switch (c.op) {
    case 'edit':
      check(cfg.allowReplyEditing, 'Reply editing is turned off.');
      check(
        ['Draft', 'Published', 'Pending Moderation'].includes(p.status),
        'This reply can no longer be edited.',
      );
      checkReply(c.message);
      check(c.message.length >= 5 && c.message !== p.message, 'Change the reply before saving.');
      p.message = c.message;
      p.revisions.push({ message: c.message, at: now(), by: p.authorName });
      p.updatedAt = now();
      note(x.s, r.id, 'Reply Updated', p.authorName, '', '', p.id);
      // An edited seller reply goes back to the moderator.
      if (seller && p.status === 'Published' && cfg.moderateSellerReplies) {
        p.status = 'Pending Moderation';
        p.moderation = 'Pending Review';
      }
      return;
    case 'publish':
      check(p.status === 'Draft', 'Only a draft can be published.');
      check(r.moderation === 'Approved', 'Approve the review before publishing a reply.');
      if (seller && cfg.moderateSellerReplies) {
        p.moderation = 'Pending Review';
        set('Pending Moderation', 'Seller Reply Submitted');
      } else set('Published', p.author === 'Admin' ? 'Admin Reply Published' : 'Reply Published');
      return;
    case 'approve':
      check(
        p.status === 'Pending Moderation',
        'Only a reply that waits for moderation can be approved.',
      );
      check(r.moderation === 'Approved', 'Approve the review before publishing a reply.');
      p.moderation = 'Approved';
      set('Published', 'Seller Reply Moderated');
      return;
    case 'reject':
      check(
        p.status === 'Pending Moderation',
        'Only a reply that waits for moderation can be rejected.',
      );
      check(c.reason.trim(), 'Enter the reason for rejecting this reply.');
      p.moderation = 'Rejected';
      p.reason = c.reason;
      set('Hidden', 'Seller Reply Moderated');
      return;
    case 'hide':
      check(c.reason.trim(), 'Enter the reason for hiding this reply.');
      p.reason = c.reason;
      set('Hidden', 'Reply Hidden');
      return;
    case 'restore':
      check(p.moderation !== 'Rejected', 'A rejected reply cannot be restored.');
      set('Published', 'Reply Restored');
      return;
    case 'archive':
      set('Archived', 'Reply Archived');
  }
}
function vote(x: Context, c: Input<'vote'>) {
  const r = reviewOf(x.s, c.reviewId);
  check(r.kind === 'product', 'Only product reviews take helpful votes.');
  person(c.customerId);
  check(
    r.visibility === 'Published' && r.moderation === 'Approved',
    'Only a published review can be voted on.',
  );
  check(
    !x.s.settings.blockOwnVotes || r.customerId !== c.customerId,
    'A customer cannot vote on their own review.',
  );
  const found = x.s.votes.find((v) => v.reviewId === r.id && v.customerId === c.customerId);
  if (c.type === 'Remove') {
    check(found, 'There is no vote to remove.');
    x.s.votes = x.s.votes.filter((v) => v !== found);
    note(x.s, r.id, 'Helpful Vote Updated', 'Vote removed', found.type, 'None');
    return r.id;
  }
  check(!found || found.type !== c.type, 'This customer already voted this way.');
  if (found) {
    note(x.s, r.id, 'Helpful Vote Updated', 'Vote changed', found.type, c.type);
    found.type = c.type;
    found.updatedAt = now();
  } else {
    x.s.votes.push({
      id: uid('VOT'),
      reviewId: r.id,
      customerId: c.customerId,
      type: c.type,
      createdAt: now(),
      updatedAt: now(),
    });
    note(x.s, r.id, 'Helpful Vote Updated', 'Vote added', 'None', c.type);
  }
  return r.id;
}
function saveSettings(x: Context, c: Input<'settings'>) {
  const d = c.data as Partial<Settings>;
  const next = { ...x.s.settings, ...d, scale: 5 as const };
  const whole = (v: number, min: number, max: number, what: string) =>
    check(
      Number.isInteger(v) && v >= min && v <= max,
      what + ' must be a whole number from ' + min + ' to ' + max + '.',
    );
  whole(next.windowDays, 1, 365, 'The review window');
  whole(next.maxPerItem, 1, 5, 'Reviews per item');
  whole(next.maxImages, 0, 10, 'The image limit');
  whole(next.maxFileMb, 1, 25, 'The file size');
  whole(next.maxVideoSeconds, 5, 300, 'The video length');
  whole(next.escalationDays, 1, 30, 'The escalation time');
  whole(next.rewardPoints, 1, 1000, 'The reward');
  whole(next.latency, 0, 3000, 'The latency');
  check([0, 1, 2].includes(next.precision), 'Choose 0, 1 or 2 decimals.');
  check(
    next.fileTypes
      .split(',')
      .every((t) => [...mediaFiles.image, ...mediaFiles.video].includes(t.trim())),
    'Use only supported file types.',
  );
  check(next.policy.trim().length >= 10, 'Write the review policy.');
  x.s.settings = next;
  note(x.s, '', 'Review settings changed', Object.keys(d).join(', '));
}
function run(x: Context, c: z_Command): string {
  switch (c.action) {
    case 'submit':
      return submitProduct(x, c);
    case 'submitSeller':
      return submitSeller(x, c);
    case 'submitDelivery':
      return submitDelivery(x, c);
    case 'revise':
      return revise(x, c);
    case 'withdraw':
      withdraw(x, c);
      return c.id;
    case 'bulk':
      bulk(x, c);
      return c.ids[0];
    case 'report':
      return report(x, c);
    case 'reportStep':
      stepReport(x, c);
      return c.id;
    case 'media':
      moderateMedia(x, c);
      return c.id;
    case 'reply':
      return reply(x, c);
    case 'replyUpdate':
      replyUpdate(x, c);
      return c.id;
    case 'vote':
      return vote(x, c);
    case 'settings':
      saveSettings(x, c);
      return 'settings';
    default:
      moderate(x, c);
      return c.id;
  }
}

/** Every command passes the same checks and saves once, after all rules have passed. */
export function executeAll<T>(work: (perform: (c: Command) => string, x: Context) => T): T {
  // The first read creates the examples of earlier modules, outside this transaction.
  readShipping();
  readReviews();
  return transaction(() => {
    const x: Context = { s: readReviews(), orders: readOrders(), ship: readShipping() };
    const result = work((c) => run(x, commandSchema.parse(c)), x);
    saveReviews(x.s);
    return result;
  });
}
export const executeReview = (command: unknown) => ({
  id: executeAll((perform) => perform(commandSchema.parse(command) as Command)),
});
export const today = () => todayKey(new Date(now()));
export const parcelOf = (ship: ShippingStore, id: string): Shipment | undefined =>
  ship.shipments.find((t) => t.id === id);

/** Read-only entry points for the mock API. */
const context = (): Context => {
  readShipping();
  return { s: readReviews(), orders: readOrders(), ship: readShipping() };
};
export const eligibilityFor = (input: EligibilityInput) => eligibility(context(), input);
export const choicesFor = (search: string, customerId = '') =>
  choices(context(), search, customerId);
