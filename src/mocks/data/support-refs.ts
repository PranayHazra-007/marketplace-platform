import type { References } from '@/modules/admin/customer-support/types';
import { listDisputes, sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { mockAgents } from '@/modules/admin/shipping/shared/domain';
import { customerData } from './customers';
import { readPayments } from './payment-store';
import { returnsQuery } from './returns-query';
import { allReturns, readReturns } from './returns-store';
import { allShipments, readShipping } from './shipping-store';

/** Read-only view of the records that tickets point to. Nothing here writes to another module. */
export function references(): References {
  const sellers = sellerOptions();
  const sellerByStore = new Map(sellers.map((s) => [s.store, s.id]));
  const customers = customerData();
  const payments = readPayments();
  const returns = readReturns();
  return {
    requesters: {
      Customer: customers.all.map((p) => ({
        id: p.id,
        name: p.name,
        type: 'Customer' as const,
        email: p.email,
        phone: p.phone,
        status: p.status,
      })),
      Seller: sellers.map((s) => ({
        id: s.id,
        name: s.name + ' (' + s.store + ')',
        type: 'Seller' as const,
        email: '',
        phone: '',
        status: s.active ? 'Active' : 'Inactive',
      })),
      'Delivery Agent': mockAgents().map((a) => ({
        id: a.id,
        name: a.name,
        type: 'Delivery Agent' as const,
        email: '',
        phone: '',
        status: a.status,
      })),
    },
    orderId: customers.orders.map((o) => ({
      id: o.id,
      name: o.id + ' · ' + o.customer + ' · ' + o.store,
      customerId: String(o.customerId),
      sellerId: sellerByStore.get(o.store),
      path: '/admin/orders/list/' + o.id,
    })),
    paymentId: payments.payments.map((p) => ({
      id: p.id,
      name: p.reference + ' · ' + p.orderId + ' · ' + p.method,
      customerId: p.customerId,
      orderId: p.orderId,
      path: '/admin/payments/transactions/' + p.id,
    })),
    shipmentId: [...allShipments(readShipping())].map((x) => ({
      id: x.id,
      name: x.id + ' · ' + x.orderId,
      customerId: x.customerId,
      sellerId: x.sellerId,
      orderId: x.orderId,
      path: '/admin/shipping/shipments/' + x.id,
    })),
    returnId: allReturns(returns).map((r) => ({
      id: r.id,
      name: r.id + ' · ' + r.orderId,
      customerId: r.customerId,
      orderId: r.orderId,
      path: '/admin/returns-refunds/requests/' + r.id,
    })),
    refundId: returnsQuery('refunds', { export: '1' }).rows.map((r) => ({
      id: r.id,
      name: r.id + (r.context?.order ? ' · ' + r.context.order : ''),
      customerId: r.customerId,
      orderId: r.context?.order,
      path: '/admin/returns-refunds/refund-requests/' + r.id,
    })),
    disputeId: [
      ...payments.disputes.map((d) => ({
        id: d.id,
        name: d.id + ' · Payment · ' + d.type,
        orderId: d.orderId,
        path: '/admin/payments/disputes/' + d.id,
      })),
      ...returns.disputes.map((d) => ({
        id: d.id,
        name: d.id + ' · Return · ' + d.type,
        orderId: d.orderId,
        path: '/admin/returns-refunds/disputes/' + d.id,
      })),
      ...listDisputes().map((d) => ({
        id: d.id,
        name: d.reference + ' · Seller · ' + d.subject,
        sellerId: d.sellerId,
        path: '/admin/sellers/disputes/' + d.id,
      })),
    ],
  };
}
