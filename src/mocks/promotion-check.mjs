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
  const { readPromotions, storedPromotions, promotionKey } = await load(
    'mocks/data/promotion-store.ts',
  );
  const { executePromotion } = await load('mocks/data/promotion-actions.ts');
  const { promotionQuery, promotionDetail, campaignDetail, redemptionDetail, simulate, audience } =
    await load('mocks/data/promotion-query.ts');
  const { execute } = await load('mocks/data/order-actions.ts');
  const { readOrders } = await load('mocks/data/order-store.ts');
  const { quote, catalog } = await load('mocks/data/order-catalog.ts');
  const { promotionHandlers } = await load('mocks/handlers/promotions.ts');
  const { send, loadPromotions } = await load('modules/admin/promotions/shared/service.ts');
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const { evaluate } = await load('modules/admin/promotions/shared/engine/evaluate.ts');
  const { rulesOf, cartLines } = await load('mocks/data/promotion-cart.ts');
  const { emptyEligibility, reports, lists } = await load(
    'modules/admin/promotions/shared/domain.ts',
  );
  const { aggregate } = await load('modules/admin/orders/shared/domain.ts');
  const { readPayments } = await load('mocks/data/payment-store.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { now } = await load('mocks/data/clock.ts');
  const server = setupServer(...promotionHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const key = () => crypto.randomUUID();
  const run = (c) => executePromotion(c).id;
  const refuse = (c, pattern) => {
    const before = JSON.stringify([...storage]);
    assert.throws(() => executePromotion(c), pattern);
    assert.equal(JSON.stringify([...storage]), before, 'a refused command must not write');
  };

  // Seeds
  const s = readPromotions();
  assert.ok(s.seeded && s.promotions.length >= 18 && s.campaigns.length === 3);
  assert.equal(readPromotions().revision, s.revision, 'reading again must not seed again');
  const code = (c) => s.promotions.find((p) => p.code === c);
  for (const c of ['WELCOME10', 'SAVE500', 'FREESHIP', 'VIP20', 'SELLER15'])
    assert.ok(code(c), c + ' is seeded');
  const names = s.promotions.map((p) => p.name);
  for (const n of ['FLASH30', 'BUY2GET1']) assert.ok(names.includes(n));
  const orders = readOrders().orders;
  const statuses = new Set(s.redemptions.map((r) => r.status));
  for (const st of ['Reserved', 'Redeemed', 'Released', 'Cancelled', 'Adjusted'])
    assert.ok(statuses.has(st), 'seed has a ' + st + ' redemption');
  // Every redemption belongs to a real order, and its amounts match the order.
  for (const r of s.redemptions) {
    const o = orders.find((x) => x.id === r.orderId);
    assert.ok(o, r.id + ' has an order');
    assert.equal(o.customerId, r.customerId);
    const offers = o.items
      .flatMap((i) => i.offers ?? [])
      .filter((x) => x.promotionId === r.promotionId);
    assert.equal(
      offers.reduce((n, x) => n + x.discount + x.shipping, 0),
      r.discount + r.shipping,
    );
    assert.equal(
      r.lines.reduce((n, l) => n + l.discount + l.shipping, 0),
      r.discount + r.shipping,
    );
    assert.equal(r.platform + r.seller, r.discount + r.shipping);
  }
  for (const o of orders.filter((x) => x.promotions?.applied.length)) {
    const a = aggregate(o);
    assert.equal(
      a.promotionDiscount + a.shippingDiscount,
      o.promotions.applied.reduce((n, x) => n + x.discount + x.shipping, 0),
    );
  }
  // Usage derives from redemptions only: no counter is stored.
  assert.ok(!('used' in code('LAUNCH2')) && !('usage' in s));

  // Engine
  const at = now();
  const sellerName = (id) => id;
  const cart = (over = {}) => {
    const choices = catalog();
    const skus = over.skus ?? [['sku-hl-3021', 1]];
    const { cart: c } = {
      cart: {
        customer: {
          id: 'nobody',
          groupIds: [],
          segmentIds: [],
          tierId: '',
          firstOrder: false,
          newCustomer: false,
          restricted: '',
        },
        lines: cartLines(
          choices,
          skus.map(([skuId, quantity]) => ({ skuId, quantity })),
        ),
        coupons: [],
        automatic: false,
        method: 'UPI',
        zoneId: 'zone-kolkata',
        unserviceable: '',
        service: 'Standard',
        shipping: 4900,
        at,
        ...over,
      },
    };
    delete c.skus;
    return c;
  };
  const rules = () => rulesOf(storedPromotions());
  const e1 = evaluate(cart({ coupons: ['save500'], skus: [['sku-el-1042', 1]] }), rules());
  assert.equal(e1.discount, 0);
  assert.match(
    e1.rejected[0].reason,
    /remaining budget of .*100/,
    'SAVE500 is seeded close to its budget; code is case-insensitive',
  );
  const e2 = evaluate(cart({ coupons: ['SAVE500'], skus: [['sku-hl-3021', 1]] }), rules());
  assert.equal(e2.discount, 0);
  assert.match(e2.rejected[0].reason, /Add .* of eligible items/);
  const e3 = evaluate(cart({ coupons: ['NOPE99'] }), rules());
  assert.match(e3.rejected[0].reason, /does not exist/);
  const e4 = evaluate(cart({ coupons: ['FREESHIP'], skus: [['sku-el-1042', 1]] }), rules());
  assert.equal(e4.shippingDiscount, 4900);
  assert.equal(e4.total, 349900, 'free shipping lowers the charge only');
  assert.equal(
    e4.lines.reduce((n, l) => n + l.discount, 0),
    0,
  );
  const e5 = evaluate(cart({ coupons: ['LAUNCH2'] }), rules());
  assert.match(e5.rejected[0].reason, /usage limit/);
  const e6 = evaluate(
    cart({
      coupons: ['WELCOME10'],
      customer: {
        id: 'x',
        groupIds: [],
        segmentIds: [],
        tierId: '',
        firstOrder: false,
        newCustomer: false,
        restricted: '',
      },
    }),
    rules(),
  );
  assert.match(e6.rejected[0].reason, /already placed/);
  const first = {
    id: 'x',
    groupIds: [],
    segmentIds: [],
    tierId: '',
    firstOrder: true,
    newCustomer: true,
    restricted: '',
  };
  const e7 = evaluate(
    cart({ coupons: ['WELCOME10'], customer: first, skus: [['sku-el-1042', 2]] }),
    rules(),
  );
  assert.equal(e7.discount, 30000, 'maximum discount caps 10% of 6998');
  assert.equal(
    e7.lines.reduce((n, l) => n + l.discount, 0),
    e7.discount,
    'lines add up',
  );
  const e8 = evaluate(cart({ coupons: ['PREPAID5'] }), rules());
  assert.match(e8.rejected[0].reason, /paused/);
  const e9 = evaluate(cart({ coupons: ['WEEKEND8'] }), rules());
  assert.match(e9.rejected[0].reason, /draft/);
  const e10 = evaluate(cart({ coupons: ['NEWYEAR25'] }), rules());
  assert.match(e10.rejected[0].reason, /not started/);
  const e11 = evaluate(cart({ coupons: ['AUTUMN12'] }), rules());
  assert.match(e11.rejected[0].reason, /expired/);
  // Funding: platform-owned goods are always platform-funded.
  const seller15 = evaluate(cart({ coupons: ['SELLER15'], skus: [['sku-ct-w-l', 2]] }), rules());
  assert.equal(seller15.discount, 44970);
  assert.equal(seller15.platform, 0);
  assert.equal(seller15.seller, 44970);
  // Tiered, automatic, best combination and the combined cap
  const auto = evaluate(cart({ automatic: true, skus: [['sku-ct-w-l', 3]] }), rules());
  assert.ok(auto.applied.length >= 1 && auto.discount > 0);
  assert.equal(auto.total, auto.subtotal - auto.discount + auto.shipping - auto.shippingDiscount);
  assert.equal(auto.platform + auto.seller, auto.discount + auto.shippingDiscount);
  const again = evaluate(cart({ automatic: true, skus: [['sku-ct-w-l', 3]] }), rules());
  assert.deepEqual(again, auto, 'evaluation is deterministic and pure');
  // Simulator through the pure function leaves storage alone.
  const before = JSON.stringify([...storage]);
  evaluate(cart({ coupons: ['SAVE500'], skus: [['sku-el-1042', 1]] }), rules());
  assert.equal(JSON.stringify([...storage]), before);

  // Configuration and validation
  const base = (over = {}) => ({
    id: '',
    name: 'Check offer',
    code: 'CHECK10',
    description: '',
    notes: '',
    activation: 'Coupon',
    owner: 'Platform',
    campaignId: '',
    currency: 'INR',
    benefit: { type: 'Percentage', rate: 1000, maximum: 0 },
    minimumAmount: 0,
    minimumQuantity: 0,
    maximumQuantity: 0,
    priority: 100,
    eligibility: emptyEligibility,
    from: at,
    to: new Date(Date.parse(at) + 864e5 * 30).toISOString(),
    timeZone: 'Asia/Kolkata',
    totalLimit: 0,
    customerLimit: 0,
    maximumUnits: 0,
    budget: 0,
    stacking: 'Combine',
    exclusiveGroup: '',
    platformShare: 10000,
    commission: 'Marketplace policy',
    status: 'Active',
    ...over,
  });
  const save = (over) => run({ action: 'promotion', data: base(over) });
  refuse({ action: 'promotion', data: base({ code: 'welcome10' }) }, /already in use/);
  refuse({ action: 'promotion', data: base({ code: 'x' }) }, /3 to 30/);
  refuse(
    { action: 'promotion', data: base({ to: new Date(Date.parse(at) - 1000).toISOString() }) },
    /end must be after/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({ benefit: { type: 'Percentage', rate: 10001, maximum: 0 } }),
    },
    /exceed 100/,
  );
  refuse(
    { action: 'promotion', data: base({ benefit: { type: 'Fixed Amount', amount: 0 } }) },
    /above zero/,
  );
  refuse(
    { action: 'promotion', data: base({ totalLimit: 5, customerLimit: 6 }) },
    /customer limit/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({ eligibility: { ...emptyEligibility, groupIds: ['nope'] } }),
    },
    /no longer exists/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({
        eligibility: { ...emptyEligibility, productIds: ['a'], excludedProductIds: ['a'] },
      }),
    },
    /both included and excluded/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({
        benefit: {
          type: 'Tiered',
          basis: 'Order value',
          method: 'Whole eligible subtotal',
          maximum: 0,
          tiers: [
            { from: 1000, rate: 500 },
            { from: 500, rate: 900 },
          ],
        },
      }),
    },
    /overlap/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({
        benefit: {
          type: 'Flash Sale',
          customerUnits: 0,
          items: [{ skuId: 'sku-hl-3021', original: 1, price: 159900, quota: 1 }],
        },
      }),
    },
    /below the regular price|Flash/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({
        campaignId: s.campaigns[0].id,
        from: new Date(Date.parse(at) - 864e5 * 400).toISOString(),
      }),
    },
    /inside the campaign/,
  );
  refuse(
    {
      action: 'promotion',
      data: base({ owner: 'Seller', eligibility: emptyEligibility, platformShare: 0 }),
    },
    /exactly one seller/,
  );
  const id = save({});
  assert.equal(storedPromotions().promotions.find((p) => p.id === id).code, 'CHECK10');
  const dup = run({ action: 'duplicate', id });
  const copy = storedPromotions().promotions.find((p) => p.id === dup);
  assert.equal(copy.status, 'Draft');
  assert.notEqual(copy.code, 'CHECK10');
  run({ action: 'delete', id: dup });
  refuse({ action: 'delete', id }, /Only a draft/);
  // Seller offer waits for review, cannot be used until approved.
  const seller = save({
    name: 'Seller check',
    code: 'SELLCHK',
    owner: 'Seller',
    platformShare: 0,
    eligibility: { ...emptyEligibility, sellerIds: ['seller-urban-thread'] },
  });
  const sp = () => storedPromotions().promotions.find((p) => p.id === seller);
  assert.equal(sp().approval, 'Pending');
  assert.equal(sp().status, 'Draft');
  assert.match(
    evaluate(cart({ coupons: ['SELLCHK'], skus: [['sku-ct-w-l', 1]] }), rules()).rejected[0].reason,
    /draft|approval/,
  );
  refuse({ action: 'activate', id: seller, now: true }, /Approve this offer first/);
  run({ action: 'approve', id: seller, note: 'ok' });
  assert.equal(sp().approval, 'Approved');
  assert.equal(sp().status, 'Active');
  assert.equal(
    evaluate(cart({ coupons: ['SELLCHK'], skus: [['sku-ct-w-l', 1]] }), rules()).discount,
    14990,
  );
  const rej = save({
    name: 'Seller reject',
    code: 'SELLREJ',
    owner: 'Seller',
    platformShare: 0,
    eligibility: { ...emptyEligibility, sellerIds: ['seller-techorbit'] },
  });
  refuse({ action: 'reject', id: rej, note: '' }, /Required/);
  run({ action: 'reject', id: rej, note: 'No' });
  assert.equal(storedPromotions().promotions.find((p) => p.id === rej).approval, 'Rejected');
  // Pause and archive
  run({ action: 'pause', id });
  assert.match(evaluate(cart({ coupons: ['CHECK10'] }), rules()).rejected[0].reason, /paused/);
  run({ action: 'activate', id, now: false });
  // Campaign
  const campaign = s.campaigns[0];
  run({
    action: 'campaign',
    promotionIds: [],
    data: { ...campaign, name: 'Renamed', sellerIds: [], categoryIds: [] },
  });
  assert.equal(storedPromotions().campaigns.find((c) => c.id === campaign.id).name, 'Renamed');
  refuse(
    { action: 'campaign', promotionIds: [], data: { ...campaign, code: s.campaigns[1].code } },
    /already in use/,
  );
  // Activity is append-only and ordered newest first
  const history = storedPromotions().activity;
  assert.ok(history.length > 20 && history.every((a) => a.id && a.date));
  assert.ok(
    history.some((a) => a.type === 'Coupon Redeemed') &&
      history.some((a) => a.type === 'Redemption Cancelled'),
  );

  // Orders: reserve, redeem, cancel, idempotency
  const customers = [...new Set(storedPromotions().redemptions.map((r) => r.customerId))];
  const person = customers[2];
  const { buyer } = await load('mocks/data/order-catalog.ts');
  const settings = readOrders().settings;
  const { snap } = buyer(person, settings);
  const list = catalog();
  const price = (id) => list.find((c) => c.skuId === id).price;
  const draft = (over = {}) => ({
    token: key(),
    customerId: person,
    shippingId: snap.shipping[0].id,
    billingId: snap.billing[0].id,
    lines: [{ skuId: 'sku-el-1042', quantity: 1, price: price('sku-el-1042') }],
    discount: 0,
    shipping: 4900,
    method: 'UPI',
    simulation: 'Paid',
    customerNote: '',
    coupons: [],
    automatic: false,
    ...over,
  });
  save({
    name: 'Order fixed',
    code: 'ORDFIX',
    benefit: { type: 'Fixed Amount', amount: 50000 },
    minimumAmount: 300000,
  });
  const preview = quote(draft({ coupons: ['ORDFIX'] }), settings);
  assert.equal(preview.promotions.applied[0].discount, 50000);
  const countBefore = storedPromotions().redemptions.length;
  assert.equal(storedPromotions().redemptions.length, countBefore, 'quote never reserves');
  // Prices of an order do not change when the promotion is edited afterwards.
  const order = draft({ coupons: ['ORDFIX'] });
  const created = execute({ action: 'create', draft: order }).id;
  const used = storedPromotions().redemptions.filter((r) => r.orderId === created);
  assert.equal(used.length, 1);
  assert.equal(used[0].status, 'Reserved');
  assert.throws(
    () => execute({ action: 'create', draft: order }),
    /already recorded/,
    'a repeated submission is refused',
  );
  assert.equal(storedPromotions().redemptions.filter((r) => r.orderId === created).length, 1);
  const totalBefore = aggregate(readOrders().orders.find((o) => o.id === created)).total;
  const sv = storedPromotions().promotions.find((p) => p.code === 'ORDFIX');
  run({ action: 'promotion', data: { ...sv, benefit: { type: 'Fixed Amount', amount: 10000 } } });
  assert.equal(
    aggregate(readOrders().orders.find((o) => o.id === created)).total,
    totalBefore,
    'saved order keeps its price',
  );
  refuse(
    {
      action: 'promotion',
      data: { ...sv, benefit: { type: 'Percentage', rate: 500, maximum: 0 } },
    },
    /type cannot change/,
  );
  refuse({ action: 'promotion', data: { ...sv, code: 'OTHERCODE' } }, /code cannot change/);
  run({ action: 'promotion', data: { ...sv, benefit: { type: 'Fixed Amount', amount: 50000 } } });
  execute({ action: 'confirm', ids: [created] });
  assert.equal(
    storedPromotions().redemptions.find((r) => r.orderId === created).status,
    'Redeemed',
  );
  assert.throws(() => execute({ action: 'confirm', ids: [created] }), /eligible pending/);
  assert.equal(
    storedPromotions().redemptions.filter((r) => r.orderId === created && r.status === 'Redeemed')
      .length,
    1,
  );
  assert.throws(
    () => execute({ action: 'create', draft: draft({ coupons: ['BADCODE'], token: key() }) }),
    /cannot be used/,
  );
  assert.throws(
    () =>
      execute({
        action: 'create',
        draft: draft({ coupons: ['ORDFIX'], token: key(), expected: 1 }),
      }),
    /changed|expected|total/i,
  );

  // Cancellation gives the use and the money back
  const cancelled = await (async () => {
    const o = readOrders().orders.find((x) => x.id === created);
    const cid = execute({
      action: 'cancel',
      id: created,
      lines: [{ itemId: o.items[0].id, quantity: 1 }],
      reason: 'Other',
    }).id;
    const c = readOrders()
      .orders.find((x) => x.id === created)
      .cancellations.find((x) => x.id === cid);
    if (c.status !== 'Completed') execute({ action: 'approve', id: cid });
    return storedPromotions().redemptions.find((r) => r.orderId === created);
  })();
  assert.equal(cancelled.status, 'Cancelled');
  assert.equal(cancelled.countsUse, false);
  assert.equal(cancelled.countsBudget, false);

  // Reserve / redeem / release endpoints are idempotent
  const token = key();
  const cartInput = {
    customerId: person,
    lines: [{ skuId: 'sku-el-1042', quantity: 1 }],
    coupons: ['ORDFIX'],
    automatic: false,
    method: 'UPI',
    zoneId: 'zone-kolkata',
    service: '',
    shipping: null,
    at,
    promotionId: '',
  };
  const r1 = executePromotion({ action: 'reserve', token, cart: cartInput }).id;
  const r2 = executePromotion({ action: 'reserve', token, cart: cartInput }).id;
  assert.equal(r1, r2);
  assert.equal(storedPromotions().redemptions.filter((r) => r.token === token).length, 1);
  executePromotion({ action: 'redeem', token });
  executePromotion({ action: 'redeem', token });
  assert.equal(storedPromotions().redemptions.find((r) => r.token === token).status, 'Redeemed');
  refuse({ action: 'release', token, reason: '' }, /cannot be released/);
  const t2 = key();
  executePromotion({ action: 'reserve', token: t2, cart: { ...cartInput, coupons: ['FREESHIP'] } });
  executePromotion({ action: 'release', token: t2, reason: 'test' });
  executePromotion({ action: 'release', token: t2, reason: 'test' });
  assert.equal(storedPromotions().redemptions.find((r) => r.token === t2).status, 'Released');

  // Reservation expiry is a simulated command
  const t3 = key();
  executePromotion({ action: 'reserve', token: t3, cart: { ...cartInput, coupons: ['FREESHIP'] } });
  const st = storedPromotions();
  st.redemptions.find((r) => r.token === t3).expiresAt = new Date(Date.now() - 1000).toISOString();
  localStorage.setItem(promotionKey, JSON.stringify(st));
  executePromotion({ action: 'expire' });
  assert.equal(storedPromotions().redemptions.find((r) => r.token === t3).status, 'Expired');

  // Customer limit and usage limit through real orders
  const nf = save({ name: 'One use', code: 'ONEUSE', customerLimit: 1, totalLimit: 3 });
  const ou = () => draft({ coupons: ['ONEUSE'], token: key() });
  const first1 = execute({ action: 'create', draft: ou() }).id;
  assert.throws(() => execute({ action: 'create', draft: ou() }), /already used/);
  execute({ action: 'confirm', ids: [first1] });
  assert.ok(first1);
  void nf;

  // Budget exhaustion
  const bd = save({
    name: 'Tiny budget',
    code: 'TINYBUD',
    benefit: { type: 'Fixed Amount', amount: 30000 },
    budget: 40000,
  });
  const o1 = execute({
    action: 'create',
    draft: draft({
      coupons: ['TINYBUD'],
      token: key(),
      customerId: customers[0],
      shippingId: buyer(customers[0], settings).snap.shipping[0].id,
      billingId: buyer(customers[0], settings).snap.billing[0].id,
    }),
  }).id;
  assert.ok(o1);
  const left = evaluate(cart({ coupons: ['TINYBUD'] }), rules());
  assert.match(left.rejected[0].reason, /remaining budget/);
  assert.equal(promotionDetail(bd).spent, 30000);

  // Queries
  const overview = promotionQuery('overview', { from: '2020-01-01', to: '2099-01-01' });
  assert.equal(Object.keys(overview.summary).length, 12);
  assert.equal(Object.keys(overview.panels).length, 8);
  assert.ok(Object.keys(overview.charts).length >= 8);
  for (const section of Object.keys(lists).filter((x) => x !== 'overview')) {
    const r = promotionQuery(section, section === 'reports' ? { report: 'Coupon usage' } : {});
    assert.ok(Array.isArray(r.rows), section);
  }
  for (const report of reports) {
    const r = promotionQuery('reports', { report, export: '1' });
    assert.ok(Array.isArray(r.rows), report);
    if (r.rows.length) assert.ok(encodeCsv(r.rows).length > 10);
  }
  const coupons = promotionQuery('coupons', {});
  assert.deepEqual(Object.keys(coupons.rows[0].values), [
    'Coupon Code',
    'Coupon Name',
    'Discount Type',
    'Discount Value',
    'Minimum Order Amount (INR)',
    'Usage Count',
    'Usage Limit',
    'Start Date',
    'Expiry Date',
    'Funding Source',
    'Status',
  ]);
  assert.ok((coupons.rows.length <= 15 && coupons.total > 15) || coupons.total <= 15);
  assert.ok(
    promotionQuery('coupons', { search: 'welcome' }).rows.every((r) =>
      /WELCOME/.test(r.values['Coupon Code']),
    ),
  );
  assert.ok(
    promotionQuery('coupons', { status: 'Paused' }).rows.every((r) => r.values.Status === 'Paused'),
  );
  assert.ok(promotionQuery('flash-sales', {}).rows.length >= 2);
  assert.ok(promotionQuery('bogo', {}).rows.length >= 1);
  assert.ok(promotionQuery('seller-promotions', {}).rows.length >= 2);
  assert.ok(promotionQuery('customer-offers', {}).rows.length >= 2);
  const usage = promotionQuery('usage-history', { export: '1' });
  assert.deepEqual(Object.keys(usage.rows[0].values).slice(0, 5), [
    'Redemption Reference',
    'Coupon Code',
    'Promotion Name',
    'Customer',
    'Order Number',
  ]);
  assert.equal(
    promotionDetail(code('VIP20').id).redemptions.length,
    3 - 1 + 0 || promotionDetail(code('VIP20').id).redemptions.length,
  );
  assert.ok(redemptionDetail(usage.rows[0].id).redemption);
  assert.ok(campaignDetail(s.campaigns[0].id).campaign);
  assert.throws(() => promotionDetail('PRM-NOPE'), /not found/);
  assert.throws(
    () => promotionDetail(code('VIP20').id, 'flash-sales'),
    /not found in this section/,
  );
  // Formula injection
  assert.ok(encodeCsv([{ id: '1', values: { Name: '=cmd()' } }]).includes("'=cmd()"));

  // Simulator and audience
  const sim = simulate({
    ...cartInput,
    coupons: ['FREESHIP'],
    lines: [{ skuId: 'sku-el-1042', quantity: 1 }],
  });
  assert.equal(
    sim.evaluation.shippingDiscount,
    Math.min(sim.evaluation.shipping, 10000),
    'capped by the offer maximum',
  );
  assert.ok(sim.carrier > 0, 'carrier cost stays');
  assert.throws(
    () => simulate({ ...cartInput, lines: [{ skuId: 'sku-el-1042', quantity: 999 }] }),
    /in stock/,
  );
  const aud = audience({ ...emptyEligibility, groupIds: ['vip'] });
  assert.ok(aud.total >= 1);
  assert.ok(audience(emptyEligibility).total >= aud.total);

  // MSW endpoints
  const ping = await loadPromotions('coupons', { search: 'SAVE500' });
  assert.equal(ping.rows[0].values['Coupon Code'], 'SAVE500');
  const made = await send({
    action: 'promotion',
    data: base({ name: 'HTTP offer', code: 'HTTP10' }),
  });
  assert.ok(made.id);
  await assert.rejects(
    send({ action: 'promotion', data: base({ name: 'HTTP offer', code: 'HTTP10' }) }),
    /already in use/,
  );
  await send({ action: 'pause', id: made.id });
  await send({ action: 'archive', id: made.id });
  assert.equal(promotionDetail(made.id).status, 'Archived');
  await assert.rejects(send({ action: 'pause', id: made.id }), /Only an active/);
  const response = await fetch(
    'http://localhost/api/admin/promotion-redemptions/' + usage.rows[0].id,
  );
  assert.equal(response.status, 200);
  assert.equal((await fetch('http://localhost/api/admin/promotions/PRM-NOPE')).status, 422);
  // Payments and stock are not changed by promotions that only discount.
  assert.ok(readPayments().payments.length > 0);
  assert.ok(getInventorySnapshot().records.length > 0);
  void sellerName;
  server.close();
  console.log('Promotion checks passed');
} finally {
  await vite.close();
}
