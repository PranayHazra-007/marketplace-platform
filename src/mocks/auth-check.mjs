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
  const { customerAuthHandlers } = await load('mocks/handlers/customer-auth.ts');
  const { customerData, saveCustomers } = await load('mocks/data/customers.ts');
  const { queryCustomers } = await load('mocks/data/customer-query.ts');
  const { commit } = await load('mocks/data/customer-actions.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');
  const { storefrontRoutes } = await load('modules/customer/routes.tsx');
  const { safeDestination, registrationSchema } = await load('modules/customer/auth/contracts.ts');
  const { send, getProfile, getPolicy, getDemoCode, storeTicket, token } = await load(
    'modules/customer/auth/service.ts',
  );
  const tab = new Map();
  globalThis.sessionStorage = {
    setItem: (k, v) => tab.set(k, v),
    getItem: (k) => tab.get(k) ?? null,
    removeItem: (k) => tab.delete(k),
  };
  const adminKey = 'commerce-admin-demo-session';
  storage.set(adminKey, 'existing-admin');
  const server = setupServer(...customerAuthHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    for (const path of [
      '/login',
      '/register',
      '/verify-email',
      '/verify-phone',
      '/forgot-password',
      '/reset-password',
      '/account-locked',
      '/account',
      '/account/orders/abc',
    ]) {
      const route = matchRoutes([storefrontRoutes], path).at(-1).route;
      assert.notEqual(route.path, '*');
      if (!path.includes('abc')) assert(!route.handle.pending);
    }
    for (const target of [
      '//external.test',
      'https://example.test',
      '/admin',
      '/admin/login',
      '/account/../admin',
      '/login',
      '/account/%2e%2e/admin',
      '/account\\evil',
    ])
      assert.equal(safeDestination(target), '/account');
    assert.equal(safeDestination('/account/orders/123?view=test'), '/account/orders/123?view=test');
    const demo = (await import('vite')).loadEnv('development', process.cwd());
    if (demo.VITE_CUSTOMER_PASSWORD) {
      const result = await send('login', {
        identity: demo.VITE_CUSTOMER_EMAIL,
        password: demo.VITE_CUSTOMER_PASSWORD,
        remember: false,
      });
      assert.equal(result.session?.id, '5000');
      await send('logout', { token: result.session.token });
    }
    const settings = structuredClone(customerData().state);
    settings.settings.requireEmail = true;
    settings.settings.requirePhone = true;
    saveCustomers(settings);
    const policy = await getPolicy();
    const password = crypto.randomUUID(),
      form = {
        firstName: 'Anika',
        lastName: 'Demo',
        email: 'Anika@EXAMPLE.test',
        phone: '9876543210',
        country: '+91',
        terms: true,
        marketing: true,
        gender: '',
        birth: '',
        password,
        confirm: password,
      };
    const invalid = (status) => (e) => e.status === status;
    assert(!registrationSchema(policy).safeParse({ ...form, terms: false }).success);
    await assert.rejects(send('register', { ...form, confirm: 'wrong' }), invalid(422));
    const { challenge: first } = await send('register', form);
    assert.equal(first.method, 'email');
    assert(!first.masked.includes('Anika'));
    await assert.rejects(send('register', { ...form, phone: '9876543211' }), invalid(409));
    await assert.rejects(
      send('register', { ...form, email: 'another@example.test' }),
      invalid(409),
    );
    const row = queryCustomers({ resource: 'customers', filters: { search: form.email } }).rows[0];
    assert(row);
    const id = row.id;
    assert.equal(customerData().people.get(id).emailCheck, 'Pending');
    assert(customerData().people.get(id).marketing);
    assert(customerData().people.get(id).groups.includes(settings.settings.defaultGroup));
    const answer = async (c) => ({ id: c.id, ...(await getDemoCode(c.id)) });
    form.email = 'corrected@example.test';
    const replacement = await send('email/change', { id: first.id, password, email: form.email });
    await assert.rejects(getDemoCode(first.id), invalid(400));
    const a = await answer(replacement.challenge);
    await assert.rejects(
      send('email/verify', { ...a, code: a.code === '000000' ? '111111' : '000000' }),
      invalid(400),
    );
    const { challenge: phone } = await send('email/verify', a);
    assert.equal(phone.method, 'phone');
    await assert.rejects(send('email/verify', a), invalid(400));
    const { session } = await send('phone/verify', await answer(phone));
    assert.equal(session.phoneCheck, 'Verified');
    assert.equal(session.emailCheck, 'Verified');
    assert.equal(session.id, id);
    assert(!JSON.stringify(session).includes(form.phone));
    assert(!JSON.stringify(session).includes('notes'));

    const { createElement: h } = await import('react'),
      { renderToStaticMarkup } = await import('react-dom/server'),
      { createMemoryRouter, RouterProvider } = await import('react-router-dom'),
      { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { Header } = await load('modules/customer/components/header.tsx'),
      { CustomerProtectedRoute, CustomerGuestRoute } = await load(
        'modules/customer/auth/guards.tsx',
      ),
      { useCustomer } = await load('modules/customer/stores/customer.ts');
    const initial = useCustomer.getInitialState();
    Object.assign(initial, { initialized: true, session: null });
    function render(element, children) {
      const router = createMemoryRouter([{ path: '/account', element, children }], {
        initialEntries: ['/account'],
      });
      return renderToStaticMarkup(
        h(QueryClientProvider, { client: new QueryClient() }, h(RouterProvider, { router })),
      );
    }
    const header = h(Header, { config: { name: 'Commerce' }, items: [], links: [] });
    const visible = (guard) =>
      render(h(guard), [{ index: true, element: h('span', null, 'TARGET') }]).includes('TARGET');
    assert(!render(header).includes(session.name));
    assert(!visible(CustomerProtectedRoute) && visible(CustomerGuestRoute));
    initial.session = session;
    assert(render(header).includes(session.name));
    assert(visible(CustomerProtectedRoute) && !visible(CustomerGuestRoute));
    storeTicket(session);
    assert(tab.has('storefront-ticket-v1'));
    assert.deepEqual(await getProfile(token()), session);
    const login = { identity: form.email, password, remember: true };
    await assert.rejects(send('login', { ...login, password: 'incorrect' }), invalid(401));
    const remembered = (await send('login', login)).session;
    storeTicket(remembered);
    tab.clear();
    assert.deepEqual(await getProfile(token()), remembered);
    assert.equal((await send('login', { ...login, identity: form.phone })).session.id, id);
    const request = { identity: form.email, remember: false };
    const authKey = 'storefront-mock-auth-v1';
    function mutate(fn) {
      const s = JSON.parse(storage.get(authKey));
      fn(s);
      storage.set(authKey, JSON.stringify(s));
    }
    const { challenge: otp } = await send('otp/request', request);
    const old = await answer(otp);
    await assert.rejects(send('email/request-code', { id: otp.id }), invalid(429));
    mutate((s) => {
      s.checks[otp.id].expires = 0;
      s.checks[otp.id].resendAt = 0;
    });
    await assert.rejects(send('otp/verify', old), invalid(400));
    const resent = (await send('email/request-code', { id: otp.id })).challenge;
    const correct = await answer(resent);
    const signed = (await send('otp/verify', correct)).session;
    assert.equal(signed.id, id);
    await assert.rejects(send('otp/verify', correct), invalid(400));
    await send('logout', { token: signed.token });
    await assert.rejects(getProfile(signed.token), invalid(401));
    mutate((s) => {
      s.tickets[remembered.token].expires = 0;
    });
    await assert.rejects(getProfile(remembered.token), invalid(401));
    const none = await send('forgot-password', { ...request, identity: 'missing@example.test' });
    const recovery = await send('forgot-password', request);
    assert.deepEqual(Object.keys(recovery.challenge), Object.keys(none.challenge));
    const next = crypto.randomUUID(),
      data = { ...(await answer(recovery.challenge)), password: next, confirm: next };
    assert.deepEqual(await send('reset-password', data), { done: true });
    await assert.rejects(send('reset-password', data), invalid(400));
    await assert.rejects(getProfile(session.token), invalid(401));
    await assert.rejects(send('login', login), invalid(401));
    const changed = (await send('login', { ...login, password: next })).session;
    commit({
      action: 'status',
      id,
      data: {
        status: 'Suspended',
        reason: 'Test restriction',
        effective: todayKey(),
        review: '',
        notes: 'private',
        capabilities: ['Mock login'],
      },
    });
    await assert.rejects(getProfile(changed.token), invalid(403));
    await assert.rejects(send('login', { ...login, password: next }), invalid(403));
    assert.equal(storage.get(adminKey), 'existing-admin');
    for (const secret of [password, next])
      assert(!JSON.stringify([...storage.values(), ...tab.values()]).includes(secret));
    console.log('Customer authentication checks passed');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
