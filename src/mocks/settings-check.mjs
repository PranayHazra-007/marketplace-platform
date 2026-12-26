// Run: node src/mocks/settings-check.mjs
import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
globalThis.localStorage = new Proxy(
  {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
  {
    ownKeys: () => [...storage.keys()],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  },
);
process.env.VITE_API_BASE_URL = 'http://localhost/api';
process.env.VITE_SUPER_ADMIN_EMAIL = 'owner@example.test';
process.env.VITE_SUPER_ADMIN_PASSWORD = 'check-only-password';
const vite = await createServer({
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let server;
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const { guardHandler } = await load('mocks/handlers/guard.ts');
  const { authHandlers } = await load('mocks/handlers/auth.ts');
  const { accessHandlers } = await load('mocks/handlers/access.ts');
  const { settingsHandlers } = await load('mocks/handlers/settings.ts');
  const { sellerHandlers } = await load('mocks/handlers/sellers.ts');
  const { attachAudit } = await load('mocks/audit-hook.ts');
  const { record, redact, readAuditLog } = await load('shared/audit/log.ts');
  const { commissionFor } = await load('modules/admin/sellers/shared/services/commission.ts');
  const { schemaOf, defaultsOf, groupIds } = await load('shared/configuration/groups.ts');
  const { readOrders } = await load('mocks/data/order-store.ts');
  const { safeCell } = await load('modules/admin/audit-logs/utils/export.ts');
  const { pageRule, apiRule } = await load('shared/access-control/policies/rules.ts');
  server = setupServer(
    guardHandler,
    ...accessHandlers,
    ...settingsHandlers,
    ...authHandlers,
    ...sellerHandlers,
  );
  attachAudit(server.events);
  server.listen({ onUnhandledRequest: 'error' });
  const call = async (path, method = 'GET', body) => {
    const r = await fetch('http://localhost/api/admin/' + path, {
      method,
      body: body && JSON.stringify(body),
    });
    await new Promise((done) => setTimeout(done, 30)); // the audit listener runs after the response
    return { status: r.status, data: await r.json() };
  };

  // Pure rules
  const rule = { type: 'hybrid', ratePercent: 10, fixedMinor: 500, minMinor: null, maxMinor: null };
  assert.equal(commissionFor(rule, 10005, 2), 1001 + 1000);
  assert.equal(commissionFor({ ...rule, maxMinor: 1500 }, 10005, 2), 1500);
  assert.equal(commissionFor({ ...rule, type: 'percentage', minMinor: 100 }, 10, 1), 100);
  assert.deepEqual(redact({ password: 'x', passwordMinLength: 12, nested: { apiKey: 'k' } }), {
    password: '[redacted]',
    passwordMinLength: 12,
    nested: { apiKey: '[redacted]' },
  });
  for (const id of groupIds)
    assert.ok(schemaOf(id).safeParse(defaultsOf(id)).success, 'defaults of ' + id);
  assert.ok(
    !schemaOf('orders').safeParse({ ...defaultsOf('orders'), minimumMinor: 500, maximumMinor: 100 })
      .success,
  );
  assert.ok(safeCell('=1+1').startsWith("'"));
  assert.equal(pageRule('/admin/audit-logs/financial').permission, 'audit-logs.financial.view');
  assert.equal(apiRule('PATCH', 'settings/security').permission, 'settings.security.update');
  record({ type: 'Twice', category: 'system', module: 'Check', action: 'x' });
  record({ type: 'Twice', category: 'system', module: 'Check', action: 'x' });
  assert.equal(readAuditLog().filter((e) => e.type === 'Twice').length, 1);

  // Sign-in events never contain the password.
  assert.equal((await call('settings/general')).status, 401);
  assert.equal(
    (await call('auth/login', 'POST', { email: 'owner@example.test', password: 'wrong-password' }))
      .status,
    401,
  );
  assert.equal(
    (
      await call('auth/login', 'POST', {
        email: 'owner@example.test',
        password: 'check-only-password',
      })
    ).status,
    200,
  );
  assert.ok(readAuditLog().some((e) => e.type === 'Login failed'));
  assert.ok(readAuditLog().some((e) => e.type === 'Login succeeded'));
  assert.ok(!JSON.stringify(readAuditLog()).includes('check-only-password'));

  // Settings save, version conflict, canonical order store, audit diff.
  let r = await call('settings/tax', 'PATCH', { values: { taxBasisPoints: 1800 }, version: 0 });
  assert.equal(r.status, 200);
  assert.equal(readOrders().settings.taxBasisPoints, 1800);
  assert.equal(
    (await call('settings/tax', 'PATCH', { values: { taxBasisPoints: 500 }, version: 0 })).status,
    409,
  );
  assert.equal(
    (await call('settings/general', 'PATCH', { values: { supportEmail: 'nope' }, version: 0 }))
      .status,
    422,
  );
  r = await call('audit/configuration');
  assert.ok(
    r.data.items.some((e) =>
      e.changes.some((c) => c.field === 'taxBasisPoints' && c.previous === 0 && c.next === 1800),
    ),
  );

  // A canonical module mutation is recorded with its previous value.
  const rules = (await call('commission-rules')).data;
  assert.equal(
    (await call('commission-rules/' + rules[0].id, 'PATCH', { ...rules[0], ratePercent: 11 }))
      .status,
    200,
  );
  const change = readAuditLog().find((e) => e.category === 'financial');
  assert.ok(
    change.changes.some((c) => c.field === 'ratePercent' && c.previous === 10 && c.next === 11),
  );

  // Tax rules reject overlaps.
  const tax = {
    name: 'Again',
    category: 'Standard',
    ratePercent: 12,
    hsn: '',
    jurisdiction: 'India',
    exempt: false,
    startsAt: '2026-02-01',
    endsAt: '',
    status: 'active',
  };
  assert.equal((await call('settings/tax/rules', 'POST', tax)).status, 409);

  // Backup and restore
  const file = (
    await call('settings/backup/export', 'POST', { include: ['settings', 'orders', 'sellers'] })
  ).data;
  assert.ok(!('history' in file.data.settings));
  assert.equal(
    (await call('settings/backup/preview', 'POST', { file: { nonsense: true } })).status,
    422,
  );
  const hostile = structuredClone(file);
  hostile.data.access = { users: [{ id: 'intruder' }] };
  hostile.data.settings.groups.security = { values: { maxAttempts: 10 }, version: 1 };
  const preview = (await call('settings/backup/preview', 'POST', { file: hostile })).data;
  assert.ok(preview.items.find((i) => i.id === 'access').error);
  const before = readAuditLog().length;
  r = await call('settings/backup/restore', 'POST', {
    file: hostile,
    include: ['access', 'settings', 'orders'],
    mode: 'replace',
    confirm: true,
  });
  assert.deepEqual(
    r.data.results.map((x) => x.ok),
    [false, true, true],
  );
  assert.ok(!storage.get('commerce-admin-access-v1').includes('intruder'));
  assert.equal(JSON.parse(storage.get('commerce-admin-settings-v1')).groups.security, undefined);
  assert.ok(readAuditLog().length > before);

  // Exports and limited access
  assert.ok(
    (await call('audit/exports', 'POST', { type: 'All', format: 'CSV' })).data.events.length,
  );
  const users = (await call('users?pageSize=100')).data;
  assert.equal((await call('audit/overview')).status, 200);
  const limited = JSON.parse(storage.get('commerce-admin-access-v1')).users.find(
    (u) => u.name === 'Aditya Kulkarni',
  );
  assert.ok(users && limited);
  await call('auth/logout', 'POST');
  await call('auth/demo-login', 'POST', { userId: limited.id });
  assert.equal((await call('settings/general', 'PATCH', { values: {}, version: 0 })).status, 403);
  assert.equal((await call('audit/financial')).status, 403);
  assert.equal((await call('settings/backup/export', 'POST', { include: ['orders'] })).status, 403);
  console.log('Settings and audit checks passed.');
} finally {
  server?.close();
  await vite.close();
}
