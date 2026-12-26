import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { endpoints, lists, type Command } from '@/modules/admin/payments/shared/domain';
import { check } from '@/modules/admin/orders/shared/domain';
import { executePayment } from '../data/payment-actions';
import { batchDetail, paymentConfig, paymentDetail, paymentQuery } from '../data/payment-query';
import { readPayments } from '../data/payment-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readPayments().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid payment request';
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
export const paymentHandlers = [
  ...Object.entries({ ...lists, summary: 'payments/summary' }).map(([section, path]) =>
    http.get(base + path, ({ request }) =>
      serve(() => {
        const result = paymentQuery(
          section === 'summary' ? 'overview' : section === 'payments' ? 'transactions' : section,
          Object.fromEntries(new URL(request.url).searchParams),
        );
        return section === 'summary' ? result.summary : result;
      }),
    ),
  ),
  read('payment-settings', paymentConfig),
  read('payment-providers', () => readPayments().providers),
  read('payments/:id/attempts', (id) => paymentDetail(id).attempts),
  read('payments/:id/activity', (id) => paymentDetail(id).events),
  ...['payments/:id', 'payment-transactions/:id', 'cod-collections/:id', 'wallet-payments/:id'].map(
    (path) => read(path, paymentDetail),
  ),
  read('payment-methods/:id', (id) => found(readPayments().methods, id)),
  read('payment-reconciliations/:id', batchDetail),
  read('payment-disputes/:id', (id) => found(readPayments().disputes, id)),
  ...(Object.entries(endpoints) as [Command['action'], (typeof endpoints)['settings']][]).map(
    ([action, [method, path]]) =>
      http[method === 'POST' ? 'post' : 'patch'](base + path, ({ request, params }) =>
        serve(async () =>
          executePayment({ ...((await request.json()) as object), ...params, action }),
        ),
      ),
  ),
  http.patch(base + 'payment-methods/:id', ({ request, params }) =>
    serve(async () => {
      const { data } = (await request.json()) as Extract<Command, { action: 'method' }>;
      return executePayment({ action: 'method', data: { ...data, id: String(params.id) } });
    }),
  ),
];
