import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import { matchRoutes } from 'react-router-dom';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const { storefrontHandlers } = await load('mocks/handlers/storefront.ts');
  const { parse, serialize, replaceFilter } = await load('modules/customer/catalog/model.ts');
  const { evaluate, matches } = await load('modules/customer/catalog/engine.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  const { discount } = await load('modules/customer/utils.ts');
  const { homepage } = await load('mocks/data/home.ts');
  const state = (url = '') => parse(new URLSearchParams(url));
  const invalid = state(
    'minPrice=-1&maxPrice=abc&sort=__proto__&page=-4&pageSize=13&view=unknown&discount=500',
  );
  assert.deepEqual(invalid, state());
  const url = state(
    'brand=b&brand=a&brand=b&view=list&collection=featured&page=3&pageSize=24&attributes=color:black,size:M',
  );
  assert.deepEqual(url.filters.brand, ['a', 'b']);
  assert.deepEqual(state(serialize(url)), url);
  assert.deepEqual(replaceFilter(url.filters, 'brand', []), {
    'attr.color': ['black'],
    'attr.size': ['M'],
  });
  const variant = (color, size, price) => ({
    price,
    mrp: 20000,
    image: color,
    fields: { 'attr.color': [color], 'attr.size': [size], brand: ['example'] },
  });
  const black = variant('black', 'S', 8999),
    white = variant('white', 'M', 12900);
  assert(!matches(black, state('minPrice=90').filters));
  assert(matches(black, state('maxPrice=89.99').filters));
  assert.equal(discount(8999, 20000), 55);
  const sample = {
    product: { name: 'Item', slug: 'example', variants: 2, rating: null },
    popular: 4,
    sales: 9,
    variants: [black, white],
  };
  const def = [
    { key: 'attr.color', options: ['black', 'white'].map((value) => ({ value, label: value })) },
    { key: 'brand', options: [{ value: 'example' }] },
  ];
  const impossible = evaluate([sample], def, state('attr.color=black&attr.size=M'));
  assert.equal(impossible.total, 0);
  assert.deepEqual(
    impossible.facets[0].options.map((x) => x.count),
    [0, 1],
  );
  const or = evaluate([sample], def, state('attr.color=black&attr.color=white&brand=example'));
  assert.equal(or.facets[1].options[0].count, 1);
  assert.equal(or.items[0].max, 12900);
  assert.equal(evaluate([sample], def, state('attr.size=M')).items[0].min, 12900);
  const many = Array.from({ length: 30 }, (_, i) => ({
    ...sample,
    product: {
      ...sample.product,
      slug: String(i),
      rating: i || null,
      publishedAt: new Date(1000 * i).toISOString(),
    },
    popular: i,
    sales: i,
    variants: [variant('black', 'M', i + 1)],
  }));
  for (const sort of ['newest', 'price-desc', 'popularity', 'best-sellers', 'rating'])
    assert.equal(evaluate(many, def, state('sort=' + sort)).items[0].slug, '29');
  const last = evaluate(many, def, state('sort=price-asc&page=100'));
  assert.equal(last.page, 3);
  assert.equal(last.items.length, 6);
  assert.equal(last.facets[1].options[0].count, 30);
  assert.equal(last.items[0].min, 25);
  const server = setupServer(...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const request = (query) => fetch('http://localhost/api/storefront/catalog/' + query);
    const list = async (query = '') => {
      const r = await request('listing?' + query);
      assert.equal(r.status, 200);
      return r.json();
    };
    const directory = await (await request('directory')).json();
    const all = await list();
    const facet = (key) => all.facets.find((f) => f.key === key).options;
    assert.equal(
      all.total,
      directory.categories.reduce((n, c) => n + c.count, 0),
    );
    for (const path of ['/products', '/brands', '/categories', '/category/x', '/brand/x'])
      assert.notEqual(matchRoutes([storefrontRoutes], path).at(-1).route.path, '*');
    for (const name of ['Category', 'Brand'])
      assert.equal((await request('listing?scope' + name + '=missing')).status, 404);
    const parent = directory.categories.find((c) => c.children.some((x) => x.count));
    const child = parent.children.find((x) => x.count);
    assert.equal((await list('scopeCategory=' + parent.slug)).total, parent.count);
    assert.equal((await list('scopeCategory=' + child.slug)).path.at(-2).slug, parent.slug);
    assert.equal((await list('category=' + parent.slug)).total, parent.count);
    const [a, b] = facet('brand');
    assert.equal((await list('brand=' + a.value + '&brand=' + b.value)).total, a.count + b.count);
    assert.equal((await list('scopeBrand=' + a.value)).total, a.count);
    assert.equal((await list('scopeBrand=' + a.value + '&brand=' + b.value)).total, 0);
    const seller = facet('seller')[0];
    assert.equal((await list('seller=' + seller.value)).total, seller.count);
    assert.equal((await list('availability=in-stock')).total, all.total);
    assert.equal((await list('rating=4')).total, 0);
    assert.equal((await list('minPrice=9999999')).total, 0);
    assert.equal(
      (await list('discount=10')).total,
      facet('discount').find((x) => x.value === '10').count,
    );
    const color = all.facets.find((f) => f.label === 'Color'),
      size = all.facets.find((f) => f.label === 'Clothing size');
    assert(color && size);
    const match = await list(
      color.key + '=' + color.options[0].value + '&' + size.key + '=' + size.options[0].value,
    );
    assert.equal(match.items[0].variants, 1);
    assert.equal(match.total, 1);
    const home = await homepage();
    for (const [kind, collection] of [
      ['trending', 'trending'],
      ['best', 'best-sellers'],
      ['arrivals', 'new-arrivals'],
      ['deals', 'deals'],
    ]) {
      const section = home.sections.find((x) => x.kind === kind);
      const response = await list('collection=' + collection);
      if (section)
        for (const item of section.items ?? [])
          assert(response.items.some((x) => x.slug === item.slug));
    }
    const { readAttributeState } = await load('mocks/data/attributes.ts');
    const attrs = readAttributeState();
    const key = 'commerce-admin-attributes-v1',
      saved = storage.get(key);
    for (const v of attrs.values) if (v.attributeId === 'color') v.active = false;
    storage.set(key, JSON.stringify(attrs));
    assert(!(await list()).items.some((p) => p.slug === match.items[0].slug));
    if (saved) storage.set(key, saved);
    else storage.delete(key);
    const { readCategories } = await load('mocks/data/categories.ts');
    const cats = readCategories();
    const loop = cats.find((c) => c.slug === parent.slug);
    loop.parentId = loop.id;
    storage.set('commerce-admin-categories-v1', JSON.stringify(cats));
    assert.equal((await request('listing?scopeCategory=' + parent.slug)).status, 404);
    assert((await list()).items.length > 0);
    console.log(
      'Catalog filters, variants, facets, pagination, sorting, navigation and public API checks passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
