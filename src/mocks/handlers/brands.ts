import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import {
  brandActionSchema,
  brandFeaturedSchema,
  brandListSchema,
  brandStatusSchema,
} from '@/modules/admin/brands/schemas/brand';
import type { BrandList, BrandSummary } from '@/modules/admin/brands/types';
import { matchesBrand } from '@/modules/admin/brands/utils/brands';
import { applyBrandAction, BrandRuleError, listBrands, readBrand, saveBrand } from '../data/brands';

const base = env.apiBaseUrl + '/admin/brands';

async function respond(action: () => Promise<Response>) {
  await delay(230);
  try {
    return await action();
  } catch (error) {
    if (error instanceof BrandRuleError)
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      return HttpResponse.json(
        { message: 'Browser storage is full. Free some space before saving.' },
        { status: 507 },
      );
    }
    return HttpResponse.json(
      { message: 'The brand service could not complete the request.' },
      { status: 500 },
    );
  }
}

export const brandHandlers = [
  http.get(base + '/summary', () =>
    respond(async () => {
      const brands = await listBrands();
      const active = brands.filter((item) => item.active).length;
      const countries = new Map<string, string>();
      brands.forEach(({ country }) => {
        if (country) countries.set(country.toLowerCase(), country);
      });
      const data: BrandSummary = {
        total: brands.length,
        active,
        inactive: brands.length - active,
        featured: brands.filter((item) => item.featured).length,
        withProducts: brands.filter((item) => item.totalProducts > 0).length,
        countries: [...countries.values()].sort((a, b) => a.localeCompare(b)),
      };
      return HttpResponse.json(data);
    }),
  ),
  http.get(base, ({ request }) =>
    respond(async () => {
      const parsed = brandListSchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!parsed.success) throw new BrandRuleError('The brand list options are invalid.', 400);
      const filter = parsed.data;
      const brands = (await listBrands()).filter((brand) => matchesBrand(brand, filter));
      brands.sort((a, b) => {
        const x = a[filter.sort],
          y = b[filter.sort];
        const comparison =
          typeof x === 'string' && typeof y === 'string'
            ? x.localeCompare(y)
            : Number(x) - Number(y);
        return (filter.direction === 'asc' ? comparison : -comparison) || a.id.localeCompare(b.id);
      });
      const page = Math.min(filter.page, Math.max(1, Math.ceil(brands.length / filter.pageSize)));
      const from = (page - 1) * filter.pageSize;
      const data: BrandList = {
        items: brands.slice(from, from + filter.pageSize),
        total: brands.length,
        page,
        pageSize: filter.pageSize,
      };
      return HttpResponse.json(data);
    }),
  ),
  http.get(base + '/:id', ({ params }) =>
    respond(async () => HttpResponse.json(await readBrand(String(params.id)))),
  ),
  http.post(base, ({ request }) =>
    respond(async () => {
      const values = await request.json().catch(() => null);
      return HttpResponse.json(await saveBrand(values), { status: 201 });
    }),
  ),
  http.patch(base + '/:id', ({ request, params }) =>
    respond(async () => {
      const changes = await request.json().catch(() => null);
      if (!changes || typeof changes !== 'object' || Array.isArray(changes))
        throw new BrandRuleError('Enter valid brand changes.', 400);
      return HttpResponse.json(await saveBrand(changes, String(params.id)));
    }),
  ),
  http.delete(base + '/:id', ({ params }) =>
    respond(async () =>
      HttpResponse.json(await applyBrandAction({ ids: [String(params.id)], action: 'delete' })),
    ),
  ),
  http.patch(base + '/:id/status', ({ request, params }) =>
    respond(async () => {
      const parsed = brandStatusSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) throw new BrandRuleError('Choose a valid brand status.', 400);
      return HttpResponse.json(
        await applyBrandAction({
          ids: [String(params.id)],
          action: parsed.data.active ? 'activate' : 'deactivate',
        }),
      );
    }),
  ),
  http.patch(base + '/:id/featured', ({ request, params }) =>
    respond(async () => {
      const parsed = brandFeaturedSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) throw new BrandRuleError('Choose a valid featured status.', 400);
      return HttpResponse.json(
        await applyBrandAction({
          ids: [String(params.id)],
          action: parsed.data.featured ? 'feature' : 'unfeature',
        }),
      );
    }),
  ),
  http.post(base + '/bulk-actions', ({ request }) =>
    respond(async () => {
      const parsed = brandActionSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) throw new BrandRuleError('Select brands and a valid bulk action.', 400);
      return HttpResponse.json(await applyBrandAction(parsed.data));
    }),
  ),
];
