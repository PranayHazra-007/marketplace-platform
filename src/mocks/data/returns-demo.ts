import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { emptyAddress } from '@/modules/admin/customers/shared/domain';
import type { Draft } from '@/modules/admin/orders/shared/domain';
import {
  checklist,
  type Command,
  type Disposition,
  type Evidence,
  type InspectionLine,
  type Reason,
  type Resolution,
} from '@/modules/admin/returns-refunds/shared/domain';
import { daysAgo, now } from './clock';
import { commit } from './customer-actions';
import { readCustomers, saveCustomers } from './customers';
import { executeAll as executeOrders, transaction } from './order-actions';
import { buyer, catalog } from './order-catalog';
import { readOrders } from './order-store';
import { executePayment } from './payment-actions';
import { executeAll } from './returns-actions';

const small = 'sku-ct-b-s';
const medium = 'sku-ct-b-m';
const large = 'sku-ct-b-l';
const extra = 'sku-ct-b-xl';
const phones = 'sku-el-1042';
type Example = { sku: string; units?: number; method?: Draft['method']; reward?: 'kept' | 'spent' };
const examples = {
  requested: { sku: phones },
  reviewing: { sku: small },
  information: { sku: medium },
  rejected: { sku: large },
  cancelled: { sku: small },
  approved: { sku: medium, units: 2 },
  scheduled: { sku: large },
  missed: { sku: extra },
  collected: { sku: small },
  travelling: { sku: medium },
  received: { sku: phones, method: 'Credit Card' },
  inspecting: { sku: large, units: 2 },
  pendingRefund: { sku: extra, units: 2 },
  failedRefund: { sku: small, method: 'Net Banking' },
  processing: { sku: medium },
  damaged: { sku: large, units: 3 },
  walletRefund: { sku: extra, reward: 'kept' },
  original: { sku: phones, reward: 'spent' },
  split: { sku: small, units: 2 },
  cash: { sku: medium, method: 'Cash on Delivery' },
  keep: { sku: large },
  exception: { sku: small },
  replaced: { sku: extra },
  exchange: { sku: medium },
  packing: { sku: phones },
} satisfies Record<string, Example>;
type Name = keyof typeof examples;
const kolkata = 'warehouse-kolkata';

/**
 * Creates the example returns with the same commands that an administrator uses, so stock, refunds
 * and order history agree. Only the clock is moved back.
 */
export function seedReturns() {
  transaction(() => {
    const ids = createOrders();
    createReturns(ids);
  });
}
function createCustomers() {
  const ids = ['Tara Menon', 'Vivek Rao', 'Leena Das', 'Omar Sheikh'].map((name, i) => {
    const [firstName, lastName] = name.split(' ');
    return commit({
      action: 'profile',
      id: '',
      data: {
        firstName,
        lastName,
        email: 'returns-demo-' + (i + 1) + '@example.test',
        phone: '900000920' + i,
        image: '',
        birth: '',
        gender: '',
        language: 'English',
        source: 'Admin',
        type: 'Individual',
        tags: 'Returns demo',
        groups: ['regular'],
        emailCheck: 'Verified',
        phoneCheck: 'Verified',
        status: 'Active',
        payment: 'UPI',
        channel: 'Email',
        emailAlerts: false,
        sms: false,
        consent: false,
        marketing: false,
      },
    }).id;
  });
  const state = readCustomers();
  for (const id of ids)
    state.addresses.push({
      ...emptyAddress,
      id: 'addr-' + id + '-returns',
      customerId: id,
      label: 'Home',
      type: 'Home',
      line1: '24 Sample Street',
      recipient: state.customers[id].firstName + ' ' + state.customers[id].lastName,
      phone: state.customers[id].phone,
      city: 'Kolkata',
      district: 'Kolkata',
      state: 'West Bengal',
      pin: '700001',
      defaultShipping: true,
      defaultBilling: true,
      createdAt: now(),
      updatedAt: now(),
    });
  saveCustomers(state);
  return ids;
}
const entry = (
  id: string,
  ledger: 'Wallet' | 'Rewards',
  type: string,
  amount: number,
  reference: string,
) =>
  commit({
    action: 'adjust',
    id,
    data: {
      ledger,
      type,
      amount,
      reference,
      reason: 'Returns demonstration',
      notes: '',
      expires: '',
    },
  });
function createOrders() {
  const { settings } = readOrders();
  const list = catalog();
  const people = createCustomers();
  const names = Object.keys(examples) as Name[];
  const customer = (name: Name) => people[names.indexOf(name) % people.length];
  const ids = {} as Record<Name, string>;
  executeOrders((run) => {
    for (const name of names) {
      const e: Example = examples[name];
      const { snap } = buyer(customer(name), settings);
      daysAgo(8, () => {
        ids[name] = run({
          action: 'create',
          draft: {
            token: crypto.randomUUID(),
            customerId: customer(name),
            shippingId: snap.shipping[0].id,
            billingId: snap.billing[0].id,
            lines: [
              {
                skuId: e.sku,
                quantity: e.units ?? 1,
                price: list.find((c) => c.skuId === e.sku)!.price,
              },
            ],
            discount: name === 'original' || name === 'damaged' ? 20000 : 0,
            shipping: 4900,
            method: e.method ?? 'UPI',
            simulation: name === 'split' ? 'Pending' : 'Paid',
            customerNote: 'Returns demonstration order',
          },
        });
      });
    }
  });
  // One order is paid from two sources, so its refund is divided between them.
  const payer = customer('split');
  entry(payer, 'Wallet', 'Promotional credit', 100000, 'RETURNS-DEMO-WALLET');
  daysAgo(7.9, () => {
    const o = readOrders().orders.find((x) => x.id === ids.split)!;
    const total = o.items.reduce((n, i) => n + i.total, 0);
    const orderId = o.id;
    executePayment({ action: 'wallet', orderId, amount: 100000, key: crypto.randomUUID() });
    executePayment({
      action: 'initiate',
      orderId,
      methodId: 'method-upi',
      amount: total - 100000,
      outcome: 'Success',
      failure: 'PROVIDER',
      key: crypto.randomUUID(),
    });
  });
  executeOrders((run, s) => {
    for (const name of names) {
      const o = s.orders.find((x) => x.id === ids[name])!;
      o.by = 'Demo';
      const id = o.id;
      daysAgo(7.5, () => {
        if (!o.confirmed) run({ action: 'confirm', ids: [id] });
        if (!o.shipments.length) run({ action: 'allocate', ids: [id], warehouseId: kolkata });
        for (const action of ['pick', 'pack', 'ready', 'dispatch', 'transit', 'out'] as const)
          run({ action, id: o.shipments[0].id });
      });
      daysAgo(6, () => run({ action: 'deliver', id: o.shipments[0].id }));
    }
  });
  const cash = readOrders().orders.find((x) => x.id === ids.cash)!;
  daysAgo(6, () =>
    executePayment({
      action: 'collect',
      id: 'PAY-' + cash.id,
      amount: cash.items[0].total,
      collector: 'Demo Collector 01',
      reason: '',
      confirmed: true,
      key: crypto.randomUUID(),
    }),
  );
  for (const name of names) {
    const { reward }: Example = examples[name];
    if (!reward) continue;
    entry(customer(name), 'Rewards', 'Mock purchase reward', 1, ids[name]);
    if (reward === 'spent') spend(customer(name));
  }
  return ids;
}
/** Leaves fewer points than the order earned, so the reversal stays partly unresolved. */
function spend(customerId: string) {
  const points = readCustomers()
    .entries.filter((e) => e.ledger === 'Rewards' && e.customerId === customerId)
    .reduce((n, e) => n + e.amount, 0);
  if (points > 5) entry(customerId, 'Rewards', 'Manual debit', points - 5, 'RETURNS-DEMO-SPENT');
}

const parcel = {
  type: 'Box',
  grams: 900,
  length: 30,
  width: 20,
  height: 15,
  fragile: false,
} as const;
const clip = (name: string): Evidence => ({
  id: crypto.randomUUID(),
  kind: 'Mock video reference',
  name,
  ref: 'mock-media/' + name,
});
function createReturns(ids: Record<Name, string>) {
  executeAll((perform, x) => {
    const run = (days: number, c: Command) => daysAgo(days, () => perform(c));
    const day = (days: number) => shiftDay(todayKey(), -days);
    const get = (id: string) => x.s.returns.find((r) => r.id === id)!;
    const create = (
      name: Name,
      reason: Reason,
      {
        resolution = 'Refund',
        sku = '',
        units = 0,
      }: {
        resolution?: Resolution;
        sku?: string;
        units?: number;
      } = {},
    ) => {
      const o = x.orders.orders.find((r) => r.id === ids[name])!;
      const [i] = o.items;
      const id = run(5, {
        action: 'create',
        draft: {
          token: crypto.randomUUID(),
          orderId: o.id,
          sellerOrderId: i.groupId,
          lines: [{ itemId: i.id, quantity: units || i.quantity }],
          reason,
          description: 'Demonstration request: ' + reason.toLowerCase() + '.',
          notes: '',
          resolution,
          exchangeSkus: sku ? { [i.id]: sku } : {},
          evidence: reason === 'Customer Changed Mind' ? [] : [clip('unboxing-' + name + '.mp4')],
          exception: '',
        },
      });
      Object.assign(get(id), { origin: 'Demo', by: 'Demo' });
      return id;
    };
    const approve = (id: string, quantity = 0, withoutReturn = false) => {
      const [i] = get(id).items;
      return run(4.8, {
        action: 'approve',
        id,
        lines: [{ itemId: i.itemId, quantity: quantity || i.requested }],
        notes: withoutReturn ? 'Low value. The customer keeps the product.' : 'Evidence accepted',
        withoutReturn,
      });
    };
    const pickup = (id: string, age = 4.5, collector = 'Demo Collector 01') =>
      run(age, {
        action: 'pickup',
        returnId: id,
        partnerId: 'partner-marketplace',
        service: 'Standard Delivery',
        warehouseId: kolkata,
        date: day(Math.floor(age) - 1),
        window: '12:00 - 15:00',
        collector,
        notes: '',
        parcel,
      });
    const lines = (id: string) =>
      get(id).items.map((i) => ({ itemId: i.itemId, quantity: i.approved }));
    const collect = (id: string) => {
      const p = pickup(id);
      run(4, { action: 'collect', id: p, lines: lines(id), reason: '' });
      return p;
    };
    const travel = (id: string) => {
      const p = collect(id);
      run(3.8, {
        action: 'track',
        id: p,
        status: 'In Transit',
        location: 'Kolkata hub (simulated)',
      });
      return p;
    };
    const receive = (id: string) => {
      const p = travel(id);
      run(3.2, { action: 'track', id: p, status: 'Arrived', location: 'Return dock (simulated)' });
      run(3, { action: 'receive', id: p, lines: lines(id), reason: '' });
      return 'INS-' + id;
    };
    const inspect = (id: string, result: Partial<InspectionLine> = {}) => {
      const inspection = receive(id);
      run(2.8, { action: 'inspect', id: inspection });
      const [i] = get(id).items;
      run(2.6, {
        action: 'completeInspection',
        id: inspection,
        lines: [
          {
            itemId: i.itemId,
            accepted: i.received,
            damaged: 0,
            rejected: 0,
            refundable: i.received,
            condition: 'Opened and Resellable',
            packaging: 'Opened',
            accessories: true,
            serial: 'Not applicable',
            notes: '',
            ...result,
          },
        ],
        checklist: [...checklist],
        evidence: [],
        notes: 'Demonstration inspection',
      });
    };
    const dispose = (id: string, ...parts: [Disposition, number][]) => {
      const [i] = get(id).items;
      run(2.5, {
        action: 'dispose',
        id,
        lines: (parts.length ? parts : [['Restock as Sellable', i.received] as const]).map(
          ([disposition, quantity]) => ({ itemId: i.itemId, disposition, quantity }),
        ),
        notes: '',
      });
    };
    const refund = (
      id: string,
      mode: Extract<Command, { action: 'refund' }>['mode'],
      outcome: Extract<Command, { action: 'refund' }>['outcome'] = 'Success',
    ) => {
      const { requirementId } = get(id);
      const amount = x.p.requirements.find((q) => q.id === requirementId)!.amount;
      run(2.2, { action: 'approveRefund', id: requirementId, amount, notes: 'Inspection passed' });
      return run(2, {
        action: 'refund',
        requirementId,
        amount,
        mode,
        outcome,
        key: crypto.randomUUID(),
      });
    };
    const dispute = (
      returnId: string,
      type: Extract<Command, { action: 'dispute' }>['type'],
      severity: Extract<Command, { action: 'dispute' }>['severity'],
    ) =>
      run(1, {
        action: 'dispute',
        returnId,
        type,
        severity,
        description: 'Demonstration dispute: ' + type.toLowerCase() + '.',
        evidence: [],
      });
    const original = 'Original payment method';

    create('requested', 'Product Defective');
    run(4.9, { action: 'review', id: create('reviewing', 'Quality Issue') });
    run(4.9, {
      action: 'request',
      id: create('information', 'Product Damaged'),
      reason: 'Send a clear reference of the damaged area.',
    });
    const refused = create('rejected', 'Customer Changed Mind');
    run(4.7, { action: 'reject', id: refused, reason: 'The product label was removed.' });
    dispute(refused, 'Return Request Rejected', 'Medium');
    run(4.6, {
      action: 'cancel',
      id: create('cancelled', 'Size or Fit Issue'),
      reason: 'The customer keeps the product.',
    });

    approve(create('approved', 'Size or Fit Issue'), 1);
    const scheduled = create('scheduled', 'Product Not as Described');
    approve(scheduled);
    pickup(scheduled, 1);
    const missed = create('missed', 'Size or Fit Issue');
    approve(missed);
    run(0.5, { action: 'fail', id: pickup(missed, 1, ''), reason: 'Customer not at home (demo)' });
    const collected = create('collected', 'Quality Issue');
    approve(collected);
    collect(collected);
    const travelling = create('travelling', 'Missing Accessories');
    approve(travelling);
    travel(travelling);

    const received = create('received', 'Product Defective');
    approve(received);
    receive(received);
    const inspecting = create('inspecting', 'Product Damaged');
    approve(inspecting);
    run(2.8, { action: 'inspect', id: receive(inspecting) });

    const waiting = create('pendingRefund', 'Size or Fit Issue', { units: 1 });
    approve(waiting);
    inspect(waiting);
    dispose(waiting);
    const failed = create('failedRefund', 'Quality Issue');
    approve(failed);
    inspect(failed);
    dispose(failed);
    refund(failed, original, 'Failed');
    dispute(failed, 'Refund Not Received', 'Critical');
    const processing = create('processing', 'Size or Fit Issue');
    approve(processing);
    inspect(processing);
    dispose(processing);
    refund(processing, original, 'Pending');

    const damaged = create('damaged', 'Product Damaged');
    approve(damaged);
    inspect(damaged, {
      accepted: 1,
      damaged: 1,
      rejected: 1,
      refundable: 2,
      condition: 'Opened and Resellable',
      notes: 'One unit torn. One unit is not the delivered product.',
    });
    dispose(damaged, ['Restock as Sellable', 1], ['Quarantine', 1], ['Return to Seller', 1]);
    refund(damaged, original);
    const updated = dispute(damaged, 'Product Condition Disagreement', 'High');
    run(0.5, {
      action: 'updateDispute',
      id: updated,
      status: 'Under Review',
      severity: 'High',
      reviewer: 'Demo Reviewer',
      note: 'Comparing the inspection notes.',
      resolution: '',
      evidence: [],
    });

    const wallet = create('walletRefund', 'Customer Changed Mind');
    approve(wallet);
    inspect(wallet);
    dispose(wallet);
    refund(wallet, 'Customer Wallet');
    const full = create('original', 'Product Defective');
    approve(full);
    inspect(full, {
      accepted: 0,
      damaged: 1,
      refundable: 1,
      condition: 'Defective',
      notes: 'Faulty',
    });
    dispose(full, ['Refurbishment Required', 1]);
    refund(full, original);
    const split = create('split', 'Size or Fit Issue', { units: 1 });
    approve(split);
    inspect(split);
    dispose(split);
    refund(split, original);
    const cash = create('cash', 'Customer Changed Mind');
    approve(cash);
    inspect(cash);
    dispose(cash);
    refund(cash, 'Mock Offline COD Refund');
    const keep = create('keep', 'Product Damaged');
    approve(keep, 0, true);
    refund(keep, original);

    const stuck = create('exception', 'Size or Fit Issue');
    approve(stuck);
    const visit = pickup(stuck, 3);
    for (const age of [2.8, 1.8, 0.8]) {
      run(age, { action: 'fail', id: visit, reason: 'Customer not reachable (demo)' });
      if (age > 1)
        run(age, {
          action: 'schedule',
          id: visit,
          date: day(Math.floor(age) - 1),
          window: '09:00 - 12:00',
          reason: 'New visit agreed',
        });
    }
    dispute(stuck, 'Reverse Pickup Failure', 'High');

    /** Moves the automatic replacement of a return forward. */
    const replace = (
      returnId: string,
      steps: ('pick' | 'pack' | 'ship' | 'delivered' | 'finish')[],
    ) => {
      const { id } = x.s.replacements.find((r) => r.returnId === returnId)!;
      steps.forEach((action, n) =>
        run(
          2 - n * 0.3,
          action === 'ship'
            ? { action, id, partnerId: 'partner-marketplace', service: 'Standard Delivery' }
            : { action, id },
        ),
      );
    };
    const replaced = create('replaced', 'Product Damaged', { resolution: 'Replacement' });
    approve(replaced);
    inspect(replaced, {
      accepted: 0,
      damaged: 1,
      refundable: 1,
      condition: 'Damaged',
      notes: 'Torn',
    });
    dispose(replaced, ['Authorized Disposal', 1]);
    replace(replaced, ['pick', 'pack', 'ship', 'delivered', 'finish']);
    const exchange = create('exchange', 'Size or Fit Issue', {
      resolution: 'Exchange',
      sku: large,
    });
    approve(exchange);
    inspect(exchange);
    dispose(exchange);
    replace(exchange, ['pick', 'pack', 'ship']);
    const packing = create('packing', 'Product Defective', { resolution: 'Replacement' });
    approve(packing);
    inspect(packing, {
      accepted: 0,
      damaged: 1,
      refundable: 1,
      condition: 'Defective',
      notes: 'No sound',
    });
    dispose(packing, ['Investigation Required', 1]);
    replace(packing, ['pick']);
  });
}
