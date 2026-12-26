import { homeHandlers } from './home';
import { http, delay, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { categoryBySlug, publicSources } from '../data/storefront';
const base = env.apiBaseUrl + '/storefront/';
async function serve(load: () => unknown) {
  await delay(100);
  try {
    const data = await load();
    return data
      ? HttpResponse.json(data)
      : HttpResponse.json({ message: 'Not found' }, { status: 404 });
  } catch {
    return HttpResponse.json({ message: 'Storefront temporarily unavailable' }, { status: 503 });
  }
}
export const storefrontHandlers = [
  ...homeHandlers,
  ...Object.entries(publicSources).map(([name, load]) => http.get(base + name, () => serve(load))),
  http.get(base + 'categories/:slug', ({ params }) =>
    serve(() => categoryBySlug(String(params.slug))),
  ),
  http.get(base + 'products/:slug', ({ params }) =>
    serve(async () => (await publicSources.products()).find((p) => p.slug === params.slug)),
  ),
];
