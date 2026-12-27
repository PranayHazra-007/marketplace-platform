import { http, delay, HttpResponse } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import { CartError } from '../data/cart';
import { addresses, checkout, startCheckout } from '../data/checkout';
import { addressInput, intentSchema } from '@/modules/customer/checkout/model';
const base = env.apiBaseUrl + '/customer';
const root = base + '/checkout/session';
const byId = root + '/:id';
async function reply(fn: () => unknown) {
  await delay(120);
  try {
    return HttpResponse.json((await fn()) as object, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const status = e instanceof CartError ? e.status : e instanceof z.ZodError ? 422 : 503;
    return HttpResponse.json(
      {
        message:
          e instanceof CartError
            ? e.message
            : status === 422
              ? 'Check the submitted checkout details.'
              : 'Checkout could not be loaded. Please retry.',
      },
      { status },
    );
  }
}
const token = (r: Request) => r.headers.get('X-Demo-Session');
const access = (r: Request) =>
  [
    token(r),
    z.uuid().parse(r.headers.get('X-Checkout-Browser')),
    r.headers.get('X-Device') === 'mobile',
  ] as const;
const address = z.object({
  address: addressInput,
  email: z.email().max(160),
  notes: z.string().trim().max(400),
  billing: addressInput.optional(),
});
type Action = Parameters<typeof checkout>[4];
const handle = (r: Request, id: unknown, action?: Action) =>
  checkout(String(id), ...access(r), action);
export const checkoutHandlers = [
  http.post(root, ({ request }) =>
    reply(async () => startCheckout(intentSchema.parse(await request.json()), ...access(request))),
  ),
  http.get(byId, ({ request, params }) => reply(() => handle(request, params.id))),
  http.patch(byId, ({ request, params }) =>
    reply(async () => {
      const a = z
        .discriminatedUnion('type', [
          z.object({ type: z.literal('claim') }),
          z.object({ type: z.literal('ack'), quote: z.string().max(50000) }),
        ])
        .parse(await request.json());
      return handle(request, params.id, a);
    }),
  ),
  http.delete(byId, ({ request, params }) =>
    reply(() => handle(request, params.id, { type: 'delete' })),
  ),
  ...['validate', 'recalculate'].map((path) =>
    http.post(byId + '/' + path, ({ request, params }) =>
      reply(() => handle(request, params.id, { type: 'validate' })),
    ),
  ),
  http.post(byId + '/address', ({ request, params }) =>
    reply(async () =>
      handle(request, params.id, { type: 'address', ...address.parse(await request.json()) }),
    ),
  ),
  http.post(byId + '/billing-address', ({ request, params }) =>
    reply(async () =>
      handle(request, params.id, {
        type: 'billing',
        ...z.object({ billing: addressInput.optional() }).parse(await request.json()),
      }),
    ),
  ),
  http.get(base + '/addresses', ({ request }) => reply(() => addresses(token(request)))),
  http.post(base + '/addresses', ({ request }) =>
    reply(async () =>
      addresses(token(request), {
        method: 'save',
        value: addressInput.parse(await request.json()),
      }),
    ),
  ),
  http.patch(base + '/addresses/:id', ({ request, params }) =>
    reply(async () =>
      addresses(token(request), {
        method: 'save',
        id: String(params.id),
        value: addressInput.parse(await request.json()),
      }),
    ),
  ),
  http.delete(base + '/addresses/:id', ({ request, params }) =>
    reply(() => addresses(token(request), { method: 'delete', id: String(params.id) })),
  ),
  http.post(byId + '/serviceability', ({ request, params }) =>
    reply(() => handle(request, params.id)),
  ),
  http.get(byId + '/shipping-methods', ({ request, params }) =>
    reply(() => handle(request, params.id)),
  ),
  http.post(byId + '/shipping-method', ({ request, params }) =>
    reply(async () =>
      handle(request, params.id, {
        type: 'method',
        ...z.object({ group: z.uuid(), method: z.string().min(1) }).parse(await request.json()),
      }),
    ),
  ),
  http.post(byId + '/coupons/apply', ({ request, params }) =>
    reply(async () => {
      await handle(request, params.id);
      const { code } = z
        .object({ code: z.string().trim().min(1).max(64).toUpperCase() })
        .parse(await request.json());
      throw new CartError('No published coupon is available for ' + code + '.', 422);
    }),
  ),
  http.delete(byId + '/coupons/:code', ({ request, params }) =>
    reply(() => handle(request, params.id)),
  ),
  http.get(byId + '/summary', ({ request, params }) => reply(() => handle(request, params.id))),
  http.post(byId + '/prepare-payment', ({ request, params }) =>
    reply(() => handle(request, params.id, { type: 'prepare' })),
  ),
];
