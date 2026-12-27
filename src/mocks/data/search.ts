import type { catalogRows } from './storefront';
import { type Category, type Brand, type Product } from '@/modules/customer/types';
import {
  normalize,
  settings,
  type SearchInfo,
  type Suggestion,
  type SearchEvent,
} from '@/modules/customer/search/model';
import { indexFields, queryPlan, rank, type Match } from '@/modules/customer/search/ranking';

type Row = Awaited<ReturnType<typeof catalogRows>>[number];
export function searchRows(
  query: string,
  rows: Row[],
  paths: Map<string, Category[]>,
  brands: Brand[],
) {
  const plan = queryPlan(query),
    scores = new Map<string, Match>();
  const related = new Set<string>(),
    keywords = new Set<string>();
  let strongest: Match | undefined;
  for (const { record, product, items, effective } of rows) {
    const family = paths.get(product.categorySlug) ?? [];
    const keywordsForProduct = record.tags.filter((t) => !t.includes('@'));
    const fields = [
      product.name,
      [product.brand, product.store, ...family.map((c) => c.name)].join(' '),
      keywordsForProduct.join(' '),
    ];
    const attrs = effective.filter(
      (a) =>
        a.attribute.specifications &&
        a.group?.active !== false &&
        (a.attribute.searchable || a.flags.variant || a.flags.filterable),
    );
    let hit = false;
    for (const item of items) {
      const sku = record.skus.find((s) => s.id === item.skuId)!;
      const attributes = attrs.flatMap(({ attribute: a, values }) => {
        const raw = sku.combination[a.id] ?? record.attributeValues[a.id];
        return (Array.isArray(raw) ? raw : [raw]).flatMap((v) => {
          if (v == null || v === '') return [];
          const value =
            a.config.kind === 'choice' ? values.find((o) => o.id === v)?.label : String(v);
          if (!value) return [];
          const unit = a.config.kind === 'number' ? a.config.unit : '';
          return [a.name, value, unit, value + unit];
        });
      });
      const doc = indexFields(
        [...fields, attributes.join(' '), record.shortDescription + ' ' + record.description],
        [record.code, sku.code],
      );
      const match = rank(doc, plan);
      if (!match) continue;
      scores.set(item.skuId, match);
      if (!strongest || strongest.score < match.score) strongest = match;
      hit = true;
    }
    if (hit) {
      for (const word of [product.brand, product.category, ...family.map((c) => c.name)])
        if (word && normalize(word) !== plan.normalized) related.add(word);
      for (const term of [
        product.name,
        ...keywordsForProduct,
        product.brand,
        product.category,
        ...product.name.split(' '),
      ])
        if (
          term.length > 2 &&
          normalize(term).includes(plan.normalized) &&
          normalize(term) !== plan.normalized
        )
          keywords.add(term);
    }
  }
  const info: SearchInfo = {
    query,
    normalized: plan.normalized,
    expanded: !!strongest?.expanded,
    correction: strongest?.correction,
    related: [...related].slice(0, 5),
    suggestions: [],
  };
  const categories: Suggestion[] = [],
    labels: Suggestion[] = [];
  for (const chain of paths.values()) {
    const c = chain.at(-1)!;
    if (rank(indexFields([c.name, c.slug, c.description || '']), plan))
      categories.push({
        group: 'Categories',
        label: c.name,
        image: c.image || '',
        context: chain
          .slice(0, -1)
          .map((x) => x.name)
          .join(' › '),
        to: '/category/' + c.slug,
      });
  }
  for (const b of brands)
    if (rank(indexFields([b.name, b.slug]), plan))
      labels.push({
        group: 'Brands',
        label: b.name,
        to: '/brand/' + b.slug,
        image: b.logo || '',
        context: b.count + ' products',
      });
  const matches = [
    ...categories.slice(0, settings.categories),
    ...labels.slice(0, settings.brands),
  ];
  if (!scores.size)
    info.related = matches
      .slice(0, 3)
      .map((x) => x.label)
      .filter((x) => normalize(x) !== plan.normalized);
  const used = new Set(matches.map((x) => normalize(x.label)));
  for (const label of keywords) {
    if (!used.has(normalize(label))) info.suggestions.push({ group: 'Keywords', label });
    used.add(normalize(label));
    if (info.suggestions.length >= settings.keywords) break;
  }
  info.suggestions.push(...matches);
  return { scores, info };
}
const storage = 'storefront-search-events-v1';
function events(): SearchEvent[] {
  return JSON.parse(localStorage.getItem(storage) || '[]');
}
export function analytics() {
  const rows = events().filter((e) => e.time > Date.now() - settings.days * 86400000);
  const counts = (names: (string | undefined)[]) => {
    const map = new Map<string, number>();
    for (const x of names) if (x) map.set(x, (map.get(x) || 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1]);
  };
  const submitted = rows.filter((e) => e.type === 'submitted'),
    suggestions = rows.filter((e) => e.type === 'suggestion');
  return {
    submitted: submitted.length,
    empty: rows.filter((e) => e.type === 'empty').length,
    popular: counts(submitted.map((e) => e.term)),
    suggestedProducts: counts(
      suggestions.map((e) => e.reference).filter((x) => x?.startsWith('product/')),
    ),
    selectionRate: submitted.length
      ? suggestions.filter((e) => e.reference?.startsWith('product/') || !e.reference).length /
        submitted.length
      : 0,
  };
}
function vocabulary(products: Product[]) {
  return new Map(
    products
      .flatMap((p) => [p.name, p.brand, p.category])
      .filter(Boolean)
      .map((t) => [normalize(t), t]),
  );
}
export function trending(products: Product[]): Suggestion[] {
  const safe = vocabulary(products);
  const list = analytics().popular.flatMap(([name, n]) =>
    n >= 3 && safe.has(name) ? [safe.get(name)!] : [],
  );
  const fallback = Array.from(new Set(products.map((p) => p.category)));
  return (list.length ? list : fallback)
    .slice(0, 5)
    .map((label) => ({ label, group: list.length ? 'Trending' : 'Suggested searches' }));
}
export function recordEvent(
  input: Pick<SearchEvent, 'type' | 'term' | 'count' | 'reference'>,
  products: Product[],
) {
  const { reference, type, count, term } = input;
  const safe = term && vocabulary(products).has(normalize(term)) ? normalize(term) : undefined;
  const ref = products.some(
    (p) => 'product/' + p.slug === reference || 'category/' + p.categorySlug === reference,
  )
    ? reference
    : undefined;
  const row: SearchEvent = {
    type,
    count,
    term: safe,
    reference: ref,
    id: crypto.randomUUID(),
    time: Date.now(),
  };
  localStorage.setItem(storage, JSON.stringify([...events().slice(-499), row]));
}
