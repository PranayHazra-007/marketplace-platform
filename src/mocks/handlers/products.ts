import { delay, http, HttpResponse } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import {
  actOnProduct,
  allProducts,
  bulkAction,
  duplicateProduct,
  exportProducts,
  getProduct,
  listProducts,
  ProductRuleError,
  productSummary,
  saveProduct,
  validateProductBatch,
} from '../data/products';
import type { ProductAction, ProductFilters } from '@/modules/admin/products/types';

const base = env.apiBaseUrl + '/admin/products';
const body = (request: Request) => request.json().catch(() => null);
const querySchema = z.object({
  search: z.string().default(''),
  category: z.string().default(''),
  brand: z.string().default(''),
  seller: z.string().default(''),
  type: z.enum(['all', 'simple', 'variable']).default('all'),
  publication: z.enum(['all', 'draft', 'published', 'unpublished', 'archived']).default('all'),
  approval: z
    .enum(['all', 'not-submitted', 'pending-review', 'under-review', 'approved', 'rejected'])
    .default('all'),
  stock: z.enum(['all', 'in-stock', 'low-stock', 'out-of-stock']).default('all'),
  featured: z.enum(['all', 'yes', 'no']).default('all'),
  minPrice: z.string().default(''),
  maxPrice: z.string().default(''),
  updatedFrom: z.string().default(''),
  updatedTo: z.string().default(''),
  sort: z
    .enum([
      'name',
      'code',
      'category',
      'brand',
      'seller',
      'type',
      'price',
      'stock',
      'approval',
      'publication',
      'featured',
      'updatedAt',
    ])
    .default('updatedAt'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(10),
});
const actionSchema = z.object({
  action: z.enum([
    'submit',
    'approve',
    'reject',
    'request-changes',
    'review',
    'publish',
    'unpublish',
    'feature',
    'unfeature',
    'archive',
    'delete',
  ]),
  reason: z.string().max(1000).optional().default(''),
});
async function respond(work: () => unknown, status = 200) {
  await delay(180);
  try {
    return HttpResponse.json((await work()) as object, { status });
  } catch (error) {
    if (error instanceof ProductRuleError)
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    return HttpResponse.json(
      { message: 'The product service could not complete the request.' },
      { status: 500 },
    );
  }
}
function filters(request: Request): ProductFilters {
  const result = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!result.success) throw new ProductRuleError(result.error.issues[0].message, 400);
  return result.data;
}
export const productHandlers = [
  http.get(base + '/summary', () => respond(productSummary)),
  http.get(base + '/export', ({ request }) => respond(() => exportProducts(filters(request)))),
  http.get(base + '/approvals', () =>
    respond(() => {
      const items = allProducts().filter(
        (product) => product.approval === 'pending-review' || product.approval === 'under-review',
      );
      return { items, total: items.length, page: 1, pageSize: 100 };
    }),
  ),
  http.get(base, ({ request }) => respond(() => listProducts(filters(request)))),
  http.get(base + '/:id/history', ({ params }) =>
    respond(() => getProduct(String(params.id)).history),
  ),
  http.get(base + '/:id', ({ params }) => respond(() => getProduct(String(params.id)))),
  http.post(base, async ({ request }) => {
    const payload = await body(request);
    return respond(() => saveProduct(payload as never), 201);
  }),
  http.patch(base + '/:id', async ({ params, request }) => {
    const payload = await body(request);
    return respond(() => saveProduct(payload as never, String(params.id)));
  }),
  http.post(base + '/:id/duplicate', ({ params }) =>
    respond(() => duplicateProduct(String(params.id)), 201),
  ),
  http.post(base + '/:id/submit', ({ params }) =>
    respond(() => actOnProduct(String(params.id), 'submit')),
  ),
  http.patch(base + '/:id/approval', async ({ params, request }) =>
    respond(async () => {
      const parsed = actionSchema.safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError(parsed.error.issues[0].message, 400);
      return actOnProduct(
        String(params.id),
        parsed.data.action as ProductAction,
        parsed.data.reason,
      );
    }),
  ),
  http.patch(base + '/:id/publication', async ({ params, request }) =>
    respond(async () => {
      const parsed = z
        .object({ publication: z.enum(['published', 'unpublished', 'archived']) })
        .safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError('Invalid publication status.', 400);
      return actOnProduct(
        String(params.id),
        parsed.data.publication === 'published'
          ? 'publish'
          : parsed.data.publication === 'archived'
            ? 'archive'
            : 'unpublish',
      );
    }),
  ),
  http.patch(base + '/:id/featured', async ({ params, request }) =>
    respond(async () => {
      const parsed = z.object({ featured: z.boolean() }).safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError('Invalid featured value.', 400);
      return actOnProduct(String(params.id), parsed.data.featured ? 'feature' : 'unfeature');
    }),
  ),
  http.post(base + '/:id/actions', async ({ params, request }) =>
    respond(async () => {
      const parsed = actionSchema.safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError(parsed.error.issues[0].message, 400);
      return actOnProduct(String(params.id), parsed.data.action, parsed.data.reason);
    }),
  ),
  http.delete(base + '/:id', ({ params }) =>
    respond(() => actOnProduct(String(params.id), 'delete')),
  ),
  http.post(base + '/bulk-actions', async ({ request }) =>
    respond(async () => {
      const parsed = z
        .object({
          ids: z.array(z.string()).min(1),
          action: actionSchema.shape.action,
          reason: z.string().optional(),
        })
        .safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError(parsed.error.issues[0].message, 400);
      return bulkAction(parsed.data.ids, parsed.data.action, parsed.data.reason ?? '');
    }),
  ),
  http.post(base + '/import', async ({ request }) =>
    respond(async () => {
      const parsed = z.array(z.unknown()).safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError('Import payload must be a row array.', 400);
      const errors: { row: number; message: string }[] = [];
      let created = 0;
      parsed.data.forEach((row, index) => {
        try {
          saveProduct(row as never);
          created++;
        } catch (error) {
          errors.push({
            row: index + 1,
            message: error instanceof Error ? error.message : 'Invalid product.',
          });
        }
      });
      return { created, errors };
    }, 201),
  ),
  http.post(base + '/import/validate', async ({ request }) =>
    respond(async () => {
      const parsed = z.array(z.unknown()).safeParse(await body(request));
      if (!parsed.success) throw new ProductRuleError('Import payload must be a row array.', 400);
      return { errors: validateProductBatch(parsed.data) };
    }),
  ),
];
