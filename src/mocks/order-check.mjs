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
  const { catalog, quote, buyer } = await load('mocks/data/order-catalog.ts');
  const { execute, linkedOutbound } = await load('mocks/data/order-actions.ts');
  const { orderDetail, orderQuery, sellerStats } = await load('mocks/data/order-query.ts');
  const { defaults, aggregate, groups, reports } = await load(
    'modules/admin/orders/shared/domain.ts',
  );
  const { customerData } = await load('mocks/data/customers.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { settings } = await load('modules/admin/warehouses/shared/services/repository.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { orderHandlers } = await load('mocks/handlers/orders.ts');
  const { send, loadOrders } = await load('modules/admin/orders/shared/service.ts');
  const server = setupServer(...orderHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const today = todayKey(),
      range = { from: today, to: today },
      before = getDashboardData(range);
    assert(before['recent-orders'].some((o) => orderDetail(o.id).source === 'Dashboard'));
    const list = catalog(),
      customerId = '5000';
    assert.throws(() => buyer('5001', defaults));
    const { snap } = buyer(customerId, defaults);
    const draft = {
      customerId,
      token: crypto.randomUUID(),
      shippingId: snap.shipping[0].id,
      billingId: snap.billing[0].id,
      lines: [list[0], list[2]].map((x) => ({ skuId: x.skuId, price: x.price, quantity: 3 })),
      shipping: 47,
      discount: 169,
      method: 'UPI',
      simulation: 'Paid',
      customerNote: '',
    };
    const q = quote(draft, { ...defaults, taxInclusive: false, taxBasisPoints: 1234 });
    assert.equal(groups(q).length, 2);
    assert.equal(
      aggregate(q).total,
      groups(q).reduce((n, g) => n + g.total, 0),
    );
    assert.equal(aggregate(q).tax, Math.round((aggregate(q).subtotal - 169) * 0.1234));
    assert.throws(() => quote({ ...draft, lines: [{ ...draft.lines[0], quantity: 0 }] }, defaults));
    const { id } = await send({ action: 'create', draft });
    assert.throws(() => execute({ action: 'create', draft }));
    const ids = [id],
      get = () => orderDetail(id),
      first = get().items[0],
      snapshot = get().shipping;
    assert(get().items[1].variant);
    assert.equal(customerData().people.get(customerId).orders, 1);
    assert.equal(getDashboardData(range).summary.orders.value, before.summary.orders.value + 1);
    assert.equal(getDashboardData(range)['recent-orders'][0].id, id);
    assert(sellerStats().get(first.sellerId).totalOrders > 0);
    const stock = () =>
      getInventorySnapshot()
        .records.filter((x) => x.skuId === first.skuId)
        .reduce((a, x) => [a[0] + x.onHand, a[1] + x.reserved], [0, 0]);
    const [onHand, r] = stock();
    await send({ action: 'confirm', ids });
    assert.deepEqual(stock(), [onHand, r]);
    await send({ action: 'allocate', ids });
    assert.deepEqual(stock(), [onHand, r + 3]);
    assert.throws(() => execute({ action: 'allocate', ids }));
    const line = { itemId: first.id, quantity: 1 };
    const c = await send({ action: 'cancel', id, lines: [line], reason: 'Test' });
    await send({ action: 'review', id: c.id });
    await send({ action: 'approve', id: c.id });
    assert.deepEqual(stock(), [onHand, r + 2]);
    assert.equal(get().cancellations[0].refund.amount, Math.floor(first.total / 3));
    assert.throws(() => execute({ action: 'approve', id: c.id }));
    const task = get().shipments[0];
    linkedOutbound(task.outboundId, 'pick', [{ skuId: first.skuId, quantity: 1 }]);
    assert.equal(get().shipments[0].stage, 'Picking');
    for (const action of ['pick', 'pack', 'ready']) execute({ action, id: task.id });
    assert.deepEqual(stock(), [onHand, r + 2]);
    await send({ action: 'dispatch', id: task.id });
    assert.equal(aggregate(get()).stage, 'Partially Dispatched');
    assert.throws(() => execute({ action: 'dispatch', id: task.id }));
    assert.throws(() => execute({ action: 'cancel', id, lines: [line], reason: 'Test' }));
    assert.deepEqual(stock(), [onHand - 2, r]);
    for (const action of ['transit', 'out', 'fail', 'transit', 'out', 'deliver'])
      execute({ id: task.id, action });
    const issue = get().exceptions[0];
    await send({ action: 'hold', ids, reason: 'Verify' });
    await send({
      action: 'resolve',
      id: issue.id,
      status: 'Resolved',
      assignee: 'Admin',
      notes: 'Delivered',
    });
    await send({ action: 'release-hold', ids });
    await send({ action: 'note', id, category: 'Test', content: 'Internal' });
    assert.equal(get().notes[0].content, 'Internal');
    const other = get().items[1];
    execute({
      action: 'approve',
      id: execute({
        action: 'cancel',
        id,
        lines: [{ itemId: other.id, quantity: 3 }],
        reason: 'Test',
      }).id,
    });
    assert.equal(aggregate(get()).status, 'Completed');
    assert.deepEqual(get().shipping, snapshot);
    assert.deepEqual(get().items[0], first);
    const single = {
      ...draft,
      token: crypto.randomUUID(),
      method: 'Cash on Delivery',
      lines: [{ ...draft.lines[0], quantity: 20 }],
    };
    const ref = execute({ action: 'create', draft: single }).id;
    execute({ action: 'confirm', ids: [ref] });
    execute({ action: 'allocate', ids: [ref] });
    assert.equal(new Set(orderDetail(ref).shipments.map((t) => t.warehouseId)).size, 2);
    execute({
      action: 'approve',
      id: execute({
        action: 'cancel',
        id: ref,
        lines: [{ itemId: orderDetail(ref).items[0].id, quantity: 20 }],
        reason: 'Test',
      }).id,
    });
    assert.equal(aggregate(orderDetail(ref)).status, 'Cancelled');
    assert.deepEqual(stock(), [onHand - 2, r]);
    const wallet = {
      ...draft,
      token: crypto.randomUUID(),
      method: 'Wallet',
      lines: [draft.lines[0]],
      shipping: 0,
      discount: first.price * 3 - 100,
    };
    execute({ action: 'create', draft: wallet });
    assert.throws(() => execute({ action: 'create', draft: wallet }));
    assert.equal(customerData().people.get(customerId).balance, 124);
    assert.equal((await loadOrders('list', { ...range, search: id })).rows[0].id, id);
    const asc = orderQuery('list', { ...range, sort: 'Order', dir: 'asc' }),
      page2 = orderQuery('list', { ...range, sort: 'Order', dir: 'asc', page: '2' });
    assert.equal(asc.rows.length, 15);
    assert(asc.rows[14].id < page2.rows[0].id);
    const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
    for (const report of reports) {
      const result = orderQuery('reports', { ...range, report, export: '1' });
      assert.equal(result.rows.length, result.total);
      if (result.total)
        assert(encodeCsv(result.rows).includes(Object.keys(result.rows[0].values)[0]));
    }
    const { orderRoutes } = await load('modules/admin/orders/routes.tsx');
    const { orderNavigation } = await load('modules/admin/orders/navigation.ts');
    assert.equal(orderNavigation.length, 9);
    for (const child of orderRoutes.children.filter((c) => c.path))
      assert(matchRoutes([orderRoutes], '/orders/' + child.path.replace(':id', id)));
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { Provider } = await import('@radix-ui/react-tooltip');
    const { Sidebar } = await load('layouts/admin/components/Sidebar.tsx');
    // The sidebar shows only what the signed-in admin may open. Server rendering reads the store's initial state.
    const { useAccessStore } = await load('shared/access-control/hooks/store.ts');
    Object.assign(useAccessStore.getInitialState(), {
      me: { isSuper: true, user: { id: 'adm-001' }, roles: [], effective: [] },
    });
    const client = new QueryClient();
    client.setQueryData(
      ['admin', 'orders', 'overview', todayKey(new Date(Date.now() - 29 * 86400000)), today],
      orderQuery('overview', range),
    );
    client.setQueryData(['admin', 'orders', 'record', id], get());
    client.setQueryData(['admin', 'orders', 'settings'], {
      settings: defaults,
      warehouse: settings(),
    });
    for (const [name, path] of Object.entries({
      'management/Orders': 'list',
      'management/Details': 'list/' + id,
      'overview/Overview': 'overview',
      'pending/Pending': 'pending',
      'seller-orders/Sellers': 'seller-orders',
      'fulfillment/Fulfillment': 'fulfillment',
      'cancellations/Cancellations': 'cancellations',
      'exceptions/Exceptions': 'exceptions',
      'reports/Reports': 'reports',
      'settings/Settings': 'settings',
    })) {
      const Component = (await load('modules/admin/orders/' + name + '.tsx')).default;
      const url = '/admin/orders/' + path,
        router = createMemoryRouter(
          [
            {
              path: url.replace(id, ':id'),
              element: h(Provider, null, h(Sidebar), h(Component, { section: 'list' })),
            },
          ],
          { initialEntries: [url] },
        );
      const html = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(RouterProvider, { router })),
      );
      assert(html.includes('<h1>'), name);
      assert(html.includes('nav-child-link nav-current'), path);
      router.dispose();
    }
    client.clear();
    console.log('Order checks passed');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
