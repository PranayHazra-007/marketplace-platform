import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import {
  checks,
  endpoints,
  lists,
  views,
  type Command,
  type View,
} from '@/modules/admin/promotions/shared/domain';
import { executePromotion } from '../data/promotion-actions';
import {
  audience,
  campaignDetail,
  promotionConfig,
  promotionDetail,
  promotionQuery,
  redemptionDetail,
  simulate,
} from '../data/promotion-query';
import { readPromotions } from '../data/promotion-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readPromotions().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid promotion request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const params = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const read = (path: string, fn: (id: string) => unknown) =>
  http.get(base + path, ({ params: p }) => serve(() => fn(String(p.id))));
const post = (path: string, fn: (body: unknown) => unknown) =>
  http.post(base + path, ({ request }) => serve(async () => fn(await request.json())));
/** Saving through a section address must give a record that the section shows. */
const saveIn = (view: View | undefined, body: object, id?: string) => {
  const command = { ...body, action: 'promotion' } as Extract<Command, { action: 'promotion' }>;
  if (id !== undefined) command.data = { ...command.data, id };
  if (view && !views[view](command.data)) throw Error('This promotion belongs to another section.');
  return executePromotion(command);
};
const sections = Object.keys(views) as View[];

// Fixed addresses come before `promotions/:id`, because the first match wins.
export const promotionHandlers = [
  ...Object.entries({ ...lists, summary: 'promotions/summary' }).map(([section, path]) =>
    http.get(base + path, ({ request }) =>
      serve(() =>
        section === 'summary'
          ? promotionQuery('overview', params(request)).summary
          : promotionQuery(section, params(request)),
      ),
    ),
  ),
  read('promotion-settings', promotionConfig),
  read('promotions/:id/activity', (id) => promotionDetail(id).activity),
  read('promotions/:id', (id) => promotionDetail(id)),
  ...sections.map((view) => read(lists[view] + '/:id', (id) => promotionDetail(id, view))),
  read('campaigns/:id', campaignDetail),
  read('promotion-redemptions/:id', redemptionDetail),
  post(checks.evaluate, simulate),
  post(checks.validate, simulate),
  post(checks.audience, audience),
  ...([undefined, ...sections] as const).flatMap((view) => {
    const path = base + (view ? lists[view] : lists.promotions);
    return [
      http.post(path, ({ request }) =>
        serve(async () => saveIn(view, (await request.json()) as object)),
      ),
      http.patch(path + '/:id', ({ request, params: p }) =>
        serve(async () => saveIn(view, (await request.json()) as object, String(p.id))),
      ),
    ];
  }),
  http.patch(base + 'campaigns/:id', ({ request, params: p }) =>
    serve(async () => {
      const body = (await request.json()) as { data: object };
      return executePromotion({
        ...body,
        action: 'campaign',
        data: { ...body.data, id: String(p.id) },
      });
    }),
  ),
  ...(Object.entries(endpoints) as [Command['action'], (typeof endpoints)['settings']][])
    .filter(([action]) => action !== 'promotion')
    .map(([action, [method, path]]) =>
      http[method === 'POST' ? 'post' : method === 'PATCH' ? 'patch' : 'delete'](
        base + path,
        ({ request, params: p }) =>
          serve(async () => {
            const text = await request.text();
            return executePromotion({ ...(text ? JSON.parse(text) : {}), ...p, action });
          }),
      ),
    ),
];
