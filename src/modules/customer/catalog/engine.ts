import { discount } from '../utils';
import type { Product } from '../types';
import type { Filters, Facet, RequestState } from './model';

export type Variant = {
  score?: number;
  price: number;
  mrp: number;
  image: string;
  fields: Record<string, string[]>;
};
export type Entry = { product: Product; variants: Variant[]; popular: number; sales: number };
export function matches(row: Variant, filters: Filters, except = '') {
  return Object.entries(filters).every(([key, selected]) => {
    if (key === 'minPrice' || key === 'maxPrice') {
      if (except === 'price') return true;
      const limit = Math.round(Number(selected[0]) * 100);
      return key === 'minPrice' ? row.price >= limit : row.price <= limit;
    }
    if (key.startsWith('min.') || key.startsWith('max.')) {
      const attr = 'attr.' + key.slice(4);
      return (
        except === attr ||
        !!row.fields[attr]?.some((value) =>
          key.startsWith('min')
            ? Number(value) >= Number(selected[0])
            : Number(value) <= Number(selected[0]),
        )
      );
    }
    return key === except || !!row.fields[key]?.some((x) => selected.includes(x));
  });
}

export function evaluate(entries: Entry[], definitions: Facet[], q: RequestState) {
  const facets = definitions.map((group) => {
    const counts = new Map<string, number>();
    let lo = Infinity,
      hi = -Infinity;
    for (const entry of entries) {
      const values = new Set<string>();
      for (const v of entry.variants) {
        if (!matches(v, q.filters, group.key)) continue;
        if (group.key === 'price') {
          lo = Math.min(lo, v.price / 100);
          hi = Math.max(hi, v.price / 100);
        }
        for (const id of v.fields[group.key] ?? []) {
          values.add(id);
          if (group.range) {
            lo = Math.min(lo, Number(id));
            hi = Math.max(hi, Number(id));
          }
        }
      }
      for (const id of values) counts.set(id, (counts.get(id) || 0) + 1);
    }
    return {
      ...group,
      range: group.range && Number.isFinite(lo) ? ([lo, hi] as [number, number]) : group.range,
      options: group.options.map((x) => ({ ...x, count: counts.get(x.value) ?? 0 })),
    };
  });
  const rows = entries.flatMap(({ product, variants, sales, popular }) => {
    const matched = variants.filter((v) => matches(v, q.filters)).sort((a, b) => a.price - b.price);
    const first = matched[0];
    if (!first) return [];
    const specs = facets
      .filter((f) => f.key.startsWith('attr.'))
      .flatMap((f) => {
        const values = new Set(matched.flatMap((v) => v.fields[f.key] ?? []));
        const labels = f.options.filter((x) => values.has(x.value)).map((x) => x.label);
        return labels.length ? [f.label + ': ' + labels.slice(0, 5).join(', ')] : [];
      });
    const item: Product = {
      ...product,
      min: first.price,
      max: matched.at(-1)!.price,
      image: first.image || product.image,
      variants: product.variants ? matched.length : 0,
      mrp: matched.every((x) => x.mrp === first.mrp && x.price === first.price) ? first.mrp : null,
      specs,
    };
    return [
      {
        item,
        sales,
        popular,
        score: Math.max(...matched.map((v) => v.score ?? 0)),
        off: Math.max(...matched.map((v) => discount(v.price, v.mrp))),
      },
    ];
  });
  const sort =
    q.sort === 'recommended'
      ? (
          {
            'best-sellers': 'best-sellers',
            trending: 'popularity',
            'new-arrivals': 'newest',
            featured: 'recommended',
            deals: 'discount',
          } as const
        )[q.collection ?? 'featured']
      : q.sort;
  rows.sort((a, b) => {
    const p = a.item,
      r = b.item;
    const order = {
      'price-asc': p.min - r.min,
      'price-desc': r.min - p.min,
      'name-asc': p.name.localeCompare(r.name),
      'name-desc': r.name.localeCompare(p.name),
      rating: (r.rating ?? -1) - (p.rating ?? -1),
      newest: (r.publishedAt ?? '').localeCompare(p.publishedAt ?? ''),
      popularity: b.popular - a.popular,
      'best-sellers': b.sales - a.sales,
      discount: b.off - a.off,
      recommended:
        b.score - a.score ||
        (a.score ? b.popular - a.popular : Number(r.featured) - Number(p.featured)),
    };
    return order[sort] || p.slug.localeCompare(r.slug);
  });
  const total = rows.length,
    pages = Math.max(1, Math.ceil(total / q.pageSize)),
    page = Math.min(q.page, pages);
  return {
    total,
    pages,
    page,
    pageSize: q.pageSize,
    sort: q.sort,
    filters: q.filters,
    facets,
    items: rows.slice((page - 1) * q.pageSize, page * q.pageSize).map((x) => x.item),
  };
}
