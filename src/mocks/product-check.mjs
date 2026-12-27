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
  const server = setupServer(...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const { storefrontRoutes } = await load('modules/customer/routes.tsx');
    const { publicSources } = await load('mocks/data/storefront.ts');
    const { readProductState } = await load('mocks/data/products.ts');
    const { availability, productDetails, delivery } = await load('mocks/data/product-details.ts');
    const {
      resolve: select,
      initialSelection,
      variantParams,
      purchase,
      validQuantity,
      nextIndex,
      swipe,
      zoomLevel,
      ratingSummary,
      reviewList,
      mediaFor,
    } = await load('modules/customer/products/domain.ts');
    const { currency, discount } = await load('modules/customer/utils.ts');
    const { recent, trackProduct } = await load('modules/customer/home/history.ts');
    const products = await publicSources.products();
    const base = 'http://localhost/api/storefront/';
    const get = (slug) => fetch(base + 'products/' + slug + '/details');
    assert.equal((await get('invalid')).status, 404);
    const previousOrders = storage.get('commerce-admin-orders-v1');
    const details = [];
    for (const p of products) {
      assert(matchRoutes([storefrontRoutes], '/product/' + p.slug));
      const response = await get(p.slug);
      assert.equal(response.status, 200, p.slug);
      const d = await response.json();
      assert.equal(d.product.slug, p.slug);
      assert.equal(d.path.at(-1).slug, p.categorySlug);
      assert(d.gallery.length);
      assert(
        !/costMinor|warehouseId|acquisition|onHand|internalNotes|sellerId/.test(JSON.stringify(d)),
      );
      assert(d.related.every((r) => r.slug !== p.slug));
      assert.equal(new Set(d.related.map((x) => x.slug)).size, d.related.length);
      details.push(d);
    }
    const simple = details.find((d) => !d.axes.length),
      d = details.find((x) => x.axes.length);
    assert(simple && d);
    assert.equal(simple.variants.length, 1);
    const v = select(d.variants, d.axes, initialSelection(d, new URLSearchParams()).choice);
    assert(v.limit > 0);
    assert(initialSelection(d, new URLSearchParams('variant=invalid')).invalid);
    assert.equal(select(d.variants, d.axes, {}), undefined);
    assert.equal(select(d.variants, d.axes, { ...v.choice, invalid: 'no' }), undefined);
    for (const item of d.variants) {
      const choice = initialSelection(d, variantParams(d, item.choice)).choice;
      assert.equal(select(d.variants, d.axes, choice).id, item.id);
    }
    assert.equal(purchase(d, v, 1).price, v.price);
    assert(!purchase(d, { ...v, limit: 0 }, 1));
    assert(validQuantity(v.limit, v.limit));
    for (const q of [-1, 0, 0.2, NaN, v.limit + 1]) assert(!purchase(d, v, q));
    assert.equal(availability([{ available: 2 }, { available: 4 }], false, 10).limit, 4);
    assert.equal(availability([{ available: 2 }, { available: 4 }], true, 5).limit, 5);
    assert.equal(discount(700, 1000), 30);
    assert.equal(discount(1000, null), 0);
    const config = await publicSources.config();
    assert(currency(150, config).includes('1.50'));
    assert.equal(mediaFor(d.gallery, { ...v, image: 'chosen' })[0].src, 'chosen');
    assert.equal(nextIndex(0, -1, 3), 2);
    assert.equal(zoomLevel(7), 4);
    assert.equal(zoomLevel(0), 1);
    assert.equal(swipe(-65, 4), 1);
    assert.equal(swipe(-65, 88), 0);
    const slug = d.product.slug;
    const body = { slug, pin: '700001', quantity: 1, skuId: v.id };
    const check = (pin) =>
      fetch(base + 'delivery/check', { method: 'POST', body: JSON.stringify({ ...body, pin }) });
    assert.equal((await check('000000')).status, 422);
    assert.equal((await (await check(body.pin)).json()).status, 'unknown');
    const zone = { pins: [body.pin], days: [2, 4], charge: 700, cod: true };
    assert.equal((await delivery(body, [zone])).status, 'available');
    assert.equal((await delivery({ ...body, pin: '700002' }, [zone])).status, 'unavailable');
    assert.equal(
      (await delivery({ ...body, quantity: v.limit + 1 }, [zone])).status,
      'unavailable',
    );
    assert.equal(ratingSummary([]).average, null);
    const reviews = [
      { rating: 3, images: [], date: '2026-01-01' },
      { rating: 5, images: [{}], date: '2026-01-02' },
    ];
    assert.deepEqual(ratingSummary(reviews), {
      average: 4,
      count: 2,
      distribution: [1, 0, 1, 0, 0],
      images: 1,
    });
    assert.equal(reviewList(reviews, 0, true, 'highest').length, 1);
    assert.equal(reviewList(reviews, 0, false, 'lowest')[0].rating, 3);
    trackProduct(slug);
    trackProduct(simple.product.slug);
    trackProduct(slug);
    assert.deepEqual(recent(), [slug, simple.product.slug]);
    assert.deepEqual(recent('another'), []);
    assert.deepEqual(
      (await productDetails(slug, recent())).recent.map((x) => x.slug),
      [simple.product.slug],
    );
    const { createElement: h } = await import('react'),
      { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider, Outlet } = await import('react-router-dom');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { ProductPage } = await load('modules/customer/pages/Catalog.tsx');
    const client = new QueryClient();
    for (const data of details) {
      const router = createMemoryRouter([
        {
          path: '/',
          element: h(Outlet, { context: { config } }),
          children: [{ index: true, element: h(ProductPage, { data }) }],
        },
      ]);
      const html = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(RouterProvider, { router })),
      );
      for (const text of [
        data.product.name,
        'Open fullscreen viewer',
        'Copy product link',
        'Subtotal',
        'No published reviews yet',
        'Shipping',
      ])
        assert(html.includes(text), text);
      router.dispose();
    }
    client.clear();
    assert.equal(storage.get('commerce-admin-orders-v1'), previousOrders);
    const stockKey = 'commerce-admin-inventory-v1';
    const saved = storage.get(stockKey);
    const stock = JSON.parse(saved);
    for (const r of stock.records) if (r.skuId === v.id) r.onHand = 0;
    storage.set(stockKey, JSON.stringify(stock));
    const changed = await productDetails(slug);
    assert.equal(changed.variants.find((item) => item.id === v.id).limit, 0);
    assert.equal((await delivery(body, [zone])).status, 'unavailable');
    storage.set(stockKey, saved);
    assert.equal(
      (await productDetails(slug)).variants.find((item) => item.id === v.id).limit,
      v.limit,
    );
    const state = readProductState();
    storage.set(
      'commerce-admin-products-v1',
      JSON.stringify({
        ...state,
        products: state.products.map((p) => ({ ...p, approval: 'rejected' })),
      }),
    );
    assert.equal((await get(slug)).status, 404);
    console.log(
      'PDP public API, rendering, media helpers, variant, stock, quantity, price, delivery, reviews and recent checks passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
