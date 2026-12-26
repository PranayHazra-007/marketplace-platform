import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { lists, type Device, type Kind } from '@/modules/admin/cms/shared/types/domain';
import { check } from '@/modules/admin/orders/shared/domain';
import { now } from '../data/clock';
import { executeCms } from '../data/cms-actions';
import {
  activityQuery,
  cmsConfig,
  entriesQuery,
  entryDetail,
  issuesQuery,
  mediaDetail,
  mediaQuery,
  overview,
  redirectsQuery,
  scheduleDetail,
  schedulesQuery,
  seoQuery,
  versionSnapshot,
} from '../data/cms-query';
import {
  previewEntry,
  previewHomepage,
  previewSections,
  previewShell,
  resolveRedirect,
  validateDraft,
} from '../data/cms-preview';
import { readCms } from '../data/cms-store';
import { storefront } from '../data/cms-storefront';

const admin = env.apiBaseUrl + '/admin/';
const site = env.apiBaseUrl + '/storefront/';
async function serve(fn: () => unknown, ms?: number) {
  try {
    await delay(ms ?? readCms().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid CMS request';
    const status = e instanceof Error && /not found/i.test(e.message) ? 404 : 422;
    return HttpResponse.json({ message }, { status });
  }
}
const params = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const kindOfList: Record<string, Kind> = {
  banners: 'banner',
  sliders: 'slider',
  'category-collections': 'category-collection',
  'product-collections': 'product-collection',
  'promotional-sections': 'promo-section',
  menus: 'menu',
  pages: 'page',
  articles: 'article',
};
const detailOf = (kind: Kind) => (id: string) => entryDetail(id, kind);
/** The body of a mutation is the command. A path id fills in the record id. */
const command = (path: string, method: 'post' | 'patch' | 'delete', extra?: object) =>
  http[method](admin + path, ({ request, params: p }) =>
    serve(async () => {
      const text = await request.text();
      const body = text ? JSON.parse(text) : {};
      return executeCms({ ...body, ...(p.id ? { id: String(p.id) } : {}), ...extra });
    }),
  );
const readOne = (path: string, fn: (id: string) => unknown) =>
  http.get(admin + path, ({ params: p }) => serve(() => fn(String(p.id))));
const pageOf = (request: Request) => {
  const q = params(request);
  return {
    mode: q.mode === 'published' ? ('published' as const) : ('draft' as const),
    at: q.at || now(),
    device: (['Desktop', 'Tablet', 'Mobile'].includes(q.device) ? q.device : undefined) as
      Device | undefined,
  };
};

export const cmsHandlers = [
  http.get(admin + lists.overview, ({ request }) => serve(() => overview(params(request)).summary)),
  http.get(admin + lists.analytics, ({ request }) => serve(() => overview(params(request)))),
  ...Object.entries(kindOfList).map(([path, kind]) =>
    http.get(admin + 'cms/' + path, ({ request }) =>
      serve(() => entriesQuery(kind, params(request))),
    ),
  ),
  http.get(admin + lists.media, ({ request }) => serve(() => mediaQuery(params(request)))),
  http.get(admin + lists.seo, ({ request }) => serve(() => seoQuery(params(request)))),
  http.get(admin + lists.redirects, ({ request }) => serve(() => redirectsQuery(params(request)))),
  http.get(admin + lists.publishing, ({ request }) => serve(() => schedulesQuery(params(request)))),
  http.get(admin + lists.activity, ({ request }) => serve(() => activityQuery(params(request)))),
  http.get(admin + lists.issues, ({ request }) => serve(() => issuesQuery(params(request)))),
  http.get(admin + 'cms/config', () => serve(cmsConfig)),
  http.get(admin + 'cms/settings', () => serve(() => readCms().settings)),
  http.get(admin + 'cms/homepage', () => serve(() => entryDetail('homepage', 'homepage'))),
  http.get(admin + 'cms/homepage/versions', () =>
    serve(() => entryDetail('homepage', 'homepage').versions),
  ),
  http.get(admin + 'cms/footer', () => serve(() => entryDetail('footer', 'footer'))),
  ...Object.entries(kindOfList).map(([path, kind]) =>
    readOne('cms/' + path + '/:id', detailOf(kind)),
  ),
  http.get(admin + 'cms/versions/:id/:number', ({ params: p }) =>
    serve(() => versionSnapshot(String(p.id), Number(p.number))),
  ),
  http.get(admin + 'cms/media/:id', ({ params: p }) => serve(() => mediaDetail(String(p.id)))),
  readOne('cms/schedules/:id', scheduleDetail),
  http.get(admin + 'cms/preview/homepage', ({ request }) =>
    serve(() => previewHomepage(pageOf(request).mode, pageOf(request).at, pageOf(request).device)),
  ),
  http.post(admin + 'cms/preview/homepage-draft', ({ request }) =>
    serve(async () => {
      const body = (await request.json()) as { sections: unknown; at: string; device: Device };
      return previewSections(body.sections, body.at || now(), body.device);
    }),
  ),
  http.get(admin + 'cms/preview/shell', ({ request }) =>
    serve(() => previewShell(pageOf(request).mode, pageOf(request).at, pageOf(request).device)),
  ),
  http.get(admin + 'cms/preview/:id', ({ request, params: p }) =>
    serve(() =>
      previewEntry(
        String(p.id),
        pageOf(request).mode,
        pageOf(request).at,
        pageOf(request).device,
        Number(params(request).version) || undefined,
      ),
    ),
  ),
  http.post(admin + 'cms/content/validate', ({ request }) =>
    serve(async () => validateDraft((await request.json()) as never)),
  ),
  http.post(admin + 'cms/redirects/resolve', ({ request }) =>
    serve(async () => resolveRedirect(String(((await request.json()) as { path: string }).path))),
  ),
  // Writing
  ...Object.keys(kindOfList).flatMap((path) => [
    command('cms/' + path, 'post'),
    command('cms/' + path + '/:id', 'patch'),
  ]),
  command('cms/homepage/draft', 'patch', { kind: 'homepage', id: 'homepage', action: 'save' }),
  command('cms/footer/draft', 'patch', { kind: 'footer', id: 'footer', action: 'save' }),
  command('cms/homepage/publish', 'post', { id: 'homepage', action: 'publish' }),
  command('cms/footer/publish', 'post', { id: 'footer', action: 'publish' }),
  command('cms/content/publish', 'post'),
  command('cms/content/unpublish', 'post'),
  command('cms/content/restore-version', 'post'),
  ...['review', 'approve', 'archive', 'delete', 'duplicate'].map((a) =>
    command('cms/content/' + a, 'post'),
  ),
  command('cms/media', 'post'),
  command('cms/media/:id', 'patch'),
  command('cms/media/:id', 'delete'),
  command('cms/media/folders', 'post'),
  command('cms/media/folders/:id', 'delete'),
  command('cms/seo/:id', 'patch'),
  command('cms/redirects', 'post'),
  command('cms/redirects/:id', 'patch'),
  command('cms/blog-categories', 'post'),
  command('cms/schedules', 'post'),
  command('cms/schedules/:id', 'patch'),
  command('cms/schedules/:id/cancel', 'post'),
  command('cms/schedules/:id/simulate', 'post'),
  command('cms/schedules/simulate', 'post'),
  command('cms/settings', 'patch'),
  // Read-only contracts for the Customer Website. They return published content only.
  http.get(site + ':resource', ({ request, params: p }) =>
    serve(() => storefront(String(p.resource), '', params(request)), 60),
  ),
  http.get(site + ':resource/:key', ({ request, params: p }) =>
    serve(() => storefront(String(p.resource), String(p.key), params(request)), 60),
  ),
];
void check;
