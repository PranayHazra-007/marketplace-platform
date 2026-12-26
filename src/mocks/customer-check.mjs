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
  const { customerData } = await load('mocks/data/customers.ts');
  const { commit } = await load('mocks/data/customer-actions.ts');
  const { queryCustomers, detail } = await load('mocks/data/customer-query.ts');
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');
  const { matches, emptyAddress } = await load('modules/admin/customers/shared/domain.ts');
  const { reports } = await load('modules/admin/customers/shared/contracts.ts');
  const today = todayKey(),
    range = { from: today, to: today };
  const list = (resource, filters = {}) => queryCustomers({ resource, filters });
  // The first shipping, returns and promotion reads add example customers.
  (await load('mocks/data/shipping-store.ts')).readShipping();
  (await load('mocks/data/returns-store.ts')).readReturns();
  (await load('mocks/data/reviews-store.ts')).readReviews();
  (await load('mocks/data/promotion-store.ts')).readPromotions();
  const db = customerData(),
    count = db.all.length;
  const before = getDashboardData(range);
  assert.equal(before.summary.customers.value, count);
  const latest = before['recent-orders'][0];
  assert.equal(
    list('customers/purchase-history', { search: latest.id, customerId: String(latest.customerId) })
      .rows[0].values.Customer,
    latest.customer,
  );
  assert.equal(detail('5003').person.orders, null);
  assert.equal(detail('5000').person.orders, 0);
  console.log(count, 'customers', db.orders.length, 'orders');
  const data = { ...detail('5000').person, email: 'new@example.test', groups: [] };
  const create = { action: 'profile', data, id: '' };
  const { id } = commit(create);
  assert.throws(() => commit(create), /Email/);
  commit({ ...create, id, data: { ...data, firstName: 'New' } });
  assert.equal(detail(id).person.firstName, 'New');
  assert.equal(getDashboardData(range).summary.customers.value, count + 1);
  const group = { ...db.state.groups[0], name: 'New', code: 'NEW', id: '' };
  const gid = commit({ action: 'group', data: group }).id;
  commit({ action: 'group', data: { ...group, id: gid, name: 'Changed' } });
  commit({ action: 'deleteGroup', id: gid });
  const assign = { action: 'bulk', ids: [id], operation: 'Assign', value: 'vip' };
  commit(assign);
  assert.throws(() => commit(assign));
  commit({ ...assign, operation: 'Remove' });
  const rules = [
    { field: 'orders', op: '=', value: '0' },
    { field: 'status', op: '=', value: 'Blocked' },
  ];
  assert(matches(detail(id).person, { join: 'OR', rules }));
  assert(!matches(detail(id).person, { join: 'AND', rules }));
  assert(!matches(detail('5003').person, { join: 'OR', rules }));
  const seg = commit({
    action: 'segment',
    data: { ...db.state.segments[0], id: '', rules, join: 'OR' },
  });
  assert(detail(id).person.segments.includes(seg.id));
  const a = {
    ...emptyAddress,
    customerId: id,
    recipient: 'Test',
    line1: 'Test',
    district: 'Demo',
    city: 'Pune',
    state: 'Demo',
    pin: '410001',
    phone: '9000000000',
  };
  const first = commit({ action: 'address', data: a });
  commit({ action: 'address', data: { ...a, id: first.id, label: 'Work' } });
  commit({ action: 'address', data: a });
  for (const k of ['defaultShipping', 'defaultBilling'])
    assert.equal(detail(id).addresses.filter((x) => x[k]).length, 1);
  assert.throws(() => commit({ action: 'address', data: { ...a, active: false } }));
  assert.throws(() =>
    commit({ action: 'address', data: { ...a, id: first.id, customerId: '5000' } }),
  );
  const adj = {
    action: 'adjust',
    id,
    data: {
      ledger: 'Wallet',
      amount: 1000,
      reference: 'credit',
      reason: 'Test',
      notes: '',
      type: 'Manual credit adjustment',
      expires: '',
    },
  };
  const credit = commit(adj);
  assert.throws(() => commit(adj), /already/);
  const debit = {
    ...adj,
    data: { ...adj.data, type: 'Manual debit adjustment', reference: 'debit', amount: 200 },
  };
  const posted = commit(debit);
  assert.equal(detail(id).person.balance, 8);
  assert.throws(
    () => commit({ ...debit, data: { ...debit.data, amount: 1000, reference: 'bad' } }),
    /Insufficient/,
  );
  commit({ ...adj, data: { ...adj.data, reverse: posted.id, reference: 'rev' } });
  assert.equal(detail(id).person.balance, 10);
  commit({ action: 'freeze', id, reason: 'review', frozen: true });
  assert.throws(
    () => commit({ ...debit, data: { ...debit.data, reference: 'blocked' } }),
    /restricted/,
  );
  commit({ action: 'freeze', id, reason: 'review', frozen: false });
  commit({ ...adj, data: { ...adj.data, reverse: credit.id, reference: 'rev2' } });
  const reward = { ...adj, data: { ...adj.data, ledger: 'Rewards', type: 'Manual credit' } };
  commit(reward);
  assert.throws(() => commit(reward));
  commit({
    action: 'tier',
    data: { ...db.state.tiers[0], id: '', name: 'Test', order: 10, points: 500 },
  });
  assert.equal(detail(id).person.points, 1000);
  for (const status of ['Suspended', 'Blocked', 'Active'])
    commit({
      action: 'status',
      id,
      data: {
        status,
        reason: 'Test',
        notes: '',
        effective: today,
        review: '',
        capabilities: ['New orders'],
      },
    });
  commit({ action: 'note', id, noteId: '', category: 'Test', content: 'Admin only' });
  assert.equal(detail(id).notes.length, 1);
  assert(list('customer-activity', { customerId: id }).total > 10);
  assert.equal(list('customers', { search: 'new@example.test' }).total, 1);
  const page = list('customers', { sort: 'Orders', dir: 'desc', page: '2', status: 'Active' });
  assert.equal(page.rows.length, 15);
  assert(page.rows[0].values.Orders >= page.rows[14].values.Orders);
  for (const report of reports) list('customer-reports', { report, ...range });
  for (const resource of [
    'customers/analytics',
    'customer-groups',
    'customer-segments',
    'customer-addresses',
    'customer-wallets',
    'transactions',
    'rewards',
  ])
    list(resource);
  assert(JSON.parse(storage.get('commerce-admin-customers-v1')).customers[id]);

  const { customerSnapshot } = await load('modules/admin/customers/shared/checkout.ts');
  const checkout = customerSnapshot(detail(id), db.state.settings, db.state.groups);
  assert(!('notes' in checkout));
  assert(checkout.orderEligible);
  const purchase = db.orders.find((o) => o.status === 'Delivered');
  const issue = {
    ...reward,
    id: String(purchase.customerId),
    data: { ...reward.data, type: 'Mock purchase reward', reference: purchase.id },
  };
  commit(issue);
  assert.throws(() => commit(issue), /already/);
  assert.throws(() =>
    commit({
      ...reward,
      data: { ...reward.data, reference: 'excess', type: 'Manual debit', amount: 100000 },
    }),
  );
  const { customerRoutes } = await load('modules/admin/customers/routes.tsx');
  const { customerNavigation } = await load('modules/admin/customers/navigation.ts');
  const { getAdminPage } = await load('config/admin-navigation.ts');
  assert.equal(customerNavigation.length, 10);
  for (const { slug, label } of customerNavigation) {
    assert(matchRoutes([customerRoutes], '/' + slug));
    assert.equal(getAdminPage('/admin/' + slug).label, label);
  }
  for (const child of customerRoutes.children.filter((x) => x.path)) {
    const route = child.path.replace(/:[a-zA-Z]+[?]?/, '5000');
    assert(matchRoutes([customerRoutes], '/customers/' + route));
  }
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
  const { settings, groups, tiers, segments } = customerData().state;
  client.setQueryData(['admin', 'customers', 'config'], { settings, groups, tiers, segments });
  client.setQueryData(['admin', 'customers', 'profile', '5000'], detail('5000'));
  client.setQueryData(['admin', 'customers', 'address', 'addr-50000'], detail('5000').addresses[0]);
  const { getPresetRange } = await load('modules/admin/dashboard/utils/dates.ts');
  for (const resource of [
    'customers/analytics',
    'customers',
    'customer-addresses',
    'customer-groups',
    'customer-segments',
    'customer-wallets',
    'customers/purchase-history',
    'customer-activity',
    'customer-reports',
    'transactions',
    'rewards',
  ]) {
    const filters =
      resource === 'customers/analytics'
        ? getPresetRange('last30')
        : resource === 'customer-reports'
          ? { report: 'Registration' }
          : ['customer-addresses', 'customers/purchase-history', 'customer-activity'].includes(
                resource,
              )
            ? { customerId: '' }
            : {};
    client.setQueryData(['admin', 'customers', { resource, filters }], list(resource, filters));
  }
  for (const [page, path] of Object.entries({
    'overview/Overview': 'overview',
    'management/List': 'list',
    'management/Profile': 'list/5000',
    'management/Editor': 'list/create',
    'groups/Groups': 'groups',
    'segments/Segments': 'segments',
    'activity/Activity': 'activity',
    'addresses/Addresses': 'addresses',
    'wallet-rewards/Wallet': 'wallet-rewards',
    'reports/Reports': 'reports',
    'settings/Settings': 'settings',
    'purchase-history/Purchases': 'purchase-history',
  })) {
    const Component = (await load('modules/admin/customers/' + page + '.tsx')).default;
    const url = '/admin/customers/' + path;
    const router = createMemoryRouter(
      [{ path: url.replace('5000', ':id'), element: h(Provider, null, h(Sidebar), h(Component)) }],
      { initialEntries: [url] },
    );
    const html = renderToStaticMarkup(
      h(QueryClientProvider, { client }, h(RouterProvider, { router })),
    );
    assert(html.includes('<h1>'), page);
    assert(html.includes('nav-nested-toggle nav-current'), path);
    assert(html.includes('nav-child-link nav-current'), path);
    router.dispose();
  }
  client.clear();
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  assert(encodeCsv([{ values: { field: '=SUM(1,2)' } }]).includes("'=SUM"));
  const { customerHandlers } = await load('mocks/handlers/customers.ts');
  const server = setupServer(...customerHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const { send, request } = await load('modules/admin/customers/shared/service.ts');
    const response = await request({ resource: 'customers', filters: { customerId: id } });
    assert.equal(response.rows[0].id, id);
    await send({ action: 'note', id, noteId: '', category: 'Test', content: 'via API' });
    assert.equal(detail(id).notes.length, 2);
    await send({ ...adj, data: { ...adj.data, reference: 'api' } });
    await assert.rejects(send({ ...adj, data: { ...adj.data, reference: 'api' } }));
    assert.equal(detail(id).person.balance, 10);
    const imported = await send({ ...create, data: { ...data, email: 'msw@example.test' } });
    assert.equal(detail(imported.id).person.email, 'msw@example.test');
    await send({ action: 'address', data: { ...a, customerId: imported.id } });
    assert.equal(detail(imported.id).addresses.length, 1);
    await send({
      action: 'status',
      id: imported.id,
      data: {
        status: 'Suspended',
        reason: 'Test',
        effective: today,
        review: '',
        notes: '',
        capabilities: ['New orders'],
      },
    });
    assert(
      !customerSnapshot(detail(imported.id), db.state.settings, db.state.groups).orderEligible,
    );
    const newGroup = await send({ action: 'group', data: group });
    await send({ action: 'deleteGroup', id: newGroup.id });
    const sample = await request({
      resource: 'customers',
      filters: {},
      preview: db.state.segments[0],
    });
    assert(sample.total > 0);
    for (const report of reports) {
      const result = await request({
        resource: 'customer-reports',
        filters: { report, ...range, export: '1' },
      });
      assert.equal(result.rows.length, result.total);
      encodeCsv(result.rows);
    }
  } finally {
    server.close();
  }
  console.log('Customer domain, routes, MSW and export checks passed');
} finally {
  await vite.close();
}
