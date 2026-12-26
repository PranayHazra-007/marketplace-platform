import {
  aggregate,
  defaults,
  sum,
  portion,
  progress,
  type Order,
  type Store,
  type Shipment,
} from '@/modules/admin/orders/shared/domain';
import { productSellers } from '@/modules/admin/products/constants';
import { categories, products } from './catalog';
import { createOrders, type OrderRecord } from './purchases';
import { dayNumber, todayKey, dayKey } from '@/modules/admin/dashboard/utils/dates';
export const orderKey = 'commerce-admin-orders-v1';
export function readOrders(): Store {
  const data = localStorage.getItem(orderKey);
  if (data) {
    const state: Store = JSON.parse(data);
    if (!state.paymentExamples) {
      const known = new Set(state.orders.map((o) => o.id));
      state.orders.unshift(...paymentExamples().filter((o) => !known.has(o.id)));
      state.paymentExamples = true;
      saveOrders(state);
    }
    return state;
  }
  const state: Store = {
    paymentExamples: true,
    orders: [...paymentExamples(), ...examples()],
    settings: { ...defaults },
    sequence: 1000,
    revision: 0,
  };
  localStorage.setItem(orderKey, JSON.stringify(state));
  return state;
}
export function saveOrders(s: Store) {
  s.revision++;
  localStorage.setItem(orderKey, JSON.stringify(s));
}
export const orderVersion = () => localStorage.getItem(orderKey) ?? '';
const ids = [
  'studio-headphones',
  'stride-sneakers',
  'terra-lamp',
  'glow-serum',
  'form-yoga-mat',
  'harvest-coffee',
  'axis-watch',
  'canvas-tote',
  'flow-bottle',
];
export function hasOrderReferences(skuIds: string[]) {
  return (
    products.some((p) => skuIds.includes('sku-' + p.sku.toLowerCase())) ||
    readOrders().orders.some((o) => o.items.some((i) => skuIds.includes(i.skuId)))
  );
}
export function historical(row: OrderRecord): Order {
  const {
    id,
    date,
    customerId,
    customer,
    productIndex: index,
    quantity,
    store,
    seller,
    city,
  } = row;
  const sku = products[index],
    sellerId = productSellers.find((s) => s.store === store)?.id ?? '',
    groupId = id + '-S1',
    itemId = id + '-1';
  const cancelled = row.status === 'Cancelled',
    returned = row.status === 'Returned';
  const stage: Shipment['stage'] =
    row.status === 'Packed'
      ? 'Packed'
      : row.status === 'Shipped'
        ? 'Dispatched'
        : row.status === 'Out for Delivery'
          ? 'Out for Delivery'
          : returned || row.status === 'Delivered'
            ? 'Delivered'
            : row.status === 'Processing'
              ? 'Picking'
              : 'Unallocated';
  const shipments: Shipment[] =
    stage === 'Unallocated'
      ? []
      : [
          {
            id: id + '-F1',
            itemId,
            quantity,
            warehouseId: '',
            warehouse: 'Not recorded',
            outboundId: '',
            reservationId: '',
            picked: stage === 'Picking' ? 0 : quantity,
            packed: stage === 'Picking' ? 0 : quantity,
            stage,
            tracking: '',
            updated: date,
          },
        ];
  return {
    id,
    source: 'Dashboard',
    token: '',
    currency: 'INR',
    customerId: String(customerId),
    customer,
    code: 'CUS-' + customerId,
    avatar: '',
    phone: '900' + String(customerId).padStart(7, '0'),
    email: 'shopper' + customerId + '@example.test',
    city,
    shipping: null,
    billing: null,
    customerNote: '',
    created: date,
    updated: date,
    by: 'Demo migration',
    confirmed: row.status !== 'Pending',
    hold: '',
    payment: row.paymentStatus === 'Awaiting payment' ? 'Pending' : row.paymentStatus,
    method: row.paymentMethod,
    paymentRef: 'MOCK-' + id,
    taxInclusive: true,
    taxBasisPoints: 0,
    items: [
      {
        id: itemId,
        groupId,
        parentId: id,
        sku: sku.sku,
        skuId: 'sku-' + sku.sku.toLowerCase(),
        productId: 'product-' + ids[index],
        sellerId,
        seller,
        store,
        name: sku.name,
        category: categories[sku.category],
        categoryId: '',
        image: '',
        index,
        variant: '',
        type: 'simple',
        brand: '',
        price: sku.price * 100,
        cost: null,
        quantity,
        discount: 0,
        shipping: 0,
        tax: 0,
        total: row.total * 100,
        commission: row.fee * 100,
        rule: null,
        returned: returned ? quantity : 0,
      },
    ],
    shipments,
    cancellations: cancelled
      ? [
          {
            id: id + '-C1',
            groupId,
            lines: [{ itemId, quantity }],
            date,
            by: 'Demo',
            status: 'Completed',
            reason: 'Historical cancellation',
            reviewer: 'Demo',
            resolved: date,
            rejection: '',
            adjustment: row.total * 100,
          },
        ]
      : [],
    exceptions: [],
    notes: [],
    events: [
      {
        id: id + '-E',
        date,
        type: 'Imported order',
        description: row.status,
        previous: '',
        next: row.status,
        by: 'Demo',
        reference: id,
      },
    ],
  };
}
export function asPurchase(o: Order): OrderRecord {
  const a = aggregate(o),
    first = o.items[0];
  const unique = (key: 'store' | 'seller' | 'name') =>
    [...new Set(o.items.map((i) => i[key]))].join(', ');
  return {
    id: o.id,
    customerId: o.customerId,
    customer: o.customer,
    city: o.city,
    date: todayKey(new Date(o.created)),
    productIndex: first.index,
    product: unique('name'),
    seller: unique('seller'),
    store: unique('store'),
    quantity: sum(o.items, (i) => i.quantity),
    total: (a.total - a.adjustment) / 100,
    gross: (a.total - a.adjustment) / 100,
    fee:
      (sum(o.items, (i) =>
        portion(i.commission, i.quantity - progress(o, i).cancelled, i.quantity),
      ) -
        (o.commissionReversed ?? 0)) /
      100,
    refund: (o.refunded ?? 0) / 100,
    returnedUnits: sum(o.items, (i) => i.returned),
    paymentMethod: o.method,
    paymentStatus:
      o.payment === 'Refunded'
        ? 'Refunded'
        : ['Paid', 'Partially Refunded'].includes(o.payment)
          ? 'Paid'
          : 'Awaiting payment',
    newCustomer: false,
    status:
      a.status === 'Completed' && o.refunded && sum(o.items, (i) => i.returned) >= a.count
        ? 'Returned'
        : a.status === 'Completed'
          ? 'Delivered'
          : a.status === 'Cancelled'
            ? 'Cancelled'
            : a.stage === 'Out for Delivery'
              ? 'Out for Delivery'
              : a.dispatched
                ? 'Shipped'
                : a.stage === 'Packed' || a.stage === 'Ready for Dispatch'
                  ? 'Packed'
                  : !o.confirmed
                    ? 'Pending'
                    : o.shipments.length
                      ? 'Processing'
                      : 'Confirmed',
    managed: true,
  };
}

function examples(): Order[] {
  const day = dayNumber(todayKey()) - 1,
    date = dayKey(day),
    fixture = createOrders(day, date).find((r) => !r.newCustomer)!;
  function make(id: string) {
    const o = historical({
      ...fixture,
      id,
      productIndex: 0,
      product: products[0].name,
      seller: productSellers[0].name,
      store: productSellers[0].store,
      quantity: 2,
      total: 6998,
      fee: 0,
      status: 'Confirmed',
      paymentMethod: 'UPI',
      paymentStatus: 'Paid',
    });
    o.source = 'Demo';
    return o;
  }
  const mixed = make('DEMO-SPLIT'),
    held = make('DEMO-HOLD'),
    partial = make('DEMO-PARTIAL');
  mixed.items.push({
    ...mixed.items[0],
    id: mixed.id + '-2',
    groupId: mixed.id + '-S2',
    name: 'Classic Cotton Tee',
    type: 'variable',
    variant: 'Black / S',
    sku: 'CT-B-S',
    skuId: 'sku-ct-b-s',
    productId: 'product-classic-cotton-tee',
    sellerId: productSellers[1].id,
    store: productSellers[1].store,
    seller: productSellers[1].name,
    index: 7,
    quantity: 1,
    category: categories[1],
    price: 149900,
    total: 149900,
  });
  mixed.shipments.push({
    id: 'DEMO-SHIP',
    itemId: mixed.items[0].id,
    warehouseId: 'warehouse-kolkata',
    warehouse: 'Kolkata Central Warehouse',
    outboundId: '',
    reservationId: '',
    quantity: 2,
    picked: 2,
    packed: 2,
    stage: 'Dispatched',
    tracking: 'DEMO-TRACK',
    updated: date,
  });
  held.hold = 'Address verification';
  held.exceptions.push({
    id: 'DEMO-EX',
    type: 'Invalid Address',
    description: 'Verify delivery postal code',
    severity: 'Critical',
    assignee: 'Super Admin',
    status: 'Open',
    notes: '',
    date,
    resolved: '',
    shipmentId: '',
    groupId: '',
  });
  partial.cancellations.push({
    id: 'DEMO-CAN',
    groupId: partial.items[0].groupId,
    lines: [{ itemId: partial.items[0].id, quantity: 1 }],
    reason: 'Customer Changed Mind',
    date,
    by: 'Demo',
    status: 'Completed',
    reviewer: 'Demo',
    resolved: date,
    rejection: '',
    adjustment: 349900,
    refund: { id: 'DEMO-RF', amount: 349900, status: 'Pending' },
  });
  return [mixed, held, partial];
}
/** Open orders for Payment Management. Their payment records are created by the payment store. */
function paymentExamples(): Order[] {
  const day = dayNumber(todayKey()) - 1,
    date = dayKey(day),
    buyers = createOrders(day, date).filter((r) => !r.newCustomer && Number(r.customerId) % 31);
  const make = (
    id: string,
    n: number,
    index: number,
    method: OrderRecord['paymentMethod'],
    payment: Order['payment'],
    status: OrderRecord['status'] = 'Confirmed',
    person?: Pick<OrderRecord, 'customerId' | 'customer'>,
  ) => {
    const p = products[index],
      s = productSellers[index];
    const o = historical({
      ...buyers[n % buyers.length],
      ...person,
      id: 'PAY-DEMO-' + id,
      productIndex: index,
      product: p.name,
      seller: s.name,
      store: s.store,
      quantity: 1,
      total: p.price,
      fee: Math.round(p.price * 0.1),
      status,
      paymentMethod: method,
      paymentStatus: 'Awaiting payment',
    });
    o.source = 'Admin';
    o.by = 'Demo';
    o.payment = payment;
    o.confirmed = status !== 'Pending';
    return o;
  };
  const partial = make('PARTIAL', 4, 2, 'UPI', 'Partially Paid', 'Pending'),
    short = make('COD-SHORT', 7, 3, 'Cash on Delivery', 'Partially Paid', 'Delivered');
  for (const o of [partial, short]) o.paid = portion(aggregate(o).total, 1, 2);
  return [
    make('PENDING', 0, 0, 'UPI', 'Pending', 'Pending'),
    make('AUTHORIZED', 1, 1, 'Credit Card', 'Authorized', 'Pending'),
    make('FAILED', 2, 2, 'Debit Card', 'Failed', 'Pending'),
    make('RETRY', 3, 3, 'Net Banking', 'Paid'),
    partial,
    make('WALLET', 5, 4, 'UPI', 'Paid', 'Confirmed', { customerId: '5003', customer: 'Amal Das' }),
    make('COD', 6, 5, 'Cash on Delivery', 'Pending', 'Delivered'),
    short,
  ];
}
