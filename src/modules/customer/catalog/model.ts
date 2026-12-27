import { clean } from '../search/model';
import type { SearchInfo } from '../search/model';
import type { Brand, Category, Product } from '../types';
export const sorts = {
  recommended: 'Recommended',
  popularity: 'Popularity',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
  newest: 'Newest arrivals',
  'best-sellers': 'Best sellers',
  rating: 'Highest rated',
  discount: 'Highest discount',
  'name-asc': 'Name: A to Z',
  'name-desc': 'Name: Z to A',
};
export const collections = {
  'new-arrivals': 'New arrivals',
  'best-sellers': 'Best sellers',
  trending: 'Trending products',
  featured: 'Featured products',
  deals: 'Deals',
};
export type Collection = keyof typeof collections;
export type Scope = { query?: string; category?: string; brand?: string };
export type Filters = Record<string, string[]>;
export type RequestState = {
  query?: string;
  filters: Filters;
  collection?: Collection;
  sort: keyof typeof sorts;
  view: 'list' | 'grid';
  page: number;
  pageSize: number;
};
export type Option = { value: string; label: string; hex?: string; count: number; parent?: string };
export type Facet = {
  key: string;
  label: string;
  options: Option[];
  range?: [number, number];
  unit?: string;
};
export type Directory = { categories: Category[]; brands: Brand[] };
export type Listing = {
  search?: SearchInfo;
  items: Product[];
  total: number;
  pages: number;
  page: number;
  pageSize: number;
  facets: Facet[];
  path: Category[];
  brand?: Brand;
  count: number;
  filters: Filters;
  sort: RequestState['sort'];
};
export const sizes = [12, 24, 36, 48];
export const viewKey = 'storefront-catalog-view';
const natural = (value: string | null) =>
  value && /^[1-9]\d{0,6}$/.test(value) ? Number(value) : 1;
export function parse(params: URLSearchParams, preferred?: string | null): RequestState {
  const filters: Filters = {};
  const add = (key: string, value: string) => {
    if (!value || value.length > 150) return;
    if (['minPrice', 'maxPrice'].includes(key) || /^(min|max)\.[\w-]+$/.test(key)) {
      if ((key.endsWith('Price') ? /^\d{1,11}(\.\d{1,2})?$/ : /^-?\d{1,12}(\.\d+)?$/).test(value))
        filters[key] = [String(Number(value))];
    } else if (key === 'rating' || key === 'discount') {
      if ((key === 'rating' ? /^[1-5]$/ : /^(10|20|30|40|50)$/).test(value)) filters[key] = [value];
    } else if (/^(category|brand|seller|availability|attr\.[\w-]+)$/.test(key))
      filters[key] = [...new Set([...(filters[key] ?? []), value])].sort();
  };
  for (const [key, value] of params) {
    if (key === 'attributes')
      for (const pair of value.split(',')) {
        const [slug, id] = pair.split(':');
        if (slug && id) add('attr.' + slug, id);
      }
    else add(key, value);
  }
  for (const key of Object.keys(filters).filter((k) => k.startsWith('min'))) {
    const high = 'max' + key.slice(3);
    if (+filters[key][0] > Number(filters[high]?.[0])) delete filters[high];
  }
  const sort = params.get('sort') ?? '',
    collection = params.get('collection') ?? '',
    size = natural(params.get('pageSize'));
  return {
    ...(params.has('q') ? { query: clean(params.get('q') || '') } : {}),
    filters,
    collection: Object.hasOwn(collections, collection) ? (collection as Collection) : undefined,
    sort: Object.hasOwn(sorts, sort) ? (sort as RequestState['sort']) : 'recommended',
    view: (params.get('view') ?? preferred) === 'list' ? 'list' : 'grid',
    page: natural(params.get('page')),
    pageSize: sizes.includes(size) ? size : 12,
  };
}
export function serialize(q: RequestState) {
  const out = new URLSearchParams();
  if (q.query) out.set('q', q.query);
  if (q.collection) out.set('collection', q.collection);
  for (const key of Object.keys(q.filters).sort())
    for (const value of [...q.filters[key]].sort()) out.append(key, value);
  if (q.sort !== 'recommended') out.set('sort', q.sort);
  if (q.page > 1) out.set('page', String(q.page));
  if (q.pageSize !== 12) out.set('pageSize', String(q.pageSize));
  out.set('view', q.view);
  return out;
}
export function replaceFilter(filters: Filters, key: string, values: string[]) {
  const next = { ...filters };
  if (values.length) next[key] = values;
  else delete next[key];
  return next;
}
