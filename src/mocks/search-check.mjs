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
  const { parse, serialize } = await load('modules/customer/catalog/model.ts');
  const shared = parse(
    new URLSearchParams('q=++white++shirt&sort=price-asc&brand=a&view=list&page=2'),
  );
  assert.equal(shared.query, 'white shirt');
  assert.deepEqual(parse(serialize(shared)), shared);
  const { normalize, clean, tokens, searchUrl } = await load('modules/customer/search/model.ts');
  const { queryPlan, indexFields, rank, closeWord } = await load(
    'modules/customer/search/ranking.ts',
  );
  const { saveHistory, historyFor } = await load('modules/customer/search/history.ts');
  const { readProductState } = await load('mocks/data/products.ts');
  const { analytics } = await load('mocks/data/search.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  assert.equal(matchRoutes([storefrontRoutes], '/search?q=Lamp').at(-1).route.path, 'search');
  assert.equal(normalize('  ＵＳＢ-C  128GB •   5G XL '), 'usb c 128gb 5g xl');
  assert.equal(clean('  tea    lamp  '), 'tea lamp');
  assert.deepEqual(tokens('শাড়ি শাড়ি XL'), ['শাড়ি', 'xl']);
  assert.equal(
    new URL(searchUrl(' Tea & Lamp '), 'http://localhost').searchParams.get('q'),
    'Tea & Lamp',
  );
  for (const [a, b] of [
    ['hedphones', 'headphones'],
    ['moblie', 'mobile'],
    ['sneekers', 'sneakers'],
  ])
    assert(closeWord(a, b));
  assert(!closeWord('128gb', '129gb'));
  const score = (term, name) => rank(indexFields([name]), queryPlan(term))?.score;
  assert(score('phone', 'phone') > score('phone', 'phone stand'));
  assert(score('headphones', 'headphones') > score('headphones', 'headset'));
  assert(score('television', 'TV'));
  assert(!score('XL', 'XS'));
  saveHistory(undefined, 'Lamp');
  saveHistory(undefined, 'shirts');
  saveHistory(undefined, '  LAMP ');
  assert.deepEqual(
    historyFor().map((x) => x.normalized),
    ['lamp', 'shirts'],
  );
  saveHistory('5000', 'Maya test');
  assert.equal(historyFor('5001').length, 0);
  saveHistory(undefined, undefined, 'lamp');
  assert.equal(historyFor().length, 1);
  saveHistory(undefined);
  assert.equal(historyFor().length, 0);
  assert.equal(historyFor('5000').length, 1);
  const server = setupServer(...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const base = 'http://localhost/api/storefront/';
    async function get(path, init) {
      const response = await fetch(base + path, init);
      assert.equal(response.status, 200, path);
      return response.json();
    }
    const search = (term, filters = '') =>
      get('catalog/listing?q=' + encodeURIComponent(term) + filters);
    const suggest = (term) => get('search/suggestions?q=' + encodeURIComponent(term));
    const exact = await search('Studio Wireless Headphones');
    assert.equal(exact.total, 1);
    const headphone = exact.items[0];
    for (const term of [
      'headph',
      'HeADPhoNeS',
      '  studio    wireless ',
      headphone.brand,
      headphone.category,
      headphone.store,
      'EL-1042',
      'el1042',
      'headset',
    ])
      assert.equal((await search(term)).items[0].slug, headphone.slug, term);
    const typo = await search('hedphones');
    assert.equal(typo.search.correction, 'headphones');
    assert(typo.search.expanded);
    assert(typo.search.related.length);
    assert.equal((await search('nothing matches this query')).total, 0);
    const white = await search('cotton white shirt');
    assert.equal(white.total, 1);
    const color = white.facets.find((f) => f.label === 'Color');
    assert.equal(color.options.length, 1);
    assert.equal(color.options[0].label, 'White');
    assert.equal((await search('black white shirt')).total, 0);
    const black = (await search('black shirt')).facets.find((f) => f.label === 'Color').options[0]
      .value;
    const conflict = await search('white shirt', '&' + color.key + '=' + black);
    assert.equal(conflict.total, 0);
    assert.equal(conflict.count, 1);
    const one = await search('white cotton M', '&sort=price-asc&page=2');
    assert.equal(one.items[0].variants, 1);
    assert.equal(one.page, 1);
    assert.equal((await search('lamp', '&minPrice=999999')).total, 0);
    assert.equal((await suggest('shirt')).filter((s) => s.product).length, 1);
    assert((await suggest('fashion')).some((s) => s.to === '/category/fashion'));
    assert((await suggest(headphone.brand)).some((s) => s.group === 'Brands'));
    assert.deepEqual(await suggest('a'), []);
    const abort = new AbortController();
    const cancelled = fetch(base + 'search/suggestions?q=shirt', { signal: abort.signal });
    abort.abort();
    await assert.rejects(cancelled, (e) => e.name === 'AbortError');
    for (const term of [
      'sensitive@example.test',
      headphone.category,
      headphone.category,
      headphone.category,
    ]) {
      await get('search/events', {
        method: 'POST',
        body: JSON.stringify({ term, type: 'submitted' }),
      });
    }
    assert.equal(analytics().submitted, 4);
    assert(!storage.get('storefront-search-events-v1').includes('sensitive'));
    assert.equal((await get('search/trending'))[0].label, headphone.category);
    const state = readProductState(),
      product = state.products.find((x) => x.slug === headphone.slug);
    const persist = () => storage.set('commerce-admin-products-v1', JSON.stringify(state));
    product.publication = 'archived';
    persist();
    assert.equal((await search('headphones')).total, 0);
    assert(!(await suggest('headphones')).some((x) => x.product));
    product.publication = 'published';
    product.name = 'Aurora Headphones';
    state.skus.find((x) => x.productId === product.id).sellingMinor = 225500;
    persist();
    assert.equal((await search('Aurora')).items[0].min, 225500);
    const sellers = JSON.parse(storage.get('commerce-admin-sellers-v1'));
    sellers.sellers.find((s) => s.id === product.sellerId).accountStatus = 'suspended';
    storage.set('commerce-admin-sellers-v1', JSON.stringify(sellers));
    assert.equal((await search('Aurora')).total, 0);
    console.log(
      'Search ranking, normalization, synonyms, history, cancellation, eligibility, variant, facets, API and analytics checks passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
