import { searchRows } from './search';
import { catalogRows, brands, publicSources } from './storefront';
import { listStores } from '@/modules/admin/sellers/shared/services/repository';
import { flatten, type Category } from '@/modules/customer/types';
import type { Facet, Listing, RequestState, Scope } from '@/modules/customer/catalog/model';
import { evaluate, type Entry } from '@/modules/customer/catalog/engine';
import { discount } from '@/modules/customer/utils';
import { sales, salesTotals, isArrival, dealItems } from './home';
import { fallback } from './home-config';
import { visible } from '@/modules/customer/home/model';

function paths(
  categories: Category[],
  parents: Category[] = [],
  map = new Map<string, Category[]>(),
) {
  for (const c of categories) {
    if (map.has(c.slug)) continue;
    const path = [...parents, c];
    map.set(c.slug, path);
    paths(c.children, path, map);
  }
  return map;
}
async function snapshot() {
  const active = await brands(),
    rows = await catalogRows(active);
  const categories = await publicSources.categories(),
    lineage = paths(categories);
  const totals = new Map<string, number>();
  for (const row of rows)
    for (const c of lineage.get(row.product.categorySlug) ?? [])
      totals.set(c.slug, (totals.get(c.slug) ?? 0) + 1);
  for (const c of flatten(categories)) c.count = totals.get(c.slug) ?? 0;
  const names = active.map(
    ({ name, slug, logo, banner, description, featured, metaTitle, metaDescription }) => ({
      name,
      slug,
      logo,
      banner,
      description,
      featured,
      metaTitle,
      metaDescription,
      count: rows.filter((x) => x.brandSlug === slug).length,
    }),
  );
  return { rows, lineage, categories, brands: names };
}
export async function directory() {
  const { categories, brands } = await snapshot();
  return { categories, brands };
}
export async function listing(
  scope: Scope,
  q: RequestState,
  signed = false,
  mobile = false,
): Promise<Listing | null> {
  const { rows, lineage, brands } = await snapshot();
  const path = lineage.get(scope.category ?? '') ?? [],
    brand = brands.find((x) => x.slug === scope.brand);
  if ((scope.category && !path.length) || (scope.brand && !brand)) return null;
  const stores = listStores({ status: 'active' });
  const definitions = new Map<string, Facet>();
  function facet(key: string, label: string) {
    if (!definitions.has(key)) definitions.set(key, { key, label, options: [] });
    return definitions.get(key)!;
  }
  const needsSales =
    ['popularity', 'best-sellers'].includes(q.sort) ||
    ['trending', 'best-sellers'].includes(q.collection ?? '');
  const sold = needsSales ? sales() : [],
    weekly = salesTotals(sold, 7),
    monthly = salesTotals(sold, 30);
  const now = Date.now(),
    campaigns = fallback.campaigns
      .filter((c) => c.start && c.end && visible(c, signed, mobile, now))
      .sort((a, b) => a.order - b.order);
  const context = rows.filter(
    ({ product, brandSlug }) =>
      (!brand || brandSlug === brand.slug) &&
      (!scope.category ||
        lineage.get(product.categorySlug)?.some((c) => c.slug === scope.category)),
  );
  const search = scope.query ? searchRows(scope.query, context, lineage, brands) : undefined;
  const trending = context.some((x) => weekly.has(x.record.id));
  const entries: Entry[] = [];
  let min = Infinity,
    max = -Infinity;
  for (const { record, product, items, brandSlug, effective } of context) {
    const popular = weekly.get(record.id) ?? 0,
      units = monthly.get(record.id) ?? 0;
    const deal = campaigns.flatMap((c) => dealItems([product], c))[0];
    const eligible = {
      'new-arrivals': isArrival(product, now),
      'best-sellers': units > 0,
      trending: trending ? popular > 0 : product.featured,
      featured: product.featured,
      deals: !!deal,
    };
    if (q.collection && !eligible[q.collection]) continue;
    const attrs = effective.filter(
      (a) => a.flags.filterable && a.attribute.specifications && a.group?.active !== false,
    );
    const seller = stores.find((s) => s.sellerId === record.sellerId)?.slug ?? 'platform';
    const candidates = search ? items.filter((x) => search.scores.has(x.skuId)) : items;
    if (!candidates.length) continue;
    const variants = candidates.map((item) => {
      const sku = record.skus.find((s) => s.id === item.skuId)!;
      const price = deal?.min ?? item.price,
        mrp = deal?.mrp ?? sku.mrpMinor;
      min = Math.min(min, price / 100);
      max = Math.max(max, price / 100);
      const fields: Record<string, string[]> = {};
      function add(
        key: string,
        label: string,
        value: string,
        name: string,
        extra: { hex?: string; parent?: string } = {},
      ) {
        const f = facet(key, label);
        if (!f.options.some((x) => x.value === value))
          f.options.push({ value, label: name, count: 0, ...extra });
        (fields[key] ??= []).push(value);
        return f;
      }
      if (!brand && brandSlug) add('brand', 'Brand', brandSlug, product.brand);
      const chain = (lineage.get(product.categorySlug) ?? []).slice(path.length);
      chain.forEach((c, i) =>
        add('category', 'Category', c.slug, c.name, { parent: chain[i - 1]?.slug }),
      );
      add('seller', 'Seller', seller, product.store);
      add('availability', 'Availability', 'in-stock', 'In stock');
      for (const n of [10, 20, 30, 40, 50])
        if (discount(price, mrp) >= n) add('discount', 'Discount', String(n), n + '% or more');
      for (const n of [4, 3, 2, 1])
        if (product.rating !== null && product.rating >= n)
          add('rating', 'Rating', String(n), n + ' stars & up');
      for (const { attribute: a, values } of attrs) {
        const raw = sku.combination[a.id] ?? record.attributeValues[a.id];
        for (const v of Array.isArray(raw) ? raw : [raw]) {
          if (v == null || v === '') continue;
          const option = values.find((o) => o.id === v);
          if (a.config.kind === 'choice' && !option) continue;
          const label = option?.label ?? (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
          const f = add('attr.' + a.slug, a.name, option?.code ?? String(v), label, {
            hex: option?.hex,
          });
          if (a.config.kind === 'number' && Number.isFinite(Number(v))) {
            f.range = [
              Math.min(f.range?.[0] ?? Infinity, +v),
              Math.max(f.range?.[1] ?? -Infinity, +v),
            ];
            f.unit = a.config.unit;
          }
        }
      }
      return {
        fields,
        price,
        mrp,
        image: item.image,
        score: search?.scores.get(item.skuId)?.score,
      };
    });
    entries.push({ product, variants, popular, sales: units });
  }
  if (entries.length) facet('price', 'Price').range = [min, max];
  const order = ['category', 'brand', 'price', 'discount', 'rating', 'availability', 'seller'];
  const priority = (x: Facet) => (order.includes(x.key) ? order.indexOf(x.key) : 99);
  const facets = [...definitions.values()].sort((a, b) => priority(a) - priority(b));
  return {
    ...evaluate(entries, facets, q),
    search: search?.info,
    path,
    brand,
    count: entries.length,
  };
}
