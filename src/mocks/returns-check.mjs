import { createServer } from 'vite';
import { setupServer } from 'msw/node';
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
  const { execute } = await load('mocks/data/order-actions.ts');
  const { readOrders } = await load('mocks/data/order-store.ts');
  const { buyer, catalog } = await load('mocks/data/order-catalog.ts');
  const { readPayments } = await load('mocks/data/payment-store.ts');
  const { liveFigures, requirements } = await load('mocks/data/payment-ledger.ts');
  const { customerData } = await load('mocks/data/customers.ts');
  const { readReturns, allReturns } = await load('mocks/data/returns-store.ts');
  const { executeReturn, eligibility, refundQuote } = await load('mocks/data/returns-actions.ts');
  const { returnsQuery, returnDetail, refundDetail, returnsConfig } = await load(
    'mocks/data/returns-query.ts',
  );
  const { readShipping } = await load('mocks/data/shipping-store.ts');
  const { returnHandlers } = await load('mocks/handlers/returns.ts');
  const { send, loadReturns } = await load('modules/admin/returns-refunds/shared/service.ts');
  const domain = await load('modules/admin/returns-refunds/shared/domain.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { inboundDetail } = await load('modules/admin/warehouses/shared/services/repository.ts');
  const { todayKey, shiftDay } = await load('modules/admin/dashboard/utils/dates.ts');
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const { daysAgo } = await load('mocks/data/clock.ts');
  const server = setupServer(...returnHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const today = todayKey();
  const key = () => crypto.randomUUID();
  const run = (c) => executeReturn(c).id;
  const stock = (skuId) =>
    getInventorySnapshot()
      .records.filter((r) => r.skuId === skuId)
      .reduce((n, r) => [n[0] + r.onHand, n[1] + r.reserved, n[2] + r.unavailable], [0, 0, 0]);
  const order = (id) => readOrders().orders.find((o) => o.id === id);
  const get = (id) => readReturns().returns.find((r) => r.id === id);
  const figures = (id) => liveFigures(readPayments(), order(id));
  const refuse = (command, pattern) => {
    // Reading shipping adopts new orders first, so only the command itself can change the storage.
    readShipping();
    const before = JSON.stringify([...storage]);
    assert.throws(() => executeReturn(command), pattern);
    assert(JSON.stringify([...storage]) === before, 'A refused command changes nothing');
  };
  const balance = (id, ledger) =>
    customerData()
      .state.entries.filter((e) => e.customerId === id && e.ledger === ledger)
      .reduce((n, e) => n + e.amount, 0);
  try {
    // The examples run once and cover every state.
    const s = readReturns();
    assert.equal(s.returns.length, 25);
    readReturns();
    assert.equal(readReturns().returns.length, 25);
    const states = new Set(s.returns.map((r) => r.status));
    for (const x of domain.returnStatuses)
      if (!['Approved', 'Received', 'Inspection Completed'].includes(x)) assert(states.has(x), x);
    for (const r of s.returns)
      for (const i of r.items) {
        const o = order(r.orderId);
        const item = o.items.find((x) => x.id === i.itemId);
        assert(item.returned <= item.quantity);
        assert(i.received <= i.approved);
      }
    // Refunds never exceed the money that was collected.
    for (const o of readOrders().orders.filter((x) => x.source === 'Admin'))
      assert(figures(o.id).net >= 0, o.id);
    const inbound = s.returns.filter((r) => r.inboundId).map((r) => r.inboundId);
    assert.equal(new Set(inbound).size, inbound.length, 'One inbound record for each return');
    assert.equal(new Set(s.adjustments.map((a) => a.key)).size, s.adjustments.length);

    // Split payment: the refund is divided in proportion to what each source can return.
    const split = s.returns.find(
      (r) =>
        order(r.orderId).items[0].quantity === 2 &&
        r.sellerId &&
        readPayments().transactions.some(
          (t) => t.orderId === r.orderId && t.type === 'Wallet Debit',
        ),
    );
    const parts = refundDetail(split.requirementId).transactions;
    assert.equal(parts.length, 2);
    assert.equal(
      parts.reduce((n, t) => n + t.amount, 0),
      149900,
    );
    assert(
      parts.some((t) => t.methodType === 'Wallet') && parts.some((t) => t.methodType === 'UPI'),
    );

    // A new delivered order, created with the public commands.
    const person = order(s.returns[0].orderId).customerId;
    const { snap } = buyer(person, readOrders().settings);
    const make = (lines, { method = 'UPI', discount = 0, age = 3, deliver = true } = {}) => {
      const list = catalog();
      return daysAgo(age, () => {
        const { id } = execute({
          action: 'create',
          draft: {
            token: key(),
            customerId: person,
            shippingId: snap.shipping[0].id,
            billingId: snap.billing[0].id,
            lines: lines.map(([skuId, quantity]) => ({
              skuId,
              quantity,
              price: list.find((c) => c.skuId === skuId).price,
            })),
            discount,
            shipping: 4900,
            method,
            simulation: 'Paid',
            customerNote: '',
          },
        });
        if (!order(id).confirmed) execute({ action: 'confirm', ids: [id] });
        if (!order(id).shipments.length)
          execute({ action: 'allocate', ids: [id], warehouseId: 'warehouse-kolkata' });
        if (deliver)
          for (const t of order(id).shipments)
            for (const action of ['pick', 'pack', 'ready', 'dispatch', 'transit', 'out', 'deliver'])
              execute({ action, id: t.id });
        return id;
      });
    };
    const draft = (orderId, quantity, extra = {}) => {
      const o = order(orderId);
      return {
        token: key(),
        orderId,
        sellerOrderId: o.items[0].groupId,
        lines: [{ itemId: o.items[0].id, quantity }],
        reason: 'Size or Fit Issue',
        description: 'Check script',
        notes: '',
        resolution: 'Refund',
        exchangeSkus: {},
        evidence: [],
        exception: '',
        ...extra,
      };
    };
    const xl = 'sku-ct-b-xl';
    const id = make([[xl, 3]], { discount: 10001 });
    const first = order(id).items[0];
    assert.equal(first.policy.returnDays, 7, 'The order keeps its return policy');

    // Eligibility and duplicate protection.
    refuse({ action: 'create', draft: draft(id, 4) }, /Units left/);
    const d = draft(id, 2);
    let before = stock(xl);
    const net = figures(id).net;
    const ret = run({ action: 'create', draft: d });
    refuse({ action: 'create', draft: d }, /already created/);
    refuse({ action: 'create', draft: draft(id, 2) }, /1 of 3 left/);
    assert.deepEqual(stock(xl), before, 'A request does not change stock');
    assert.equal(figures(id).net, net, 'A request does not change money');
    const undelivered = make([[xl, 1]], { deliver: false });
    assert.equal(
      eligibility({ ...draft(undelivered, 1) }).eligible,
      false,
      'Undelivered units cannot be returned',
    );
    const old = make([[xl, 1]], { age: 20 });
    refuse({ action: 'create', draft: draft(old, 1) }, /Return window/);
    const late = run({ action: 'create', draft: draft(old, 1, { exception: 'Approved by lead' }) });
    assert.equal(get(late).exception, 'Approved by lead');
    refuse(
      { action: 'create', draft: draft(old, 1, { exception: 'Approved by lead' }) },
      /Units left/,
    );
    run({ action: 'cancel', id: late, reason: 'Not needed' });
    before = stock(xl);

    // Approval.
    const [line] = get(ret).items;
    refuse({ action: 'reject', id: ret, reason: '' }, /reason/);
    refuse(
      {
        action: 'approve',
        id: ret,
        lines: [{ itemId: line.itemId, quantity: 3 }],
        notes: '',
        withoutReturn: false,
      },
      /at most 2/,
    );
    const approve = (returnId, quantity) =>
      run({
        action: 'approve',
        id: returnId,
        lines: [{ itemId: get(returnId).items[0].itemId, quantity }],
        notes: '',
        withoutReturn: false,
      });
    approve(ret, 2);
    assert.throws(() => approve(ret, 2), /already/);
    assert.equal(figures(id).net, net, 'Approval does not refund');
    assert.deepEqual(stock(xl), before, 'Approval does not restock');

    // Reverse pickup, inbound and inspection.
    const pickup = (returnId) =>
      run({
        action: 'pickup',
        returnId,
        partnerId: 'partner-marketplace',
        service: 'Standard Delivery',
        warehouseId: 'warehouse-kolkata',
        date: today,
        window: '12:00 - 15:00',
        collector: 'Collector A',
        notes: '',
        parcel: { type: 'Box', grams: 500, length: 20, width: 20, height: 10, fragile: false },
      });
    const lines = (returnId, quantity) => [{ itemId: get(returnId).items[0].itemId, quantity }];
    const p = pickup(ret);
    assert.throws(() => pickup(ret), /already has an active/);
    refuse({ action: 'receive', id: p, lines: lines(ret, 2), reason: '' }, /arrival/);
    refuse({ action: 'collect', id: p, lines: lines(ret, 3), reason: '' }, /Only 2/);
    const collect = (returnId, pickupId, quantity) => {
      run({ action: 'collect', id: pickupId, lines: lines(returnId, quantity), reason: '' });
      for (const status of ['In Transit', 'Arrived'])
        run({ action: 'track', id: pickupId, status, location: 'Hub' });
      run({ action: 'receive', id: pickupId, lines: lines(returnId, quantity), reason: '' });
    };
    collect(ret, p, 2);
    refuse({ action: 'receive', id: p, lines: lines(ret, 2), reason: '' }, /already received/);
    assert.deepEqual(
      stock(xl),
      [before[0] + 2, before[1], before[2] + 2],
      'Received units are on hand but unavailable',
    );
    assert.equal(inboundDetail(get(ret).inboundId).sourceReference, ret);
    refuse(
      {
        action: 'dispose',
        id: ret,
        lines: [{ itemId: line.itemId, disposition: 'Restock as Sellable', quantity: 2 }],
        notes: '',
      },
      /inspection first/,
    );
    const inspect = (returnId, result) => {
      run({ action: 'inspect', id: 'INS-' + returnId });
      return {
        action: 'completeInspection',
        id: 'INS-' + returnId,
        lines: [
          {
            itemId: get(returnId).items[0].itemId,
            accepted: 0,
            damaged: 0,
            rejected: 0,
            refundable: 0,
            condition: 'Opened and Resellable',
            packaging: 'Opened',
            accessories: true,
            serial: 'Not applicable',
            notes: 'Checked',
            ...result,
          },
        ],
        checklist: [...domain.checklist],
        evidence: [],
        notes: 'Checked',
      };
    };
    const inspection = inspect(ret, { accepted: 1, damaged: 1, refundable: 2 });
    refuse({ ...inspection, lines: [{ ...inspection.lines[0], damaged: 0 }] }, /must equal/);
    refuse({ ...inspection, checklist: [] }, /checklist/);
    run(inspection);
    refuse(inspection, /already completed/);
    assert.equal(order(id).items[0].returned, 2);
    refuse(
      {
        action: 'dispose',
        id: ret,
        lines: [{ itemId: line.itemId, disposition: 'Restock as Sellable', quantity: 2 }],
        notes: '',
      },
      /Only accepted units/,
    );
    run({
      action: 'dispose',
      id: ret,
      lines: [
        { itemId: line.itemId, disposition: 'Restock as Sellable', quantity: 1 },
        { itemId: line.itemId, disposition: 'Quarantine', quantity: 1 },
      ],
      notes: '',
    });
    assert.deepEqual(
      stock(xl),
      [before[0] + 2, before[1], before[2] + 1],
      'On hand is not raised twice',
    );
    run({
      action: 'release',
      id: ret,
      itemId: line.itemId,
      from: 'Quarantine',
      to: 'Authorized Disposal',
      quantity: 1,
      reason: 'Cannot be repaired',
    });
    assert.deepEqual(
      stock(xl),
      [before[0] + 1, before[1], before[2]],
      'Disposed units leave stock',
    );

    // Refund calculation: price less discount, rounded so that all parts add up to the line.
    const q = get(ret).requirementId;
    const goods = first.total - first.shipping;
    const expected = Math.floor((goods * 2) / 3);
    assert.equal(refundDetail(q).refund.amount, expected);
    const pay = (requirementId, amount, extra = {}) => ({
      action: 'refund',
      requirementId,
      amount,
      mode: 'Original payment method',
      outcome: 'Success',
      key: key(),
      ...extra,
    });
    refuse(pay(q, 100), /can be refunded now|Approve/);
    refuse({ action: 'approveRefund', id: q, amount: expected + 1, notes: '' }, /maximum refund/);
    run({ action: 'approveRefund', id: q, amount: 100000, notes: '' });
    refuse(pay(q, 100001), /can be refunded now/);
    assert.equal(
      refundQuote({ requirementId: q, amount: 60000, mode: 'Original payment method' }).parts
        .length,
      1,
    );
    const half = pay(q, 60000);
    run(half);
    refuse(half, /already submitted/);
    assert.equal(refundDetail(q).refund.status, 'Partially Refunded');
    assert.equal(order(id).payment, 'Partially Refunded');
    const failed = run(pay(q, 40000, { outcome: 'Failed' }));
    assert.equal(figures(id).net, net - 60000, 'A failed refund moves no money');
    refuse({ action: 'settleRefund', id: failed, outcome: 'Success' }, /already failed/);
    const retry = run({ action: 'retryRefund', id: failed, outcome: 'Pending', key: key() });
    refuse(
      { action: 'retryRefund', id: failed, outcome: 'Success', key: key() },
      /already retried/,
    );
    assert.equal(figures(id).net, net - 60000, 'A pending refund moves no money');
    refuse(pay(q, 1), /can be refunded now/);
    run({ action: 'settleRefund', id: retry, outcome: 'Success' });
    refuse({ action: 'settleRefund', id: retry, outcome: 'Success' }, /already successful/);
    assert.equal(figures(id).net, net - 100000);
    assert.equal(get(ret).status, 'Resolution Pending');
    const wallet = balance(person, 'Wallet');
    run({ action: 'approveRefund', id: q, amount: expected, notes: '' });
    const last = run(pay(q, expected - 100000, { mode: 'Customer Wallet' }));
    assert.equal(balance(person, 'Wallet'), wallet + expected - 100000);
    assert.equal(
      customerData().state.entries.filter((e) => e.reference === last).length,
      1,
      'One wallet credit for each refund',
    );
    assert.equal(figures(id).net, net - expected);
    assert.equal(get(ret).status, 'Completed');
    assert.equal(refundDetail(q).refund.status, 'Refunded');
    refuse(pay(q, 1), /can be refunded now/);
    const own = readReturns().adjustments.filter((a) => a.returnId === ret);
    const total = (type) => own.filter((a) => a.type === type).reduce((n, a) => n + a.amount, 0);
    assert.equal(total('Seller Gross Earnings Reversal'), -expected);
    assert.equal(total('Platform Commission Reversal'), Math.floor((first.commission * 2) / 3));

    // The last unit completes the line exactly.
    const rest = run({ action: 'create', draft: draft(id, 1) });
    assert.equal(get(rest).items[0].value.total, goods - expected);
    run({
      action: 'approve',
      id: rest,
      lines: lines(rest, 1),
      notes: 'Keep the product',
      withoutReturn: true,
    });
    assert.deepEqual(stock(xl), [before[0] + 1, before[1], before[2]], 'No return, no stock');
    const q2 = get(rest).requirementId;
    run({ action: 'approveRefund', id: q2, amount: goods - expected, notes: '' });
    run(pay(q2, goods - expected));
    assert.equal(figures(id).net, first.shipping, 'Only the shipping charge stays');
    assert.equal(get(rest).status, 'Completed');

    // Replacement: stock leaves once, no refund and no second sale.
    const xchg = make([[xl, 1]]);
    const m = 'sku-ct-b-m';
    const mBefore = stock(m);
    const sales = customerData().orders.length;
    const rep = run({
      action: 'create',
      draft: draft(xchg, 1, {
        resolution: 'Exchange',
        exchangeSkus: { [order(xchg).items[0].id]: m },
      }),
    });
    approve(rep, 1);
    collect(rep, pickup(rep), 1);
    run(inspect(rep, { accepted: 1, refundable: 1 }));
    const r = returnDetail(rep).replacement;
    assert.equal(r.status, 'Allocated');
    assert.deepEqual(stock(m), [mBefore[0], mBefore[1] + 1, mBefore[2]], 'Reserved, not deducted');
    refuse(
      {
        action: 'replace',
        returnId: rep,
        lines: [{ itemId: order(xchg).items[0].id, skuId: m, quantity: 1 }],
      },
      /already has a replacement/,
    );
    refuse(
      { action: 'ship', id: r.id, partnerId: 'partner-marketplace', service: 'Standard Delivery' },
      /Pack/,
    );
    run({ action: 'pick', id: r.id });
    run({ action: 'pack', id: r.id });
    run({
      action: 'ship',
      id: r.id,
      partnerId: 'partner-marketplace',
      service: 'Standard Delivery',
    });
    assert.deepEqual(stock(m), [mBefore[0] - 1, mBefore[1], mBefore[2]], 'Deducted at dispatch');
    refuse(
      { action: 'cancelReplacement', id: r.id, reason: 'Too late', refund: true },
      /cannot become/,
    );
    run({ action: 'delivered', id: r.id });
    run({ action: 'finish', id: r.id });
    assert.equal(get(rep).status, 'Resolution Pending', 'Stock decision is still open');
    run({
      action: 'dispose',
      id: rep,
      lines: [
        { itemId: get(rep).items[0].itemId, disposition: 'Restock as Sellable', quantity: 1 },
      ],
      notes: '',
    });
    assert.equal(get(rep).status, 'Completed');
    assert.equal(get(rep).requirementId, '');
    assert.equal(customerData().orders.length, sales, 'A replacement is not a new sale');
    assert.equal(figures(xchg).net, order(xchg).items[0].total);

    // Cancellation refunds use the same queue. A cancelled unit is never refunded twice.
    const part = make([[xl, 2]], { deliver: false });
    const { id: cancelled } = execute({
      action: 'cancel',
      id: part,
      lines: [{ itemId: order(part).items[0].id, quantity: 1 }],
      reason: 'Customer Changed Mind',
    });
    void cancelled;
    const c = order(part).cancellations[0];
    if (c.status === 'Requested') execute({ action: 'review', id: c.id });
    if (order(part).cancellations[0].status !== 'Completed')
      execute({ action: 'approve', id: c.id });
    const due = requirements(readPayments(), order(part))[0];
    assert.equal(refundDetail(due.id).refund.kind, 'Partial Cancellation');
    run({ action: 'approveRefund', id: due.id, amount: due.amount, notes: '' });
    run(pay(due.id, due.amount));
    assert.equal(figures(part).outstanding, 0);
    assert.equal(order(part).cancellations[0].refund.status, 'Refunded');

    // Compensation is limited to the money that is left.
    const left = figures(part).refundable;
    refuse(
      {
        action: 'require',
        orderId: part,
        kind: 'Compensation',
        amount: left + 1,
        reason: 'Late',
        key: key(),
      },
      /refundable/,
    );
    const extra = run({
      action: 'require',
      orderId: part,
      kind: 'Compensation',
      amount: 5000,
      reason: 'Late',
      key: key(),
    });
    run({ action: 'rejectRefund', id: extra, reason: 'Not justified' });
    assert.equal(figures(part).refundable, left);

    // COD: only collected cash can go back.
    const cod = make([[xl, 1]], { method: 'Cash on Delivery' });
    const cash = run({ action: 'create', draft: draft(cod, 1) });
    run({
      action: 'approve',
      id: cash,
      lines: lines(cash, 1),
      notes: 'No return needed',
      withoutReturn: true,
    });
    const unpaid = refundDetail(get(cash).requirementId);
    assert.equal(unpaid.refund.amount, 0, 'Nothing collected, nothing to refund');
    assert.equal(get(cash).status, 'Completed');

    // Payment disputes and customer rewards.
    const gaps = readReturns().gaps;
    assert.equal(gaps.length, 1);
    assert(balance(gaps[0].customerId, 'Rewards') >= 0);

    // Return disputes never move money.
    const money = JSON.stringify(readPayments());
    const dispute = run({
      action: 'dispute',
      returnId: ret,
      type: 'Refund Not Received',
      severity: 'High',
      description: 'Check',
      evidence: [],
    });
    const update = {
      action: 'updateDispute',
      id: dispute,
      status: 'Under Review',
      severity: 'High',
      reviewer: 'Reviewer',
      note: '',
      resolution: '',
      evidence: [],
    };
    refuse({ ...update, status: 'Closed' }, /cannot become/);
    run(update);
    refuse({ ...update, status: 'Resolved' }, /resolution/);
    run({ ...update, status: 'Resolved', resolution: 'Explained' });
    run({ ...update, status: 'Closed', resolution: 'Explained' });
    refuse(update, /read-only/);
    assert.equal(JSON.stringify(readPayments()), money);

    // Policies: unique code, no equal overlap, and earlier orders keep their rules.
    const { policies, settings } = returnsConfig();
    const { versions, createdAt, updatedAt, ...standard } = policies[0];
    (void versions, createdAt, updatedAt);
    const fresh = {
      ...standard,
      id: '',
      name: 'Fashion',
      code: 'FASHION',
      scope: 'Category',
      targetId: 'cat-fashion',
      returnDays: 1,
    };
    refuse({ action: 'policy', data: { ...fresh, code: 'STANDARD' } }, /already used/);
    refuse({ action: 'policy', data: { ...fresh, to: '1999-01-01' } }, /End date/);
    run({ action: 'policy', data: fresh });
    refuse({ action: 'policy', data: { ...fresh, code: 'FASHION-2' } }, /overlaps/);
    refuse({ action: 'activate', id: standard.id, active: false }, /default policy/);
    assert.equal(first.policy.code, order(id).items[0].policy.code);
    assert.equal(order(make([[xl, 1]])).items[0].policy.code, 'FASHION');
    refuse(
      { action: 'settings', settings: { ...settings, defaultPolicyId: 'x' } },
      /default policy/,
    );

    // Lists, reports and CSV.
    const range = { from: shiftDay(today, -30), to: today };
    const overview = returnsQuery('overview', range);
    assert.equal(Object.keys(overview.summary).length, 13);
    assert.equal(Object.keys(overview.panels).length, 8);
    for (const section of Object.keys(domain.lists)) returnsQuery(section, range);
    for (const report of domain.reports) {
      const all = returnsQuery('reports', { ...range, report, export: '1' });
      assert.equal(all.rows.length, all.total, report);
      assert(all.total, report + ' has rows');
      assert(!JSON.stringify(all.rows).includes('@'), 'Reports have no e-mail addresses');
    }
    for (const row of returnsQuery('reports', {
      ...range,
      report: 'Seller-wise returns',
      export: '1',
    }).rows)
      assert(row.values['Returned units'] <= row.values['Delivered units']);
    assert(encodeCsv([{ id: '1', values: { A: '=1+1' } }]).includes("'=1+1"));
    const size = allReturns(readReturns()).length;
    assert.equal(returnsQuery('requests', {}).total, size);

    // The HTTP layer uses the same rules.
    assert.equal((await loadReturns('requests', range)).rows.length, 15);
    await assert.rejects(send({ action: 'review', id: ret }), /already completed/);
    await send({ action: 'note', id: ret, note: 'Sent over HTTP' });
    assert.equal(get(ret).notes[0].content, 'Sent over HTTP');
    console.log('Returns checks passed');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
