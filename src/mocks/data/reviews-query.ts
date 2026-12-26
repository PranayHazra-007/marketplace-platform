import type { Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import {
  complaintTags,
  deliveryTags,
  isPublic,
  mediaTypes,
  moderationReasons,
  moderationStatuses,
  publicSorts,
  reportNames,
  reportReasons,
  reportStatuses,
  replyStatuses,
  severities,
  summarize,
  visibilityStatuses,
  type AnyReview,
  type Decision,
  type DeliveryFeedback,
  type ProductReview,
  type ProductReviewSummary,
  type Report,
  type Reply,
  type ReviewDetail,
  type ReviewMedia,
  type SellerRating,
  type SellerRatingSummary,
  type Store,
  type Summary,
} from '@/modules/admin/reviews/shared/domain';
import { check } from '@/modules/admin/orders/shared/domain';
import { abilities, allReviews, deliveryOf, reviewOf } from './reviews-actions';
import { readReviews } from './reviews-store';
import { readOrders } from './order-store';
import { readShipping, localDay } from './shipping-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const inside = (date: string, f: Filters) => {
  const day = localDay(date);
  return (!f.from || day >= f.from) && (!f.to || day <= f.to);
};
const avg = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
};
const rate = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null);
const percent = (n: number | null) => (n === null ? 'No data' : n + '%');
const text = (v: string, max = 90) => (v.length > max ? v.slice(0, max - 1) + '…' : v);
const MIN_SAMPLE = 3;

function finish(
  rows: Row[],
  summary: Result['summary'],
  f: Filters,
  options: Record<string, Set<string>>,
  fallback: string,
  down = true,
): Result {
  const key = f.sort && rows[0] && f.sort in rows[0].values ? f.sort : fallback;
  const direction = (f.dir ? f.dir === 'desc' : down) ? -1 : 1;
  rows.sort((a, b) => {
    const x = a.values[key] ?? '';
    const y = b.values[key] ?? '';
    if (typeof x !== typeof y) return typeof x === 'number' ? -1 : 1;
    return direction * (x < y ? -1 : x > y ? 1 : 0);
  });
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * 15;
  return {
    rows: f.export ? rows : rows.slice(offset, offset + 15),
    total: rows.length,
    summary,
    charts: {},
    panels: {},
    options: Object.fromEntries(Object.entries(options).map(([k, set]) => [k, [...set].sort()])),
  };
}

/** Everything the lists need, indexed once per request. */
type View = {
  s: Store;
  media: Map<string, ReviewMedia[]>;
  replies: Map<string, Reply[]>;
  reports: Map<string, Report[]>;
  helpful: Map<string, number>;
  all: AnyReview[];
};
function view(): View {
  const s = readReviews();
  const group = <T extends { reviewId: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) (m.get(r.reviewId) ?? m.set(r.reviewId, []).get(r.reviewId)!).push(r);
    return m;
  };
  const helpful = new Map<string, number>();
  for (const v of s.votes)
    if (v.type === 'Helpful') helpful.set(v.reviewId, (helpful.get(v.reviewId) ?? 0) + 1);
  return {
    s,
    media: group(s.media),
    replies: group(s.replies),
    reports: group(s.reports),
    helpful,
    all: allReviews(s),
  };
}
const mediaOf = (v: View, id: string) => v.media.get(id) ?? [];
const repliesOf = (v: View, id: string) => v.replies.get(id) ?? [];
const reportsOf = (v: View, id: string) => v.reports.get(id) ?? [];
const answered = (v: View, id: string) => repliesOf(v, id).some((r) => r.status === 'Published');
const subject = (r: AnyReview) =>
  r.kind === 'product'
    ? r.productName
    : r.kind === 'seller'
      ? r.store
      : r.partner + ' · ' + r.shipmentId;
const queueState = (r: AnyReview) =>
  r.kind === 'product' && r.pending ? 'Pending Review' : r.moderation;

function context(v: View, r: AnyReview): Record<string, string> {
  const can = abilities(v.s, r);
  return {
    kind: r.kind,
    review: r.id,
    order: r.orderId,
    seller: r.sellerId,
    ...(r.kind === 'product' ? { product: r.productId } : {}),
    ...(r.shipmentId ? { shipment: r.shipmentId } : {}),
    ...Object.fromEntries(
      Object.entries(can)
        .filter(([, y]) => y)
        .map(([k]) => ['can-' + k, '1']),
    ),
  };
}
const picture = (r: AnyReview) => (r.kind === 'product' ? { image: r.image, index: r.index } : {});

/** Filters shared by the lists of reviews. */
function wanted(v: View, r: AnyReview, f: Filters) {
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  const text = [
    r.id,
    r.customer,
    r.code,
    r.title,
    r.text,
    r.orderId,
    r.store,
    subject(r),
    r.kind === 'product' ? r.sku : '',
  ].join(' ');
  return !(
    (selected && !selected.has(r.id)) ||
    !inside(r.submittedAt, f) ||
    (f.customerId && r.customerId !== f.customerId) ||
    (f.sellerId && r.sellerId !== f.sellerId) ||
    (f.order && r.orderId !== f.order) ||
    (f.seller && r.store !== f.seller) ||
    (f.rating && r.rating !== Number(f.rating)) ||
    (f.verified && (f.verified === 'Yes') !== r.verified) ||
    (f.moderation && queueState(r) !== f.moderation) ||
    (f.visibility && r.visibility !== f.visibility) ||
    (f.reported && (f.reported === 'Yes') !== reportsOf(v, r.id).length > 0) ||
    (f.reply && (f.reply === 'Yes') !== answered(v, r.id)) ||
    (f.media && (f.media === 'Yes') !== mediaOf(v, r.id).length > 0) ||
    (f.customer && !has(r.customer + ' ' + r.code, f.customer)) ||
    !has(text, f.search)
  );
}

// Lists

export function reviewsQuery(section: string, f: Filters = {}): Result {
  if (f.from && f.to) check(f.from <= f.to, 'Start date must be before the end date.');
  const v = view();
  if (section === 'overview') return overview(v, f);
  if (section === 'reports') return reportsList(v, f);
  const { s } = v;
  const rows: Row[] = [];
  const summary: Result['summary'] = {};
  const options: Record<string, Set<string>> = {
    seller: new Set(),
    category: new Set(),
    brand: new Set(),
    partner: new Set(),
    agent: new Set(),
  };
  const tally = (key: string, n = 1) => (summary[key] = Number(summary[key] ?? 0) + n);
  const push = (
    id: string,
    values: Row['values'],
    r?: AnyReview,
    more: Record<string, string> = {},
  ) =>
    rows.push({
      id,
      customerId: r?.customerId,
      context: { ...(r ? context(v, r) : {}), ...more },
      ...(r ? picture(r) : {}),
      values,
    });
  const done = (head: Result['summary'] = {}, fallback = 'Submitted') =>
    finish(rows, { Records: rows.length, ...head, ...summary }, f, options, fallback);
  const picked = f.selected ? new Set(f.selected.split(',')) : null;

  if (section === 'products') {
    for (const r of s.products) {
      options.seller.add(r.store);
      options.category.add(r.category);
      options.brand.add(r.brand);
      if (!wanted(v, r, f)) continue;
      if (f.productId && r.productId !== f.productId) continue;
      if ((f.category && r.category !== f.category) || (f.brand && r.brand !== f.brand)) continue;
      if (f.product && !has(r.productName + ' ' + r.sku, f.product)) continue;
      const shown = queueState(r);
      push(
        r.id,
        {
          Review: r.id,
          Product: r.productName,
          Customer: r.customer,
          Rating: r.rating,
          Summary: text(r.title + ' — ' + r.text),
          Verified: r.verified ? 'Verified' : 'Unverified',
          Media: mediaOf(v, r.id).length,
          Helpful: v.helpful.get(r.id) ?? 0,
          Moderation: shown,
          Visibility: r.visibility,
          Submitted: localDay(r.submittedAt),
        },
        r,
      );
      tally(shown);
    }
    return done({}, 'Submitted');
  }
  if (section === 'sellers') {
    for (const r of s.sellers) {
      options.seller.add(r.store);
      if (!wanted(v, r, f)) continue;
      push(
        r.id,
        {
          Review: r.id,
          Seller: r.store,
          Customer: r.customer,
          'Seller order': r.sellerOrderId,
          Rating: r.rating,
          Communication: r.communication ?? 'Not rated',
          Fulfillment: r.fulfillment ?? 'Not rated',
          Service: r.service ?? 'Not rated',
          Summary: text(r.text),
          Moderation: queueState(r),
          Submitted: localDay(r.submittedAt),
        },
        r,
      );
      tally(r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Low rating' : 'Neutral');
    }
    return done({}, 'Submitted');
  }
  if (section === 'delivery') {
    for (const r of s.deliveries) {
      options.partner.add(r.partner);
      if (r.agent) options.agent.add(r.agent);
      if (!wanted(v, r, f)) continue;
      if (
        (f.partner && r.partner !== f.partner) ||
        (f.agent && r.agent !== f.agent) ||
        (f.shipment && r.shipmentId !== f.shipment)
      )
        continue;
      if (f.tag && !r.tags.includes(f.tag)) continue;
      push(
        r.id,
        {
          Feedback: r.id,
          Customer: r.customer,
          Order: r.orderId,
          Shipment: r.shipmentId,
          Partner: r.partner,
          Agent: r.agent || 'Carrier delivery',
          Rating: r.rating,
          Timeliness: r.timeliness ?? 'Not rated',
          Handling: r.handling ?? 'Not rated',
          Summary: text(r.text),
          Moderation: queueState(r),
          Submitted: localDay(r.submittedAt),
        },
        r,
      );
      tally(
        r.tags.some((t) => complaintTags.includes(t))
          ? 'Complaints'
          : r.rating >= 4
            ? 'Positive'
            : 'Neutral',
      );
    }
    return done({}, 'Submitted');
  }
  if (section === 'moderation') {
    const now = Date.now();
    for (const name of [...moderationStatuses, 'Hidden']) summary[name] = 0;
    for (const r of v.all) {
      options.seller.add(r.store);
      if (!wanted(v, r, f)) continue;
      if (f.kind && r.kind !== f.kind) continue;
      const shown = queueState(r);
      const hidden = r.visibility === 'Hidden';
      if (
        f.view === 'Hidden'
          ? !hidden
          : f.view === 'Waiting'
            ? !['Pending Review', 'Under Review', 'Escalated'].includes(shown)
            : false
      )
        continue;
      push(
        r.id,
        {
          Record: r.id,
          Type:
            r.kind === 'product'
              ? r.pending
                ? 'Product review edit'
                : 'Product review'
              : r.kind === 'seller'
                ? 'Seller rating'
                : 'Delivery feedback',
          Subject: subject(r),
          Customer: r.customer,
          Rating: r.rating,
          Verified: r.verified ? 'Verified' : 'Unverified',
          Reports: reportsOf(v, r.id).length,
          Moderation: shown,
          Visibility: r.visibility,
          'Days waiting': Math.floor((now - Date.parse(r.updatedAt)) / 86_400_000),
          Submitted: localDay(r.submittedAt),
        },
        r,
      );
      tally(shown);
      if (hidden) tally('Hidden');
    }
    return done({}, 'Submitted');
  }
  if (section === 'reported') {
    const byId = new Map(v.all.map((r) => [r.id, r]));
    for (const p of s.reports) {
      const r = byId.get(p.reviewId);
      if (!r || picked?.has(p.id) === false || !inside(p.createdAt, f)) continue;
      if (
        (f.status && p.status !== f.status) ||
        (f.reason && p.reason !== f.reason) ||
        (f.severity && p.severity !== f.severity)
      )
        continue;
      if (
        (f.moderator && !has(p.moderator, f.moderator)) ||
        (f.reviewId && p.reviewId !== f.reviewId) ||
        (f.sellerId && r.sellerId !== f.sellerId)
      )
        continue;
      if (f.waiting && !['Open', 'Under Review'].includes(p.status)) continue;
      if (
        !has(
          [p.id, p.reviewId, p.reporterRef, p.reason, p.description, subject(r)].join(' '),
          f.search,
        )
      )
        continue;
      push(
        p.id,
        {
          Report: p.id,
          Review: p.reviewId,
          Type:
            r.kind === 'product'
              ? 'Product review'
              : r.kind === 'seller'
                ? 'Seller rating'
                : 'Delivery feedback',
          Subject: subject(r),
          Reason: p.reason,
          Severity: p.severity,
          Reporter: p.reporterRef,
          Moderator: p.moderator || 'Unassigned',
          'Report status': p.status,
          Created: localDay(p.createdAt),
        },
        r,
        { report: p.id },
      );
      tally(p.status);
      options.reason ??= new Set();
    }
    options.reason = new Set(reportReasons);
    options.severity = new Set(severities);
    return done({}, 'Created');
  }
  if (section === 'media') {
    const byId = new Map(v.all.map((r) => [r.id, r]));
    for (const m of s.media) {
      const r = byId.get(m.reviewId) as ProductReview | undefined;
      if (!r || picked?.has(m.id) === false || !inside(m.uploadedAt, f)) continue;
      if (
        (f.type && m.type !== f.type) ||
        (f.status && m.moderation !== f.status) ||
        (f.visibility && m.visibility !== f.visibility)
      )
        continue;
      if (
        (f.reviewId && m.reviewId !== f.reviewId) ||
        (f.productId && m.productId !== f.productId) ||
        (f.product && !has(r.productName, f.product))
      )
        continue;
      if (!has([m.id, m.name, m.reviewId, r.productName, r.customer].join(' '), f.search)) continue;
      push(
        m.id,
        {
          Media: m.id,
          Product: r.productName,
          Review: m.reviewId,
          Customer: r.customer,
          Type: m.type,
          File: m.name,
          'Size (KB)': Math.round(m.size / 1024),
          'Media status': m.moderation,
          Visibility: m.visibility,
          Uploaded: localDay(m.uploadedAt),
        },
        r,
        {
          ref: m.ref,
          mime: m.mime,
          'can-approve': m.moderation !== 'Approved' ? '1' : '',
          'can-hide': m.visibility === 'Published' ? '1' : '',
          'can-restore': m.visibility === 'Hidden' && m.moderation === 'Approved' ? '1' : '',
          description: m.description,
        },
      );
      tally(m.moderation);
    }
    options.type = new Set(mediaTypes);
    options.status = new Set(['Pending Review', 'Approved', 'Rejected']);
    return done({}, 'Uploaded');
  }
  if (section === 'replies') {
    const byId = new Map(v.all.map((r) => [r.id, r]));
    for (const p of s.replies) {
      const r = byId.get(p.reviewId);
      if (!r || picked?.has(p.id) === false || !inside(p.createdAt, f)) continue;
      if (
        (f.status && p.status !== f.status) ||
        (f.author && p.author !== f.author) ||
        (f.type && r.kind !== f.type) ||
        (f.sellerId && r.sellerId !== f.sellerId) ||
        (f.seller && r.store !== f.seller)
      )
        continue;
      if (!has([p.id, p.reviewId, p.message, p.authorName, subject(r)].join(' '), f.search))
        continue;
      push(
        p.id,
        {
          Reply: p.id,
          Review: p.reviewId,
          Type: r.kind === 'product' ? 'Product review' : 'Seller rating',
          Subject: subject(r),
          Author: p.authorName,
          'Author type': p.author,
          Message: text(p.message),
          'Reply status': p.status,
          Updated: localDay(p.updatedAt),
        },
        r,
        { reply: p.id },
      );
      options.seller.add(r.store);
      tally(p.status);
    }
    // Reviews without a published reply, on request.
    if (f.unanswered === 'Yes') {
      rows.length = 0;
      for (const r of [...s.products, ...s.sellers]) {
        if (r.moderation !== 'Approved' || r.visibility !== 'Published' || answered(v, r.id))
          continue;
        if (
          !inside(r.submittedAt, f) ||
          (f.sellerId && r.sellerId !== f.sellerId) ||
          !has(r.id + ' ' + subject(r) + ' ' + r.text, f.search)
        )
          continue;
        push(
          r.id,
          {
            Reply: 'No reply yet',
            Review: r.id,
            Type: r.kind === 'product' ? 'Product review' : 'Seller rating',
            Subject: subject(r),
            Author: '—',
            'Author type': '—',
            Message: text(r.text),
            'Reply status': 'Awaiting reply',
            Updated: localDay(r.updatedAt),
          },
          r,
          { unanswered: '1' },
        );
      }
    }
    options.status = new Set(replyStatuses);
    options.author = new Set(['Seller', 'Seller Staff', 'Admin', 'Customer Support']);
    options.type = new Set(['product', 'seller']);
    return done({}, 'Updated');
  }
  return done();
}

// Overview

const day = (iso: string) => localDay(iso);
function overview(v: View, f: Filters): Result {
  const { s } = v;
  const within = <T extends { submittedAt: string }>(rows: T[]) =>
    rows.filter((r) => inside(r.submittedAt, f));
  const products = within(s.products);
  const sellers = within(s.sellers);
  const deliveries = within(s.deliveries);
  const pub = <T extends AnyReview>(rows: T[]) => rows.filter(isPublic);
  const precision = s.settings.precision;
  const mean = (rows: { rating: number }[]) =>
    summarize(
      rows.map((r) => r.rating),
      precision,
    ).rounded;
  const show = (x: number | null) => (x === null ? 'No ratings' : x);
  const charts: Result['charts'] = {};
  const add = (chart: string, key: string, n = 1) => {
    const c = (charts[chart] ??= Object.create(null) as Record<string, number>);
    c[key] = (c[key] ?? 0) + n;
  };
  const pending = v.all.filter(
    (r) =>
      inside(r.submittedAt, f) &&
      ['Pending Review', 'Under Review', 'Escalated'].includes(queueState(r)),
  );
  const reports = s.reports.filter((r) => inside(r.createdAt, f));
  const dist = summarize(
    pub(products).map((r) => r.rating),
    precision,
  );
  for (const r of products) {
    add('Review submissions', day(r.submittedAt));
    add('Moderation status', queueState(r));
  }
  for (const r of [...sellers, ...deliveries]) {
    add('Review submissions', day(r.submittedAt));
    add('Moderation status', queueState(r));
  }
  for (const n of [1, 2, 3, 4, 5] as const)
    add('Rating distribution', n + ' star', dist.distribution[n]);
  const byDay = new Map<string, number[]>();
  for (const r of pub(products))
    (
      byDay.get(day(r.submittedAt)) ?? byDay.set(day(r.submittedAt), []).get(day(r.submittedAt))!
    ).push(r.rating);
  for (const [d, list] of byDay) add('Product rating trend', d, summarize(list, 2).rounded ?? 0);
  const cat = new Map<string, number[]>();
  for (const r of pub(products))
    (cat.get(r.category) ?? cat.set(r.category, []).get(r.category)!).push(r.rating);
  for (const [name, list] of cat)
    add('Category average rating', name, summarize(list, 2).rounded ?? 0);
  for (const r of pub(sellers))
    add('Seller rating distribution', (r as SellerRating).store + ' · ' + r.rating + ' star');
  for (const r of pub(deliveries))
    add('Delivery partner feedback', (r as DeliveryFeedback).partner + ' · ' + r.rating + ' star');
  for (const p of reports) add('Report reasons', p.reason);
  const sold = (rows: ProductReview[]) => rows.filter((r) => mediaOf(v, r.id).length).length;
  const needReply = [...s.products, ...s.sellers].filter(
    (r) => r.moderation === 'Approved' && r.visibility === 'Published' && !answered(v, r.id),
  );
  const summary: Result['summary'] = {
    'Total product reviews': products.length,
    'Published product reviews': pub(products).length,
    'Average product rating': show(mean(pub(products))),
    'Total seller ratings': sellers.length,
    'Average seller rating': show(mean(pub(sellers))),
    'Average delivery rating': show(mean(pub(deliveries))),
    'Verified purchase reviews': products.filter((r) => r.verified).length,
    'Pending moderation': pending.length,
    'Reported reviews': new Set(
      reports
        .filter((r) => r.status === 'Open' || r.status === 'Under Review')
        .map((r) => r.reviewId),
    ).size,
    'Reviews with media': sold(products),
    'Reviews awaiting reply': needReply.length,
    'Resolved review reports': reports.filter((r) => r.status === 'Resolved').length,
  };
  const panels: Result['panels'] = {};
  const list = (rows: AnyReview[], detail: (r: AnyReview) => string): Row[] =>
    rows.slice(0, 5).map((r) => ({ id: r.id, values: { Record: r.id, Detail: detail(r) } }));
  const recent = (rows: AnyReview[]) =>
    rows.slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  panels['Recent product reviews'] = list(
    recent(products),
    (r) => r.rating + ' star · ' + subject(r),
  );
  panels['Recent seller feedback'] = list(
    recent(sellers),
    (r) => r.rating + ' star · ' + subject(r),
  );
  panels['Pending moderation'] = list(recent(pending), (r) => queueState(r) + ' · ' + subject(r));
  panels['Reported reviews'] = reports
    .filter((r) => r.status === 'Open' || r.status === 'Under Review')
    .slice(0, 5)
    .map((r) => ({ id: r.id, values: { Record: r.id, Detail: r.reason + ' · ' + r.severity } }));
  panels['Unanswered reviews'] = list(recent(needReply), (r) => r.rating + ' star · ' + subject(r));
  const rank = productRanking(v, f);
  panels['Products with low ratings'] = rank
    .filter((x) => x.s.rounded !== null && x.s.rounded < 3.5)
    .sort((a, b) => a.s.average! - b.s.average!)
    .slice(0, 5)
    .map((x) => ({
      id: x.id,
      values: { Record: x.name, Detail: x.s.rounded + ' / 5 · ' + x.s.count + ' reviews' },
    }));
  panels['Top-rated products'] = rank
    .filter((x) => x.s.count >= MIN_SAMPLE)
    .sort((a, b) => b.s.average! - a.s.average! || b.s.count - a.s.count)
    .slice(0, 5)
    .map((x) => ({
      id: x.id,
      values: { Record: x.name, Detail: x.s.rounded + ' / 5 · ' + x.s.count + ' reviews' },
    }));
  panels['Recent review activities'] = s.activity
    .filter((a) => a.reviewId && inside(a.date, f))
    .slice(-5)
    .reverse()
    .map((a) => ({
      id: a.reviewId,
      values: { Record: a.type, Detail: a.reviewId + (a.description ? ' · ' + a.description : '') },
    }));
  return { rows: [], total: 0, summary, charts, panels, options: {} };
}
/** Published product ratings per product. Products without reviews are not in the list. */
function productRanking(v: View, f: Filters) {
  const map = new Map<string, { id: string; name: string; values: number[] }>();
  for (const r of v.s.products) {
    if (!isPublic(r) || !inside(r.submittedAt, f)) continue;
    const e = map.get(r.productId) ?? { id: r.productId, name: r.productName, values: [] };
    e.values.push(r.rating);
    map.set(r.productId, e);
  }
  return [...map.values()].map((e) => ({
    id: e.id,
    name: e.name,
    s: summarize(e.values, v.s.settings.precision),
  }));
}

// Details

function detailOf(v: View, id: string): ReviewDetail {
  const r = reviewOf(v.s, id);
  const s = v.s;
  const mine = (id2: string) => s.decisions.filter((d) => d.reviewId === id2);
  const media = mediaOf(v, r.id);
  const votes = s.votes.filter((x) => x.reviewId === r.id);
  const orders = readOrders();
  const o = orders.orders.find((x) => x.id === r.orderId);
  const item = r.kind === 'product' ? o?.items.find((i) => i.id === r.itemId) : undefined;
  const ship = readShipping();
  const delivered = item && o ? deliveryOf({ orders, ship }, o, item).at : r.deliveredAt;
  const same = v.all.filter((x) => x.customerId === r.customerId);
  return {
    review: r,
    can: abilities(s, r),
    decisions: mine(r.id).slice().reverse(),
    media,
    replies: repliesOf(v, r.id),
    reports: reportsOf(v, r.id),
    votes: {
      helpful: votes.filter((x) => x.type === 'Helpful').length,
      notHelpful: votes.filter((x) => x.type === 'Not helpful').length,
      rows: votes,
    },
    activity: s.activity
      .filter((a) => a.reviewId === r.id)
      .slice()
      .reverse(),
    customerHistory: {
      total: same.length,
      published: same.filter(isPublic).length,
      reported: same.filter((x) => reportsOf(v, x.id).length).length,
    },
    order: {
      id: r.orderId,
      itemRef: item ? item.id : r.kind === 'seller' ? r.sellerOrderId : r.shipmentId,
      deliveredAt: delivered,
      verified: r.verified,
      result: r.verified
        ? 'Verified from the order and delivery records' +
          (r.kind === 'product' && r.returned
            ? '. The item was returned later. The purchase stays verified.'
            : '.')
        : 'Not a verified purchase.',
      returned: r.kind === 'product' && r.returned,
      seller: r.store,
    },
    summary: r.kind === 'product' ? productSummary(v, r.productId).summary : null,
    settings: s.settings,
  };
}
export function reviewDetail(id: string): ReviewDetail {
  return detailOf(view(), id);
}
export function reportDetail(id: string): ReviewDetail {
  const v = view();
  const p = v.s.reports.find((r) => r.id === id);
  check(p, 'Report not found.');
  return { ...detailOf(v, p.reviewId), focus: { type: 'report', id } };
}
export function mediaDetail(id: string): ReviewDetail {
  const v = view();
  const m = v.s.media.find((r) => r.id === id);
  check(m, 'Media not found.');
  return { ...detailOf(v, m.reviewId), focus: { type: 'media', id } };
}
export function replyDetail(id: string): ReviewDetail {
  const v = view();
  const p = v.s.replies.find((r) => r.id === id);
  check(p, 'Reply not found.');
  return { ...detailOf(v, p.reviewId), focus: { type: 'reply', id } };
}
export const reviewHistory = (id: string) => detailOf(view(), id).activity;

// Summaries for other modules. They use the same public records as every other figure.

function productSummary(v: View, productId: string): ProductReviewSummary {
  const all = v.s.products.filter((r) => r.productId === productId);
  const pub = all.filter(isPublic);
  const p = v.s.settings.precision;
  const skus = new Map<string, ProductReview[]>();
  for (const r of pub) (skus.get(r.skuId) ?? skus.set(r.skuId, []).get(r.skuId)!).push(r);
  return {
    productId,
    summary: summarize(
      pub.map((r) => r.rating),
      p,
    ),
    verified: pub.filter((r) => r.verified).length,
    withMedia: pub.filter((r) => mediaOf(v, r.id).some((m) => m.visibility === 'Published')).length,
    pending: all.filter((r) =>
      ['Pending Review', 'Under Review', 'Escalated'].includes(queueState(r)),
    ).length,
    recent: pub
      .slice()
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 3)
      .map((r) => ({
        id: r.id,
        title: r.title,
        rating: r.rating,
        customer: r.customer,
        date: localDay(r.submittedAt),
      })),
    variants: [...skus].map(([skuId, list]) => ({
      skuId,
      sku: list[0].sku,
      variant: list[0].variant || 'Default',
      summary: summarize(
        list.map((r) => r.rating),
        p,
      ),
    })),
  };
}
export const productReviewSummary = (productId: string) => productSummary(view(), productId);
export function sellerRatingSummary(sellerId: string): SellerRatingSummary {
  const v = view();
  const mine = v.s.sellers.filter((r) => r.sellerId === sellerId && isPublic(r));
  const p = v.s.settings.precision;
  const products = v.s.products.filter((r) => r.sellerId === sellerId && isPublic(r));
  const needReply = [...products, ...mine].filter((r) => r.visibility === 'Published');
  const replied = needReply.filter((r) => answered(v, r.id)).length;
  return {
    sellerId,
    summary: summarize(
      mine.map((r) => r.rating),
      p,
    ),
    communication: avg(mine.map((r) => r.communication)),
    fulfillment: avg(mine.map((r) => r.fulfillment)),
    accuracy: avg(mine.map((r) => r.accuracy)),
    service: avg(mine.map((r) => r.service)),
    productReviews: summarize(
      products.map((r) => r.rating),
      p,
    ),
    replyRate: rate(replied, needReply.length),
    unanswered: needReply.length - replied,
  };
}
/** Seller rating shown on the Seller pages. Null while there is no published seller rating. */
export function sellerRatings() {
  const v = view();
  const m = new Map<string, Summary>();
  const ids = new Set(v.s.sellers.map((r) => r.sellerId));
  for (const id of ids)
    m.set(
      id,
      summarize(
        v.s.sellers.filter((r) => r.sellerId === id && isPublic(r)).map((r) => r.rating),
        v.s.settings.precision,
      ),
    );
  return m;
}
export function partnerRatings() {
  const v = view();
  const map = new Map<string, { partner: string; agent: string; values: number[] }>();
  for (const r of v.s.deliveries.filter(isPublic)) {
    for (const [key, agent] of [
      [r.partnerId || r.partner, ''],
      ...(r.agentId ? [[r.agentId, r.agent]] : []),
    ] as [string, string][]) {
      const e = map.get(key) ?? { partner: r.partner, agent, values: [] };
      e.values.push(r.rating);
      map.set(key, e);
    }
  }
  return [...map].map(([id, e]) => ({
    id,
    partner: e.partner,
    agent: e.agent,
    summary: summarize(e.values, v.s.settings.precision),
  }));
}
export function customerReviews(customerId: string) {
  const v = view();
  const own = v.all.filter((r) => r.customerId === customerId);
  return {
    total: own.length,
    published: own.filter(isPublic).length,
    reported: own.filter((r) => reportsOf(v, r.id).length).length,
  };
}
/** Review state of one order item, shown on the order pages. */
export function itemReviews(orderId: string) {
  const v = view();
  return v.s.products
    .filter((r) => r.orderId === orderId)
    .map((r) => ({
      itemId: r.itemId,
      id: r.id,
      moderation: queueState(r),
      visibility: r.visibility,
    }));
}
export function reviewAlerts() {
  const v = view();
  const waiting = v.all.filter((r) =>
    ['Pending Review', 'Under Review', 'Escalated'].includes(queueState(r)),
  );
  return {
    pending: waiting,
    reported: v.s.reports.filter((r) => r.status === 'Open' || r.status === 'Under Review'),
    activity: v.s.activity
      .filter((a) => a.reviewId)
      .slice(-5)
      .reverse(),
  };
}
/**
 * The filter and sort contract for the future Customer Website. Only approved and published
 * reviews can come out of it.
 */
export function publicReviews(f: {
  productId: string;
  sort?: (typeof publicSorts)[number];
  skuId?: string;
  page?: number;
  pageSize?: number;
}) {
  const v = view();
  const sort = f.sort ?? v.s.settings.defaultSort;
  let rows = v.s.products.filter(
    (r) => isPublic(r) && r.productId === f.productId && (!f.skuId || r.skuId === f.skuId),
  );
  if (sort === 'Verified Purchase') rows = rows.filter((r) => r.verified);
  if (sort === 'With Images')
    rows = rows.filter((r) =>
      mediaOf(v, r.id).some((m) => m.type !== 'Review Video' && m.visibility === 'Published'),
    );
  if (sort === 'With Videos')
    rows = rows.filter((r) =>
      mediaOf(v, r.id).some((m) => m.type === 'Review Video' && m.visibility === 'Published'),
    );
  const order: Record<string, (a: ProductReview, b: ProductReview) => number> = {
    'Most Recent': (a, b) => b.submittedAt.localeCompare(a.submittedAt),
    Oldest: (a, b) => a.submittedAt.localeCompare(b.submittedAt),
    'Highest Rating': (a, b) => b.rating - a.rating,
    'Lowest Rating': (a, b) => a.rating - b.rating,
    'Most Helpful': (a, b) => (v.helpful.get(b.id) ?? 0) - (v.helpful.get(a.id) ?? 0),
  };
  rows = rows.slice().sort(order[sort] ?? order['Most Recent']);
  const size = f.pageSize ?? 10;
  const start = ((f.page ?? 1) - 1) * size;
  return {
    total: rows.length,
    items: rows.slice(start, start + size).map((r) => ({
      ...r,
      helpful: v.helpful.get(r.id) ?? 0,
      replies: repliesOf(v, r.id).filter((p) => p.status === 'Published'),
    })),
  };
}
export const reviewsConfig = () => {
  const s = readReviews();
  return {
    settings: s.settings,
    options: {
      moderation: moderationStatuses,
      visibility: visibilityStatuses,
      reports: reportStatuses,
      replies: replyStatuses,
      reasons: moderationReasons,
      tags: deliveryTags,
    },
    sellers: [
      ...new Map([...s.products, ...s.sellers].map((r) => [r.sellerId, r.store])).entries(),
    ].map(([id, name]) => ({ id, name })),
    customers: [...new Map(s.products.map((r) => [r.customerId, r.customer])).entries()].map(
      ([id, name]) => ({ id, name }),
    ),
  };
};

// Reports

const cutoff = 3.5;
function reportsList(v: View, f: Filters): Result {
  const name = f.report || reportNames[0];
  check((reportNames as readonly string[]).includes(name), 'Choose one of the reports.');
  const { s } = v;
  const rows: Row[] = [];
  const options: Record<string, Set<string>> = {
    seller: new Set(),
    category: new Set(),
    brand: new Set(),
    partner: new Set(),
  };
  const summary: Result['summary'] = {};
  const anonymous = (r: { customer: string; code: string }) => r.code;
  const push = (id: string, values: Row['values']) => rows.push({ id, values });
  const keep = (r: AnyReview) => {
    if (r.kind === 'product') {
      options.category.add(r.category);
      options.brand.add(r.brand);
    }
    options.seller.add(r.store);
    if (r.kind === 'delivery') options.partner.add(r.partner);
    return (
      wanted(v, r, { ...f, search: '' }) &&
      (!f.category || (r.kind === 'product' && r.category === f.category)) &&
      (!f.brand || (r.kind === 'product' && r.brand === f.brand)) &&
      (!f.partner || (r.kind === 'delivery' && r.partner === f.partner)) &&
      (!f.sku || (r.kind === 'product' && r.sku === f.sku)) &&
      (!f.product || (r.kind === 'product' && has(r.productName, f.product))) &&
      has([r.id, subject(r)].join(' '), f.search)
    );
  };
  const prods = s.products.filter(keep);
  const sell = s.sellers.filter(keep);
  const del = s.deliveries.filter(keep);
  const p = s.settings.precision;
  const group = <T>(rowsIn: T[], key: (r: T) => string) => {
    const m = new Map<string, T[]>();
    for (const r of rowsIn) (m.get(key(r)) ?? m.set(key(r), []).get(key(r))!).push(r);
    return m;
  };
  const unique = (rowsIn: { customerId: string }[]) =>
    new Set(rowsIn.map((r) => r.customerId)).size;
  let note = '';
  if (name === 'Product Review Report') {
    for (const r of prods)
      push(r.id, {
        Review: r.id,
        Product: r.productName,
        SKU: r.sku,
        Customer: anonymous(r),
        Rating: r.rating,
        Verified: r.verified ? 'Yes' : 'No',
        Moderation: queueState(r),
        Visibility: r.visibility,
        Media: mediaOf(v, r.id).length,
        Helpful: v.helpful.get(r.id) ?? 0,
        Submitted: localDay(r.submittedAt),
      });
    summary.Reviews = prods.length;
    summary['Unique customers'] = unique(prods);
    summary['Average (published)'] =
      summarize(
        prods.filter(isPublic).map((r) => r.rating),
        p,
      ).rounded ?? 'No ratings';
    note =
      'Average uses approved and published reviews only. Reviews and customers are counted separately.';
  } else if (name === 'Product Rating Distribution Report') {
    for (const [id, list] of group(prods.filter(isPublic), (r) => r.productId)) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      push(id, {
        Product: list[0].productName,
        Reviews: x.count,
        Average: x.rounded ?? 'No ratings',
        '5 star': x.distribution[5],
        '4 star': x.distribution[4],
        '3 star': x.distribution[3],
        '2 star': x.distribution[2],
        '1 star': x.distribution[1],
        '5 star (%)': x.percent[5],
        '1 star (%)': x.percent[1],
      });
    }
    summary.Products = rows.length;
    note = 'Only products with published reviews appear. A product without reviews has no rating.';
  } else if (name === 'Verified Purchase Review Report') {
    for (const [cat, list] of group(prods, (r) => r.category)) {
      const ok = list.filter((r) => r.verified).length;
      push(cat, {
        Category: cat,
        Reviews: list.length,
        Verified: ok,
        Unverified: list.length - ok,
        'Verified rate (%)': rate(ok, list.length) ?? 'No data',
      });
    }
    summary.Reviews = prods.length;
    summary['Verified rate'] = percent(rate(prods.filter((r) => r.verified).length, prods.length));
    note = 'Verified rate is verified reviews divided by the reviews in the selected cohort.';
  } else if (name === 'Category-wise Rating Report' || name === 'Brand-wise Rating Report') {
    const brand = name.startsWith('Brand');
    for (const [key, list] of group(prods.filter(isPublic), (r) =>
      brand ? r.brand : r.category,
    )) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      push(key, {
        [brand ? 'Brand' : 'Category']: key,
        Reviews: x.count,
        'Unique customers': unique(list),
        Average: x.rounded ?? 'No ratings',
        'Verified reviews': list.filter((r) => r.verified).length,
      });
    }
    summary.Groups = rows.length;
  } else if (name === 'Seller Rating Report') {
    for (const [key, list] of group(sell.filter(isPublic), (r) => r.store)) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      push(key, {
        Seller: key,
        Ratings: x.count,
        Average: x.rounded ?? 'No ratings',
        Communication: avg(list.map((r) => r.communication)) ?? 'No data',
        Fulfillment: avg(list.map((r) => r.fulfillment)) ?? 'No data',
        Accuracy: avg(list.map((r) => r.accuracy)) ?? 'No data',
        Service: avg(list.map((r) => r.service)) ?? 'No data',
      });
    }
    summary.Sellers = rows.length;
    note = 'Seller ratings come from seller feedback, not from product ratings.';
  } else if (name === 'Delivery Feedback Report') {
    for (const r of del)
      push(r.id, {
        Feedback: r.id,
        Order: r.orderId,
        Shipment: r.shipmentId,
        Partner: r.partner,
        Agent: r.agent || 'Carrier delivery',
        Rating: r.rating,
        Timeliness: r.timeliness ?? 'Not rated',
        Handling: r.handling ?? 'Not rated',
        Tags: r.tags.join('; '),
        Moderation: queueState(r),
        Submitted: localDay(r.submittedAt),
      });
    summary.Feedback = del.length;
    summary.Complaints = del.filter((r) => r.tags.some((t) => complaintTags.includes(t))).length;
    note =
      'Customer opinion only. On-time and failed delivery rates come from Shipping Management.';
  } else if (name === 'Shipping Partner Rating Report') {
    const live = del.filter(isPublic);
    for (const [key, list] of group(live, (r) => r.partner)) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      push('P-' + key, {
        Group: 'Partner',
        Name: key,
        Feedback: x.count,
        Average: x.rounded ?? 'No ratings',
        Timeliness: avg(list.map((r) => r.timeliness)) ?? 'No data',
        Handling: avg(list.map((r) => r.handling)) ?? 'No data',
        Complaints: list.filter((r) => r.tags.some((t) => complaintTags.includes(t))).length,
      });
    }
    for (const [key, list] of group(
      live.filter((r) => r.agentId),
      (r) => r.agent,
    )) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      push('A-' + key, {
        Group: 'Agent',
        Name: key,
        Feedback: x.count,
        Average: x.rounded ?? 'No ratings',
        Timeliness: avg(list.map((r) => r.timeliness)) ?? 'No data',
        Handling: avg(list.map((r) => r.handling)) ?? 'No data',
        Complaints: list.filter((r) => r.tags.some((t) => complaintTags.includes(t))).length,
      });
    }
    note = 'Agents are rated only on shipments that a platform delivery agent completed.';
  } else if (name === 'Moderation Performance Report') {
    const mine = s.decisions.filter((d) => inside(d.at, f));
    const subs = new Map(v.all.map((r) => [r.id, r]));
    for (const [action, list] of group<Decision>(mine, (d) => d.action)) {
      const hours = list
        .map(
          (d) =>
            (Date.parse(d.at) - Date.parse(subs.get(d.reviewId)?.submittedAt ?? d.at)) / 3_600_000,
        )
        .filter((x) => x >= 0);
      push(action, {
        Action: action,
        Decisions: list.length,
        'Records affected': new Set(list.map((d) => d.reviewId)).size,
        'Average hours from submission': hours.length
          ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10
          : 'No data',
      });
    }
    summary.Decisions = mine.length;
    summary['Waiting now'] = v.all.filter((r) =>
      ['Pending Review', 'Under Review', 'Escalated'].includes(queueState(r)),
    ).length;
    note = 'A rejection reason is stored with every decision. The star rating is never an input.';
  } else if (name === 'Reported Reviews Report') {
    for (const r of s.reports.filter(
      (x) => inside(x.createdAt, f) && (!f.status || x.status === f.status),
    ))
      push(r.id, {
        Report: r.id,
        Review: r.reviewId,
        Reason: r.reason,
        Severity: r.severity,
        Reporter: r.reporterType,
        Status: r.status,
        Outcome: r.outcome || 'Open',
        Created: localDay(r.createdAt),
      });
    summary.Reports = rows.length;
    summary['Distinct reviews'] = new Set(
      s.reports.filter((x) => inside(x.createdAt, f)).map((r) => r.reviewId),
    ).size;
    note = 'A report is an allegation. Many reports on one review do not prove a violation.';
  } else if (name === 'Review Media Report') {
    const byId = new Map(prods.map((r) => [r.id, r]));
    for (const m of s.media.filter((x) => byId.has(x.reviewId) && inside(x.uploadedAt, f)))
      push(m.id, {
        Media: m.id,
        Review: m.reviewId,
        Type: m.type,
        'Size (KB)': Math.round(m.size / 1024),
        Moderation: m.moderation,
        Visibility: m.visibility,
        Uploaded: localDay(m.uploadedAt),
      });
    summary.Files = rows.length;
    summary['Reviews with media'] = new Set(rows.map((r) => String(r.values.Review))).size;
  } else if (name === 'Review Reply Report') {
    const eligible = [...prods, ...sell].filter(
      (r) => r.moderation === 'Approved' && r.visibility === 'Published',
    );
    for (const r of s.replies.filter((x) => inside(x.createdAt, f)))
      push(r.id, {
        Reply: r.id,
        Review: r.reviewId,
        Author: r.author,
        Status: r.status,
        Moderation: r.moderation,
        Revisions: r.revisions.length,
        Created: localDay(r.createdAt),
      });
    const seller = eligible.filter((r) =>
      repliesOf(v, r.id).some((x) => x.status === 'Published' && x.author !== 'Admin'),
    );
    summary.Replies = rows.length;
    summary['Seller reply rate'] = percent(rate(seller.length, eligible.length));
    note =
      'Seller reply rate is published seller replies over published reviews that allow a reply.';
  } else if (name === 'Customer Satisfaction Report') {
    for (const store of new Set([...prods, ...sell, ...del].map((r) => r.store))) {
      const a = summarize(
        prods.filter((r) => r.store === store && isPublic(r)).map((r) => r.rating),
        p,
      );
      const b = summarize(
        sell.filter((r) => r.store === store && isPublic(r)).map((r) => r.rating),
        p,
      );
      const c = summarize(
        del.filter((r) => r.store === store && isPublic(r)).map((r) => r.rating),
        p,
      );
      const pick = (x: Summary) =>
        x.count >= MIN_SAMPLE ? (x.rounded as number) : 'Insufficient data';
      push(store, {
        Seller: store,
        'Product reviews': a.count,
        Product: pick(a),
        'Seller ratings': b.count,
        Seller_: pick(b),
        'Delivery feedback': c.count,
        Delivery: pick(c),
      });
    }
    for (const r of rows) {
      r.values['Seller rating'] = r.values.Seller_;
      delete r.values.Seller_;
    }
    note =
      'A score needs at least ' +
      MIN_SAMPLE +
      ' published ratings. Fewer is shown as insufficient data.';
  } else if (name === 'Low-rated Products Report') {
    for (const [id, list] of group(prods.filter(isPublic), (r) => r.productId)) {
      const x = summarize(
        list.map((r) => r.rating),
        p,
      );
      if (x.count < 2 || (x.average ?? 5) >= cutoff) continue;
      push(id, {
        Product: list[0].productName,
        SKU: list[0].sku,
        Seller: list[0].store,
        Reviews: x.count,
        Average: x.rounded ?? 'No ratings',
        '1 and 2 star': x.distribution[1] + x.distribution[2],
      });
    }
    summary.Products = rows.length;
    note = 'Products with at least two published reviews and an average below ' + cutoff + '.';
  } else {
    for (const r of prods.filter((x) => x.rewardId))
      push(r.id, {
        Review: r.id,
        Customer: anonymous(r),
        Rating: r.rating,
        Reward: r.rewardId,
        Disclosure: 'Incentivized',
        Submitted: localDay(r.submittedAt),
      });
    summary.Rewards = rows.length;
    note = s.settings.rewards
      ? 'Rewards do not depend on the rating.'
      : 'Review rewards are turned off in the settings.';
  }
  summary.Records = rows.length;
  const first = rows[0] ? Object.keys(rows[0].values)[0] : '';
  const result = finish(rows, summary, f, options, first, false);
  result.options.note = [note];
  result.options.reports = [...reportNames];
  return result;
}
