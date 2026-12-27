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
  const { loadCart, updateCart } = await load('modules/customer/cart/service.ts');
  const server = setupServer(...customerAuthHandlers, ...storefrontHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    for (const path of ['/checkout', '/checkout/review'])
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
    const { checkoutHandlers } = await load('mocks/handlers/checkout.ts');
    const { cartHandlers } = await load('mocks/handlers/cart.ts');
    server.use(...checkoutHandlers, ...cartHandlers);
    const { orderVersion, readOrders, saveOrders } = await load('mocks/data/order-store.ts');
    const { readProductState } = await load('mocks/data/products.ts');
    const { checkout } = await load('mocks/data/checkout.ts');
    const { safeDestination } = await load('modules/customer/auth/contracts.ts');
    const { checkoutKey } = await load('modules/customer/checkout/model.ts');
    const { default: Page } = await load('modules/customer/checkout/CheckoutPage.tsx');
    assert.equal(typeof Page, 'function');
    for (const path of [
      '/checkout',
      '/checkout/address',
      '/checkout/shipping',
      '/checkout/review',
      '/checkout/payment',
    ])
      assert(!matchRoutes([storefrontRoutes], path).at(-1).route.handle.pending);
    assert.equal(safeDestination('/checkout?mode=buy-now'), '/checkout?mode=buy-now');
    assert.equal(safeDestination('/checkout?next=https://untrusted.test'), '/account');
    const products = await publicSources.products();
    const simple = products.find((x) => !x.variants);
    const variant = products.find((x) => x.variants);
    const browser = crypto.randomUUID(),
      root = '/customer/checkout/session';
    function req(path, method = 'GET', body, token, tab = browser) {
      return fetch('http://localhost/api' + path, {
        method,
        body: JSON.stringify(body),
        headers: {
          'Content-Type': 'application/json',
          'X-Checkout-Browser': tab,
          ...(token ? { 'X-Demo-Session': token } : {}),
        },
      });
    }
    async function ok(...args) {
      const res = await req(...args);
      const value = await res.json();
      assert.equal(res.status, 200, JSON.stringify(value));
      return value;
    }
    const empty = await req(root, 'POST', { mode: 'cart' });
    assert.equal(empty.status, 409);
    await updateCart({ type: 'add', productId: simple.publicId, quantity: 1 });
    const guestCart = await loadCart();
    const draft = await ok(root, 'POST', { mode: 'cart' });
    const guestPath = root + '/' + draft.id;
    assert(draft.issues.some((i) => i.code === 'AUTH'));
    assert.equal(
      (await req(guestPath, 'GET', undefined, undefined, crypto.randomUUID())).status,
      404,
    );
    assert.equal((await req(guestPath, 'GET', undefined, a)).status, 404);
    await updateCart({ type: 'merge' }, a);
    const claimed = await ok(guestPath, 'PATCH', { type: 'claim' }, a);
    assert.equal(claimed.pricing.summary.selected, 1);
    assert.equal((await req(guestPath)).status, 404);
    assert.equal((await req(guestPath, 'GET', undefined, b)).status, 404);
    const addr = {
      recipient: 'Riya Demo',
      phone: '9876503210',
      label: 'Home',
      type: 'Home',
      line1: '12 Demo Street',
      line2: '',
      landmark: '',
      city: 'Kolkata',
      district: 'Kolkata',
      state: 'West Bengal',
      pin: '700001',
      country: 'India',
      defaultShipping: true,
      defaultBilling: true,
    };
    const book = await ok('/customer/addresses', 'POST', addr, a);
    const saved = book.find((x) => x.line1 === addr.line1);
    assert(saved);
    const edit = '/customer/addresses/' + saved.id;
    assert.equal((await req(edit, 'PATCH', addr, b)).status, 404);
    assert.equal((await req(edit, 'DELETE', undefined, a)).status, 409);
    const delivery = { address: addr, email: 'demo@example.test', notes: 'Ring the bell' };
    assert.equal(
      (
        await req(
          guestPath + '/address',
          'POST',
          { ...delivery, address: { ...addr, pin: '123' } },
          a,
        )
      ).status,
      422,
    );
    const withAddress = await ok(guestPath + '/address', 'POST', delivery, a);
    assert.deepEqual(withAddress.billing, withAddress.address);
    assert.equal(withAddress.shipping, null);
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const { CheckoutSteps } = await load('modules/customer/checkout/Steps.tsx');
    const router = createMemoryRouter(
      [
        {
          path: '/checkout/review',
          element: h(CheckoutSteps, {
            data: withAddress,
            config: publicSources.config(),
            step: 'review',
          }),
        },
      ],
      { initialEntries: ['/checkout/review'] },
    );
    const html = renderToStaticMarkup(h(RouterProvider, { router }));
    assert(
      html.includes('Estimated total') &&
        html.includes('Shipping confirmation pending') &&
        html.includes('Prepare payment'),
    );
    router.dispose();

    assert(withAddress.fulfillment.every((x) => x.status === 'unknown'));
    assert.equal((await req(guestPath + '/prepare-payment', 'POST', undefined, a)).status, 409);
    await ok(
      edit,
      'PATCH',
      { ...addr, line1: '15 Demo Street', defaultShipping: false, defaultBilling: false },
      a,
    );
    assert.equal((await ok(guestPath, 'GET', undefined, a)).address.line1, '12 Demo Street');
    await ok(edit, 'DELETE', undefined, a);
    const zones = [{ pins: [addr.pin], days: [2, 4], charge: 2999, cod: true }];
    const withZones = await checkout(draft.id, a, browser, false, undefined, zones);
    assert.equal(withZones.stage, 'shipping');
    const parcel = withZones.fulfillment[0];
    await checkout(
      draft.id,
      a,
      browser,
      false,
      { type: 'method', group: parcel.id, method: 'standard' },
      zones,
    );
    const payment = await checkout(draft.id, a, browser, false, { type: 'prepare' }, zones);
    assert.equal(payment.summary.shipping, 2999);
    assert(payment.provisional);
    assert.equal(payment.methods[0], 'cod');
    assert.equal(
      (await req(guestPath + '/coupons/apply', 'POST', { code: 'invalid' }, a)).status,
      422,
    );
    const cartBefore = await loadCart(a);
    assert.equal(
      (await req(root, 'POST', { mode: 'buy-now', productId: variant.publicId, quantity: 1 }, a))
        .status,
      409,
    );
    const buy = await ok(
      root,
      'POST',
      { mode: 'buy-now', productId: simple.publicId, quantity: 1 },
      a,
    );
    assert.deepEqual(await loadCart(a), cartBefore);
    const productState = readProductState();
    const sku = productState.skus.find((x) => x.productId === simple.publicId);
    sku.sellingMinor += 321;
    storage.set('commerce-admin-products-v1', JSON.stringify(productState));
    const updated = await ok(root + '/' + buy.id, 'GET', undefined, a);
    assert.equal(updated.priceDelta, 321);
    assert(updated.issues.some((x) => x.code === 'PRICE'));
    await ok(root + '/' + buy.id, 'PATCH', { type: 'ack', quote: updated.quote }, a);
    assert(
      !(await ok(root + '/' + buy.id, 'GET', undefined, a)).issues.some((x) => x.code === 'PRICE'),
    );
    await updateCart({ type: 'edit', id: cartBefore.items[0].id, quantity: 2 }, a);
    assert((await ok(guestPath, 'GET', undefined, a)).issues.some((x) => x.code === 'CART'));
    assert(
      !(await ok(root + '/' + buy.id, 'GET', undefined, a)).issues.some((x) => x.code === 'CART'),
    );
    const db = JSON.parse(storage.get(checkoutKey));
    db[buy.id].expires = Date.now() - 1;
    storage.set(checkoutKey, JSON.stringify(db));
    assert.equal((await req(root + '/' + buy.id, 'GET', undefined, a)).status, 410);
    const settingsOrders = readOrders();
    settingsOrders.settings.requireCustomer = false;
    saveOrders(settingsOrders);
    const orderBefore = orderVersion();
    const inv = storage.get('commerce-admin-inventory-v1');
    const guestBuy = await ok(root, 'POST', {
      mode: 'buy-now',
      productId: simple.publicId,
      quantity: 1,
    });
    assert(!guestBuy.issues.some((i) => i.code === 'AUTH'));
    await ok(root + '/' + guestBuy.id + '/address', 'POST', delivery);
    await ok(root + '/' + guestBuy.id, 'DELETE');
    assert.equal((await req(root + '/' + guestBuy.id)).status, 404);
    assert.equal((await loadCart()).items.length, 0);
    assert.equal(guestCart.items.length, 1);
    assert.equal(orderVersion(), orderBefore);
    assert.equal(storage.get('commerce-admin-inventory-v1'), inv);
    assert.equal(storage.get(admin), 'unchanged');
    console.log(
      'Checkout routes, ownership, guest claim, address book and snapshots, serviceability, totals, payment preparation, price drift, cart drift, expiry and isolation passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
