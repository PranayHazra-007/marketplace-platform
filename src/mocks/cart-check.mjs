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
  const { customerAuthHandlers } = await load('mocks/handlers/customer-auth.ts');
  const { customerData, saveCustomers } = await load('mocks/data/customers.ts');
  const { send } = await load('modules/customer/auth/service.ts');
  const { publicSources } = await load('mocks/data/storefront.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  const { count, key, groups, pricing, allocate } = await load('modules/customer/cart/model.ts');
  const { loadCart, updateCart, prepare } = await load('modules/customer/cart/service.ts');
  const server = setupServer(...customerAuthHandlers, ...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    for (const path of ['/cart', '/cart/saved-for-later'])
      assert(!matchRoutes([storefrontRoutes], path).at(-1).route.handle.pending);
    const admin = 'commerce-admin-demo-session';
    storage.set(admin, 'unchanged');
    const settings = structuredClone(customerData().state);
    settings.settings.requireEmail = false;
    settings.settings.requirePhone = false;
    saveCustomers(settings);
    async function signup(n) {
      const password = crypto.randomUUID();
      const email = 'wishlist' + n + '@example.test';
      const result = await send('register', {
        firstName: 'Riya',
        lastName: 'Demo',
        phone: '987650321' + n,
        country: '+91',
        terms: true,
        marketing: false,
        gender: '',
        birth: '',
        email,
        password,
        confirm: password,
      });
      return (
        result.session ??
        (await send('login', { identity: email, password, remember: false })).session
      ).token;
    }
    const a = await signup(1),
      b = await signup(2);
    const products = await publicSources.products();
    const simple = products.find((x) => !x.variants),
      variable = products.find((x) => x.variants);
    const { productDetails } = await load('mocks/data/product-details.ts');
    const detail = await productDetails(variable.slug);
    const [v, w] = detail.variants.filter((x) => x.limit > 0);
    const add = { type: 'add', productId: simple.publicId, quantity: 1 };
    const variant = { type: 'add', productId: variable.publicId, variantId: v.id, quantity: 1 };
    const status = (n) => (e) => e.status === n;
    assert.equal(count(await loadCart()), 0);
    assert.equal(count(await updateCart(add)), 1);
    assert.equal(count(await updateCart(add)), 2);
    await assert.rejects(updateCart({ ...add, quantity: 0 }), status(422));
    await assert.rejects(updateCart({ ...add, quantity: 100000 }), status(409));
    await assert.rejects(updateCart({ ...variant, variantId: undefined }), status(409));
    await updateCart(variant);
    let data = await updateCart({ ...variant, variantId: w.id });
    assert.equal(data.items.length, 3);
    assert(groups(data.items).length > 1);
    const x = data.items.find((i) => i.variantId === v.id);
    await updateCart({ type: 'edit', id: x.id, variantId: w.id });
    data = await loadCart();
    assert.equal(data.items.find((i) => i.variantId === w.id).quantity, 2);
    const id = data.items.find((i) => i.productId === simple.publicId).id;
    await updateCart({ type: 'edit', id, quantity: 1 });
    await updateCart({ type: 'select', ids: [id], selected: false });
    const selected = await prepare();
    assert.equal(selected.summary.selected, 1);
    assert.equal(selected.summary.subtotal, w.price * 2);
    assert.equal(
      (await prepare(undefined, { productId: simple.publicId, quantity: 1 })).summary.subtotal,
      simple.min,
    );
    assert.equal(count(await loadCart()), 3);
    assert.equal(
      pricing(
        {
          ...data,
          rate: 1000,
          items: [
            {
              ...data.items[0],
              selected: true,
              quantity: 1,
              unit: 1000,
              mrp: 1200,
              taxInclusive: false,
            },
          ],
        },
        100,
      ).payable,
      990,
    );
    assert.deepEqual(
      allocate(
        [
          { id: 'a', value: 1 },
          { id: 'b', value: 1 },
          { id: 'c', value: 1 },
        ],
        2,
      ),
      { a: 0, b: 1, c: 1 },
    );
    await assert.rejects(updateCart({ type: 'coupon', code: 'MISSING' }), status(422));
    assert.equal((await updateCart({ type: 'estimate', pin: '700001' })).pin, '700001');
    await updateCart({ type: 'save', id });
    assert.equal((await loadCart()).saved.length, 1);
    await updateCart({ type: 'restore', id });
    assert.equal((await loadCart()).saved.length, 0);
    await updateCart({ type: 'add', productId: simple.publicId, quantity: 1 }, a);
    const originals = storage.get(key);
    const write = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === key) throw Error('quota');
      write(k, v);
    };
    await assert.rejects(updateCart({ type: 'merge' }, a), status(503));
    localStorage.setItem = write;
    assert.equal(storage.get(key), originals);
    assert.equal(count(await updateCart({ type: 'merge' }, a)), 4);
    assert.equal(count(await updateCart({ type: 'merge' }, a)), 4);
    assert.equal(count(await loadCart()), 0);
    assert.equal(count(await loadCart(b)), 0);
    await assert.rejects(updateCart({ type: 'remove', ids: [id] }, b), status(404));
    await assert.rejects(loadCart('invalid'), status(401));
    const { updateWishlist, loadWishlist } = await load('modules/customer/wishlist/service.ts');
    const saved = await updateWishlist(
      { type: 'add', productId: variable.publicId, variantId: v.id },
      a,
    );
    await assert.rejects(updateCart({ ...variant, quantity: 100000 }, a), status(409));
    assert.equal((await loadWishlist(a)).items.length, 1);
    const wishlistItem = saved.items[0];
    const transferred = await updateCart(variant, a);
    assert(transferred.items.some((i) => i.variantId === v.id));
    await updateWishlist({ type: 'remove', ids: [wishlistItem.id] }, a);
    await updateCart(
      { type: 'remove', ids: [transferred.items.find((i) => i.variantId === v.id).id] },
      a,
    );
    assert.equal((await loadWishlist(a)).items.length, 0);
    const old = await loadCart(a);
    const { fallback } = await load('mocks/data/home-config.ts');
    const campaign = {
      title: 'Cart test',
      description: 'Fixture',
      status: 'published',
      automatic: true,
      start: new Date(Date.now() - 60000).toISOString(),
      end: new Date(Date.now() + 60000).toISOString(),
      prices: { [simple.slug]: simple.min - 100 },
    };
    fallback.campaigns.push(campaign);
    assert.equal(
      (await loadCart(a)).items.find((i) => i.productId === simple.publicId).unit,
      simple.min - 100,
    );
    campaign.end = new Date(Date.now() - 1000).toISOString();
    assert.equal(
      (await loadCart(a)).items.find((i) => i.productId === simple.publicId).unit,
      simple.min,
    );
    fallback.campaigns.pop();

    const stockKey = 'commerce-admin-inventory-v1',
      stock = JSON.parse(storage.get(stockKey));
    for (const row of stock.records) if (row.skuId === w.id) row.onHand = 0;
    storage.set(stockKey, JSON.stringify(stock));
    assert((await loadCart(a)).items.find((i) => i.variantId === w.id).issue);
    await assert.rejects(prepare(a), status(409));
    const { optimistic } = await load('modules/customer/cart/useCart.ts');
    assert.equal(count(optimistic(old, { type: 'clear' })), 0);
    assert.equal(count(old), 4);
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider, Outlet } = await import('react-router-dom');
    const { CartContext } = await load('modules/customer/cart/useCart.ts');
    const { default: Page } = await load('modules/customer/cart/CartPage.tsx');
    const app = createMemoryRouter(
      [
        {
          path: '/cart',
          element: h(Outlet, { context: { config: publicSources.config() } }),
          children: [
            { index: true, element: h(CartContext.Provider, { value: { data: old } }, h(Page)) },
          ],
        },
      ],
      { initialEntries: ['/cart'] },
    );
    const markup = renderToStaticMarkup(h(RouterProvider, { router: app }));
    for (const label of [
      'Shopping cart',
      'Order summary',
      simple.name,
      'Saved for later',
      'Select all available',
    ])
      assert(markup.includes(label), label);
    app.dispose();
    await updateCart({ type: 'remove', ids: old.items.map((i) => i.id) }, a);
    assert.equal(count(await loadCart(a)), 0);
    await updateCart(add, b);
    assert.equal(count(await updateCart({ type: 'clear' }, b)), 0);
    assert.equal(storage.get(admin), 'unchanged');
    console.log(
      'Cart API, seller grouping, selection, prices, stock, merge, checkout preparation and rendering checks passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
