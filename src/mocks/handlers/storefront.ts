import { paymentHandlers } from './payment';
import { checkoutHandlers } from './checkout';
import { cartHandlers } from './cart';
import { wishlistHandlers } from './wishlist';
import { productDetails, delivery } from '../data/product-details';
import { z } from 'zod';
import { recordEvent, trending } from '../data/search';
import { clean, normalize, settings } from '@/modules/customer/search/model';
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
function signedIn(request: Request) {
  const token = request.headers.get('X-Demo-Session');
  if (!token) return false;
  try {
    return !!current(token);
  } catch {
    return false;
  }
}
export const storefrontHandlers = [
  ...homeHandlers,
  ...wishlistHandlers,
  ...cartHandlers,
  ...checkoutHandlers,
  ...paymentHandlers,
  http.get(base + 'products/:slug/details', ({ params, request }) =>
    serve(() => {
      const search = new URL(request.url).searchParams;
      return productDetails(
        String(params.slug),
        search.getAll('view').slice(0, 20),
        signedIn(request),
        search.get('device') === 'mobile',
      );
    }),
  ),
  http.post(base + 'delivery/check', async ({ request }) => {
    const body = z
      .object({
        pin: z.string().regex(/^[1-9][0-9]{5}$/),
        slug: z.string().min(1),
        skuId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
      .safeParse(await request.json().catch(() => null));
    return body.success
      ? serve(() => delivery(body.data))
      : new HttpResponse(null, { status: 422 });
  }),
  http.get(base + 'search/trending', () =>
    serve(async () => trending(await publicSources.products())),
  ),
  http.post(base + 'search/events', async ({ request }) => {
    const result = z
      .object({
        type: z.enum([
          'submitted',
          'results',
          'empty',
          'suggestion',
          'correction',
          'filtered',
          'clicked',
        ]),
        term: z.string().max(settings.max).optional(),
        reference: z.string().max(160).optional(),
        count: z.number().int().nonnegative().optional(),
      })
      .safeParse(await request.json().catch(() => null));
    if (!result.success) return new HttpResponse(null, { status: 422 });
    return serve(async () => {
      recordEvent(result.data, await publicSources.products());
      return { ok: true };
    });
  }),
  http.get(base + 'search/suggestions', ({ request }) =>
    serve(async () => {
      const url = new URL(request.url);
      const query = clean(url.searchParams.get('q') || '');
      if (normalize(query).length < settings.min) return [];
      const result = await listing(
        { query },
        parse(new URLSearchParams()),
        signedIn(request),
        url.searchParams.get('device') === 'mobile',
      );
      if (!result?.search) return [];
      return [
        ...result.items
          .slice(0, settings.products)
          .map((product) => ({ label: product.name, group: 'Products', product })),
        ...result.search.suggestions.filter(
          (x) => !result.items.slice(0, settings.products).some((p) => p.name === x.label),
        ),
      ];
    }),
  ),
  http.get(base + 'catalog/directory', () => serve(directory)),
  http.get(base + 'catalog/listing', ({ request }) =>
    serve(() => {
      const params = new URL(request.url).searchParams;
      const query = clean(params.get('q') || '');
      if (params.has('q') && !normalize(query)) return null;
      return listing(
        {
          query,
          category: params.get('scopeCategory') || undefined,
          brand: params.get('scopeBrand') || undefined,
        },
        parse(params),
        signedIn(request),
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
