import { http, delay, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { settings } from '@/modules/admin/warehouses/shared/services/repository';
import type { Command } from '@/modules/admin/orders/shared/domain';
import { orderDetail, orderQuery } from '../data/order-query';
import { readOrders } from '../data/order-store';
import { catalog, quote } from '../data/order-catalog';
import { execute } from '../data/order-actions';
import { readPromotions } from '../data/promotion-store';
const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  await delay(130);
  try {
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    return HttpResponse.json(
      { message: e instanceof Error ? e.message : 'Invalid request' },
      { status: 422 },
    );
  }
}
/** Promotion examples must exist before an order transaction starts, because they create orders. */
const ready = () => void readPromotions();
const lists = {
  'orders/summary': 'overview',
  'orders/analytics': 'overview',
  'orders/pending': 'pending',
  orders: 'list',
  'seller-orders': 'seller-orders',
  'order-fulfillment': 'fulfillment',
  'order-cancellations': 'cancellations',
  'order-exceptions': 'exceptions',
  'order-reports': 'reports',
};
export const orderHandlers = [
  ...Object.entries(lists).map(([path, section]) =>
    http.get(base + path, ({ request }) =>
      serve(() => orderQuery(section, Object.fromEntries(new URL(request.url).searchParams))),
    ),
  ),
  http.get(base + 'order-settings', () =>
    serve(() => ({ settings: readOrders().settings, warehouse: settings() })),
  ),
  http.get(base + 'orders/catalog', () => serve(catalog)),
  http.post(base + 'orders/quote', ({ request }) =>
    serve(async () => {
      ready();
      return quote((await request.json()) as Parameters<typeof quote>[0], readOrders().settings);
    }),
  ),
  ...[
    'orders',
    'seller-orders',
    'order-fulfillment',
    'order-cancellations',
    'order-exceptions',
  ].map((path) =>
    http.get(base + path + '/:id', ({ params }) => serve(() => orderDetail(String(params.id)))),
  ),
  ...(['notes', 'history'] as const).map((k) =>
    http.get(base + 'orders/:id/' + k, ({ params }) =>
      serve(() => orderDetail(String(params.id))[k === 'notes' ? k : 'events']),
    ),
  ),
  http.post(base + 'orders', ({ request }) =>
    serve(async () => {
      ready();
      return execute({
        action: 'create',
        draft: (await request.json()) as Extract<Command, { action: 'create' }>['draft'],
      });
    }),
  ),
  http.patch(base + 'order-settings', ({ request }) =>
    serve(async () =>
      execute({
        action: 'settings',
        settings: (await request.json()) as ReturnType<typeof readOrders>['settings'],
      }),
    ),
  ),
  ...Object.entries({
    'orders/:id/notes': 'note',
    'order-notes/:noteId': 'note',
    'order-cancellations': 'cancel',
    'order-exceptions': 'exception',
    'order-exceptions/:id': 'update',
    'order-exceptions/:id/resolve': 'resolve',
    'order-fulfillment/:id/create-outbound': 'allocate',
    ...Object.fromEntries(
      ['confirm', 'allocate', 'hold', 'release-hold', 'paid'].map((a) => ['orders/:id/' + a, a]),
    ),
    ...Object.fromEntries(
      ['approve', 'reject', 'review'].map((a) => ['order-cancellations/:id/' + a, a]),
    ),
    ...Object.fromEntries(
      ['pick', 'pack', 'ready', 'dispatch', 'transit', 'out', 'deliver', 'fail'].map((a) => [
        'order-fulfillment/:id/' + a,
        a,
      ]),
    ),
  }).map(([path, action]) =>
    (path.startsWith('order-notes') || path === 'order-exceptions/:id' ? http.patch : http.post)(
      base + path,
      ({ request, params }) =>
        serve(async () => {
          const body = await request.text();
          const batch = (path.startsWith('orders/') && action !== 'note') || action === 'allocate';
          const data = body ? JSON.parse(body) : {};
          delete data.ids;
          return execute({ ...data, action, ...(batch ? { ids: [params.id] } : params) });
        }),
    ),
  ),
  http.post(base + 'orders/bulk/actions', ({ request }) =>
    serve(async () => {
      const cmd = (await request.json()) as Command;
      if (!('ids' in cmd) || !['confirm', 'hold', 'allocate'].includes(cmd.action))
        throw Error('Invalid bulk operation');
      return execute(cmd);
    }),
  ),
];
