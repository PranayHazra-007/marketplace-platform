import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { check } from '@/modules/admin/orders/shared/domain';
import { endpoints, lists, saved, type Command } from '@/modules/admin/shipping/shared/domain';
import { executeShipping } from '../data/shipping-actions';
import {
  assignmentDetail,
  checkDelivery,
  fulfillments,
  partnerDetail,
  pickupDetail,
  rtoDetail,
  shipmentDetail,
  shippingConfig,
  shippingQuery,
} from '../data/shipping-query';
import { readShipping } from '../data/shipping-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readShipping().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid shipping request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const read = (path: string, fn: (id: string) => unknown) =>
  http.get(base + path, ({ params }) => serve(() => fn(String(params.id))));
const found = <T extends { id: string }>(rows: T[], id: string) => {
  const row = rows.find((x) => x.id === id);
  check(row, 'Record not found.');
  return row;
};
const params = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const post = (path: string, fn: (body: unknown) => unknown) =>
  http.post(base + path, ({ request }) => serve(async () => fn(await request.json())));

export const shippingHandlers = [
  ...Object.entries({ ...lists, summary: 'shipping/summary' }).map(([section, path]) =>
    http.get(base + path, ({ request }) =>
      serve(() =>
        section === 'summary'
          ? shippingQuery('overview', params(request)).summary
          : shippingQuery(section, params(request)),
      ),
    ),
  ),
  http.get(base + 'shipping/fulfillments', ({ request }) =>
    serve(() => {
      const { search, order } = params(request);
      return fulfillments(search, order);
    }),
  ),
  read('shipping-settings', shippingConfig),
  read('shipments/:id/history', (id) => shipmentDetail(id).activity),
  read('shipments/:id/tracking', (id) => shipmentDetail(id).shipment.events),
  read('shipments/:id', shipmentDetail),
  read('failed-deliveries/:id', shipmentDetail),
  read('shipping-partners/:id', partnerDetail),
  read('shipping-zones/:id', (id) => found(readShipping().zones, id)),
  read('shipping-serviceability/:id', (id) => found(readShipping().rules, id)),
  read('shipping-rates/:id', (id) => found(readShipping().rates, id)),
  read('shipping-pickups/:id', pickupDetail),
  read('delivery-assignments/:id', assignmentDetail),
  read('rto-shipments/:id', rtoDetail),
  post('shipping-serviceability/check', checkDelivery),
  post('shipping-rates/calculate', checkDelivery),
  ...(Object.entries(endpoints) as [Command['action'], (typeof endpoints)['settings']][]).map(
    ([action, [method, path]]) =>
      http[method === 'POST' ? 'post' : 'patch'](base + path, ({ request, params }) =>
        serve(async () =>
          executeShipping({ ...((await request.json()) as object), ...params, action }),
        ),
      ),
  ),
  ...saved.map((action) =>
    http.patch(base + endpoints[action][1] + '/:id', ({ request, params }) =>
      serve(async () => {
        const { data } = (await request.json()) as { data: object };
        return executeShipping({ action, data: { ...data, id: String(params.id) } });
      }),
    ),
  ),
];
