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
  const { catalog, buyer } = await load('mocks/data/order-catalog.ts');
  const { execute, linkedOutbound } = await load('mocks/data/order-actions.ts');
  const { readOrders } = await load('mocks/data/order-store.ts');
  const { paymentDetail } = await load('mocks/data/payment-query.ts');
  const { readShipping, saveShipping } = await load('mocks/data/shipping-store.ts');
  const { executeShipping } = await load('mocks/data/shipping-actions.ts');
  const { shippingQuery, shipmentDetail, fulfillments, checkDelivery, rtoDetail } = await load(
    'mocks/data/shipping-query.ts',
  );
  const { shippingHandlers } = await load('mocks/handlers/shipping.ts');
  const { warehouseHandlers } = await load('mocks/handlers/warehouses.ts');
  const { send, loadShipping } = await load('modules/admin/shipping/shared/service.ts');
  const domain = await load('modules/admin/shipping/shared/domain.ts');
  const { defaults, aggregate } = await load('modules/admin/orders/shared/domain.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { inboundDetail } = await load('modules/admin/warehouses/shared/services/repository.ts');
  const { todayKey, shiftDay } = await load('modules/admin/dashboard/utils/dates.ts');
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const server = setupServer(...shippingHandlers, ...warehouseHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const today = todayKey();
  const tomorrow = shiftDay(today, 1);
  const stock = (skuId) =>
    getInventorySnapshot()
      .records.filter((r) => r.skuId === skuId)
      .reduce((n, r) => [n[0] + r.onHand, n[1] + r.reserved, n[2] + r.unavailable], [0, 0, 0]);
  const order = (id) => readOrders().orders.find((o) => o.id === id);
  const shipment = (id) => readShipping().shipments.find((t) => t.id === id);
  const refuse = (command, pattern) => {
    const before = JSON.stringify([...storage]);
    assert.throws(() => executeShipping(command), pattern);
    assert.equal(JSON.stringify([...storage]), before, 'A refused command changes nothing');
  };
  try {
    // The examples run once and agree with stock, cash and order stages.
    const lamps = stock('sku-hl-3021')[0];
    const s = readShipping();
    const count = s.shipments.length;
    assert(count > 15);
    readShipping();
    assert.equal(readShipping().shipments.length, count);
    assert.equal(lamps - stock('sku-hl-3021')[0], 2, 'Only collected lamps leave the warehouse');
    assert.deepEqual(stock('sku-ct-w-m').slice(0, 1), [12 - 2 - 1 - 2 - 3 + 3]);
    assert.equal(stock('sku-ct-w-m')[2], 1, 'The damaged return stays unavailable');
    assert.equal(new Set(s.shipments.map((t) => t.id)).size, count);
    assert.equal(
      new Set(s.shipments.filter((t) => t.awb).map((t) => t.awb)).size,
      s.shipments.filter((t) => t.awb).length,
    );
    for (const t of s.shipments)
      for (const i of t.items) {
        const task = order(t.orderId).shipments.find((x) => x.id === i.taskId);
        const stage = domain.stageOf(t.status);
        if (stage && t.status !== 'RTO Received') assert.equal(task.stage, stage, t.id);
      }
    const adopted = s.shipments.find((t) => t.orderId === 'PAY-DEMO-COD');
    assert.equal(adopted.origin, 'Order Management');
    assert.equal(
      order('PAY-DEMO-COD').shipments[0].id,
      'PAY-DEMO-COD-F1',
      'Existing references stay',
    );
    const refunded = s.rtos.find((r) => r.status === 'Completed');
    assert(refunded.refundId);
    assert.equal(paymentDetail(refunded.orderId).requirements[0].status, 'Pending Review');
    assert.equal(aggregate(order(refunded.orderId)).status, 'Cancelled');

    // Weight and rate rules.
    const box = { type: 'Box', grams: 1200, length: 40, width: 30, height: 20, fragile: false };
    assert.equal(domain.volumetric(box, 5000), 4800);
    const base = {
      warehouseId: 'warehouse-kolkata',
      pin: '700001',
      country: 'India',
      city: '',
      state: '',
      partnerId: 'partner-marketplace',
      service: 'Standard Delivery',
      method: 'UPI',
      value: 100000,
      packages: [box],
    };
    const [quote] = checkDelivery(base).options.map((o) => o.quote);
    assert.equal(quote.chargeable, 4800);
    assert.equal(quote.billable, 5000);
    assert.equal(quote.carrier, Math.round((4000 + 9 * 1500) * 1.18));
    assert.equal(quote.customer, quote.carrier);
    const free = checkDelivery({ ...base, value: 500000 }).options[0].quote;
    assert.equal(free.customer, 0);
    assert.equal(free.carrier, quote.carrier, 'Free shipping keeps the carrier cost');
    assert.equal(checkDelivery({ ...base, method: 'Cash on Delivery' }).options[0].quote.cod, 2500);
    assert.match(checkDelivery({ ...base, pin: '012345' }).reason, /six-digit/);
    assert.match(checkDelivery({ ...base, pin: '999999' }).reason, /No serviceability rule/);
    assert.match(checkDelivery({ ...base, partnerId: '', pin: '744101' }).reason, /restricted/);
    assert.match(checkDelivery({ ...base, partnerId: '', pin: '194101' }).reason, /road closure/);
    assert(
      !checkDelivery({ ...base, partnerId: '', pin: '800001', method: 'Cash on Delivery' })
        .serviceable,
    );
    assert.equal(checkDelivery({ ...base, partnerId: '', pin: '791111' }).zone, 'Remote Hills');
    assert.equal(checkDelivery({ ...base, pin: '751001' }).zone, 'East Regional');

    // Order with two sellers, cash on delivery and a partial shipment.
    const list = catalog();
    const { snap } = buyer('5000', defaults);
    const pick = (skuId, quantity) => ({
      skuId,
      quantity,
      price: list.find((c) => c.skuId === skuId).price,
    });
    const newOrder = (lines, method = 'UPI', packed = true) => {
      const { id } = execute({
        action: 'create',
        draft: {
          token: crypto.randomUUID(),
          customerId: '5000',
          shippingId: snap.shipping[0].id,
          billingId: snap.billing[0].id,
          lines,
          discount: 0,
          shipping: 101,
          method,
          simulation: 'Paid',
          customerNote: '',
        },
      });
      execute({ action: 'confirm', ids: [id] });
      execute({ action: 'allocate', ids: [id] });
      if (packed)
        for (const t of order(id).shipments)
          for (const action of ['pick', 'pack', 'ready']) execute({ action, id: t.id });
      return id;
    };
    const phone = 'sku-el-1042';
    const lamp = 'sku-hl-3021';
    const id = newOrder([pick(phone, 3), pick(lamp, 1)], 'Cash on Delivery');
    const [first, second] = fulfillments('', id);
    assert.equal(fulfillments('', id).length, 2);
    const draft = (f, quantity = f.tasks[0].quantity, more = {}) => ({
      action: 'create',
      draft: {
        token: crypto.randomUUID(),
        orderId: f.orderId,
        sellerOrderId: f.sellerOrderId,
        warehouseId: f.warehouseId,
        partnerId: 'partner-swift',
        service: 'Standard Delivery',
        draft: false,
        packages: [{ ...box, lines: [{ taskId: f.tasks[0].id, quantity }] }],
        ...more,
      },
    });
    const before = stock(phone);
    refuse(draft(first, 4), /exceeds/);
    refuse(draft(first, 1, { partnerId: 'partner-blueleaf' }), /Cash on Delivery is not available/);
    refuse(
      draft(first, 1, { partnerId: 'partner-summit', service: 'Economy Delivery' }),
      /inactive/,
    );
    const command = draft(first, 2);
    const a = (await send(command)).id;
    refuse(command, /already created/);
    assert.deepEqual(stock(phone), before, 'Creating and splitting moves no stock');
    assert.equal(
      fulfillments('', id).find((f) => f.sellerOrderId === first.sellerOrderId).tasks[0].quantity,
      1,
    );
    const b = executeShipping(
      draft(
        fulfillments('', id)[0].sellerOrderId === first.sellerOrderId
          ? fulfillments('', id)[0]
          : fulfillments('', id)[1],
      ),
    ).id;
    const c = executeShipping(draft(second)).id;
    assert.equal(fulfillments('', id).length, 0);
    refuse(draft(first, 1), /already in a shipment/);
    const item = order(id).items.find((i) => i.skuId === phone);
    assert.throws(
      () =>
        execute({
          action: 'cancel',
          id,
          lines: [{ itemId: item.id, quantity: 1 }],
          reason: 'Test',
        }),
      /outside a shipment/,
    );
    const task = order(id).shipments.find((t) => t.shipmentId === a);
    assert.throws(() => execute({ action: 'dispatch', id: task.id }), /Shipping Management/);
    assert.throws(() => linkedOutbound(task.outboundId, 'dispatch'), /Shipping Management/);
    const share = () => [a, b, c].map((x) => shipmentDetail(x).cash.expected);
    assert.equal(
      share().reduce((x, y) => x + y),
      aggregate(order(id)).total,
      'Cash shares add up to the order',
    );

    // Pickup issues stock exactly once.
    refuse(
      {
        action: 'pickup',
        shipmentIds: [a],
        date: shiftDay(today, -1),
        window: '12:00 - 15:00',
        collector: '',
        notes: '',
      },
      /within the next/,
    );
    const pickup = (
      await send({
        action: 'pickup',
        shipmentIds: [a, b, c],
        date: tomorrow,
        window: '12:00 - 15:00',
        collector: '',
        notes: '',
      })
    ).id;
    refuse(
      {
        action: 'pickup',
        shipmentIds: [a],
        date: tomorrow,
        window: '12:00 - 15:00',
        collector: '',
        notes: '',
      },
      /active pickup/,
    );
    refuse({ action: 'cancel', id: a, reason: 'Test' }, /Cancel pickup/);
    refuse({ action: 'picked', id: pickup, packages: 3, confirmed: true }, /collector/);
    executeShipping({ action: 'collector', id: pickup, collector: 'Collector' });
    executeShipping({ action: 'pickupFailed', id: pickup, reason: 'Vehicle' });
    refuse({ action: 'picked', id: pickup, packages: 3, confirmed: true }, /Reschedule/);
    executeShipping({
      action: 'pickupLater',
      id: pickup,
      date: tomorrow,
      window: '09:00 - 12:00',
      reason: 'Later',
    });
    refuse({ action: 'picked', id: pickup, packages: 2, confirmed: true }, /Count all/);
    assert.deepEqual(stock(phone), before);
    await send({ action: 'picked', id: pickup, packages: 3, confirmed: true });
    assert.deepEqual(stock(phone), [before[0] - 3, before[1] - 3, before[2]]);
    refuse({ action: 'picked', id: pickup, packages: 3, confirmed: true }, /already picked up/);
    assert.equal(aggregate(order(id)).stage, 'Dispatched');

    // Tracking, assignment and delivery.
    const track = (x, status, reference = '') => ({
      action: 'track',
      id: x,
      status,
      location: 'Hub',
      description: '',
      reference,
      date: '',
    });
    refuse(track(a, 'Delivered'), /cannot record/);
    refuse(track(a, 'Out for Delivery'), /cannot record/);
    executeShipping(track(a, 'In Transit', 'REF-1'));
    executeShipping(track(a, 'In Transit', 'REF-1'));
    assert.equal(shipment(a).events.filter((e) => e.reference === 'REF-1').length, 1);
    refuse(track(b, 'In Transit', 'REF-1'), /already used/);
    refuse({ ...track(a, 'At Destination Hub'), date: '2020-01-01T00:00:00.000Z' }, /earlier/);
    refuse(track(a, 'Out for Delivery'), /Assign the delivery/);
    const assign = (x, agentId = 'auto') =>
      executeShipping({ action: 'assign', shipmentId: x, agentId, expected: tomorrow }).id;
    refuse(
      { action: 'assign', shipmentId: a, agentId: 'agent-04', expected: tomorrow },
      /off duty/,
    );
    const job = assign(a);
    refuse(
      { action: 'assign', shipmentId: a, agentId: 'agent-01', expected: tomorrow },
      /active assignment/,
    );
    refuse(
      {
        action: 'reassign',
        id: job,
        agentId: readShipping().assignments.find((x) => x.id === job).agentId,
        reason: 'Same',
      },
      /different/,
    );
    executeShipping({ action: 'reassign', id: job, agentId: '', reason: 'Carrier' });
    executeShipping({ action: 'accept', id: job });
    executeShipping(track(a, 'Out for Delivery'));
    const deliver = (x, units, collected, more = {}) => ({
      action: 'deliver',
      id: x,
      method: 'Simulated OTP Verification',
      recipient: 'Demo',
      otp: '123456',
      media: '',
      notes: '',
      units,
      collected,
      collectionReason: '',
      cashConfirmed: true,
      ...more,
    });
    const due = shipmentDetail(a).due;
    assert.equal(due, 0, 'Cash is not due before delivery');
    const expected = shipmentDetail(a).cash.expected;
    refuse(deliver(a, 2, expected, { otp: '000000' }), /OTP/);
    refuse(deliver(a, 1, expected), /every delivered unit/);
    refuse(deliver(a, 2, 0), /cash is due/);
    refuse(deliver(a, 2, expected + 1000), /exceeds/);
    refuse(deliver(a, 2, expected - 100), /shortage/);
    await send(deliver(a, 2, expected));
    refuse(deliver(a, 2, expected), /only once/);
    assert.equal(shipmentDetail(a).cash.status, 'Collected');
    assert.equal(paymentDetail(id).collection.collected, expected);
    assert.equal(aggregate(order(id)).stage, 'Partially Delivered');
    for (const x of [b, c]) {
      executeShipping(track(x, 'In Transit'));
      executeShipping({ action: 'accept', id: assign(x) });
      executeShipping(track(x, 'Out for Delivery'));
      executeShipping(deliver(x, 1, shipmentDetail(x).cash.expected));
    }
    assert.equal(paymentDetail(id).collection.outstanding, 0);
    assert.equal(aggregate(order(id)).status, 'Completed');
    assert.equal(order(id).payment, 'Paid');

    // Failed attempts, reschedule, attempt limit and return to origin with a missing unit.
    const paid = newOrder([pick(phone, 2)]);
    const [f] = fulfillments('', paid);
    const onHand = stock(phone);
    const d = executeShipping(draft(f)).id;
    const p = executeShipping({
      action: 'pickup',
      shipmentIds: [d],
      date: tomorrow,
      window: '12:00 - 15:00',
      collector: 'C',
      notes: '',
    }).id;
    executeShipping({ action: 'picked', id: p, packages: 1, confirmed: true });
    executeShipping(track(d, 'In Transit'));
    executeShipping({ action: 'accept', id: assign(d) });
    const failure = {
      action: 'fail',
      id: d,
      reason: 'Customer Unavailable',
      notes: 'No answer',
      evidence: '',
    };
    refuse(failure, /out-for-delivery/);
    for (let n = 1; n <= 3; n++) {
      executeShipping(track(d, 'Out for Delivery'));
      refuse({ ...failure, notes: '' }, /Describe/);
      executeShipping(failure);
      if (n < 3)
        executeShipping({
          action: 'reschedule',
          id: shipment(d).attempts.at(-1).id,
          date: tomorrow,
          reason: 'Later',
        });
    }
    refuse({ action: 'reschedule', id: d, date: tomorrow, reason: 'Later' }, /maximum/);
    assert.equal(
      order(paid).exceptions.filter((x) => x.type === 'Failed Delivery' && x.status === 'Open')
        .length,
      1,
    );
    assert.equal(stock(phone)[0], onHand[0] - 2, 'A failed delivery restores no stock');
    assert.equal(paymentDetail(paid).requirements.length, 0, 'A failed delivery creates no refund');
    const rtoInput = {
      action: 'rto',
      shipmentId: d,
      reason: 'Maximum Delivery Attempts Reached',
      warehouseId: 'warehouse-kolkata',
      notes: '',
    };
    refuse({ ...rtoInput, warehouseId: 'warehouse-delhi' }, /receiving/);
    const r = executeShipping(rtoInput).id;
    refuse(rtoInput, /Only a failed/);
    refuse({ action: 'rtoDispatch', id: r }, /not available/);
    executeShipping({ action: 'rtoApprove', id: r });
    executeShipping({ action: 'rtoDispatch', id: r });
    const direct = await fetch(
      'http://localhost/api/admin/warehouse-inbound/' + rtoDetail(r).rto.inboundId + '/receive',
      {
        method: 'POST',
        body: JSON.stringify({ quantities: [{ skuId: phone, received: 2 }] }),
      },
    );
    assert.equal(direct.status, 409, 'The warehouse page cannot receive an RTO on its own');
    refuse(
      { action: 'rtoReceive', id: r, lines: [{ skuId: phone, quantity: 1 }], reason: '' },
      /missing/,
    );
    executeShipping({
      action: 'rtoReceive',
      id: r,
      lines: [{ skuId: phone, quantity: 1 }],
      reason: 'One lost',
    });
    refuse(
      { action: 'rtoReceive', id: r, lines: [{ skuId: phone, quantity: 1 }], reason: 'Again' },
      /not available/,
    );
    refuse(
      { action: 'rtoInspect', id: r, lines: [{ skuId: phone, accepted: 2, damaged: 0 }] },
      /must equal/,
    );
    executeShipping({
      action: 'rtoInspect',
      id: r,
      lines: [{ skuId: phone, accepted: 1, damaged: 0 }],
    });
    assert.equal(rtoDetail(r).rto.status, 'Partially Restocked');
    assert.equal(stock(phone)[0], onHand[0] - 1);
    assert.equal(inboundDetail(rtoDetail(r).rto.inboundId).status, 'completed');
    refuse({ action: 'rtoComplete', id: r, resolution: '' }, /discrepancy/);
    const total = aggregate(order(paid)).total;
    await send({ action: 'rtoComplete', id: r, resolution: 'Carrier claim' });
    refuse({ action: 'rtoComplete', id: r, resolution: 'Carrier claim' }, /not available/);
    assert.equal(paymentDetail(paid).requirements[0].amount, total);
    assert.equal(
      paymentDetail(paid).requirements[0].status,
      'Pending Review',
      'No refund is completed',
    );
    assert.equal(aggregate(order(paid)).stage, 'Returned to Origin');

    // Shipment cancellation frees the items. Unpacked items cannot be collected.
    const open = newOrder([pick(lamp, 1)], 'UPI', false);
    const e = executeShipping(draft(fulfillments('', open)[0])).id;
    refuse(
      {
        action: 'pickup',
        shipmentIds: [e],
        date: tomorrow,
        window: '12:00 - 15:00',
        collector: '',
        notes: '',
      },
      /packing/,
    );
    executeShipping({ action: 'cancel', id: e, reason: 'Wrong partner' });
    assert.equal(fulfillments('', open).length, 1);
    // Warehouse dispatch without a shipment is registered automatically.
    for (const action of ['pick', 'pack', 'ready', 'dispatch'])
      execute({ action, id: order(open).shipments[0].id });
    const legacy = readShipping().shipments.find(
      (t) => t.orderId === open && t.origin === 'Order Management',
    );
    assert.equal(legacy.status, 'Dispatched');
    assert.equal(order(open).shipments[0].shipmentId, legacy.id);
    // A lost parcel returns without stock and still settles the order.
    executeShipping(track(legacy.id, 'Lost'));
    const lost = executeShipping({
      ...rtoInput,
      shipmentId: legacy.id,
      reason: 'Carrier Exception',
    }).id;
    executeShipping({ action: 'rtoCancel', id: lost, reason: 'Found again' });
    assert.equal(shipment(legacy.id).status, 'Lost');

    // Configuration rules.
    const now = readShipping();
    const { createdAt, updatedAt, ...zone } = now.zones.find((z) => z.id === 'zone-national');
    refuse({ action: 'zone', data: { ...zone, id: '', code: 'NAT-2' } }, /overlaps/);
    executeShipping({
      action: 'zone',
      data: { ...zone, id: '', name: 'National two', code: 'NAT-2', priority: 60 },
    });
    const rate = now.rates.find((x) => x.id === 'rate-swift');
    refuse({ action: 'rate', data: { ...rate, id: '', name: 'Copy' } }, /conflicts/);
    executeShipping({
      action: 'rate',
      data: { ...rate, id: '', name: 'Copy', from: '2099-01-01', priority: 49 },
    });
    const old = shipment(a).quote;
    executeShipping({
      action: 'rate',
      data: { ...now.rates.find((x) => x.id === 'rate-national'), base: 99900, minimum: 0 },
    });
    assert.deepEqual(shipment(a).quote, old, 'A rate change keeps shipment snapshots');
    refuse({ action: 'rule', data: { ...now.rules[0], id: '' } }, /already covers/);
    refuse({ action: 'partner', data: { ...now.partners[0], active: false } }, /default partner/);
    refuse({ action: 'partner', data: { ...now.partners[1], id: '' } }, /already used/);
    const csv =
      'pin,city,state,cod\n781001,Guwahati,Assam,yes\n12,Bad,Assam,yes\n700001,Kolkata,West Bengal,no\n781001,Guwahati,Assam,no';
    const preview = await send({ action: 'import', csv, commit: false });
    assert.deepEqual(
      preview.rows.map((x) => !!x.error),
      [false, true, true, true],
    );
    assert.equal(readShipping().rules.length, now.rules.length);
    assert.equal(executeShipping({ action: 'import', csv, commit: true }).imported, 1);
    executeShipping({
      action: 'settings',
      settings: { ...readShipping().settings, maximumAttempts: 4 },
    });
    refuse(
      { action: 'settings', settings: { ...now.settings, returnWarehouseId: 'warehouse-delhi' } },
      /return warehouse/,
    );

    // Lists, reports and exports.
    const range = { from: shiftDay(today, -29), to: today };
    for (const section of Object.keys(domain.lists).filter((x) => x !== 'reports')) {
      const result = await loadShipping(section, range);
      assert(
        section === 'overview' ? result.summary['Total shipments'] : result.rows.length,
        section,
      );
    }
    for (const report of domain.reports) {
      const result = shippingQuery('reports', { ...range, report, export: '1' });
      assert(result.rows.length, report);
      assert.equal(result.rows.length, result.total);
      assert(!encodeCsv(result.rows).includes('Demo Lane'), 'Reports contain no addresses');
    }
    const asc = shippingQuery('shipments', { ...range, sort: 'Shipment', dir: 'asc' });
    assert(asc.rows[0].values.Shipment < asc.rows[14].values.Shipment);
    assert.equal(shippingQuery('shipments', { search: shipment(a).awb }).rows[0].id, a);
    const imported = shippingQuery('shipments', { ...range, source: 'Imported' }).rows[0].id;
    assert.equal(shipmentDetail(imported).editable, false);
    refuse(track(imported, 'In Transit'), /read-only/);
    assert.match(encodeCsv([{ id: '1', values: { Note: '=1+1' } }]), /'=1\+1/);
    const ms = performance.now();
    shippingQuery('overview', {});
    const spent = performance.now() - ms;
    assert(spent < 3000, 'Full history overview took ' + spent);
    // Routes, navigation and a server render of every page with its records.
    const { matchRoutes, createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const { shippingRoutes } = await load('modules/admin/shipping/routes.tsx');
    const { shippingNavigation } = await load('modules/admin/shipping/navigation.ts');
    const { shippingConfig, partnerDetail, pickupDetail, assignmentDetail } = await load(
      'mocks/data/shipping-query.ts',
    );
    const { getDashboardData } = await load('mocks/data/dashboard.ts');
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { Provider } = await import('@radix-ui/react-tooltip');
    const { Sidebar } = await load('layouts/admin/components/Sidebar.tsx');
    // The sidebar shows only what the signed-in admin may open. Server rendering reads the store's initial state.
    const { useAccessStore } = await load('shared/access-control/hooks/store.ts');
    Object.assign(useAccessStore.getInitialState(), {
      me: { isSuper: true, user: { id: 'adm-001' }, roles: [], effective: [] },
    });
    assert.equal(shippingNavigation.length, 13);
    for (const { slug } of shippingNavigation)
      assert(matchRoutes([shippingRoutes], '/' + slug), slug);
    const store = readShipping();
    const failed = store.shipments.find((t) => t.attempts.some((x) => x.status === 'Failed'));
    const attempt = failed.attempts.find((x) => x.status === 'Failed').id;
    const ids = {
      partner: store.partners[0].id,
      pickup: store.pickups[0].id,
      assignment: store.assignments[0].id,
      rto: store.rtos[0].id,
    };
    const client = new QueryClient();
    const cache = (key, value) => client.setQueryData(['admin', 'shipping', ...key], value);
    cache(['config'], shippingConfig());
    cache(['overview', range], shippingQuery('overview', range));
    for (const id of [a, attempt]) cache(['record', 'shipments', id], shipmentDetail(id));
    cache(['record', 'shipping-partners', ids.partner], partnerDetail(ids.partner));
    cache(['record', 'shipping-pickups', ids.pickup], pickupDetail(ids.pickup));
    cache(['record', 'delivery-assignments', ids.assignment], assignmentDetail(ids.assignment));
    cache(['record', 'rto-shipments', ids.rto], rtoDetail(ids.rto));
    for (const [name, path, id, param = 'id'] of [
      ['overview/Overview', 'overview'],
      ['shipments/Shipments', 'shipments'],
      ['shipments/Create', 'shipments/create'],
      ['shipments/Details', 'shipments/', a],
      ['partners/Partners', 'partners'],
      ['partners/PartnerEditor', 'partners/create'],
      ['partners/PartnerDetails', 'partners/', ids.partner],
      ['zones/Zones', 'zones'],
      ['zones/ZoneEditor', 'zones/create'],
      ['serviceability/Serviceability', 'serviceability'],
      ['serviceability/Import', 'serviceability/import'],
      ['rates/Rates', 'rates'],
      ['rates/RateEditor', 'rates/create'],
      ['pickups/Pickups', 'pickups'],
      ['pickups/PickupDetails', 'pickups/', ids.pickup],
      ['assignments/Assignments', 'assignments'],
      ['assignments/AssignmentDetails', 'assignments/', ids.assignment],
      ['tracking/Tracking', 'tracking'],
      ['tracking/TrackingDetails', 'tracking/', a, 'shipmentId'],
      ['failed-deliveries/Failed', 'failed-deliveries'],
      ['failed-deliveries/FailedDetails', 'failed-deliveries/', attempt],
      ['rto/Rto', 'rto'],
      ['rto/RtoDetails', 'rto/', ids.rto],
      ['reports/Reports', 'reports'],
      ['settings/Settings', 'settings'],
    ]) {
      const url = domain.root + path + (id ?? '');
      assert(matchRoutes([shippingRoutes], url.replace('/admin', '')), url);
      const page = (await load('modules/admin/shipping/' + name + '.tsx')).default;
      const router = createMemoryRouter(
        [
          {
            path: domain.root + path + (id ? ':' + param : ''),
            element: h(Provider, null, h(Sidebar), h(page)),
          },
        ],
        { initialEntries: [url] },
      );
      const html = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(RouterProvider, { router })),
      );
      assert(html.includes('<h1>'), name);
      assert(html.includes('nav-child-link nav-current'), url);
      router.dispose();
    }
    client.clear();
    const { shipmentDocument } = await load('modules/admin/shipping/shared/documents.ts');
    const { buildDocument } = await load('modules/admin/shipping/shared/document-html.ts');
    const label = buildDocument(
      shipmentDocument('Shipping label', { ...shipment(a), partner: '<b>x</b>' }),
    );
    assert(label.includes('DEMONSTRATION ONLY') && !label.includes('<b>x</b>'), 'Escaped label');
    const board = getDashboardData(range)['pending-actions'];
    assert.equal(
      board.find((x) => x.key === 'shipping-failed').count,
      readShipping().shipments.filter((t) => t.status === 'Delivery Failed').length,
    );
    // Persistence.
    const raw = readShipping();
    saveShipping(raw);
    assert.equal(readShipping().settings.maximumAttempts, 4);
    console.log('Shipping checks passed. Full history overview: ' + Math.round(spent) + ' ms');
  } finally {
    server.close();
  }
} finally {
  await vite.close();
}
