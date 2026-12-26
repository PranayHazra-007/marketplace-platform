import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
process.env.VITE_SUPER_ADMIN_EMAIL = 'admin@example.com';
process.env.VITE_SUPER_ADMIN_PASSWORD = 'Admin@123';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let server;
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const registry = await load('shared/access-control/constants/permissions.ts');
  const { systemRoles } = await load('shared/access-control/constants/roles.ts');
  const { evaluateAccess, getEffectivePermissions } = await load(
    'shared/access-control/utils/evaluate.ts',
  );
  const { apiRule, pageRule } = await load('shared/access-control/policies/rules.ts');
  const { readAccess, startSession, endSession, accessStorageKey } = await load(
    'mocks/data/access-store.ts',
  );
  const handlers = async (file, name) => (await load(`mocks/handlers/${file}.ts`))[name];
  server = setupServer(
    ...[await handlers('guard', 'guardHandler')],
    ...(await handlers('access', 'accessHandlers')),
    ...(await handlers('auth', 'authHandlers')),
    ...(await handlers('brands', 'brandHandlers')),
    ...(await handlers('warehouses', 'warehouseHandlers')),
    ...(await handlers('sellers', 'sellerHandlers')),
    ...(await handlers('support', 'supportHandlers')),
  );
  server.listen({ onUnhandledRequest: 'error' });

  const api = async (path, method = 'GET', body) => {
    const r = await fetch('http://localhost/api/admin/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
    return { status: r.status, data: await r.json() };
  };
  const expect = async (status, path, method, body) => {
    const r = await api(path, method, body);
    assert.equal(
      r.status,
      status,
      `${method ?? 'GET'} ${path} -> ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`,
    );
    return r.data;
  };

  // Registry and templates.
  assert.equal(new Set(registry.permissionKeys).size, registry.permissionKeys.length);
  assert.equal(systemRoles.length, 16);
  for (const role of systemRoles)
    assert.deepEqual(registry.missingDependencies(role.permissions), [], role.key);
  assert.deepEqual(registry.withDependencies(['refunds.approve']).sort(), [
    'refunds.approve',
    'refunds.view',
    'returns.view',
  ]);

  // Evaluator: default deny, union, expiry, inactive, suspension, deny policy, scope.
  const data = readAccess();
  assert(data.users.length >= 20);
  const idOf = (name) => data.users.find((u) => u.name === name).id;
  const can = (name, permission, extra = {}, d = data) =>
    evaluateAccess(d, { userId: idOf(name), permission, ...extra }).allowed;
  assert(!can('Aditya Kulkarni', 'payments.view'), 'default deny');
  assert(can('Aditya Kulkarni', 'catalog.products.approve'), 'union of two roles');
  assert(!can('Omkar Shetty', 'cms.delete'), 'expired assignment grants nothing');
  assert(
    !can('Karan Bose', 'support.view') && !can('Divya Rao', 'support.view'),
    'inactive and suspended',
  );
  assert(
    !can('Meera Joshi', 'customers.export') && can('Meera Joshi', 'customers.view'),
    'deny policy overrides grant',
  );
  const super_ = data.users[0].name;
  assert(
    registry.permissionKeys.every((k) => can(super_, k)),
    'super admin',
  );
  const kolkata = { resource: { type: 'warehouse', id: 'warehouse-kolkata' } };
  const delhi = { resource: { type: 'warehouse', id: 'warehouse-delhi' } };
  assert(can('Harish Patel', 'warehouses.view', kolkata));
  assert(!can('Harish Patel', 'warehouses.view', delhi), 'other warehouse');
  assert(
    !can('Harish Patel', 'warehouses.view', { resource: { type: 'warehouse' } }),
    'unknown resource fails closed',
  );
  assert(
    !can('Harish Patel', 'inventory.view'),
    'scope unsupported by the permission grants nothing',
  );
  const disabled = structuredClone(data);
  disabled.roles.find((r) => r.key === 'catalog_manager').status = 'disabled';
  assert(!can('Aditya Kulkarni', 'catalog.brands.view', {}, disabled), 'disabled role');
  // An unrestricted grant of one action must not widen the scope of another.
  const mixed = structuredClone(data);
  mixed.roles.push({
    id: 'r-x',
    key: 'x',
    name: 'X',
    status: 'active',
    permissions: ['warehouses.view'],
  });
  mixed.assignments.push({
    id: 'a-x',
    userId: idOf('Harish Patel'),
    roleId: 'r-x',
    scope: { type: 'all', ids: [] },
    status: 'active',
    startsAt: '2000-01-01',
    expiresAt: '',
  });
  assert(
    can('Harish Patel', 'warehouses.view', delhi, mixed) &&
      !can('Harish Patel', 'warehouses.update', delhi, mixed),
  );
  assert(
    getEffectivePermissions(data, idOf('Ravi Chandran')).every((e) =>
      /\.(view|export)$/.test(e.key),
    ),
    'analyst is read only',
  );

  // Route and API mapping.
  assert.equal(pageRule('/admin/products/abc/edit').permission, 'catalog.products.update');
  assert.equal(pageRule('/admin/roles-permissions/simulator').permission, 'permissions.manage');
  assert.equal(pageRule('/admin/nonsense').permission, 'unknown');
  assert.equal(apiRule('DELETE', 'brands/1').permission, 'catalog.brands.delete');
  assert.equal(apiRule('POST', 'refund-transactions/1/simulate').permission, 'refunds.process');
  assert.equal(apiRule('GET', 'something-new').permission, 'unknown');

  // Mock API: 401 without a session.
  endSession();
  await expect(401, 'roles');
  await expect(401, 'brands');

  // Super Admin works and can create, edit, duplicate, assign and delete a role.
  startSession('adm-001');
  await expect(200, 'auth/me/permissions');
  await expect(200, 'access/overview');
  assert(![401, 403].includes((await api('brands')).status), 'guard lets super admin through');
  const role = {
    name: 'Brand Editor',
    key: 'brand_editor',
    description: 'Edits brands only.',
    color: '#112233',
    status: 'active',
    permissions: ['catalog.brands.view', 'catalog.brands.update'],
  };
  const { id } = await expect(200, 'roles', 'POST', role);
  await expect(409, 'roles', 'POST', role);
  await expect(422, 'roles', 'POST', {
    ...role,
    name: 'No view',
    key: 'no_view',
    permissions: ['catalog.brands.update'],
  });
  await expect(422, 'roles', 'POST', {
    ...role,
    name: 'Big',
    key: 'big_role',
    permissions: ['users.admin.view', 'roles.view', 'roles.assign'],
  });
  await expect(200, 'roles/' + id, 'PATCH', { description: 'Edits brand records.' });
  const copy = await expect(200, 'roles/' + id + '/duplicate', 'POST');
  await expect(200, 'roles/' + copy.id, 'PATCH', { status: 'disabled' });
  await expect(200, 'roles/' + copy.id, 'DELETE');
  await expect(403, 'roles/role-super-admin', 'PATCH', { status: 'disabled' });
  await expect(403, 'roles/role-catalog-manager', 'PATCH', { permissions: ['dashboard.view'] });
  await expect(404, 'roles/nope');

  const assignment = {
    userIds: [idOf('Aditya Kulkarni')],
    roleIds: [id],
    mode: 'add',
    scope: { type: 'all', ids: [] },
    startsAt: '',
    expiresAt: '',
    reason: 'test',
  };
  await expect(200, 'role-assignments', 'POST', assignment);
  await expect(409, 'role-assignments', 'POST', assignment);
  await expect(409, 'roles/' + id, 'DELETE');
  await expect(422, 'role-assignments', 'POST', {
    ...assignment,
    userIds: [idOf('Farah Khan')],
    scope: { type: 'assigned_sellers', ids: ['x'] },
  });

  // Protection of the last and bootstrap Super Admin.
  const own = readAccess().assignments.find((a) => a.userId === 'adm-001');
  await expect(409, `role-assignments/${own.id}?confirm=1`, 'DELETE');
  await expect(403, 'users/adm-001/status', 'PATCH', { status: 'SUSPENDED', reason: 'test' });

  // Persistence survives a reload of the store.
  assert(JSON.parse(storage.get(accessStorageKey)).roles.some((r) => r.id === id));

  // A delegated access administrator cannot escalate.
  const admin = await expect(200, 'roles', 'POST', {
    ...role,
    name: 'Access Helper',
    key: 'access_helper',
    permissions: ['users.admin.view', 'roles.view', 'roles.update', 'roles.assign', 'roles.create'],
    confirmHighPrivilege: true,
  });
  await expect(200, 'role-assignments', 'POST', {
    ...assignment,
    userIds: [idOf('Joseph Mathew')],
    roleIds: [admin.id],
  });
  startSession(idOf('Joseph Mathew'));
  await expect(403, 'role-assignments', 'POST', {
    ...assignment,
    userIds: [idOf('Joseph Mathew')],
    roleIds: ['role-super-admin'],
  });
  await expect(403, 'role-assignments', 'POST', {
    ...assignment,
    userIds: [idOf('Farah Khan')],
    roleIds: ['role-super-admin'],
  });
  await expect(403, 'role-assignments', 'POST', {
    ...assignment,
    userIds: [idOf('Farah Khan')],
    roleIds: ['role-finance-manager'],
  });
  await expect(403, 'roles', 'POST', {
    ...role,
    name: 'Escalate',
    key: 'escalate',
    permissions: ['payments.view'],
  });
  await expect(403, 'brands');
  assert(
    readAccess().history.some((e) => e.outcome === 'Denied'),
    'denial is recorded',
  );

  // Restricted role: allowed actions only, including bulk bodies.
  startSession(idOf('Ravi Chandran'));
  await expect(403, 'brands', 'POST', {});
  await expect(403, 'brands/bulk-actions', 'POST', { ids: ['x'], action: 'delete' });
  await expect(403, 'roles');

  // Scoped warehouse access.
  startSession(idOf('Harish Patel'));
  const list = await expect(200, 'warehouses');
  assert.deepEqual(
    list.items.map((w) => w.id),
    ['warehouse-kolkata'],
  );
  assert.equal(list.total, 1);
  await expect(200, 'warehouses/warehouse-kolkata');
  await expect(403, 'warehouses/warehouse-delhi');
  await expect(403, 'warehouses/warehouse-delhi', 'PATCH', {});
  await expect(403, 'warehouses/summary');
  await expect(403, 'warehouses', 'POST', {});
  const transfers = await expect(200, 'warehouse-transfers');
  assert(
    transfers.items.every(
      (t) =>
        t.sourceWarehouseId === 'warehouse-kolkata' &&
        t.destinationWarehouseId === 'warehouse-kolkata',
    ),
  );

  // Scoped sellers.
  startSession(idOf('Ishita Banerjee'));
  const scoped = readAccess().assignments.find((a) => a.userId === idOf('Ishita Banerjee')).scope
    .ids;
  const sellers = await expect(200, 'sellers');
  assert.deepEqual(sellers.items.map((s) => s.id).sort(), [...scoped].sort());

  // Scoped support agent: only own tickets, no aggregate pages, no body-chosen operation.
  startSession(idOf('Asha Verma'));
  await expect(403, 'support/tickets?export=1');
  const tickets = await expect(200, 'support/tickets');
  const { readSupport } = await load('mocks/data/support-store.ts');
  const all = readSupport().tickets;
  const me = readAccess().users.find((u) => u.id === idOf('Asha Verma'));
  assert(
    tickets.rows.length &&
      tickets.rows.every((r) => all.find((t) => t.id === r.id).agentId === me.supportAgentId),
  );
  await expect(200, 'support/tickets/' + tickets.rows[0].id);
  const other = all.find((t) => t.agentId && t.agentId !== me.supportAgentId);
  await expect(403, 'support/tickets/' + other.id);
  await expect(403, `support/tickets/${other.id}/reply`, 'POST', {});
  await expect(403, 'support/dashboard');
  await expect(403, 'support/tickets/merge', 'POST', {});
  await expect(422, 'support/tickets/' + tickets.rows[0].id, 'PATCH', { action: 'merge' });

  // A suspended account loses its session.
  startSession('adm-001');
  await expect(200, `users/${me.id}/status`, 'PATCH', { status: 'SUSPENDED', reason: 'test' });
  startSession(me.id);
  await expect(401, 'support/tickets');

  console.log('Access checks passed');
} finally {
  server?.close();
  await vite.close();
}
