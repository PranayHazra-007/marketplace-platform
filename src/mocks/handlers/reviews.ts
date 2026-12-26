import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { endpoints, lists, publicSorts, type Action } from '@/modules/admin/reviews/shared/domain';
import { choicesFor, eligibilityFor, executeReview } from '../data/reviews-actions';
import {
  mediaDetail,
  productReviewSummary,
  publicReviews,
  replyDetail,
  reportDetail,
  reviewDetail,
  reviewHistory,
  reviewsConfig,
  reviewsQuery,
  sellerRatingSummary,
} from '../data/reviews-query';
import { readReviews } from '../data/reviews-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readReviews().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid review request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const read = (path: string, fn: (id: string, q: Record<string, string>) => unknown) =>
  http.get(base + path, ({ request, params }) =>
    serve(() => fn(String(params.id ?? params.reviewId), query(request))),
  );
const post = (path: string, fn: (body: never) => unknown) =>
  http.post(base + path, ({ request }) => serve(async () => fn((await request.json()) as never)));

export const reviewHandlers = [
  // Fixed paths come before 'reviews/:id'.
  ...Object.entries(lists)
    .filter(([section]) => section !== 'overview')
    .map(([section, path]) => read(path, (_, q) => reviewsQuery(section, q))),
  read('reviews/summary', (_, q) => reviewsQuery('overview', q)),
  read('reviews/analytics', (_, q) => reviewsQuery('overview', q)),
  read('reviews/choices', (_, q) => choicesFor(q.search ?? '', q.customerId)),
  read('reviews/public', (_, q) =>
    publicReviews({
      productId: q.productId,
      sort: publicSorts.find((x) => x === q.sort),
      skuId: q.skuId,
      page: Number(q.page) || 1,
    }),
  ),
  read('reviews', (_, q) => reviewsQuery('products', q)),
  read('reviews/:id/history', reviewHistory),
  read('reviews/:id', reviewDetail),
  read('products/:id/review-summary', productReviewSummary),
  read('seller-ratings/:id', reviewDetail),
  read('sellers/:id/rating-summary', sellerRatingSummary),
  read('delivery-feedback/:id', reviewDetail),
  read('review-moderation/:id', reviewDetail),
  read('review-reports/:id', reportDetail),
  read('review-media/:id', mediaDetail),
  read('review-replies/:id', replyDetail),
  read('review-settings', reviewsConfig),
  post('reviews/check-eligibility', eligibilityFor),
  post('reviews/:id/check', eligibilityFor),
  ...(Object.entries(endpoints) as [Action, [string, string]][]).map(([action, [method, path]]) =>
    http[method === 'POST' ? 'post' : 'patch'](base + path, ({ request, params }) =>
      serve(async () =>
        executeReview({ ...((await request.json()) as object), ...params, action }),
      ),
    ),
  ),
];
