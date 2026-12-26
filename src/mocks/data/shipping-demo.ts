import type { PaymentMethod } from '@/modules/admin/dashboard/types';
import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import type { Command, ShipmentDraft } from '@/modules/admin/shipping/shared/domain';
import { emptyAddress } from '@/modules/admin/customers/shared/domain';
import { daysAgo, now } from './clock';
import { commit } from './customer-actions';
import { executeAll as executeOrders, transaction } from './order-actions';
import { buyer, catalog } from './order-catalog';
import { readOrders } from './order-store';
import { readCustomers, saveCustomers } from './customers';
import { executeAll } from './shipping-actions';

const small = 'sku-ct-w-s';
const medium = 'sku-ct-w-m';
const large = 'sku-ct-w-l';
const extra = 'sku-ct-w-xl';
const lamp = 'sku-hl-3021';
type Place = [pin: string, city: string, state: string];
const kolkata: Place = ['700001', 'Kolkata', 'West Bengal'];
type Example = {
  /** Age of the order in days. */
  age: number;
  method: PaymentMethod;
  place: Place;
  lines: [sku: string, quantity: number][];
  packed?: boolean;
};
const examples = {
  waiting: { age: 0, method: 'UPI', place: kolkata, lines: [[small, 2]] },
  picking: { age: 0, method: 'UPI', place: kolkata, lines: [[small, 1]], packed: false },
  pickupA: { age: 1, method: 'UPI', place: kolkata, lines: [[small, 2]] },
  pickupB: {
    age: 1,
    method: 'Credit Card',
    place: ['751001', 'Bhubaneswar', 'Odisha'],
    lines: [[lamp, 1]],
  },
  pickupFailed: {
    age: 2,
    method: 'UPI',
    place: ['500001', 'Hyderabad', 'Telangana'],
    lines: [[extra, 1]],
  },
  draft: {
    age: 0,
    method: 'UPI',
    place: ['400050', 'Mumbai', 'Maharashtra'],
    lines: [
      [small, 3],
      [lamp, 1],
    ],
  },
  transit: {
    age: 3,
    method: 'Net Banking',
    place: ['600001', 'Chennai', 'Tamil Nadu'],
    lines: [[small, 1]],
  },
  cashOut: {
    age: 2,
    method: 'Cash on Delivery',
    place: kolkata,
    lines: [
      [small, 1],
      [lamp, 1],
    ],
  },
  delivered: { age: 6, method: 'UPI', place: kolkata, lines: [[extra, 1]] },
  cashDelivered: { age: 5, method: 'Cash on Delivery', place: kolkata, lines: [[medium, 2]] },
  delayed: { age: 12, method: 'UPI', place: ['110001', 'Delhi', 'Delhi'], lines: [[lamp, 1]] },
  failed: { age: 4, method: 'Cash on Delivery', place: kolkata, lines: [[medium, 1]] },
  rescheduled: { age: 5, method: 'UPI', place: kolkata, lines: [[lamp, 1]] },
  returning: {
    age: 10,
    method: 'Cash on Delivery',
    place: ['411001', 'Pune', 'Maharashtra'],
    lines: [[medium, 2]],
  },
  returned: { age: 14, method: 'UPI', place: kolkata, lines: [[medium, 3]] },
  partial: { age: 6, method: 'UPI', place: kolkata, lines: [[large, 4]] },
  damaged: {
    age: 5,
    method: 'UPI',
    place: ['560001', 'Bengaluru', 'Karnataka'],
    lines: [[extra, 1]],
  },
} satisfies Record<string, Example>;
type Name = keyof typeof examples;

/**
 * Creates the example shipments through the same commands that an administrator uses, so stock,
 * payments and order stages stay consistent. Only the clock is moved back.
 */
export function seedDemo() {
  transaction(() => {
    const ids = createOrders();
    ship(ids);
  });
}
/** Demonstration buyers with one saved address for every place in the examples. */
function createCustomers() {
  const ids = ['Isha Verma', 'Nikhil Bose', 'Farhan Ali'].map((name, i) => {
    const [firstName, lastName] = name.split(' ');
    return commit({
      action: 'profile',
      id: '',
      data: {
        firstName,
        lastName,
        email: 'shipping-demo-' + (i + 1) + '@example.test',
        phone: '900000910' + i,
        image: '',
        birth: '',
        gender: '',
        language: 'English',
        source: 'Admin',
        type: 'Individual',
        tags: 'Shipping demo',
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
  const places = new Map(Object.values(examples).map((e: Example) => [e.place[0], e.place]));
  for (const id of ids)
    for (const [pin, city, region] of places.values())
      state.addresses.push({
        ...emptyAddress,
        id: 'addr-' + id + '-' + pin,
        customerId: id,
        label: city,
        type: 'Home',
        line1: '12 Demo Lane',
        recipient: state.customers[id].firstName + ' ' + state.customers[id].lastName,
        phone: state.customers[id].phone,
        city,
        district: city,
        state: region,
        pin,
        defaultShipping: pin === kolkata[0],
        defaultBilling: pin === kolkata[0],
        createdAt: now(),
        updatedAt: now(),
      });
  saveCustomers(state);
  return ids;
}
function createOrders() {
  const { settings } = readOrders();
  const list = catalog();
  const people = createCustomers();
  const ids = {} as Record<Name, string>;
  executeOrders((run, s) => {
    (Object.entries(examples) as [Name, Example][]).forEach(([name, e], n) =>
      daysAgo(e.age, () => {
        const customerId = people[n % people.length];
        const { snap } = buyer(customerId, settings);
        const id = run({
          action: 'create',
          draft: {
            token: crypto.randomUUID(),
            customerId,
            shippingId: snap.shipping.find((a) => a.pin === e.place[0])!.id,
            billingId: snap.billing[0].id,
            lines: e.lines.map(([skuId, quantity]) => ({
              skuId,
              quantity,
              price: list.find((c) => c.skuId === skuId)!.price,
            })),
            discount: 0,
            shipping: 4900,
            method: e.method,
            simulation: 'Paid',
            customerNote: 'Shipping demonstration order',
          },
        });
        ids[name] = id;
        const o = s.orders.find((x) => x.id === id)!;
        o.by = 'Demo';
        if (!o.confirmed) run({ action: 'confirm', ids: [id] });
        if (!o.shipments.length)
          run({ action: 'allocate', ids: [id], warehouseId: 'warehouse-kolkata' });
        if (e.packed !== false)
          for (const t of o.shipments)
            for (const action of ['pick', 'pack', 'ready'] as const) run({ action, id: t.id });
        else run({ action: 'pick', id: o.shipments[0].id });
      }),
    );
  });
  return ids;
}
function ship(ids: Record<Name, string>) {
  executeAll((perform, x) => {
    const run = (days: number, c: Command) => daysAgo(days, () => perform(c).id);
    const day = (days: number) => shiftDay(todayKey(), -days);
    const parcel = {
      type: 'Box',
      grams: 900,
      length: 30,
      width: 20,
      height: 15,
      fragile: false,
    } as const;
    const create = (
      name: Name,
      age: number,
      partnerId: string,
      service: ShipmentDraft['service'],
      { draft = false, sku = '', units = 0, boxes = 1 } = {},
    ) => {
      const o = x.orders.orders.find((r) => r.id === ids[name])!;
      const item = o.items.find((i) => !sku || i.skuId === sku)!;
      const task = o.shipments.find((t) => t.itemId === item.id)!;
      const quantity = units || task.quantity;
      return run(age, {
        action: 'create',
        draft: {
          token: crypto.randomUUID(),
          orderId: o.id,
          sellerOrderId: item.groupId,
          warehouseId: task.warehouseId,
          partnerId,
          service,
          draft,
          packages: Array.from({ length: boxes }, (_, n) => ({
            ...parcel,
            fragile: item.skuId === lamp,
            lines: [
              { taskId: task.id, quantity: n ? quantity - boxes + 1 : boxes > 1 ? 1 : quantity },
            ],
          })),
        },
      });
    };
    const schedule = (age: number, shipmentIds: string[], collector = 'Demo Collector 01') =>
      run(age, {
        action: 'pickup',
        shipmentIds,
        date: day(age - 1),
        window: '12:00 - 15:00',
        collector,
        notes: '',
      });
    const event = (
      age: number,
      id: string,
      status: 'In Transit' | 'At Destination Hub' | 'Out for Delivery',
      location: string,
    ) =>
      run(age, { action: 'track', id, status, location, description: '', reference: '', date: '' });
    /** Creates, collects and moves a shipment until it is in transit. */
    const send = (
      name: Name,
      age: number,
      partnerId = 'partner-marketplace',
      service: ShipmentDraft['service'] = 'Standard Delivery',
      options: Parameters<typeof create>[4] = {},
    ) => {
      const id = create(name, age, partnerId, service, options);
      const pickup = schedule(age, [id]);
      const count = x.s.pickups.find((p) => p.id === pickup)!.packages;
      run(age - 0.5, { action: 'picked', id: pickup, packages: count, confirmed: true });
      event(age - 0.8, id, 'In Transit', 'Kolkata sorting hub (simulated)');
      return id;
    };
    const out = (age: number, id: string, agentId = 'agent-01') => {
      const assignment = run(age, {
        action: 'assign',
        shipmentId: id,
        agentId,
        expected: day(age - 1),
      });
      run(age, { action: 'accept', id: assignment });
      event(age - 0.1, id, 'Out for Delivery', 'Local delivery hub (simulated)');
    };
    const failed = (
      age: number,
      id: string,
      reason: 'Customer Unavailable' | 'Customer Refused Delivery' | 'Package Damaged',
    ) => run(age, { action: 'fail', id, reason, notes: 'Demonstration attempt', evidence: '' });
    const deliver = (age: number, id: string, units: number, collected = 0) =>
      run(age, {
        action: 'deliver',
        id,
        method: 'Simulated OTP Verification',
        recipient: 'Customer (demo)',
        otp: x.s.settings.otp,
        media: '',
        notes: '',
        units,
        collected,
        collectionReason: '',
        cashConfirmed: true,
      });
    const local = 'partner-marketplace';

    create('waiting', 0, local, 'Express Delivery');
    schedule(0, [
      create('pickupA', 0, local, 'Standard Delivery'),
      create('pickupB', 0, local, 'Standard Delivery'),
    ]);
    const missed = schedule(
      1,
      [create('pickupFailed', 1, 'partner-swift', 'Express Delivery')],
      '',
    );
    run(0, { action: 'pickupFailed', id: missed, reason: 'Vehicle not available (demo)' });
    create('draft', 0, 'partner-swift', 'Standard Delivery', {
      draft: true,
      sku: small,
      boxes: 2,
    });
    event(
      0.5,
      send('transit', 3, 'partner-swift', 'Express Delivery'),
      'At Destination Hub',
      'Chennai hub (simulated)',
    );
    out(0.3, send('cashOut', 1.5, local, 'Standard Delivery', { sku: small }));
    create('cashOut', 1, local, 'Standard Delivery', { sku: lamp });
    send('delayed', 11, 'partner-blueleaf', 'Economy Delivery');

    const done = send('delivered', 5);
    out(4, done);
    deliver(3.5, done, 1);
    const part = send('partial', 5, local, 'Standard Delivery', { units: 2 });
    out(4, part, 'agent-02');
    deliver(3.2, part, 2);

    const unavailable = send('failed', 3);
    out(2, unavailable, 'agent-03');
    failed(1.5, unavailable, 'Customer Unavailable');
    const later = send('rescheduled', 4);
    out(3, later, 'agent-02');
    failed(2.5, later, 'Customer Unavailable');
    run(0.2, {
      action: 'reschedule',
      id: later,
      date: day(-1),
      reason: 'Customer asked for a later visit',
    });
    const broken = send('damaged', 4, 'partner-swift');
    out(1, broken, '');
    failed(0.5, broken, 'Package Damaged');

    const back = (age: number, id: string) => {
      const rto = run(age, {
        action: 'rto',
        shipmentId: id,
        reason: 'Customer Refused Delivery',
        warehouseId: x.s.settings.returnWarehouseId,
        notes: '',
      });
      run(age, { action: 'rtoApprove', id: rto });
      run(age - 0.2, { action: 'rtoDispatch', id: rto });
      return rto;
    };
    const refused = send('returning', 9, 'partner-swift');
    out(4, refused, '');
    failed(3, refused, 'Customer Refused Delivery');
    back(2, refused);
    const complete = send('returned', 13);
    out(11, complete);
    failed(10.5, complete, 'Customer Refused Delivery');
    const rto = back(9, complete);
    run(6, { action: 'rtoReceive', id: rto, lines: [{ skuId: medium, quantity: 3 }], reason: '' });
    run(5, { action: 'rtoInspect', id: rto, lines: [{ skuId: medium, accepted: 2, damaged: 1 }] });
    run(4, {
      action: 'rtoComplete',
      id: rto,
      resolution: 'One damaged unit stays in quarantine (demo).',
    });

    const cash = send('cashDelivered', 4);
    out(3, cash);
    const total = x.orders.orders.find((o) => o.id === ids.cashDelivered)!.items[0].total;
    deliver(2.5, cash, 2, total);
  });
}
