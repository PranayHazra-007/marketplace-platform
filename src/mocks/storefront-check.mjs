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
    const Catalog = (await load('modules/customer/pages/Catalog.tsx')).default;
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
            children: [{ path: path.slice(1), element: mode ? h(Catalog, { mode }) : h(NotFound) }],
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
