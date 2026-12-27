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
    const orderRepo = await load('mocks/data/order-store.ts');
    const inv = await load('modules/admin/inventory/shared/services/repository.ts');
    const { publicSources } = await load('mocks/data/storefront.ts');
    const { orderDetail } = await load('mocks/data/order-query.ts');
    const { updateCart, loadCart } = await load('modules/customer/cart/service.ts');
    const { storefrontRoutes } = await load('modules/customer/routes.tsx');
    const { demoDeliveryPin } = await load('modules/customer/payment/model.ts');
    for (const path of [
      '/checkout/payment',
      '/checkout/payment/pending',
      '/checkout/payment/failed',
      '/order-success/demo',
    ])
      assert(!matchRoutes([storefrontRoutes], path).at(-1).route.handle.pending);
    const cfg = orderRepo.readOrders();
    cfg.settings.requireCustomer = false;
    orderRepo.saveOrders(cfg);
    const initial = cfg.orders.length;
    const browser = crypto.randomUUID();
    const addrs = {
      recipient: 'Demo Shopper',
      phone: '9876503210',
      label: 'Home',
      type: 'Home',
      line1: '12 Demo Street',
      line2: '',
      landmark: '',
      city: 'Demo city',
      district: 'Demo district',
      state: 'West Bengal',
      pin: demoDeliveryPin,
      country: 'India',
      defaultShipping: false,
      defaultBilling: false,
    };
    const products = (await publicSources.products()).filter((p) => !p.variants);
    const item = products[0],
      second = products.find((x) => x.store !== item.store);
    assert(second);
    const root = '/customer',
      sessions = root + '/payments/session',
      attempts = root + '/payments/attempts',
      checkout = root + '/checkout/session';
    async function req(path, method = 'GET', body, tab = browser) {
      const res = await fetch('http://localhost/api' + path, {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'X-Checkout-Browser': tab },
      });
      return [res.status, await res.json()];
    }
    async function ok(...args) {
      const [s, data] = await req(...args);
      assert.equal(s, 200, JSON.stringify(data));
      return data;
    }
    async function create(intent) {
      let d = await ok(checkout, 'POST', intent);
      d = await ok(checkout + '/' + d.id + '/address', 'POST', {
        address: addrs,
        email: 'shopper@example.test',
        notes: '',
      });
      for (const parcel of d.fulfillment)
        await ok(checkout + '/' + d.id + '/shipping-method', 'POST', {
          group: parcel.id,
          method: 'standard',
        });
      return ok(sessions, 'POST', { checkoutId: d.id });
    }
    const pay = (p, method, outcome, requestId = crypto.randomUUID()) => ({
      requestId,
      method,
      outcome,
      amount: p.amount,
      currency: 'INR',
    });
    const reserve = () => inv.getInventorySnapshot().records.reduce((n, r) => n + r.reserved, 0);
    await updateCart({ type: 'add', productId: item.publicId, quantity: 1 });
    await updateCart({ type: 'add', productId: second.publicId, quantity: 1 });
    const all = await publicSources.products();
    const variable = all.find((x) => x.variants);
    const { productDetails } = await load('mocks/data/product-details.ts');
    const option = (await productDetails(variable.slug)).variants.find((x) => x.limit);
    const extra = await updateCart({
      type: 'add',
      productId: variable.publicId,
      variantId: option.id,
      quantity: 1,
    });
    const unselected = extra.items.find((x) => x.variantId === option.id);
    await updateCart({ type: 'select', ids: [unselected.id], selected: false });
    const originalReserve = reserve();
    const p = await create({ mode: 'cart' });
    assert.equal(p.methods.length, 6);
    assert.equal((await req(sessions + '/' + p.id, 'GET', undefined, crypto.randomUUID()))[0], 404);
    assert.equal(
      (
        await req(sessions + '/' + p.id + '/initiate', 'POST', {
          ...pay(p, 'UPI', 'success'),
          amount: p.amount + 1,
        })
      )[0],
      409,
    );
    const fail = await ok(
      sessions + '/' + p.id + '/initiate',
      'POST',
      pay(p, 'Credit Card', 'failed'),
    );
    await new Promise((r) => setTimeout(r, 1450));
    const f = await ok(attempts + '/' + fail.id + '/status');
    assert.equal(f.status, 'failed');
    assert.equal(reserve(), originalReserve);
    assert.equal(orderRepo.readOrders().orders.length, initial);
    assert.equal((await loadCart()).items.length, 3);
    const input = pay(p, 'UPI', 'pending');
    const [pending, duplicate] = await Promise.all([
      ok(attempts + '/' + f.id + '/retry', 'POST', input),
      ok(attempts + '/' + f.id + '/retry', 'POST', input),
    ]);
    assert.equal(pending.id, duplicate.id);
    await new Promise((r) => setTimeout(r, 1450));
    assert.equal((await ok(attempts + '/' + pending.id + '/status')).status, 'pending');
    assert.equal(
      (await req(sessions + '/' + p.id + '/initiate', 'POST', pay(p, 'UPI', 'success')))[0],
      409,
    );
    const write = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === orderRepo.orderKey) throw Error('Injected order write failure');
      write(k, v);
    };
    const interrupted = await ok(attempts + '/' + pending.id + '/resolve', 'POST', {
      outcome: 'success',
    });
    localStorage.setItem = write;
    assert.equal(interrupted.status, 'succeeded');
    assert(interrupted.reconciliation);
    assert.equal(orderRepo.readOrders().orders.length, initial);
    assert.equal(reserve(), originalReserve);
    assert.equal((await loadCart()).items.length, 3);
    const place = root + '/checkout/' + p.checkoutId + '/place-order';
    const [placed, again] = await Promise.all([ok(place, 'POST'), ok(place, 'POST')]);
    assert(placed.orderId, placed.reconciliation);
    assert.equal(again.orderId, placed.orderId);
    assert.equal(orderRepo.readOrders().orders.length, initial + 1);
    assert.equal(reserve(), originalReserve + 2);
    assert.deepEqual(
      (await loadCart()).items.map((i) => i.id),
      [unselected.id],
    );
    const order = orderDetail(placed.orderId);
    assert.equal(order.source, 'Storefront');
    assert.equal(order.payment, 'Paid');
    assert.equal(order.shipments.length, 2);
    assert.equal(new Set(order.items.map((i) => i.groupId)).size, 2);
    const receiptPath = root + '/orders/' + order.id + '/confirmation';
    const receipt = await ok(receiptPath);
    assert.equal(receipt.amount, p.amount);
    assert.deepEqual(await ok(receiptPath), receipt);
    assert(!/sellerId|commission|warehouse|costMinor/.test(JSON.stringify(receipt)));
    assert.equal((await req(receiptPath, 'GET', undefined, crypto.randomUUID()))[0], 404);
    await updateCart({ type: 'add', productId: second.publicId, quantity: 1 });
    const buy = await create({ mode: 'buy-now', productId: item.publicId, quantity: 1 });
    const cod = await ok(
      sessions + '/' + buy.id + '/initiate',
      'POST',
      pay(buy, 'Cash on Delivery', 'success'),
    );
    assert(cod.orderId, cod.reconciliation);
    assert.equal(orderDetail(cod.orderId).payment, 'Pending');
    assert.equal((await loadCart()).items.length, 2);
    const cancellation = await create({ mode: 'buy-now', productId: item.publicId, quantity: 1 });
    const started = await ok(
      sessions + '/' + cancellation.id + '/initiate',
      'POST',
      pay(cancellation, 'Net Banking', 'success'),
    );
    assert.equal((await ok(attempts + '/' + started.id + '/cancel', 'POST')).status, 'cancelled');
    assert.equal(orderRepo.readOrders().orders.length, initial + 2);
    for (const method of ['Credit Card', 'Debit Card', 'Net Banking', 'Wallet']) {
      const fresh = await create({ mode: 'buy-now', productId: item.publicId, quantity: 1 });
      const current = await ok(
        sessions + '/' + fresh.id + '/initiate',
        'POST',
        pay(fresh, method, 'success'),
      );
      await new Promise((r) => setTimeout(r, 1450));
      const finished = await ok(attempts + '/' + current.id + '/status');
      assert(finished.orderId, finished.reconciliation);
      assert.equal(orderDetail(finished.orderId).method, method);
      assert.equal(orderDetail(finished.orderId).payment, 'Paid');
    }
    const time = await create({ mode: 'buy-now', productId: item.publicId, quantity: 1 });
    const timed = await ok(
      sessions + '/' + time.id + '/initiate',
      'POST',
      pay(time, 'Wallet', 'timeout'),
    );
    await new Promise((r) => setTimeout(r, 1450));
    assert.equal((await ok(attempts + '/' + timed.id + '/status')).status, 'expired');
    assert.equal(orderRepo.readOrders().orders.length, initial + 6);

    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider, Outlet } = await import('react-router-dom');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { useCustomer } = await load('modules/customer/stores/customer.ts');
    const { default: Page } = await load('modules/customer/payment/OrderConfirmationPage.tsx');
    Object.assign(useCustomer.getInitialState(), { initialized: true });
    const client = new QueryClient();
    client.setQueryData(['storefront', 'order-confirmation', undefined, order.id], receipt);
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: h(Outlet, { context: { config: publicSources.config() } }),
          children: [{ path: 'order-success/:orderId', element: h(Page) }],
        },
      ],
      { initialEntries: ['/order-success/' + order.id] },
    );
    const html = renderToStaticMarkup(
      h(QueryClientProvider, { client }, h(RouterProvider, { router })),
    );
    assert(html.includes('Order placed') && html.includes(order.id));
    router.dispose();
    client.clear();
    console.log(
      'Payment attempts, idempotency, rollback, inventory, storefront orders, COD, confirmation privacy, cart cleanup and rendering passed',
    );
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
