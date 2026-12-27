import { catalog } from './order-catalog';
import { resolveCommission } from '@/modules/admin/sellers/shared/services/repository';
import type { Address } from '@/modules/admin/customers/shared/domain';
import {
  check,
  totals,
  type Order,
  type Item,
  type Store,
} from '@/modules/admin/orders/shared/domain';
import { allocate } from '@/modules/customer/cart/model';
import type { PaymentContext, AddressInput } from '@/modules/customer/checkout/model';
import type { Attempt, Confirmation } from '@/modules/customer/payment/model';
import { aggregate, groups } from '@/modules/admin/orders/shared/domain';

function addressSnapshot(a: AddressInput, id: string, customerId: string, now: string): Address {
  return {
    ...a,
    id,
    customerId,
    shipping: true,
    billing: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}
export function buildOrder(
  id: string,
  settings: Store['settings'],
  context: PaymentContext,
  attempt: Attempt,
): Order {
  const choices = new Map(catalog().map((c) => [c.skuId, c])),
    now = new Date().toISOString();
  const items: Item[] = context.groups.flatMap(([seller, lines], groupIndex) =>
    lines.map((line, index) => {
      const c = choices.get(line.skuId ?? '');
      check(
        c &&
          c.productId === line.productId &&
          (c.sellerId || 'platform') === seller &&
          line.unit !== undefined,
        'A purchased SKU or seller is no longer available.',
      );
      const { sites, backorder, ...product } = c;
      void sites;
      void backorder;
      const gross = line.unit * line.quantity,
        discount = context.summary.allocations[line.id] ?? 0;
      const group = context.fulfillment.find((f) => f.lineIds.includes(line.id));
      const method = group?.methods.find((m) => m.id === context.selections[group.id]);
      check(group && method, 'The selected fulfillment method changed.');
      const charges = allocate(
        context.groups.flatMap(([, ls]) =>
          ls
            .filter((x) => group.lineIds.includes(x.id))
            .map((x) => ({ id: x.id, value: (x.unit ?? 0) * x.quantity })),
        ),
        method.charge,
      );
      const shipping = group.lineIds.length === 1 ? method.charge : (charges[line.id] ?? 0);
      const net = gross - discount;
      const tax = Math.round(
        (net * settings.taxBasisPoints) /
          (line.taxInclusive ? 10000 + settings.taxBasisPoints : 10000),
      );
      const commission = c.sellerId
        ? resolveCommission({
            sellerId: c.sellerId,
            categoryId: c.categoryId,
            valueMinor: net,
            quantity: line.quantity,
            at: now,
          })
        : null;
      return {
        ...product,
        id: id + '-I' + groupIndex + '-' + index,
        parentId: id,
        groupId: id + '-S' + (groupIndex + 1),
        price: line.unit,
        originalPrice: line.mrp,
        quantity: line.quantity,
        discount,
        shipping,
        tax,
        taxIncluded: line.taxInclusive,
        total: net + shipping + (line.taxInclusive ? 0 : tax),
        commission: commission?.commissionMinor ?? 0,
        rule: commission?.rule ?? null,
        returned: 0,
        deliveryDays: method.days,
        deliveryMethod: method.label,
      };
    }),
  );
  check(
    totals(items).total === attempt.amount && attempt.amount === context.summary.payable,
    'Order totals changed. Reconciliation required.',
  );
  const customerId = context.customer ?? '';
  return {
    id,
    token: context.sessionId,
    source: 'Storefront',
    customerId,
    customer: context.address.recipient,
    code: customerId ? '' : 'Guest',
    phone: context.address.phone,
    email: context.contactEmail,
    avatar: '',
    shipping: addressSnapshot(context.address, id + '-SHIP', customerId, now),
    billing: addressSnapshot(context.billing, id + '-BILL', customerId, now),
    city: context.address.city,
    customerNote: context.notes,
    created: now,
    updated: now,
    currency: 'INR',
    items,
    by: 'Storefront',
    confirmed: false,
    hold: '',
    payment: attempt.method === 'Cash on Delivery' ? 'Pending' : 'Paid',
    method: attempt.method,
    paymentRef: attempt.id,
    taxInclusive: items.every((x) => x.taxIncluded),
    taxBasisPoints: settings.taxBasisPoints,
    cancellations: [],
    exceptions: [],
    notes: [],
    shipments: [],
    events: [],
  };
}
export function confirmation(order: Order): Confirmation {
  const a = aggregate(order),
    { shipping } = order;
  check(shipping, 'Delivery snapshot unavailable.');
  const {
    recipient,
    phone,
    label,
    type,
    line1,
    line2,
    landmark,
    city,
    district,
    state,
    pin,
    defaultShipping,
    defaultBilling,
  } = shipping;
  return {
    id: order.id,
    created: order.created,
    status: a.status,
    method: order.method,
    payment: order.payment,
    reference: order.paymentRef,
    amount: a.total,
    address: {
      recipient,
      phone,
      label,
      type,
      line1,
      line2,
      landmark,
      city,
      district,
      state,
      pin,
      country: 'India',
      defaultShipping,
      defaultBilling,
    },
    groups: groups(order).map((g) => ({
      store: g.items[0]?.store ?? 'Marketplace',
      subtotal: g.total,
      items: g.items.map((i) => ({
        name: i.name,
        variant: i.variant,
        sku: i.sku,
        quantity: i.quantity,
        image: i.image,
        total: i.total,
        delivery: i.deliveryDays,
      })),
    })),
  };
}
