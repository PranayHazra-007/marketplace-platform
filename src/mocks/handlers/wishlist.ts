import { http, delay, HttpResponse } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import { wishlist, WishlistError, inputs } from '../data/wishlist';
import type { Command } from '@/modules/customer/wishlist/model';
const root = env.apiBaseUrl + '/customer/wishlist';
async function serve(
  request: Request,
  action?: (body: unknown) => Command,
  shared?: string,
  count = false,
) {
  await delay(130);
  try {
    const command = action?.(await request.json().catch(() => null));
    const result = await wishlist(
      request.headers.get('X-Demo-Session'),
      request.headers.get('X-Device') === 'mobile',
      command,
      shared,
    );
    return HttpResponse.json(count ? { count: result.items.length } : result);
  } catch (e) {
    if (e instanceof WishlistError)
      return HttpResponse.json({ message: e.message }, { status: e.status });
    if (e instanceof z.ZodError && e.issues.every((i) => i.path.length < 2))
      return HttpResponse.json({ message: 'Invalid wishlist data.' }, { status: 422 });
    return HttpResponse.json(
      { message: 'Could not access wishlist storage. Please retry.' },
      { status: 503 },
    );
  }
}
export const wishlistHandlers = [
  http.get(root, ({ request }) => serve(request)),
  http.get(root + '/count', ({ request }) => serve(request, undefined, undefined, true)),
  http.post(root + '/items', ({ request }) =>
    serve(request, (b) => ({ type: 'add', ...inputs.add.parse(b) })),
  ),
  http.patch(root + '/items/:id', ({ request, params }) =>
    serve(request, (b) => ({
      type: 'replace',
      id: String(params.id),
      variantId: inputs.replace.parse(b).variantId ?? undefined,
    })),
  ),
  http.post(root + '/items/:id/undo', ({ request, params }) =>
    serve(request, () => ({ type: 'undo', id: String(params.id) })),
  ),
  http.delete(root + '/items/:id', ({ request, params }) =>
    serve(request, () => ({ type: 'remove', ids: [String(params.id)] })),
  ),
  http.post(root + '/items/bulk-remove', ({ request }) =>
    serve(request, (b) => ({ type: 'remove', ...inputs.remove.parse(b) })),
  ),
  http.delete(root + '/items', ({ request }) => serve(request, () => ({ type: 'clear' }))),
  http.post(root + '/merge', ({ request }) => serve(request, () => ({ type: 'merge' }))),
  http.patch(root + '/alerts', ({ request }) =>
    serve(request, (b) => ({ type: 'alerts', alerts: inputs.alerts.parse(b) })),
  ),
  http.post(root + '/share', ({ request }) => serve(request, () => ({ type: 'share' }))),
  http.delete(root + '/share/:id', ({ request, params }) =>
    serve(request, () => ({ type: 'revoke', id: String(params.id) })),
  ),
  http.get(env.apiBaseUrl + '/storefront/wishlist/shared/:shareId', ({ request, params }) =>
    serve(request, undefined, String(params.shareId)),
  ),
];
