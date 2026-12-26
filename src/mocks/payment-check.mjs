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
  const { catalog, buyer } = await load('mocks/data/order-catalog.ts');
  const { execute } = await load('mocks/data/order-actions.ts');
  const { orderDetail } = await load('mocks/data/order-query.ts');
  const { readOrders, orderKey } = await load('mocks/data/order-store.ts');
  const { customerData } = await load('mocks/data/customers.ts');
  const { executePayment: pay } = await load('mocks/data/payment-actions.ts');
  const { paymentDetail, paymentQuery, batchDetail, paymentConfig } = await load(
    'mocks/data/payment-query.ts',
  );
  const { readPayments, paymentKey } = await load('mocks/data/payment-store.ts');
  const { paymentHandlers } = await load('mocks/handlers/payments.ts');
  const { customerHandlers } = await load('mocks/handlers/customers.ts');
  const { send, loadPayments } = await load('modules/admin/payments/shared/service.ts');
  const { reports, split, endpoints } = await load('modules/admin/payments/shared/domain.ts');
  const { defaults, aggregate } = await load('modules/admin/orders/shared/domain.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { todayKey, shiftDay } = await load('modules/admin/dashboard/utils/dates.ts');
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const server = setupServer(...paymentHandlers, ...customerHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const key = () => crypto.randomUUID();
  const today = todayKey();
  try {
    // Migration keeps existing references and posts nothing twice.
    const oldOrders = readOrders();
    assert.equal(paymentDetail('DEMO-SPLIT').payment.reference, 'MOCK-DEMO-SPLIT');
    assert.equal(paymentDetail('DEMO-SPLIT').allocations.length, 2);
    assert.equal(paymentDetail('DEMO-PARTIAL').requirements[0].id, 'DEMO-RF');
    const first = readPayments();
    assert.equal(readPayments().transactions.length, first.transactions.length);
    assert.deepEqual(readOrders().orders, oldOrders.orders);
    for (const o of readOrders().orders) {
      const { figures: f } = paymentDetail(o.id);
      assert.equal(
        f.status,
        o.payment === 'Pending' && f.status === 'Unpaid' ? 'Unpaid' : o.payment,
        o.id,
      );
      if (o.paid !== undefined) assert.equal(o.paid, f.net, o.id);
    }
    assert.equal(paymentDetail('PAY-DEMO-RETRY').attempts.length, 2);
    const walletDemo = paymentDetail('PAY-DEMO-WALLET');
    assert.deepEqual(
      walletDemo.transactions.map((t) => t.type),
      ['Wallet Debit', 'Payment Collection'],
    );
    assert.equal(customerData().people.get('5003').balance, 25);
    // A store saved before this module gains the demo orders and keeps its own.
    const saved = [storage.get(orderKey), storage.get(paymentKey)];
    const legacy = JSON.parse(saved[0]);
    delete legacy.paymentExamples;
    legacy.orders = legacy.orders.filter((o) => o.id === 'DEMO-HOLD');
    storage.set(orderKey, JSON.stringify(legacy));
    assert.equal(readOrders().orders.length, 9);
    [storage.set(orderKey, saved[0]), storage.set(paymentKey, saved[1])];

    assert.deepEqual(split(100, [1, 1, 1]), [33, 33, 34]);
    const customerId = '5000';
    const { snap } = buyer(customerId, defaults);
    const list = catalog();
    const other = list.find(
      (x) => x.sellerId !== list[0].sellerId && x.sites.some((s) => s.available > 3),
    );
    const create = (method, simulation = 'Paid', lines = [list[0], other], extra = {}) =>
      execute({
        action: 'create',
        draft: {
          customerId,
          token: key(),
          shippingId: snap.shipping[0].id,
          billingId: snap.billing[0].id,
          lines: lines.map((x) => ({ skuId: x.skuId, price: x.price, quantity: 1 })),
          shipping: 0,
          discount: 0,
          method,
          simulation,
          customerNote: '',
          ...extra,
        },
      }).id;
    const stock = () => JSON.stringify(getInventorySnapshot().records);
    const before = stock();
    const charge = (orderId, amount, outcome, data = {}) => ({
      action: 'initiate',
      orderId,
      methodId: 'method-upi',
      amount,
      outcome,
      failure: 'DECLINED',
      key: key(),
      ...data,
    });
    const get = paymentDetail;

    // Failure, retry, pending confirmation, duplicate events and partial payment.
    const id = create('UPI', 'Failed');
    const total = get(id).figures.obligation;
    assert.equal(get(id).figures.status, 'Failed');
    assert.throws(() => pay(charge(id, total + 1, 'Success')), /outstanding/);
    const command = charge(id, 1000, 'Pending');
    const { id: attempt } = await send(command);
    assert.throws(() => pay(command), /already recorded/);
    assert.throws(() => pay(charge(id, 1000, 'Success')), /open payment attempt/);
    assert.equal(get(id).figures.net, 0);
    await send({ action: 'simulate', id: attempt, outcome: 'Success', failure: 'DECLINED' });
    assert.throws(
      () => pay({ action: 'simulate', id: attempt, outcome: 'Success', failure: 'DECLINED' }),
      /not awaiting/,
    );
    assert.equal(orderDetail(id).payment, 'Partially Paid');
    assert.equal(orderDetail(id).paid, 1000);
    assert.equal(get(id).attempts[0].status, 'Failed');

    // Wallet split, ledger linkage and protected reversal.
    await send({ action: 'wallet', orderId: id, amount: 2500, key: key() });
    assert.equal(customerData().people.get(customerId).balance, 100);
    assert.throws(
      () => pay({ action: 'wallet', orderId: id, amount: 10001, key: key() }),
      /Insufficient balance/,
    );
    assert.equal(customerData().people.get(customerId).balance, 100);
    const debit = get(id).transactions.find((t) => t.type === 'Wallet Debit');
    assert(customerData().state.entries.some((e) => e.id === debit.sourceReference));
    const direct = await fetch(
      process.env.VITE_API_BASE_URL +
        '/admin/wallet-transactions/' +
        debit.sourceReference +
        '/reverse',
      { method: 'POST', body: JSON.stringify({ reason: 'x' }) },
    );
    assert.equal(direct.status, 422);

    // Authorization, capture and void.
    const due = get(id).figures.outstanding;
    const hold = pay(charge(id, due, 'Authorized')).id;
    assert.equal(get(id).figures.authorized, due);
    assert.throws(
      () => pay({ action: 'capture', id: hold, amount: due + 1, fail: false }),
      /authorized/,
    );
    pay({ action: 'capture', id: hold, amount: due, fail: true });
    assert.equal(get(id).figures.net, 3500);
    pay({ action: 'void', id: hold, reason: 'Test' });
    assert.equal(get(id).figures.authorized, 0);
    assert.throws(
      () => pay({ action: 'capture', id: hold, amount: due, fail: false }),
      /Only an authorized/,
    );
    const second = pay(charge(id, due, 'Authorized')).id;
    await send({ action: 'capture', id: second, amount: due, fail: false });
    assert.throws(
      () => pay({ action: 'capture', id: second, amount: due, fail: false }),
      /Only an authorized/,
    );
    assert.throws(() => pay(charge(id, 1, 'Success')), /fully paid/);
    assert.equal(orderDetail(id).payment, 'Paid');
    assert.equal(orderDetail(id).confirmed, false);
    assert.equal(stock(), before);
    const settled = get(id);
    for (const g of new Set(orderDetail(id).items.map((i) => i.groupId)))
      assert.equal(
        settled.allocations.filter((a) => a.sellerOrderId === g).reduce((n, a) => n + a.amount, 0),
        orderDetail(id)
          .items.filter((i) => i.groupId === g)
          .reduce((n, i) => n + i.total, 0),
      );

    // A cancellation of a split-paid order commits one refund and keeps history.
    const item = orderDetail(id).items[0];
    execute({
      action: 'approve',
      id: execute({
        action: 'cancel',
        id,
        lines: [{ itemId: item.id, quantity: 1 }],
        reason: 'Test',
      }).id,
    });
    assert.equal(get(id).requirements[0].amount, item.total);
    assert.equal(get(id).figures.outstanding, 0);
    assert.equal(orderDetail(id).items[0].commission, item.commission);
    assert.throws(
      () => pay({ action: 'reverse', id: debit.id, reason: 'Test' }),
      /refund requirement/,
    );

    // Disputes cannot commit more than is left to refund.
    const disputeId = pay({
      action: 'dispute',
      reference: debit.id,
      type: 'Wallet Debit Discrepancy',
      amount: 2500,
      description: 'Test',
      severity: 'Low',
      evidence: '',
    }).id;
    assert.throws(
      () =>
        pay({
          action: 'dispute',
          reference: debit.id,
          type: 'Wallet Debit Discrepancy',
          amount: 2500,
          description: 'Test',
          severity: 'Low',
          evidence: '',
        }),
      /already exists/,
    );
    const review = {
      action: 'review',
      id: disputeId,
      status: 'Under Review',
      reviewer: 'Admin',
      note: 'n',
      evidence: '',
      resolution: '',
      remedy: 'No financial change',
      refund: 0,
    };
    assert.throws(() => pay({ ...review, status: 'Closed' }), /cannot move/);
    await send(review);
    assert.throws(() => pay({ ...review, status: 'Resolved' }), /resolution/);
    assert.throws(
      () =>
        pay({
          ...review,
          status: 'Resolved',
          resolution: 'x',
          remedy: 'Refund requirement',
          refund: 2501,
        }),
      /between/,
    );
    pay({
      ...review,
      status: 'Resolved',
      resolution: 'x',
      remedy: 'Refund requirement',
      refund: 2500,
    });
    assert.equal(get(id).figures.committed, item.total + 2500);
    assert.equal(get(id).figures.refunded, 0);

    // Wallet reversal restores the balance once.
    const walletOrder = create('UPI', 'Pending');
    pay({ action: 'cancel', id: get(walletOrder).attempts[0].id, reason: 'Switch method' });
    const walletTxn = pay({ action: 'wallet', orderId: walletOrder, amount: 5000, key: key() }).id;
    await send({ action: 'reverse', id: walletTxn, reason: 'Wrong order' });
    assert.throws(
      () => pay({ action: 'reverse', id: walletTxn, reason: 'Again' }),
      /already reversed/,
    );
    assert.equal(customerData().people.get(customerId).balance, 100);
    assert.equal(get(walletOrder).figures.net, 0);
    execute({ action: 'paid', ids: [walletOrder] });
    assert.equal(orderDetail(walletOrder).payment, 'Paid');
    assert.throws(() => execute({ action: 'paid', ids: [walletOrder] }));

    // Full cancellation releases a hold and blocks new payments.
    const cancelled = create('Credit Card', 'Authorized');
    execute({
      action: 'approve',
      id: execute({
        action: 'cancel',
        id: cancelled,
        lines: orderDetail(cancelled).items.map((i) => ({ itemId: i.id, quantity: 1 })),
        reason: 'Test',
      }).id,
    });
    assert.equal(get(cancelled).figures.authorized, 0);
    assert.equal(get(cancelled).requirements.length, 0);
    assert.throws(() => pay(charge(cancelled, 1, 'Success')), /cancelled/);

    // COD: collection needs delivery, remittance never adds a payment.
    const codId = create('Cash on Delivery', 'Pending', [list[0]]);
    const cod = 'COD-' + codId;
    const collect = (amount, reason = '') => ({
      action: 'collect',
      id: cod,
      amount,
      collector: 'Demo Collector',
      reason,
      confirmed: true,
      key: key(),
    });
    assert.throws(() => pay(collect(100)), /after a delivery/);
    assert.throws(() => execute({ action: 'paid', ids: [codId] }), /COD/);
    execute({ action: 'confirm', ids: [codId] });
    execute({ action: 'allocate', ids: [codId] });
    for (const action of ['pick', 'pack', 'ready', 'dispatch', 'transit', 'out', 'deliver'])
      execute({ action, id: orderDetail(codId).shipments[0].id });
    assert.equal(orderDetail(codId).payment, 'Pending');
    const value = get(codId).figures.obligation;
    assert.throws(() => pay(collect(value - 100)), /shortage/);
    assert.throws(() => pay({ ...collect(value), confirmed: false }), /Confirm/);
    const taken = collect(value - 100, 'Short');
    await send(taken);
    assert.throws(() => pay(taken), /already recorded/);
    assert.equal(get(cod).collection.status, 'Collection Exception');
    assert.throws(() => pay(collect(101)), /collectable/);
    pay(collect(100));
    assert.equal(orderDetail(codId).payment, 'Paid');
    assert.throws(() => pay(collect(1)), /already complete/);
    const remit = (amount, reason = '') => ({
      action: 'remit',
      id: cod,
      amount,
      reference: '',
      reason,
      confirmed: true,
      key: key(),
    });
    assert.throws(() => pay(remit(value + 1)), /held/);
    await send(remit(1000, 'Rest tomorrow'));
    assert.equal(get(cod).collection.remittance, 'Remittance Exception');
    pay(remit(value - 1000));
    assert.equal(get(cod).collection.remittance, 'Remitted');
    assert.throws(() => pay(remit(1)), /no collected cash/);
    assert.equal(get(cod).figures.net, value);
    assert.equal(aggregate(orderDetail(codId)).status, 'Completed');

    // Reconciliation.
    const demo = batchDetail('REC-DEMO-1');
    assert(
      demo.items.some((i) => i.match === 'Matched') &&
        demo.items.some((i) => i.type === 'Missing Internal Transaction'),
    );
    const upi = get(walletOrder).transactions.find(
      (t) => t.type === 'Payment Collection' && t.status === 'Successful',
    );
    const records = [
      {
        reference: upi.providerReference,
        amount: upi.amount - 5,
        fee: upi.fee,
        currency: 'INR',
        status: 'Successful',
      },
      {
        reference: upi.id,
        amount: upi.amount,
        fee: upi.fee,
        currency: 'INR',
        status: 'Successful',
      },
      { reference: 'TYPO', amount: 1000, fee: 2, currency: 'INR', status: 'Successful' },
    ];
    const batch = pay({
      action: 'batch',
      source: 'Mock UPI Provider',
      from: today,
      to: today,
      records,
    }).id;
    assert.throws(
      () => pay({ action: 'batch', source: 'Mock UPI Provider', from: today, to: today, records }),
      /open batch/,
    );
    await send({ action: 'match', id: batch });
    assert.throws(() => pay({ action: 'match', id: batch }), /already matched/);
    let items = batchDetail(batch).items;
    assert.deepEqual(
      items.slice(0, 3).map((i) => i.type),
      ['Amount Mismatch', 'Duplicate Statement Record', 'Missing Internal Transaction'],
    );
    const missing = get(id).transactions.find((t) => t.amount === 1000).id;
    assert.throws(() => pay({ action: 'item', id: items[2].id, notes: '', link: upi.id }));
    await send({ action: 'item', id: items[2].id, notes: 'Typo', link: missing });
    assert.equal(batchDetail(batch).items[2].match, 'Matched');
    assert.throws(() => pay({ action: 'complete', id: batch }), /resolution notes/);
    for (const i of batchDetail(batch).items.filter((x) => x.match !== 'Matched'))
      pay({ action: 'item', id: i.id, notes: 'Escalated', link: '' });
    const amounts = readPayments().transactions.map((t) => t.amount);
    await send({ action: 'complete', id: batch });
    assert.deepEqual(
      readPayments().transactions.map((t) => t.amount),
      amounts,
    );
    const state = (ref) => get(ref).transactions.find((t) => t.id === ref).reconciliation;
    assert.equal(state(missing), 'Reconciled');
    assert.equal(state(upi.id), 'Mismatch');
    assert.equal(get(upi.id).figures.status, 'Paid');
    assert.throws(
      () => pay({ action: 'item', id: items[0].id, notes: 'x', link: '' }),
      /open, matched/,
    );
    pay({
      action: 'match',
      id: pay({ action: 'batch', source: 'COD Remittance', from: today, to: today }).id,
    });

    // Methods and settings.
    const { methods, settings } = paymentConfig();
    const base = methods[0];
    assert.throws(() => pay({ action: 'method', data: { ...base, id: '' } }), /unique/);
    assert.throws(() => pay({ action: 'method', data: { ...base, minimum: 5, maximum: 1 } }));
    const lite = (
      await send({
        action: 'method',
        data: { ...base, id: '', name: 'UPI Lite', code: 'UPI_LITE', groups: ['vip'] },
      })
    ).id;
    const target = create('UPI', 'Failed');
    assert.throws(() => pay(charge(target, 1000, 'Success', { methodId: lite })), /customer group/);
    await send({
      action: 'method',
      data: { ...base, id: lite, name: 'UPI Lite', code: 'UPI_LITE', active: false },
    });
    assert.throws(() => pay(charge(target, 1000, 'Success', { methodId: lite })), /inactive/);
    await send({
      action: 'settings',
      settings: { ...settings, partial: false, capturePolicy: 'Manual', allowCOD: false },
    });
    assert.equal(readOrders().settings.allowCOD, false);
    assert.throws(() => create('Cash on Delivery'), /disabled/);
    assert.throws(() => pay(charge(target, 1000, 'Success')), /Partial payments/);
    pay(charge(target, get(target).figures.outstanding, 'Success'));
    assert.equal(get(target).figures.status, 'Authorized');
    pay({ action: 'settings', settings });
    assert.equal(stock() === before, false); // only the COD dispatch moved stock

    // Reports match their preview, and imported payments stay read-only.
    const range = { from: shiftDay(today, -10), to: today };
    for (const report of reports) {
      const all = paymentQuery('reports', { ...range, report, export: '1' });
      const page = paymentQuery('reports', { ...range, report });
      assert(all.total > 0, report);
      assert.equal(all.rows.length, page.total, report);
      assert.deepEqual(all.rows.slice(0, 15), page.rows, report);
      assert(
        all.rows.every(
          (r) => Object.keys(r.values).join() === Object.keys(all.rows[0].values).join(),
        ),
        report,
      );
      assert.equal(encodeCsv(all.rows).split('\r\n').length, all.total + 1);
    }
    const tx = (f) => paymentQuery('transactions', { ...range, ...f });
    assert(
      tx({ sort: 'Amount (INR)', dir: 'asc' }).rows[0].values['Amount (INR)'] <=
        tx({ sort: 'Amount (INR)' }).rows[0].values['Amount (INR)'],
    );
    assert(tx({ status: 'Failed' }).rows.every((r) => r.values.Status === 'Failed'));
    assert.equal(
      (await loadPayments('transactions', { ...range, search: upi.id })).total > 0,
      true,
    );
    const old = customerData().orders.findLast((o) => !o.managed && o.paymentStatus === 'Paid');
    assert.equal(get('TXN-' + old.id + '-1').payment.orderId, old.id);
    assert.throws(() => pay(charge(old.id, 1, 'Success')), /read-only/);
    const overview = paymentQuery('overview', range);
    assert.equal(Object.keys(overview.charts).length, 10);
    const dash = getDashboardData(range);
    assert(dash['recent-activities'].some((a) => a.kind === 'payment'));
    assert(dash['pending-actions'].some((a) => a.key === 'payments'));
    assert.equal(Object.keys(endpoints).length, 19);
    // Every page renders at its own route with its sidebar entry highlighted.
    const { paymentRoutes } = await load('modules/admin/payments/routes.tsx');
    const { paymentNavigation } = await load('modules/admin/payments/navigation.ts');
    const { getAdminPage } = await load('config/admin-navigation.ts');
    assert.equal(paymentNavigation.length, 11);
    const paths = [
      ...paymentNavigation.map((n) => '/admin/' + n.slug),
      ...[
        'methods/create',
        'methods/x',
        'methods/x/edit',
        'transactions/x',
        'cod/x',
        'wallet/x',
        'reconciliation/create',
        'reconciliation/x',
        'disputes/create',
        'disputes/x',
      ].map((x) => '/admin/payments/' + x),
    ];
    const { createElement: h, Suspense } = await import('react');
    const { renderToPipeableStream } = await import('react-dom/server');
    const { PassThrough } = await import('node:stream');
    const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { Provider } = await import('@radix-ui/react-tooltip');
    const { Sidebar } = await load('layouts/admin/components/Sidebar.tsx');
    // The sidebar shows only what the signed-in admin may open. Server rendering reads the store's initial state.
    const { useAccessStore } = await load('shared/access-control/hooks/store.ts');
    Object.assign(useAccessStore.getInitialState(), {
      me: { isSuper: true, user: { id: 'adm-001' }, roles: [], effective: [] },
    });
    const { Outlet } = await import('react-router-dom');
    for (const path of paths) {
      assert(matchRoutes([{ path: 'admin', children: [paymentRoutes] }], path), path);
      assert(getAdminPage(path)?.label, path);
      const client = new QueryClient();
      client.setQueryData(['admin', 'payments', 'config'], paymentConfig());
      const router = createMemoryRouter(
        [
          {
            path: '/admin',
            element: h(Provider, null, h(Sidebar), h(Suspense, null, h(Outlet))),
            children: [paymentRoutes],
          },
        ],
        { initialEntries: [path] },
      );
      const html = await new Promise((done, fail) => {
        const out = new PassThrough();
        let text = '';
        out.on('data', (d) => (text += d)).on('end', () => done(text));
        const stream = renderToPipeableStream(
          h(QueryClientProvider, { client }, h(RouterProvider, { router })),
          { onAllReady: () => stream.pipe(out), onError: fail },
        );
      });
      assert(html.includes('nav-child-link nav-current'), path);
      assert(/<h1>|stat-skeleton/.test(html), path);
      router.dispose();
      client.clear();
    }
    console.log('Payment checks passed');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
