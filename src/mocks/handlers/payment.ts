import { http, delay, HttpResponse } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import { CartError } from '../data/cart';
import {
  begin,
  eligible,
  initiation,
  orderConfirmation,
  paymentSession,
  progress,
  readPayment,
  reconcile,
  retry,
} from '../data/payment';
const root = env.apiBaseUrl + '/customer';
const pay = root + '/payments';
function access(request: Request) {
  return {
    token: request.headers.get('X-Demo-Session'),
    browser: z.uuid().parse(request.headers.get('X-Checkout-Browser')),
    mobile: request.headers.get('X-Device') === 'mobile',
  };
}
async function serve(fn: () => unknown) {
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
              ? 'Check the mock payment input.'
              : 'Payment service unavailable. Try again.',
      },
      { status },
    );
  }
}
export const paymentHandlers = [
  http.get(root + '/checkout/:id/payment-methods', ({ request, params }) =>
    serve(() => eligible(String(params.id), access(request))),
  ),
  http.post(pay + '/session', ({ request }) =>
    serve(async () =>
      paymentSession(
        z.object({ checkoutId: z.uuid() }).parse(await request.json()).checkoutId,
        access(request),
      ),
    ),
  ),
  http.get(pay + '/session/:id', ({ request, params }) =>
    serve(() => readPayment(String(params.id), access(request))),
  ),
  http.post(pay + '/session/:id/initiate', ({ request, params }) =>
    serve(async () =>
      begin(String(params.id), initiation.parse(await request.json()), access(request)),
    ),
  ),
  http.get(pay + '/attempts/:id', ({ request, params }) =>
    serve(() => progress(String(params.id), access(request), 'read')),
  ),
  http.get(pay + '/attempts/:id/status', ({ request, params }) =>
    serve(() => progress(String(params.id), access(request))),
  ),
  http.post(pay + '/attempts/:id/retry', ({ request, params }) =>
    serve(async () =>
      retry(String(params.id), initiation.parse(await request.json()), access(request)),
    ),
  ),
  http.post(pay + '/attempts/:id/cancel', ({ request, params }) =>
    serve(() => progress(String(params.id), access(request), 'cancel')),
  ),
  http.post(pay + '/attempts/:id/resolve', ({ request, params }) =>
    serve(async () => {
      if (!import.meta.env.DEV) throw new CartError('Simulation unavailable.', 403);
      const { outcome } = z
        .object({ outcome: z.enum(['success', 'failed']) })
        .parse(await request.json());
      return progress(
        String(params.id),
        access(request),
        outcome === 'success' ? 'resolve-success' : 'resolve-failed',
      );
    }),
  ),
  http.post(root + '/checkout/:id/place-order', ({ request, params }) =>
    serve(() => reconcile(String(params.id), access(request))),
  ),
  http.get(root + '/orders/:id/confirmation', ({ request, params }) =>
    serve(() => orderConfirmation(String(params.id), access(request))),
  ),
];
