import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import {
  calculateSchema,
  endpoints,
  lists,
  type Command,
} from '@/modules/admin/returns-refunds/shared/domain';
import { eligibility, executeReturn, refundQuote } from '../data/returns-actions';
import {
  orderChoices,
  pickupOptions,
  policyDetail,
  refundDetail,
  replacementOptions,
  returnDetail,
  returnPartners,
  returnsConfig,
  returnsQuery,
} from '../data/returns-query';
import { readReturns } from '../data/returns-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readReturns().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid return request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const read = (path: string, fn: (id: string, q: Record<string, string>) => unknown) =>
  http.get(base + path, ({ request, params }) =>
    serve(() => fn(String(params.id), query(request))),
  );
const post = (path: string, fn: (body: unknown) => unknown) =>
  http.post(base + path, ({ request }) => serve(async () => fn(await request.json())));

export const returnHandlers = [
  // Fixed paths come before 'returns/:id'.
  ...Object.entries(lists).map(([section, path]) => read(path, (_, q) => returnsQuery(section, q))),
  read('returns/summary', (_, q) => returnsQuery('overview', q).summary),
  read('returns/orders', (_, q) => orderChoices(q.search, q.order)),
  read('returns/pickup-options', (_, q) => pickupOptions(q.order, q.warehouse)),
  read('returns/:id/history', (id) => returnDetail(id).activity),
  read('returns/:id/partners', (id, q) => returnPartners(id, q.warehouse, q.reverse !== 'No')),
  read('returns/:id/replacements', replacementOptions),
  read('returns/:id', returnDetail),
  read('reverse-pickups/:id', returnDetail),
  read('return-inspections/:id', returnDetail),
  read('replacements/:id', returnDetail),
  read('refund-requirements/:id', refundDetail),
  read('refund-transactions/:id', refundDetail),
  read('seller-return-adjustments/:id', returnDetail),
  read('return-disputes/:id', returnDetail),
  read('return-policies/:id', policyDetail),
  read('return-settings', returnsConfig),
  post('returns/check-eligibility', eligibility),
  post('refunds/calculate', (body) => refundQuote(calculateSchema.parse(body))),
  ...(Object.entries(endpoints) as [Command['action'], (typeof endpoints)['settings']][]).map(
    ([action, [method, path]]) =>
      http[method === 'POST' ? 'post' : 'patch'](base + path, ({ request, params }) =>
        serve(async () =>
          executeReturn({ ...((await request.json()) as object), ...params, action }),
        ),
      ),
  ),
  http.patch(base + 'return-policies/:id', ({ request, params }) =>
    serve(async () => {
      const { data } = (await request.json()) as { data: object };
      return executeReturn({ action: 'policy', data: { ...data, id: String(params.id) } });
    }),
  ),
];
