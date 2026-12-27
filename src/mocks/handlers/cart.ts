import { http, delay, HttpResponse } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import { cart, CartError, id, quantity } from '../data/cart';
import type { Command } from '@/modules/customer/cart/model';
const root = env.apiBaseUrl + '/customer/cart';
const add = z.object({ productId: id, variantId: id.optional(), quantity }).strict();
const patch = z
  .object({ variantId: id.optional(), quantity: quantity.optional() })
  .strict()
  .refine((x) => Object.keys(x).length > 0);
const ids = z.array(z.uuid()).min(1).max(200);
async function serve(
  request: Request,
  action?: (body: unknown) => Command,
  mode?: 'count' | 'checkout' | 'saved',
  buy = false,
) {
  await delay(120);
  try {
    const body = action || buy ? await request.json().catch(() => null) : null;
    return HttpResponse.json(
      await cart(
        request.headers.get('X-Demo-Session'),
        request.headers.get('X-Device') === 'mobile',
        action?.(body),
        buy ? add.parse(body) : undefined,
        mode,
      ),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const status =
      error instanceof CartError ? error.status : error instanceof z.ZodError ? 422 : 503;
    return HttpResponse.json(
      {
        message:
          error instanceof CartError
            ? error.message
            : status === 422
              ? 'Invalid cart data.'
              : 'Cart storage is unavailable. Please retry.',
      },
      { status },
    );
  }
}
export const cartHandlers = [
  http.get(root, ({ request }) => serve(request)),
  http.get(root + '/count', ({ request }) => serve(request, undefined, 'count')),
  http.get(root + '/saved-for-later', ({ request }) => serve(request, undefined, 'saved')),
  http.post(root + '/items', ({ request }) =>
    serve(request, (b) => ({ type: 'add', ...add.parse(b) })),
  ),
  http.patch(root + '/items/:id', ({ request, params }) =>
    serve(request, (b) => ({ type: 'edit', id: String(params.id), ...patch.parse(b) })),
  ),
  http.delete(root + '/items/:id', ({ request, params }) =>
    serve(request, () => ({ type: 'remove', ids: [String(params.id)] })),
  ),
  http.post(root + '/items/bulk-remove', ({ request }) =>
    serve(request, (b) => ({ type: 'remove', ids: z.object({ ids }).parse(b).ids })),
  ),
  http.delete(root + '/items', ({ request }) => serve(request, () => ({ type: 'clear' }))),
  http.post(root + '/merge', ({ request }) => serve(request, () => ({ type: 'merge' }))),
  http.post(root + '/validate', ({ request }) => serve(request, () => ({ type: 'validate' }))),
  http.post(root + '/selection', ({ request }) =>
    serve(request, (b) => ({
      type: 'select',
      ...z.object({ ids, selected: z.boolean() }).parse(b),
    })),
  ),
  http.post(root + '/saved-for-later', ({ request }) =>
    serve(request, (b) => ({ type: 'save', id: z.object({ id: z.uuid() }).parse(b).id })),
  ),
  http.post(root + '/saved-for-later/:id/restore', ({ request, params }) =>
    serve(request, () => ({ type: 'restore', id: String(params.id) })),
  ),
  http.delete(root + '/saved-for-later/:id', ({ request, params }) =>
    serve(request, () => ({ type: 'discard', id: String(params.id) })),
  ),
  http.post(root + '/estimate', ({ request }) =>
    serve(request, (b) => ({
      type: 'estimate',
      pin: z.object({ pin: z.string().regex(/^[1-9][0-9]{5}$/) }).parse(b).pin,
    })),
  ),
  http.post(root + '/coupons/apply', ({ request }) =>
    serve(request, (b) => ({
      type: 'coupon',
      code: z.object({ code: z.string().trim().min(1).max(64).toUpperCase() }).parse(b).code,
    })),
  ),
  http.delete(root + '/coupons/:code', ({ request }) => serve(request)),
  http.post(root + '/prepare-checkout', ({ request }) => serve(request, undefined, 'checkout')),
  http.post(root + '/prepare-buy-now', ({ request }) =>
    serve(request, undefined, 'checkout', true),
  ),
];
