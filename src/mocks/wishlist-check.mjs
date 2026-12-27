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
  const { readProductState } = await load('mocks/data/products.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  const {
    storageKey,
    identity,
    mergeRecords,
    count,
    comparison,
    initial,
    visibleItems,
    optimistic,
    sorts,
  } = await load('modules/customer/wishlist/model.ts');
  const { loadWishlist, updateWishlist } = await load('modules/customer/wishlist/service.ts');
  const server = setupServer(...customerAuthHandlers, ...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    for (const path of ['/wishlist', '/account/wishlist', '/wishlist/shared/link'])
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
    const list = await publicSources.products();
    const variable = list.find((p) => p.variants),
      simple = list.find((p) => !p.variants);
    const ref = { productId: variable.publicId },
      add = { type: 'add', ...ref };
    const guest = await updateWishlist(add);
    const first = guest.items[0],
      choices = first.choices.filter((c) => c.available);
    const one = { ...add, variantId: choices[0].id },
      two = { ...add, variantId: choices[1].id };
    assert.notEqual(identity(one), identity(two));
    assert.notEqual(identity(one), identity(add));
    assert.equal(count(guest), 1);
    await updateWishlist({ type: 'remove', ids: [first.id] });
    const restored = await updateWishlist({ type: 'undo', id: first.id });
    assert.deepEqual(restored.items[0], first);
    const conflict = (status) => (e) => e.status === status;
    await assert.rejects(updateWishlist(add), conflict(409));
    await assert.rejects(updateWishlist({ ...add, variantId: 'bad' }), conflict(409));
    await assert.rejects(loadWishlist('forged'), conflict(401));
    assert.equal(count(await loadWishlist()), 1);
    const burst = await Promise.allSettled([updateWishlist(one), updateWishlist(one)]);
    assert.equal(burst.filter((x) => x.status === 'fulfilled').length, 1);
    const g = await updateWishlist(two);
    assert.equal(count(g), 3);
    assert.equal(count(optimistic(g, { type: 'clear' })), 0);
    assert.equal(count(g), 3);
    assert.equal(visibleItems(g.items, { ...initial, search: choices[0].label }).length, 1);
    assert.equal(visibleItems(g.items, { ...initial, status: 'In stock' }).length, 3);
    const variant = g.items.find((i) => i.variantId === two.variantId);
    assert.equal(comparison(variant, two, variant.price - 50, variant.currency), 50);
    assert.equal(comparison(variant, one, 1, variant.currency), undefined);
    assert.equal(comparison(variant, two, 1, 'USD'), undefined);
    await assert.rejects(
      updateWishlist({ type: 'replace', id: variant.id, variantId: one.variantId }),
      conflict(409),
    );
    const own = await updateWishlist(add, a);
    assert.equal(mergeRecords(own.items, g.items).length, 3);
    const original = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === storageKey) throw Error('quota');
      original(k, v);
    };
    await assert.rejects(updateWishlist({ type: 'merge' }, a), conflict(503));
    localStorage.setItem = original;
    assert.equal(count(await loadWishlist()), 3);
    const merged = await updateWishlist({ type: 'merge' }, a);
    assert.equal(count(merged), 3);
    assert.equal(merged.items[0].id, own.items[0].id);
    assert.equal(count(await updateWishlist({ type: 'merge' }, a)), 3);
    assert.equal(count(await loadWishlist()), 0);
    assert.equal(count(await loadWishlist(b)), 0);
    await assert.rejects(updateWishlist({ type: 'remove', ids: [variant.id] }, b), conflict(404));
    await assert.rejects(
      updateWishlist({ type: 'remove', ids: [variant.id, crypto.randomUUID()] }, a),
      conflict(404),
    );
    assert.equal(count(await loadWishlist(a)), 3);
    const share = await updateWishlist({ type: 'share' }, a);
    const shared = () => fetch('http://localhost/api/storefront/wishlist/shared/' + share.share.id);
    const result = await (await shared()).json();
    assert.equal(result.items.length, 3);
    assert(
      !/customerId|saved|owner|alerts|phone|email|costMinor|warehouse|sellerId|shareId/.test(
        JSON.stringify(result),
      ),
    );
    await assert.rejects(updateWishlist({ type: 'revoke', id: share.share.id }, b), conflict(404));
    await updateWishlist({ type: 'revoke', id: share.share.id }, a);
    assert.equal((await shared()).status, 404);
    await updateWishlist({ type: 'remove', ids: [variant.id, own.items[0].id] }, a);
    const updated = await updateWishlist(
      {
        type: 'replace',
        id: merged.items.find((i) => i.variantId === one.variantId).id,
        variantId: two.variantId,
      },
      a,
    );
    assert.equal(updated.items[0].variantId, two.variantId);
    const productKey = 'commerce-admin-products-v1';
    const state = readProductState();
    const sku = state.skus.find((s) => s.id === two.variantId);
    sku.sellingMinor -= 50;
    storage.set(productKey, JSON.stringify(state));
    const drop = await loadWishlist(a);
    assert.equal(drop.items[0].change, 50);
    assert.equal(visibleItems(drop.items, { ...initial, status: 'Price dropped' }).length, 1);
    sku.sellingMinor += 100;
    storage.set(productKey, JSON.stringify(state));
    assert.equal((await loadWishlist(a)).items[0].change, -50);
    sku.active = false;
    storage.set(productKey, JSON.stringify(state));
    assert.equal((await loadWishlist(a)).items[0].status, 'Variant unavailable');
    sku.active = true;
    storage.set(productKey, JSON.stringify(state));
    const invKey = 'commerce-admin-inventory-v1',
      originalStock = storage.get(invKey),
      inv = JSON.parse(originalStock);
    for (const r of inv.records) if (r.skuId === sku.id) r.onHand = 0;
    storage.set(invKey, JSON.stringify(inv));
    assert.equal((await loadWishlist(a)).items[0].status, 'Out of stock');
    storage.set(invKey, originalStock);
    const old = storage.get(productKey);
    state.products.find((p) => p.id === ref.productId).publication = 'archived';
    storage.set(productKey, JSON.stringify(state));
    const hidden = await loadWishlist(a);
    assert.equal(hidden.items[0].status, 'Product unavailable');
    assert(!hidden.items[0].product);
    storage.set(productKey, old);
    const data = await updateWishlist({ type: 'add', productId: simple.publicId }, a);
    assert.equal(count(data), 2);
    assert.equal(
      visibleItems(data.items, { ...initial, sort: sorts[2] })[0].product.min,
      Math.min(...data.items.map((i) => i.product.min)),
    );
    const { createElement: h } = await import('react'),
      { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider, Outlet } = await import('react-router-dom');
    const { WishlistContext, applyOptimistic } = await load(
      'modules/customer/wishlist/useWishlist.ts',
    );
    const { default: Page } = await load('modules/customer/wishlist/WishlistPage.tsx');
    const { BottomBar } = await load('modules/customer/components/header.tsx');
    const { QueryClientProvider, QueryClient } = await import('@tanstack/react-query');
    const client = new QueryClient();
    const key = ['customer-private', 'wishlist', 'test'];
    client.setQueryData(key, data);
    const badRemove = { type: 'remove', ids: [data.items[0].id, crypto.randomUUID()] };
    const undo = await applyOptimistic(client, key, badRemove, () => true);
    assert.equal(count(client.getQueryData(key)), 1);
    await assert.rejects(updateWishlist(badRemove, a), conflict(404));
    undo();
    assert.deepEqual(client.getQueryData(key), data);
    const { fallback } = await load('mocks/data/home-config.ts');
    const sale = {
      title: 'Test sale',
      description: 'Fixture',
      status: 'published',
      automatic: true,
      start: new Date(Date.now() - 60000).toISOString(),
      end: new Date(Date.now() + 60000).toISOString(),
      prices: { [simple.slug]: simple.min - 100 },
    };
    fallback.campaigns.push(sale);
    assert.equal(
      (await loadWishlist(a)).items.find((i) => i.productId === simple.publicId).change,
      100,
    );
    sale.end = new Date(Date.now() - 1000).toISOString();
    assert.equal(
      (await loadWishlist(a)).items.find((i) => i.productId === simple.publicId).change,
      0,
    );
    fallback.campaigns.pop();
    const expired = await updateWishlist({ type: 'share' }, a);
    const db = JSON.parse(storage.get(storageKey));
    Object.values(db).find((x) => x.share?.id === expired.share.id).share.expires =
      Date.now() - 1000;
    storage.set(storageKey, JSON.stringify(db));
    assert.equal(
      (await fetch('http://localhost/api/storefront/wishlist/shared/' + expired.share.id)).status,
      404,
    );
    const alerts = { priceDrop: true, restock: true };
    assert.deepEqual((await updateWishlist({ type: 'alerts', alerts }, a)).alerts, alerts);
    assert.equal((await loadWishlist(b)).alerts.priceDrop, false);

    function render(data) {
      const value = { data, index: new Map(data.items.map((item) => [identity(item), item])) };
      const router = createMemoryRouter([
        {
          path: '/',
          element: h(Outlet, { context: { config: publicSources.config() } }),
          children: [
            { index: true, element: h(WishlistContext.Provider, { value }, h(BottomBar), h(Page)) },
          ],
        },
      ]);
      const markup = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(RouterProvider, { router })),
      );
      router.dispose();
      return markup;
    }
    const html = render(data);
    for (const label of [
      'My wishlist',
      simple.name,
      'Wishlist, 2 saved',
      'aria-pressed="true"',
      'Saved option',
      'Select all shown',
    ])
      assert(html.includes(label), label);
    assert(render(await loadWishlist()).includes('Your wishlist is empty'));
    client.clear();
    await send('logout', { token: a });
    await assert.rejects(loadWishlist(a), conflict(401));
    assert.equal(count(await loadWishlist(b)), 0);
    await updateWishlist(add, b);
    assert.equal(count(await updateWishlist({ type: 'clear' }, b)), 0);
    assert.equal(storage.get(admin), 'unchanged');
    console.log(
      'Wishlist guest, account, atomic merge, ownership, sharing, stock, pricing, bulk, sorting, rendering and navigation checks passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
