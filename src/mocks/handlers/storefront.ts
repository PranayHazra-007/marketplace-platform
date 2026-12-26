import { directory, listing } from '../data/listing';
import { parse } from '@/modules/customer/catalog/model';
import { current } from '../data/customer-auth';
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
  http.get(base + 'catalog/directory', () => serve(directory)),
  http.get(base + 'catalog/listing', ({ request }) =>
    serve(() => {
      const params = new URL(request.url).searchParams;
      const ticket = request.headers.get('X-Demo-Session');
      let signed = false;
      if (ticket)
        try {
          signed = !!current(ticket);
        } catch {
          signed = false;
        }
      return listing(
        {
          category: params.get('scopeCategory') || undefined,
          brand: params.get('scopeBrand') || undefined,
        },
        parse(params),
        signed,
        params.get('device') === 'mobile',
      );
    }),
  ),
  ...Object.entries(publicSources).map(([name, load]) => http.get(base + name, () => serve(load))),
  http.get(base + 'categories/:slug', ({ params }) =>
    serve(() => categoryBySlug(String(params.slug))),
  ),
  http.get(base + 'products/:slug', ({ params }) =>
    serve(async () => (await publicSources.products()).find((p) => p.slug === params.slug)),
  ),
];
