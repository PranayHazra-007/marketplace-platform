import { aggregate } from '@/modules/admin/orders/shared/domain';
import { getInventorySnapshot } from '@/modules/admin/inventory/shared/services/repository';
import { allActivity } from '@/modules/admin/sellers/shared/services/repository';
import type { DomainEvent, NotificationStore } from '@/modules/admin/notifications/types';
import type { EventType } from '@/modules/admin/notifications/constants';
import { customerData } from './customers';
import { readOrders } from './order-store';
import { readPayments } from './payment-store';
import { allProducts, readProductState } from './products';
import { readPromotions } from './promotion-store';
import { readReturns } from './returns-store';
import { readShipping } from './shipping-store';
import { readSupport } from './support-store';
import { hash } from './notif-people';

const eventId = (type: string, entity: string, at: string) =>
  'EVT-' +
  Math.floor(hash(type + '|' + entity + '|' + at) * 2 ** 32)
    .toString(36)
    .toUpperCase();
const base = (
  type: EventType,
  module: string,
  entityType: string,
  entityId: string,
  at: string,
  more: Partial<DomainEvent>,
): DomainEvent => ({
  id: eventId(type, entityId, at),
  type,
  at,
  module,
  entityType,
  entityId,
  customerId: '',
  sellerId: '',
  agentId: '',
  data: {},
  simulated: false,
  ...more,
});
/** Reading a source can fail while another module is still being built. One failure must not hide the rest. */
function safely<T>(label: string, fn: () => T[]): T[] {
  try {
    return fn();
  } catch (e) {
    console.warn('Events of ' + label + ' are not available.', e);
    return [];
  }
}
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * Domain events, read from the records that the other modules already keep. Nothing is added to
 * those modules, and reading an event never changes them.
 */
export function derivedEvents(): DomainEvent[] {
  const out: DomainEvent[] = [];
  const orders = new Map(readOrders().orders.map((o) => [o.id, o]));
  const orderData = (o: ReturnType<typeof orders.get>): Record<string, string | number> =>
    o
      ? {
          orderId: o.id,
          orderTotal: aggregate(o).total / 100,
          city: o.city,
          paymentMethod: o.method,
        }
      : {};
  out.push(
    ...safely('orders', () =>
      [...orders.values()].flatMap((o) =>
        o.events.flatMap((e) => {
          const type: EventType | '' =
            e.type === 'Order created'
              ? 'Order created'
              : e.type === 'Order confirmed'
                ? 'Order confirmed'
                : /cancellation (approved|completed)|order cancelled/i.test(e.type)
                  ? 'Order cancelled'
                  : '';
          return type
            ? [
                base(type, 'Orders', 'Order', o.id, e.date, {
                  customerId: o.customerId,
                  sellerId: o.items[0]?.sellerId ?? '',
                  data: orderData(o),
                }),
              ]
            : [];
        }),
      ),
    ),
    ...safely('payments', () => {
      const p = readPayments();
      const byPayment = new Map(p.payments.map((x) => [x.id, x]));
      const map: Record<string, EventType> = {
        'Payment Captured': 'Payment successful',
        'Payment Failed': 'Payment failed',
        'Payment Pending': 'Payment pending',
        'Refund Completed': 'Refund processed',
      };
      return p.events.flatMap((e) => {
        const type = map[e.type];
        const pay = byPayment.get(e.paymentId);
        const o = pay && orders.get(pay.orderId);
        if (!type || !o) return [];
        const total = aggregate(o).total / 100;
        return [
          base(type, 'Payments', 'Payment', e.paymentId, e.date, {
            customerId: o.customerId,
            sellerId: o.items[0]?.sellerId ?? '',
            data: {
              ...orderData(o),
              paymentId: pay.reference,
              paymentAmount: total,
              ...(type === 'Refund processed' ? { refundAmount: (o.refunded ?? 0) / 100 } : {}),
            },
          }),
        ];
      });
    }),
    ...safely('shipping', () => {
      const s = readShipping();
      const ships = new Map(s.shipments.map((t) => [t.id, t]));
      const map: Record<string, EventType> = {
        'Shipment Created': 'Shipment created',
        'Delivery Agent Assigned': 'Delivery agent assigned',
        'Picked Up': 'Order shipped',
        'Out for Delivery': 'Order out for delivery',
        Delivered: 'Order delivered',
        'Delivery Failed': 'Delivery failed',
      };
      return s.activity.flatMap((a) => {
        const type = map[a.type];
        const t = ships.get(a.shipmentId);
        if (!type || !t) return [];
        const as = s.assignments.find(
          (x) => x.shipmentId === t.id && x.status !== 'Cancelled' && x.agentId,
        );
        return [
          base(type, 'Shipping', 'Shipment', t.id, a.date, {
            customerId: t.customerId,
            sellerId: t.sellerId,
            agentId: as?.agentId ?? '',
            data: {
              orderId: t.orderId,
              shipmentId: t.id,
              trackingNumber: t.tracking || t.awb,
              estimatedDeliveryDate: t.promised,
              deliveryAgentName: as?.assignee ?? '',
              city: t.city,
            },
          }),
        ];
      });
    }),
    ...safely('returns', () => {
      const r = readReturns();
      const map: Record<string, EventType> = {
        'Return Requested': 'Return requested',
        'Return Approved': 'Return approved',
        'Return Rejected': 'Return rejected',
      };
      return r.activity.flatMap((a) => {
        const type = map[a.type];
        const ret = r.returns.find((x) => x.id === a.returnId);
        if (!type || !ret) return [];
        return [
          base(type, 'Returns and Refunds', 'Return', ret.id, a.date, {
            customerId: ret.customerId,
            sellerId: ret.sellerId,
            data: { orderId: ret.orderId, productName: ret.items[0]?.name ?? '', returnId: ret.id },
          }),
        ];
      });
    }),
    ...safely('customers', () =>
      customerData()
        .state.events.filter((e) => e.event === 'Customer registered')
        .map((e) =>
          base('Customer registered', 'Customers', 'Customer', e.customerId, e.date, {
            customerId: e.customerId,
          }),
        ),
    ),
    ...safely('sellers', () =>
      allActivity().flatMap((a) => {
        const e = a.event.toLowerCase();
        const type: EventType | '' = /regist|applic/.test(e)
          ? 'Seller registered'
          : /reject/.test(e)
            ? 'Seller rejected'
            : /approv/.test(e) && !/product/.test(e)
              ? 'Seller approved'
              : /reinstat|restor/.test(e)
                ? 'Account restored'
                : /suspend/.test(e)
                  ? 'Account suspended'
                  : '';
        return type
          ? [base(type, 'Sellers', 'Seller', a.sellerId, a.at, { sellerId: a.sellerId })]
          : [];
      }),
    ),
    ...safely('products', () => {
      const products = new Map(allProducts().map((p) => [p.id, p]));
      const history = readProductState().history;
      return Object.entries(history).flatMap(([id, list]) =>
        list.flatMap((e) => {
          const a = e.action.toLowerCase();
          const type: EventType | '' = /submit/.test(a)
            ? 'Product submitted for approval'
            : /reject/.test(a)
              ? 'Product rejected'
              : /approv/.test(a)
                ? 'Product approved'
                : '';
          const p = products.get(id);
          return type && p
            ? [
                base(type, 'Products', 'Product', id, e.at, {
                  sellerId: p.sellerId ?? '',
                  data: { productName: p.name, category: p.categoryName },
                }),
              ]
            : [];
        }),
      );
    }),
    ...safely('inventory', () => {
      const products = new Map(allProducts().map((p) => [p.id, p]));
      return getInventorySnapshot().records.flatMap((r) => {
        const free = Math.max(0, r.onHand - r.reserved - r.unavailable);
        const p = products.get(r.productId);
        if (!r.trackInventory || !p || free > r.threshold) return [];
        const type: EventType =
          free === 0 ? 'Product out of stock' : 'Product stock below threshold';
        return [
          base(type, 'Inventory', 'SKU', r.skuId, r.lastMovementAt, {
            sellerId: r.sellerId ?? '',
            data: { productName: p.name, stockQuantity: free, category: p.categoryName },
          }),
        ];
      });
    }),
    ...safely('support', () =>
      readSupport().tickets.flatMap((t) => {
        const who =
          t.requesterType === 'Customer'
            ? { customerId: t.requesterId }
            : t.requesterType === 'Seller'
              ? { sellerId: t.requesterId }
              : { agentId: t.requesterId };
        const data = { ticketId: t.id, priority: t.priority, category: t.category };
        const list = [
          base('Support ticket created', 'Customer Support', 'Ticket', t.id, t.createdAt, {
            ...who,
            data,
          }),
        ];
        for (const a of t.activity) {
          const k = a.type.toLowerCase();
          const type: EventType | '' = /assign/.test(k)
            ? 'Support ticket assigned'
            : /escalat/.test(k)
              ? 'Ticket escalated'
              : /resolv/.test(k)
                ? 'Ticket resolved'
                : '';
          if (type)
            list.push(base(type, 'Customer Support', 'Ticket', t.id, a.at, { ...who, data }));
        }
        for (const m of t.messages)
          if (m.kind === 'public' && (m.authorType === 'Agent' || m.authorType === 'Admin'))
            list.push(
              base('New ticket reply', 'Customer Support', 'Ticket', t.id, m.at, { ...who, data }),
            );
        if (!t.resolvedAt && t.sla.resolutionDue && t.sla.resolutionDue < new Date().toISOString())
          list.push(
            base('SLA breached', 'Customer Support', 'Ticket', t.id, t.sla.resolutionDue, {
              ...who,
              data,
            }),
          );
        return list;
      }),
    ),
    ...safely('promotions', () => {
      const p = readPromotions();
      const byId = new Map(p.promotions.map((x) => [x.id, x]));
      return p.activity.flatMap((a) => {
        const promo = byId.get(a.promotionId);
        if (a.type !== 'Promotion Activated' || !promo) return [];
        return [
          base('Coupon activated', 'Coupons and Discounts', 'Promotion', promo.id, a.date, {
            data: { couponCode: text((promo as Record<string, unknown>).code) || promo.name },
          }),
        ];
      });
    }),
  );
  const seen = new Set<string>();
  return out
    .filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)))
    .sort((a, b) => a.at.localeCompare(b.at));
}
export const allEvents = (s: NotificationStore) =>
  [...derivedEvents(), ...s.simulatedEvents].sort((a, b) => a.at.localeCompare(b.at));
/** The page that shows what an event is about. A notification links to it. */
export function eventLink(e: DomainEvent) {
  const id = encodeURIComponent(e.entityId);
  switch (e.entityType) {
    case 'Order':
      return '/admin/orders/list/' + id;
    case 'Payment':
      return '/admin/payments/transactions/' + id;
    case 'Shipment':
      return '/admin/shipping/shipments/' + id;
    case 'Return':
      return '/admin/returns-refunds/requests/' + id;
    case 'Customer':
      return '/admin/customers/list/' + id;
    case 'Seller':
      return '/admin/sellers/list/' + id;
    case 'Product':
      return '/admin/products/' + id;
    case 'SKU':
      return '/admin/inventory/stock/' + id;
    case 'Ticket':
      return '/admin/customer-support/tickets/' + id;
    case 'Promotion':
      return '/admin/promotions/coupons/' + id;
    default:
      return '';
  }
}
