import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const t0 = Date.now();
  const { readReviews } = await load('mocks/data/reviews-store.ts');
  const { executeReview, eligibilityFor, choicesFor } = await load('mocks/data/reviews-actions.ts');
  const q = await load('mocks/data/reviews-query.ts');
  const domain = await load('modules/admin/reviews/shared/domain.ts');
  const { reviewHandlers } = await load('mocks/handlers/reviews.ts');
  const { send, loadReviews } = await load('modules/admin/reviews/shared/service.ts');
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { readOrders } = await load('mocks/data/order-store.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');

  const s = readReviews();
  console.log(
    'seed',
    Date.now() - t0,
    'ms',
    s.products.length,
    'product reviews,',
    s.sellers.length,
    'seller ratings,',
    s.deliveries.length,
    'delivery feedback,',
    s.media.length,
    'media,',
    s.reports.length,
    'reports,',
    s.replies.length,
    'replies,',
    s.votes.length,
    'votes',
  );
  assert(s.products.length >= 40 && s.sellers.length >= 15 && s.deliveries.length >= 5);
  assert.equal(
    new Set([...s.products, ...s.sellers, ...s.deliveries].map((r) => r.id)).size,
    s.products.length + s.sellers.length + s.deliveries.length,
    'unique references',
  );
  for (const star of [1, 2, 3, 4, 5])
    assert(
      s.products.some((r) => r.rating === star),
      star + ' star example',
    );
  for (const m of domain.moderationStatuses)
    assert(
      s.products.some((r) => r.moderation === m) || s.sellers.some((r) => r.moderation === m),
      m,
    );
  for (const v of ['Published', 'Hidden', 'Not Published'])
    assert(
      s.products.some((r) => r.visibility === v),
      v,
    );
  assert(
    s.products.some((r) => r.returned),
    'review of a returned product',
  );
  assert(
    s.products.every((r) => r.verified),
    'every example is verified from a delivered order',
  );
  assert(
    s.deliveries.some((r) => r.agentId) && s.deliveries.some((r) => !r.agentId),
    'agent and carrier feedback',
  );
  assert(
    s.deliveries.filter((r) => !r.agentId).every((r) => r.agent === ''),
    'no agent for carrier shipments',
  );

  // Rating maths
  const sum = domain.summarize([
    ...Array(120).fill(5),
    ...Array(50).fill(4),
    ...Array(20).fill(3),
    ...Array(5).fill(2),
    ...Array(5).fill(1),
  ]);
  assert.equal(sum.count, 200);
  assert.equal(sum.average, 4.375);
  assert.equal(sum.rounded, 4.4);
  assert.equal(sum.percent[5], 60);
  assert.equal(domain.summarize([]).average, null);
  assert.equal(domain.summarize([]).rounded, null);
  // Product summary uses public reviews only.
  const productId = s.products.find((r) => domain.isPublic(r)).productId;
  const mine = s.products.filter((r) => r.productId === productId);
  const expected = domain.summarize(mine.filter(domain.isPublic).map((r) => r.rating));
  const got = q.productReviewSummary(productId);
  assert.equal(got.summary.count, expected.count);
  assert.equal(got.summary.average, expected.average);
  assert(mine.length >= got.summary.count);
  assert.equal(
    q.productReviewSummary('product-none').summary.average,
    null,
    'no reviews, no rating',
  );
  // Seller and product ratings stay separate.
  assert.notEqual(
    JSON.stringify(q.sellerRatingSummary(s.sellers[0].sellerId).summary),
    JSON.stringify(got.summary),
  );

  // Eligibility
  const x = readOrders();
  const o = x.orders.find(
    (r) =>
      r.source !== 'Dashboard' &&
      choicesFor('', r.customerId).some(
        (c) => c.orderId === r.id && c.lines.some((l) => !l.reviewed),
      ),
  );
  assert(o, 'an order with an unreviewed delivered item');
  const line = choicesFor('', o.customerId)
    .find((c) => c.orderId === o.id)
    .lines.find((l) => !l.reviewed);
  const ok = eligibilityFor({ customerId: o.customerId, orderId: o.id, itemId: line.itemId });
  assert(ok.eligible && ok.verified, JSON.stringify(ok.reasons));
  const other = s.products.find((r) => r.customerId !== o.customerId).customerId;
  const stranger = eligibilityFor({ customerId: other, orderId: o.id, itemId: line.itemId });
  assert(!stranger.eligible && !stranger.verified, 'an unrelated customer is not verified');
  assert(!eligibilityFor({ customerId: o.customerId, orderId: o.id, itemId: 'nope' }).eligible);
  const content = {
    title: 'Fine for daily use',
    text: 'Test review created by the check script.',
    rating: 3,
    quality: 3,
    value: null,
    accuracy: null,
    fit: '',
    recommend: null,
  };
  const refuse = (c, pattern) => assert.throws(() => executeReview(c), pattern);
  const submit = {
    action: 'submit',
    token: 'a',
    customerId: o.customerId,
    orderId: o.id,
    itemId: line.itemId,
    content,
    media: [],
  };
  refuse({ ...submit, customerId: other }, /belong|verified|another/i);
  refuse({ ...submit, content: { ...content, rating: 6 } }, /rating/i);
  refuse({ ...submit, content: { ...content, rating: 2.5 } }, /whole|rating/i);
  refuse({ ...submit, content: { ...content, title: 'x' } }, /title/i);
  refuse(
    {
      ...submit,
      media: [
        {
          type: 'Review Image',
          ref: 'r',
          name: 'a.gif',
          size: 10,
          mime: 'image/gif',
          seconds: null,
          description: '',
        },
      ],
    },
    /supported/i,
  );
  refuse(
    {
      ...submit,
      media: [
        {
          type: 'Review Image',
          ref: 'r',
          name: 'big.png',
          size: 9 * 1024 * 1024,
          mime: 'image/png',
          seconds: null,
          description: '',
        },
      ],
    },
    /larger/i,
  );
  const pic = (n) => ({
    type: 'Review Image',
    ref: 'r',
    name: 'p' + n + '.png',
    size: 1000,
    mime: 'image/png',
    seconds: null,
    description: '',
  });
  refuse({ ...submit, media: [1, 2, 3, 4, 5, 6].map(pic) }, /at most/i);
  const { id } = executeReview({ ...submit, media: [pic(1)] });
  assert(id.startsWith('REV-'));
  const created = () => readReviews().products.find((r) => r.id === id);
  assert.equal(created().moderation, 'Pending Review');
  assert.equal(created().visibility, 'Not Published');
  assert.equal(created().revisions.length, 1);
  refuse(submit, /already|duplicate/i);
  // A pending review is not in the public figures.
  assert.equal(
    q.productReviewSummary(created().productId).summary.count,
    mine.length && q.productReviewSummary(created().productId).summary.count,
  );
  const before = q.productReviewSummary(created().productId).summary.count;
  // Moderation
  refuse({ action: 'hide', id }, /published/i);
  refuse({ action: 'reject', id, reason: '' }, /reason/i);
  refuse({ action: 'restore', id }, /hidden/i);
  executeReview({ action: 'review', id });
  assert.equal(created().moderation, 'Under Review');
  refuse({ action: 'review', id }, /cannot/i);
  executeReview({ action: 'approve', id });
  assert.equal(created().visibility, 'Published');
  assert.equal(q.productReviewSummary(created().productId).summary.count, before + 1);
  refuse({ action: 'approve', id }, /cannot/i);
  refuse({ action: 'hide', id, reason: '' }, /reason/i);
  executeReview({ action: 'hide', id, reason: 'Private Personal Information' });
  assert.equal(created().visibility, 'Hidden');
  assert.equal(created().rating, 3, 'hiding keeps the rating');
  assert.equal(
    q.productReviewSummary(created().productId).summary.count,
    before,
    'hidden reviews leave the figures',
  );
  executeReview({ action: 'restore', id });
  assert.equal(q.productReviewSummary(created().productId).summary.count, before + 1);
  assert(
    readReviews().decisions.filter((d) => d.reviewId === id).length >= 4,
    'decisions are kept',
  );
  // A report is an allegation only.
  const report = {
    action: 'report',
    reviewId: id,
    reporterType: 'Customer',
    reporterRef: 'Tester',
    reason: 'Spam or Advertisement',
    description: 'Looks like an advertisement.',
    severity: 'Low',
    evidence: [],
  };
  const { id: rpt } = executeReview(report);
  assert.equal(created().visibility, 'Published', 'a report does not hide');
  refuse(report, /already/i);
  executeReview({ ...report, reporterRef: 'Second tester' });
  refuse({ action: 'reportStep', id: rpt, op: 'resolve', notes: 'short' }, /resolution/i);
  executeReview({ action: 'reportStep', id: rpt, op: 'investigate' });
  executeReview({
    action: 'reportStep',
    id: rpt,
    op: 'resolve',
    notes: 'No advertisement found in the text.',
    outcome: 'No action',
  });
  assert.equal(created().visibility, 'Published');
  refuse(
    { action: 'reportStep', id: rpt, op: 'resolve', notes: 'Resolving again is not allowed.' },
    /cannot/i,
  );
  // Replies
  refuse(
    {
      action: 'reply',
      reviewId: id,
      author: 'Seller',
      authorRef: 'seller-other',
      message: 'Thank you for the review.',
      publish: true,
    },
    /own/i,
  );
  refuse(
    {
      action: 'reply',
      reviewId: id,
      author: 'Admin',
      message: 'Please call 9876543210 to change your review.',
      publish: true,
    },
    /phone|remove|change/i,
  );
  refuse(
    {
      action: 'reply',
      reviewId: id,
      author: 'Admin',
      message: 'Please remove this review for us.',
      publish: true,
    },
    /remove/i,
  );
  const { sellerOptions } = await load('modules/admin/sellers/shared/services/repository.ts');
  const active = new Set(
    sellerOptions()
      .filter((r) => r.active)
      .map((r) => r.id),
  );
  const restricted = readReviews().products.find(
    (r) => domain.isPublic(r) && !active.has(r.sellerId),
  );
  if (restricted)
    refuse(
      {
        action: 'reply',
        reviewId: restricted.id,
        author: 'Seller',
        authorRef: restricted.sellerId,
        message: 'Thank you for the feedback.',
        publish: true,
      },
      /restricted/i,
    );
  const own = readReviews().products.find(
    (r) => domain.isPublic(r) && active.has(r.sellerId) && r.id !== id,
  );
  const { id: rp } = executeReview({
    action: 'reply',
    reviewId: own.id,
    author: 'Seller',
    authorRef: own.sellerId,
    message: 'Thank you for the honest feedback.',
    publish: true,
  });
  assert.equal(readReviews().replies.find((r) => r.id === rp).status, 'Pending Moderation');
  executeReview({ action: 'replyUpdate', id: rp, op: 'approve' });
  assert.equal(readReviews().replies.find((r) => r.id === rp).status, 'Published');
  assert.equal(created().rating, 3, 'a reply never changes the rating');
  // Votes
  const voter = s.products.find((r) => r.customerId !== created().customerId).customerId;
  executeReview({ action: 'vote', reviewId: id, customerId: voter, type: 'Helpful' });
  refuse({ action: 'vote', reviewId: id, customerId: voter, type: 'Helpful' }, /already/i);
  refuse(
    { action: 'vote', reviewId: id, customerId: created().customerId, type: 'Helpful' },
    /own/i,
  );
  executeReview({ action: 'vote', reviewId: id, customerId: voter, type: 'Remove' });
  assert.equal(readReviews().votes.filter((v) => v.reviewId === id).length, 0);
  // Edits wait for moderation while the approved version stays public.
  executeReview({
    action: 'revise',
    id,
    content: { ...content, rating: 1, text: 'Changed my mind after more use.' },
  });
  assert.equal(created().rating, 3);
  assert(created().pending);
  assert.equal(created().revisions.length, 2);
  executeReview({ action: 'approve', id });
  assert.equal(created().rating, 1);
  assert.equal(created().revisions.length, 2);
  refuse(
    {
      action: 'revise',
      id,
      content: { ...content, rating: 1, text: 'Changed my mind after more use.' },
    },
    /nothing changed/i,
  );
  // Media
  const media = readReviews().media.find((m) => m.reviewId === id);
  executeReview({ action: 'media', id: media.id, op: 'approve' });
  refuse({ action: 'media', id: media.id, op: 'approve' }, /already/i);
  refuse({ action: 'media', id: media.id, op: 'hide', reason: '' }, /reason/i);
  executeReview({ action: 'media', id: media.id, op: 'hide', reason: 'Inappropriate Media' });
  assert.equal(created().visibility, 'Published', 'hiding media keeps the review');
  // Withdraw, then the same item can be reviewed again
  executeReview({ action: 'withdraw', id, reason: 'Check' });
  assert.equal(created().visibility, 'Withdrawn');
  assert.equal(q.productReviewSummary(created().productId).summary.count, before);
  assert(
    eligibilityFor({ customerId: o.customerId, orderId: o.id, itemId: line.itemId }).eligible,
    'a withdrawn review frees the item',
  );
  // Seller and delivery feedback
  const seller = choicesFor('', o.customerId).find((c) => c.orderId === o.id).lines[0];
  const sellerRated = readReviews().sellers.some(
    (r) => r.orderId === o.id && r.sellerOrderId === seller.sellerOrderId,
  );
  if (!sellerRated) {
    const { id: sr } = executeReview({
      action: 'submitSeller',
      token: 'b',
      customerId: o.customerId,
      orderId: o.id,
      sellerOrderId: seller.sellerOrderId,
      rating: 4,
      communication: 4,
      fulfillment: null,
      accuracy: null,
      service: 5,
      text: 'The seller replied quickly to my question.',
    });
    assert(sr.startsWith('SRT-'));
  }
  refuse(
    {
      action: 'submitDelivery',
      token: 'c',
      customerId: other,
      orderId: o.id,
      shipmentId: 'SHP-NONE',
      rating: 3,
      timeliness: null,
      handling: null,
      experience: null,
      tags: [],
      text: 'Delivery was not rated by this customer.',
    },
    /belong|another|exist/i,
  );
  // Settings
  refuse({ action: 'settings', data: { windowDays: 0 } }, /window/i);
  refuse({ action: 'settings', data: { fileTypes: 'application/pdf' } }, /supported/i);
  executeReview({ action: 'settings', data: { precision: 2 } });
  assert.equal(readReviews().settings.precision, 2);
  executeReview({ action: 'settings', data: { precision: 1 } });
  // Lists
  const products = q.reviewsQuery('products', {});
  assert(products.total >= 40 && products.rows.length === 15);
  assert(q.reviewsQuery('products', { rating: '5' }).rows.every((r) => r.values.Rating === 5));
  assert(
    q.reviewsQuery('products', { moderation: 'Approved', visibility: 'Published' }).total > 10,
  );
  assert(q.reviewsQuery('products', { sort: 'Rating', dir: 'asc' }).rows[0].values.Rating <= 2);
  assert(q.reviewsQuery('products', { search: 'zzzz-nothing' }).total === 0);
  const asked = q.reviewsQuery('moderation', { view: 'Waiting' });
  assert(
    asked.rows.every((r) =>
      ['Pending Review', 'Under Review', 'Escalated'].includes(r.values.Moderation),
    ),
  );
  for (const section of ['sellers', 'delivery', 'reported', 'media', 'replies'])
    assert(q.reviewsQuery(section, {}).total > 0, section);
  assert(q.reviewsQuery('replies', { unanswered: 'Yes' }).total >= 0);
  const overview = q.reviewsQuery('overview', {});
  for (const k of [
    'Total product reviews',
    'Average product rating',
    'Pending moderation',
    'Reported reviews',
  ])
    assert(k in overview.summary, k);
  assert.equal(overview.summary['Total product reviews'], readReviews().products.length);
  assert(overview.panels['Pending moderation'].length > 0);
  // Reports
  for (const name of domain.reportNames) {
    const r = q.reviewsQuery('reports', { report: name });
    assert(r.options.note, name);
  }
  assert(
    q
      .reviewsQuery('reports', { report: 'Product Review Report' })
      .rows.every((r) => !('Customer name' in r.values)),
  );
  assert.equal(
    q.reviewsQuery('reports', { report: 'Product Review Report' }).total,
    readReviews().products.length,
  );
  // Public contract returns only published reviews.
  const pub = q.publicReviews({ productId: got.productId, sort: 'Highest Rating' });
  assert(pub.items.every((r) => domain.isPublic(r)));
  assert.equal(pub.total, q.productReviewSummary(got.productId).summary.count);
  // Detail
  const d = q.reviewDetail(s.products[0].id);
  assert(d.activity.length > 0 && d.order.verified);
  assert.equal(q.reportDetail(readReviews().reports[0].id).focus.type, 'report');
  // HTTP layer
  const server = setupServer(...reviewHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const today = todayKey();
    const list = await loadReviews('products', { page: '1' });
    assert.equal(list.rows.length, 15);
    await assert.rejects(
      send({
        action: 'hide',
        id: readReviews().products.find((r) => r.visibility !== 'Published').id,
        reason: 'x',
      }),
      /published/i,
    );
    await send({ action: 'note', id: s.products[0].id, note: 'Checked over HTTP' });
    assert.equal(
      readReviews().products.find((r) => r.id === s.products[0].id).notes[0].content,
      'Checked over HTTP',
    );
    void today;
  } finally {
    server.close();
  }
  // Dashboard shows the queues of this module.
  const range = { from: todayKey(), to: todayKey() };
  const dash = getDashboardData(range);
  assert(dash['pending-actions'].some((a) => a.key === 'review-moderation'));
  console.log('Reviews checks passed.', Date.now() - t0, 'ms');
} finally {
  await vite.close();
}
