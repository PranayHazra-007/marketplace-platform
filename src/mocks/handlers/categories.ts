import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import {
  categoryBulkSchema,
  categoryListSchema,
  categorySchema,
  categoryStatusSchema,
} from '@/modules/admin/categories/schemas/category';
import { matchesCategory } from '@/modules/admin/categories/utils/categories';
import {
  applyCategoryAction,
  CategoryRuleError,
  deriveCategories,
  getCategory,
  readCategories,
  saveCategory,
} from '../data/categories';

const base = env.apiBaseUrl + '/admin/categories';

async function respond(action: () => Response | Promise<Response>) {
  await delay(240);
  try {
    return await action();
  } catch (error) {
    if (error instanceof CategoryRuleError) {
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    }
    return HttpResponse.json(
      { message: 'The category service could not complete the request.' },
      { status: 500 },
    );
  }
}

const invalid = (message: string, field?: string) =>
  HttpResponse.json({ message, field }, { status: 400 });
const all = () => deriveCategories(readCategories());
const byOrder = (
  a: { displayOrder: number; name: string },
  b: { displayOrder: number; name: string },
) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name);

export const categoryHandlers = [
  http.get(base + '/summary', () =>
    respond(() => {
      const categories = all();
      const roots = categories.filter((item) => item.parentId === null).length;
      const active = categories.filter((item) => item.active).length;
      return HttpResponse.json({
        total: categories.length,
        roots,
        subcategories: categories.length - roots,
        active,
        inactive: categories.length - active,
      });
    }),
  ),
  http.get(base + '/tree', () => respond(() => HttpResponse.json(all().sort(byOrder)))),
  http.get(base, ({ request }) =>
    respond(() => {
      const parsed = categoryListSchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!parsed.success) return invalid('The category list options are invalid.');
      const filters = parsed.data;
      const items = all().filter((item) => matchesCategory(item, filters));
      items.sort((a, b) => {
        const x = a[filters.sort],
          y = b[filters.sort];
        const result =
          typeof x === 'string' && typeof y === 'string'
            ? x.localeCompare(y)
            : Number(x) - Number(y);
        return (
          (filters.direction === 'asc' ? result : -result) ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
        );
      });
      const page = Math.min(filters.page, Math.max(1, Math.ceil(items.length / filters.pageSize)));
      const start = (page - 1) * filters.pageSize;
      return HttpResponse.json({
        items: items.slice(start, start + filters.pageSize),
        total: items.length,
        page,
        pageSize: filters.pageSize,
      });
    }),
  ),
  http.get(base + '/:id', ({ params }) =>
    respond(() => {
      const categories = all();
      const id = String(params.id);
      const category = getCategory(categories, id);
      return HttpResponse.json({
        category,
        children: categories.filter((item) => item.parentId === id).sort(byOrder),
      });
    }),
  ),
  http.post(base, ({ request }) =>
    respond(async () => {
      const parsed = categorySchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return invalid(issue.message, String(issue.path[0] ?? ''));
      }
      return HttpResponse.json(saveCategory(parsed.data), { status: 201 });
    }),
  ),
  http.patch(base + '/:id', ({ params, request }) =>
    respond(async () => {
      const changes = await request.json().catch(() => null);
      const record = getCategory(readCategories(), String(params.id));
      if (!changes || typeof changes !== 'object' || Array.isArray(changes))
        return invalid('Enter valid category changes.');
      const parsed = categorySchema.safeParse({ ...record, ...changes });
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return invalid(issue.message, String(issue.path[0] ?? ''));
      }
      return HttpResponse.json(saveCategory(parsed.data, record.id));
    }),
  ),
  http.delete(base + '/:id', ({ params }) =>
    respond(() =>
      HttpResponse.json(applyCategoryAction({ ids: [String(params.id)], action: 'delete' })),
    ),
  ),
  http.patch(base + '/:id/status', ({ params, request }) =>
    respond(async () => {
      const parsed = categoryStatusSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return invalid('Choose a valid category status.');
      return HttpResponse.json(
        applyCategoryAction({
          ids: [String(params.id)],
          action: parsed.data.active ? 'activate' : 'deactivate',
        }),
      );
    }),
  ),
  http.post(base + '/bulk-actions', ({ request }) =>
    respond(async () => {
      const parsed = categoryBulkSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return invalid('Select categories and a valid bulk action.');
      return HttpResponse.json(applyCategoryAction(parsed.data));
    }),
  ),
];
