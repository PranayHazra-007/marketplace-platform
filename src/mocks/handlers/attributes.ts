import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import {
  actionSchema,
  attributeFiltersSchema,
  groupAssignmentSchema,
  valueBulkSchema,
} from '@/modules/admin/attributes/schemas';
import type { AttributeSummary } from '@/modules/admin/attributes/types';
import {
  applyAttributeAction,
  assignGroup,
  attributeView,
  AttributeRuleError,
  catalogCategories,
  categoryConfiguration,
  deleteGroup,
  deleteValue,
  duplicateAttribute,
  getRecord,
  getValues,
  groupsView,
  readAttributeState,
  reorderValues,
  saveAttribute,
  saveGroup,
  saveMappings,
  saveValues,
  updateValue,
} from '../data/attributes';

const base = env.apiBaseUrl + '/admin/attributes';
const groups = env.apiBaseUrl + '/admin/attribute-groups';
const values = env.apiBaseUrl + '/admin/attribute-values';
const categories = env.apiBaseUrl + '/admin/categories';
const body = (request: Request) => request.json().catch(() => null);
async function respond(work: () => unknown, status = 200) {
  await delay(200);
  try {
    return HttpResponse.json((await work()) as object, { status });
  } catch (error) {
    if (error instanceof AttributeRuleError)
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    return HttpResponse.json(
      { message: 'The attribute service could not complete the request.' },
      { status: 500 },
    );
  }
}
function validated<T>(
  parsed:
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } },
): T {
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new AttributeRuleError(issue.message, 400, issue.path.map(String).join('.'));
}
const idOf = (value: unknown) => String(value);

export const attributeHandlers = [
  http.get(base + '/summary', () =>
    respond(() => {
      const state = readAttributeState(),
        catalog = catalogCategories();
      const mapped = new Set(
        state.mappings
          .filter((item) => !item.excluded && catalog.some(({ id }) => id === item.categoryId))
          .map(({ attributeId }) => attributeId),
      );
      const active = state.attributes.filter((item) => item.active).length;
      const data: AttributeSummary = {
        total: state.attributes.length,
        active,
        inactive: state.attributes.length - active,
        groups: state.groups.length,
        variants: state.attributes.filter((item) => item.variant).length,
        filterable: state.attributes.filter((item) => item.filterable).length,
        unmapped: state.attributes.filter(({ id }) => !mapped.has(id)).length,
      };
      return data;
    }),
  ),
  http.get(base, ({ request }) =>
    respond(() => {
      const f = validated(
        attributeFiltersSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams)),
      );
      const state = readAttributeState(),
        catalog = catalogCategories();
      const term = f.search.trim().toLowerCase();
      const rows = state.attributes
        .map((item) => attributeView(state, item, catalog))
        .filter(
          (item) =>
            (!term ||
              [item.name, item.code, item.slug].some((value) =>
                value.toLowerCase().includes(term),
              )) &&
            (!f.group || item.groupId === (f.group === ':none' ? null : f.group)) &&
            (!f.type || item.inputType === f.type) &&
            (!f.category || item.categories.some(({ id }) => id === f.category)) &&
            (f.status === 'all' || item.active === (f.status === 'active')) &&
            (f.variant === 'all' || item.variant === (f.variant === 'yes')) &&
            (f.filterable === 'all' || item.filterable === (f.filterable === 'yes')),
        );
      rows.sort((a, b) => {
        const x = a[f.sort],
          y = b[f.sort];
        const result =
          typeof x === 'string' && typeof y === 'string'
            ? x.localeCompare(y)
            : Number(x) - Number(y);
        return (f.direction === 'asc' ? result : -result) || a.id.localeCompare(b.id);
      });
      const page = Math.min(f.page, Math.max(1, Math.ceil(rows.length / f.pageSize))),
        offset = (page - 1) * f.pageSize;
      return {
        items: rows.slice(offset, offset + f.pageSize),
        total: rows.length,
        page,
        pageSize: f.pageSize,
      };
    }),
  ),
  http.get(base + '/:id', ({ params }) =>
    respond(() => {
      const id = idOf(params.id),
        state = readAttributeState(),
        catalog = catalogCategories();
      return {
        attribute: attributeView(state, getRecord(state.attributes, id, 'Attribute'), catalog),
        values: getValues(state, id),
        mappings: state.mappings.filter(
          (item) => item.attributeId === id && catalog.some(({ id }) => id === item.categoryId),
        ),
      };
    }),
  ),
  http.post(base, ({ request }) => respond(async () => saveAttribute(await body(request)), 201)),
  http.patch(base + '/:id', ({ params, request }) =>
    respond(async () => saveAttribute(await body(request), idOf(params.id))),
  ),
  http.delete(base + '/:id', ({ params }) =>
    respond(() => applyAttributeAction([idOf(params.id)], 'delete')),
  ),
  http.post(base + '/:id/duplicate', ({ params }) =>
    respond(() => duplicateAttribute(idOf(params.id)), 201),
  ),
  http.post(base + '/bulk-actions', ({ request }) =>
    respond(async () => {
      const { ids, action } = validated(actionSchema.safeParse(await body(request)));
      return applyAttributeAction(ids, action);
    }),
  ),
  http.get(groups, () => respond(() => groupsView(readAttributeState(), catalogCategories()))),
  http.post(groups, ({ request }) => respond(async () => saveGroup(await body(request)), 201)),
  http.patch(groups + '/:id', ({ params, request }) =>
    respond(async () => saveGroup(await body(request), idOf(params.id))),
  ),
  http.delete(groups + '/:id', ({ params }) => respond(() => deleteGroup(idOf(params.id)))),
  http.put(groups + '/:id/attributes', ({ params, request }) =>
    respond(async () => {
      const { ids } = validated(groupAssignmentSchema.safeParse(await body(request)));
      return assignGroup(idOf(params.id), ids);
    }),
  ),
  http.get(base + '/:id/values', ({ params }) =>
    respond(() => {
      const state = readAttributeState(),
        id = idOf(params.id);
      return getValues(state, getRecord(state.attributes, id, 'Attribute').id);
    }),
  ),
  http.post(base + '/:id/values', ({ params, request }) =>
    respond(async () => saveValues(idOf(params.id), [await body(request)]), 201),
  ),
  http.post(base + '/:id/values/bulk', ({ params, request }) =>
    respond(async () => {
      const { values } = validated(valueBulkSchema.safeParse(await body(request)));
      return saveValues(idOf(params.id), values);
    }, 201),
  ),
  http.put(base + '/:id/values/order', ({ params, request }) =>
    respond(async () => {
      const { ids } = validated(groupAssignmentSchema.safeParse(await body(request)));
      return reorderValues(idOf(params.id), ids);
    }),
  ),
  http.patch(values + '/:id', ({ params, request }) =>
    respond(async () => updateValue(idOf(params.id), await body(request))),
  ),
  http.delete(values + '/:id', ({ params }) => respond(() => deleteValue(idOf(params.id)))),
  http.get(categories + '/:id/attributes', ({ params }) =>
    respond(() => categoryConfiguration(readAttributeState(), idOf(params.id))),
  ),
  http.get(categories + '/:id/effective-attributes', ({ params }) =>
    respond(() => categoryConfiguration(readAttributeState(), idOf(params.id)).effective),
  ),
  http.put(categories + '/:id/attributes', ({ params, request }) =>
    respond(async () => saveMappings(idOf(params.id), await body(request))),
  ),
];
