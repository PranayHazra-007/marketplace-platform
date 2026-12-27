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
  const { authHandlers } = await load('mocks/handlers/auth.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  const { publicSources } = await load('mocks/data/storefront.ts');
  const { readProductState } = await load('mocks/data/products.ts');
  const { readCategories } = await load('mocks/data/categories.ts');
  const { seedBrandRecords } = await load('mocks/data/brands.ts');
  const { flatten } = await load('modules/customer/types.ts');
  const { discount } = await load('modules/customer/utils.ts');
  const { loadEnv } = await import('vite');
  const env = loadEnv('development', process.cwd());
  const server = setupServer(...storefrontHandlers, ...authHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const base = 'http://localhost/api/';
    const login = await fetch(base + 'admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: env.VITE_SUPER_ADMIN_EMAIL,
        password: env.VITE_SUPER_ADMIN_PASSWORD,
      }),
    });
    assert.equal(login.status, 200);
    const user = await login.json();
    assert.equal(user.role, 'SUPER_ADMIN');
    storage.set('commerce-admin-demo-session', JSON.stringify({ state: { user }, version: 0 }));
    const saved = storage.get('commerce-admin-demo-session');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const client = new QueryClient();
    const data = {};
    for (const name of Object.keys(publicSources)) {
      const res = await fetch(base + 'storefront/' + name);
      assert.equal(res.status, 200, name);
      data[name] = await res.json();
      client.setQueryData(['storefront', name], data[name]);
    }
    const { products, categories } = data;
    console.log(
      data.config.name,
      products.map((x) => x.name),
      categories.length,
    );
    assert(products.length > 0);
    assert(
      !JSON.stringify(data).match(
        /costMinor|internalNotes|sellerId|commission|customerId|@example|SUPER_ADMIN|rejectionReason/,
      ),
    );
    assert(!flatten(categories).some((c) => c.name === 'Hair Care'));
    assert(!products.some((p) => p.name.includes('Sneakers')));
    assert.equal(discount(999, 0), 0);
    assert.equal(discount(750, 1000), 25);
    for (const [kind, record] of [
      ['products', products[0]],
      ['categories', categories[0]],
    ]) {
      assert.deepEqual(
        await (await fetch(base + 'storefront/' + kind + '/' + record.slug)).json(),
        record,
      );
      assert.equal((await fetch(base + 'storefront/' + kind + '/missing')).status, 404);
    }
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const Layout = (await load('modules/customer/layouts/StorefrontLayout.tsx')).default;
    const Home = (await load('modules/customer/home/HomePage.tsx')).default;
    const homeResponse = await (await fetch(base + 'storefront/home')).json();
    assert(homeResponse.sections);
    const { homepage } = await load('mocks/data/home.ts');
    const { fallback } = await load('mocks/data/home-config.ts');
    const { trackProduct, recent } = await load('modules/customer/home/history.ts');
    const { slideIndex, remaining } = await load('modules/customer/home/model.ts');
    assert.equal(slideIndex(-1, 3), 2);
    assert.equal(slideIndex(3, 3), 0);
    const block = (result, kind) => result.sections.find((x) => x.kind === kind);
    assert(block(homeResponse, 'hero').banners.length);
    assert(block(homeResponse, 'trending').items.length);
    assert(block(homeResponse, 'brands').brands.length);
    assert(block(homeResponse, 'sellers').stores.length);
    assert(!block(homeResponse, 'recent').items);
    assert(
      !JSON.stringify(homeResponse).match(
        /customerId|sellerId|bankAccount|commission|contactEmail|@example|costMinor/,
      ),
    );
    const p = products[0],
      second = products[1];
    trackProduct(p.slug);
    trackProduct(second.slug);
    trackProduct(p.slug);
    assert.deepEqual(recent(), [p.slug, second.slug]);
    assert.deepEqual(recent('5000'), []);
    const now = Date.now(),
      end = new Date(now + 60000).toISOString();
    const banner = {
      id: 'test',
      image: '',
      order: 0,
      heading: 'Example',
      status: 'published',
      cta: { to: '/products', title: 'Browse' },
    };
    const campaign = {
      ...banner,
      automatic: true,
      prices: { [p.slug]: p.min - 50 },
      start: new Date(now - 5000).toISOString(),
      end,
      title: 'Test deal',
      description: 'Test',
    };
    const config = {
      ...fallback,
      hero: [banner, { ...banner, status: 'draft' }, { ...banner, device: 'mobile', id: 'mobile' }],
      campaigns: [campaign],
      sections: fallback.sections.map((x) => (x.kind === 'arrivals' ? { ...x, days: 3650 } : x)),
    };
    const preview = await homepage('5000', recent(), true, config, now);
    assert.equal(block(preview, 'hero').banners.length, 2);
    assert.equal(block(preview, 'deals').items[0].min, p.min - 50);
    assert.equal(remaining(end, now), 60);
    assert.equal(remaining(end, now + 61000), 0);
    assert(block(preview, 'best').items.length);
    assert(block(preview, 'arrivals').items.length);
    assert.deepEqual(
      block(preview, 'recent').items.map((p) => p.slug),
      recent(),
    );
    const expired = await homepage(undefined, [], false, config, now + 60001);
    assert.equal(block(expired, 'hero').banners.length, 1);
    assert(!block(expired, 'deals').items);
    const broken = await homepage(undefined, [], false, {
      ...config,
      campaigns: [{ ...campaign, prices: null }],
    });
    assert(block(broken, 'deals').failed && block(broken, 'hero').banners.length);
    const subscribe = (email) =>
      fetch(base + 'storefront/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email, consent: true }),
      });
    assert.equal((await subscribe('bad')).status, 422);
    assert.equal((await subscribe('demo@example.test')).status, 200);
    assert.equal((await subscribe('DEMO@example.test')).status, 409);
    client.setQueryData(['storefront', 'home', 'guest', 'desktop'], homeResponse);
    const Catalog = (await load('modules/customer/catalog/Directory.tsx')).default;
    const Listing = (await load('modules/customer/catalog/Listing.tsx')).default;
    const directory = await (await fetch(base + 'storefront/catalog/directory')).json();
    client.setQueryData(['storefront', 'directory'], directory);
    const firstPage = await (await fetch(base + 'storefront/catalog/listing')).json();
    client.setQueryData(['storefront', 'listing', {}, undefined, ''], firstPage);
    assert.equal(firstPage.total, products.length);
    assert(
      !JSON.stringify(firstPage).match(
        /costMinor|customerId|sellerId|warehouse|commission|internalNotes|rejectionReason/,
      ),
    );

    const { NotFound, ServiceUnavailable, PageSkeleton } = await load(
      'modules/customer/components/feedback.tsx',
    );
    assert.equal(matchRoutes([storefrontRoutes], '/').at(-1).route.handle.title, 'Home');
    const { adminPages } = await load('config/admin-navigation.ts');
    for (const slug of ['dashboard', 'products', 'categories', 'brands', 'orders', 'customers'])
      assert(adminPages.find((p) => p.slug === slug)?.implemented, slug);
    for (const slug of ['roles', 'cms', 'settings'])
      assert(!adminPages.find((p) => p.slug === slug)?.implemented);
    const { ProtectedRoute } = await load('routes/ProtectedRoute.tsx');
    const { useAuthStore } = await load('stores/auth.ts');
    const { useCustomer } = await load('modules/customer/stores/customer.ts');
    assert.equal(useCustomer.getState().session, null);
    function render(path, mode) {
      const router = createMemoryRouter(
        [
          {
            path: '/',
            element: h(Layout),
            children: [
              {
                path: path.slice(1).split('?')[0],
                element:
                  mode === 'home'
                    ? h(Home)
                    : mode === 'products' || mode === 'search'
                      ? h(Listing, { mode })
                      : mode
                        ? h(Catalog, { mode })
                        : h(NotFound),
              },
            ],
          },
          {
            path: '/admin',
            element: h(ProtectedRoute, { roles: ['SUPER_ADMIN'] }),
            children: [{ path: 'dashboard', element: h('span', null, 'Admin access') }],
          },
        ],
        { initialEntries: [path] },
      );
      const html = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(RouterProvider, { router })),
      );
      router.dispose();
      return html;
    }
    assert.deepEqual(useAuthStore.getState().user, user);
    const home = render('/', 'home');
    for (const content of [
      'Open menu',
      'Mobile shortcuts',
      'Shop by category',
      '<footer',
      products[0].name,
      'Account',
      'Search products',
    ])
      assert(home.includes(content), content);
    assert(render('/', 'home').includes('Product spotlight'));
    assert(render('/categories', 'categories').includes('All categories'));
    assert(render('/brands', 'brands').includes('All brands'));
    assert(render('/products', 'products').includes(products[0].name));
    assert(home.includes('/brand/') && home.includes('/products?collection='));

    for (const term of ['hedphones', 'nothinginthecatalog']) {
      const key = 'q=' + term;
      const result = await (await fetch(base + 'storefront/catalog/listing?' + key)).json();
      client.setQueryData(['storefront', 'listing', { query: term }, undefined, key], result);
      const html = render('/search?' + key, 'search');
      assert(html.includes(term));
      assert(html.includes(term === 'hedphones' ? 'Did you mean' : 'No products found'));
      assert(html.includes('role="combobox"'));
    }
    assert(render('/search', 'search').includes('Enter a product'));
    const { default: Highlight } = await load('modules/customer/search/HighlightedText.tsx');
    const safe = renderToStaticMarkup(
      h(Highlight, { text: '<script>Tea</script> XL', query: 'Tea [.*] XL' }),
    );
    assert(
      !safe.includes('<script>') &&
        safe.includes('<mark>Tea</mark>') &&
        safe.includes('<mark>XL</mark>'),
    );
    const history = createMemoryRouter([{ path: '/search', element: h('span') }], {
      initialEntries: ['/search?q=white&view=list'],
    });
    await history.navigate('/search?q=lamp&page=2');
    await history.navigate(-1);
    assert.equal(history.state.location.search, '?q=white&view=list');
    await history.navigate(1);
    assert.equal(history.state.location.search, '?q=lamp&page=2');
    history.dispose();
    assert(render('/oops').includes('Page not found'));
    assert(renderToStaticMarkup(h(ServiceUnavailable)).includes('Try again'));
    assert(renderToStaticMarkup(h(PageSkeleton)).includes('Loading'));
    assert.equal(storage.get('commerce-admin-demo-session'), saved);
    useAuthStore.getState().setUser(null);
    assert(!render('/admin/dashboard').includes('Admin access'));
    for (const url of [
      '/',
      '/account/orders/123',
      '/category/audio',
      '/product/demo',
      '/login',
      '/checkout/payment',
      '/order-success/test',
      '/seller',
      '/delivery',
      '/xxx',
    ]) {
      const leaf = matchRoutes([storefrontRoutes], url).at(-1).route;
      assert.equal(leaf.path === '*', url === '/xxx');
    }
    client.clear();
    const state = readProductState();
    const record = state.products.find((p) => p.slug === products[0].slug);
    async function hidden(name, object) {
      const key = 'commerce-admin-' + name + '-v1',
        previous = storage.get(key);
      storage.set(key, JSON.stringify(object));
      assert(!(await publicSources.products()).some((p) => p.slug === record.slug), name);
      if (previous) storage.set(key, previous);
      else storage.delete(key);
    }
    await hidden(
      'categories',
      readCategories().map((c) => ({ ...c, active: c.parentId ? c.active : false })),
    );
    await hidden(
      'brands-snapshot',
      seedBrandRecords().map((b) => ({ ...b, active: false })),
    );
    await hidden('products', {
      ...state,
      products: state.products.map((p) => ({ ...p, approval: 'rejected' })),
    });
    await hidden('products', { ...state, skus: state.skus.map((x) => ({ ...x, active: false })) });
    const sellers = JSON.parse(storage.get('commerce-admin-sellers-v1'));
    if (record.sellerId)
      await hidden('sellers', {
        ...sellers,
        sellers: sellers.sellers.map((s) => ({ ...s, accountStatus: 'suspended' })),
      });
    const inv = JSON.parse(storage.get('commerce-admin-inventory-v1'));
    await hidden('inventory', { ...inv, records: inv.records.map((r) => ({ ...r, onHand: 0 })) });
    assert.deepEqual(await publicSources.products(), products);
    console.log('Storefront public API, eligibility, route rendering and session checks passed');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
