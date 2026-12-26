import { aggregate, portion, progress } from '@/modules/admin/orders/shared/domain';
import { doneStatuses } from '@/modules/admin/customer-support/constants';
import * as support from '@/modules/admin/customer-support/utils/metrics';
import { breached } from '@/modules/admin/customer-support/utils/sla';
import { getInventorySnapshot } from '@/modules/admin/inventory/shared/services/repository';
import { listSellers } from '@/modules/admin/sellers/shared/services/repository';
import {
  dispatchNetwork,
  listLocations,
  listWarehouses,
} from '@/modules/admin/warehouses/shared/services/repository';
import { engagementChannels } from '@/modules/admin/notifications/constants';
import type { DataRow, DatasetId } from '@/modules/admin/reports-analytics/types';
import { bucketOf } from '@/modules/admin/reports-analytics/utils/dates';
import { categories, products as baseProducts } from './catalog';
import { customerData } from './customers';
import { readNotifications } from './notif-store';
import { readOrders } from './order-store';
import { readPayments } from './payment-store';
import { allProducts } from './products';
import { readPromotions } from './promotion-store';
import { allReturns, readReturns } from './returns-store';
import { readReviews } from './reviews-store';
import { readShipping } from './shipping-store';
import { readSupport } from './support-store';

const day = (iso: string) =>
  iso ? new Date(new Date(iso).getTime() + 19_800_000).toISOString().slice(0, 10) : '';
const hourOf = (iso: string) =>
  iso ? new Date(new Date(iso).getTime() + 19_800_000).getUTCHours() : null;
const rupees = (minor: number | null | undefined) =>
  minor === null || minor === undefined ? null : Math.round(minor) / 100;
const hours = (a: string, b: string) =>
  a && b ? Math.max(0, (Date.parse(b) - Date.parse(a)) / 3_600_000) : null;
const n = (v: number | null | undefined) =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** One signature for the stored records. A dataset is rebuilt only when one of them changed. */
const keys = [
  'orders',
  'payments',
  'shipping',
  'returns',
  'reviews',
  'notifications-v2',
  'support',
  'inventory',
  'warehouses',
  'products',
  'promotions',
  'customers',
  'sellers',
];
export const signature = () =>
  keys
    .map((k) => {
      const raw =
        localStorage.getItem('commerce-admin-' + k + '-v1') ??
        localStorage.getItem('commerce-admin-' + k) ??
        '';
      return raw.length + ':' + raw.slice(-24);
    })
    .join('|');
const cache = new Map<string, { sig: string; rows: DataRow[] }>();
const memo = (id: string, build: () => DataRow[]) => {
  const sig = signature();
  const hit = cache.get(id);
  if (hit?.sig === sig) return hit.rows;
  const rows = build();
  cache.set(id, { sig, rows });
  return rows;
};
const productInfo = () => new Map(allProducts().map((p) => [p.name, p]));

/** Sales lines. A generated historical order is one line. An order from Order Management has one line per item. */
export function salesRows(): DataRow[] {
  return memo('sales', () => {
    const { orders: ledger, people } = customerData();
    const info = productInfo();
    const managed = new Map(readOrders().orders.map((o) => [o.id, o]));
    const ship = new Map<string, string>();
    for (const t of readShipping().shipments)
      if (t.deliveredAt && t.deliveredAt > (ship.get(t.orderId) ?? ''))
        ship.set(t.orderId, t.deliveredAt);
    const sellerState = new Map(
      listSellers({
        search: '',
        status: 'all',
        verification: 'all',
        type: 'all',
        category: '',
        state: '',
        city: '',
        tier: 'all',
        commissionPlan: '',
        registeredFrom: '',
        registeredTo: '',
        sort: 'name',
        direction: 'asc',
        page: 1,
        pageSize: 1000,
      }).items.map((s) => [s.id, s.businessAddress.state]),
    );
    const group = (id: string | number) => people.get(String(id))?.groups?.[0] ?? 'None';
    const out: DataRow[] = [];
    for (const r of ledger) {
      const base = {
        orderId: r.id,
        date: r.date,
        hour: null as number | null,
        customerId: String(r.customerId),
        customer: r.customer,
        customerGroup: group(r.customerId),
        seller: r.store,
        region: r.city,
        status: r.status,
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        customerType: r.newCustomer ? 'New' : 'Returning',
        managed: r.managed ? 'Yes' : 'No',
      };
      const o = r.managed ? managed.get(r.id) : undefined;
      if (!o) {
        const b = baseProducts[r.productIndex];
        const p = info.get(r.product);
        out.push({
          ...base,
          product: r.product,
          sku: b?.sku ?? p?.code ?? null,
          productId: p?.id ?? null,
          category: b ? categories[b.category] : null,
          brand: p?.brandName ?? null,
          quantity: r.quantity,
          gross: r.gross,
          refund: r.refund,
          net: r.gross - r.refund,
          fee: r.status === 'Delivered' ? r.fee : 0,
          discount: null,
          shipping: null,
          tax: null,
          taxable: null,
          gstRate: null,
          state: null,
          sellerState: null,
          returnedUnits: r.status === 'Returned' ? r.quantity : 0,
          fulfillHours: null,
        });
        continue;
      }
      const a = aggregate(o);
      const delivered = ship.get(o.id) ?? '';
      // The fee and the refund of the order record are shared across its items by value, so the totals equal the Dashboard.
      const worth = o.items.map(
        (i) => (i.total - portion(i.total, progress(o, i).cancelled, i.quantity)) / 100,
      );
      const whole = worth.reduce((t, v) => t + v, 0);
      for (const [at, i] of o.items.entries()) {
        const gone = progress(o, i).cancelled;
        const line = worth[at];
        const share = whole ? line / whole : 1 / o.items.length;
        const refund = r.refund * share;
        const state = o.shipping?.state ?? '';
        out.push({
          ...base,
          hour: hourOf(o.created),
          date: day(o.created) || r.date,
          product: i.name,
          sku: i.sku,
          productId: i.productId,
          category: i.category,
          brand: i.brand,
          quantity: i.quantity - gone,
          gross: line,
          refund,
          net: line - refund,
          fee: r.status === 'Delivered' ? r.fee * share : 0,
          discount: rupees(i.discount),
          shipping: rupees(i.shipping),
          tax: rupees(i.tax),
          taxable: rupees(i.total - i.tax),
          gstRate: o.taxBasisPoints / 100,
          state: state || null,
          sellerState: sellerState.get(i.sellerId) ?? null,
          returnedUnits: i.returned,
          fulfillHours: hours(o.created, delivered),
          total: a.total / 100,
        });
      }
    }
    return out;
  });
}
export function customerRows(): DataRow[] {
  return memo('customers', () =>
    customerData().all.map((p) => ({
      id: p.id,
      name: p.name,
      city: p.city,
      state: p.state,
      registered: p.registered,
      status: p.status,
      group: p.groups?.[0] ?? 'None',
      tier: p.tier,
      orders: n(p.orders),
      spending: n(p.spending) === null ? null : Math.round((p.spending ?? 0) / 100),
      lastPurchase: p.lastPurchase ?? null,
      firstPurchase: p.firstPurchase ?? null,
      recencyDays: p.daysSincePurchase,
      engagement: p.engagement,
      marketing: p.marketing ? 'Opted in' : 'Opted out',
    })),
  );
}
export function sellerRows(): DataRow[] {
  return memo('sellers', () =>
    listSellers({
      search: '',
      status: 'all',
      verification: 'all',
      type: 'all',
      category: '',
      state: '',
      city: '',
      tier: 'all',
      commissionPlan: '',
      registeredFrom: '',
      registeredTo: '',
      sort: 'name',
      direction: 'asc',
      page: 1,
      pageSize: 1000,
    }).items.map((s) => ({
      id: s.id,
      name: s.storeName || s.name,
      state: s.businessAddress.state,
      city: s.businessAddress.city,
      registered: s.registrationDate.slice(0, 10),
      status: s.accountStatus,
      approval: s.onboardingStatus,
      verification: s.verificationStatus,
      tier: s.tier,
      products: s.productCount,
      rating: n(s.rating),
    })),
  );
}
export function productRows(): DataRow[] {
  return memo('products', () => {
    const rating = new Map<string, number[]>();
    for (const r of readReviews().products)
      if (r.moderation === 'Approved' && r.visibility === 'Published')
        (rating.get(r.productId) ?? rating.set(r.productId, []).get(r.productId)!).push(r.rating);
    return allProducts().map((p) => {
      const rs = rating.get(p.id);
      return {
        id: p.id,
        name: p.name,
        sku: p.code,
        category: p.categoryName,
        brand: p.brandName,
        seller: p.sellerStore,
        status: p.publication,
        approval: p.approval,
        price: n(p.minSellingMinor) === null ? null : p.minSellingMinor / 100,
        stock: p.totalStock,
        stockStatus: p.stockStatus,
        created: p.createdAt.slice(0, 10),
        variants: p.variantCount,
        rating: rs?.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
        reviews: rs?.length ?? 0,
        active: p.publication === 'published' ? 'Yes' : 'No',
      };
    });
  });
}
function stockPlaces() {
  const { warehouses, locations } = dispatchNetwork();
  const name = new Map(warehouses.map((w) => [w.id, w.name]));
  return new Map(
    locations
      .filter((l) => l.stockLocationId)
      .map((l) => [l.stockLocationId as string, name.get(l.warehouseId) ?? 'Unassigned']),
  );
}
export function inventoryRows(): DataRow[] {
  return memo('inventory', () => {
    const snap = getInventorySnapshot();
    const place = stockPlaces();
    const info = new Map(allProducts().map((p) => [p.id, p]));
    const sku = new Map(allProducts().flatMap((p) => p.skus.map((k) => [k.id, k.code] as const)));
    const loc = new Map(snap.locations.map((l) => [l.id, l.name]));
    return snap.records.map((r) => {
      const p = info.get(r.productId);
      const free = Math.max(0, r.onHand - r.reserved - r.unavailable);
      const cost =
        r.averageUnitCostMinor === null || r.averageUnitCostMinor === undefined
          ? null
          : r.averageUnitCostMinor / 100;
      return {
        id: r.id,
        sku: sku.get(r.skuId) ?? r.skuId,
        product: p?.name ?? r.productId,
        category: p?.categoryName ?? null,
        brand: p?.brandName ?? null,
        seller: p?.sellerStore ?? 'Platform store',
        warehouse: place.get(r.locationId) ?? loc.get(r.locationId) ?? 'Unassigned',
        onHand: r.onHand,
        reserved: r.reserved,
        damaged: r.unavailable,
        incoming: r.incoming,
        available: free,
        threshold: r.threshold,
        stockStatus: !r.trackInventory
          ? 'Not tracked'
          : free === 0
            ? 'Out of stock'
            : free <= r.threshold
              ? 'Low stock'
              : free > r.threshold * 10
                ? 'Overstocked'
                : 'In stock',
        cost,
        value: cost === null ? null : cost * r.onHand,
        date: r.lastMovementAt.slice(0, 10),
      };
    });
  });
}
export function movementRows(): DataRow[] {
  return memo('movements', () => {
    const snap = getInventorySnapshot();
    const place = stockPlaces();
    const info = new Map(allProducts().map((p) => [p.id, p]));
    return snap.movements.map((m) => ({
      id: m.id,
      date: day(m.at),
      sku: m.skuId,
      product: info.get(m.productId)?.name ?? m.productId,
      category: info.get(m.productId)?.categoryName ?? null,
      seller: info.get(m.productId)?.sellerStore ?? 'Platform store',
      warehouse: place.get(m.locationId) ?? 'Unassigned',
      type: m.type,
      bucket: m.bucket,
      quantity: m.quantity,
      absolute: Math.abs(m.quantity),
      inbound: m.quantity > 0 && m.bucket === 'on-hand' ? m.quantity : 0,
      outbound: m.quantity < 0 && m.bucket === 'on-hand' ? -m.quantity : 0,
      reason: m.reason,
    }));
  });
}
export function warehouseRows(): DataRow[] {
  return memo('warehouses', () => {
    const items = listWarehouses({
      search: '',
      type: 'all',
      ownership: 'all',
      seller: '',
      state: '',
      city: '',
      status: 'all',
      utilization: 'all',
      sort: 'name',
      direction: 'asc',
      page: 1,
      pageSize: 100,
    }).items;
    return items.map((w) => {
      // Only locations that count slots add up. Weights and volumes are different units and are never mixed in.
      const slots = listLocations({ warehouseId: w.id }).filter(
        (l) => l.capacityUnit === 'slots' && l.capacity !== null,
      );
      const capacity = slots.reduce((t, l) => t + (l.capacity ?? 0), 0);
      const used = slots.reduce((t, l) => t + l.occupied, 0);
      return {
        id: w.id,
        name: w.name,
        city: w.city,
        state: w.state,
        region: w.state,
        status: w.active ? 'Active' : 'Inactive',
        ownership: w.ownership,
        locations: w.locationCount,
        skus: w.totalSkus,
        onHand: w.onHand,
        slotCapacity: capacity || null,
        slotsUsed: capacity ? used : null,
        slotsFree: capacity ? Math.max(0, capacity - used) : null,
        utilization: n(w.utilization),
        storageStatus: w.storageStatus,
        date: w.createdAt.slice(0, 10),
      };
    });
  });
}
export function attemptRows(): DataRow[] {
  return memo('payments', () => {
    const p = readPayments();
    const fee = new Map<string, number>();
    for (const t of p.transactions)
      if (t.status === 'Successful') fee.set(t.attemptId, (fee.get(t.attemptId) ?? 0) + t.fee);
    const order = new Map<string, { customerId: string; seller: string; region: string }>();
    for (const o of readOrders().orders)
      order.set(o.id, {
        customerId: String(o.customerId),
        seller: o.items[0]?.store ?? '',
        region: o.city,
      });
    return p.attempts.map((a) => ({
      id: a.id,
      date: day(a.initiatedAt),
      orderId: a.orderId,
      method: a.method,
      paymentMethod: a.method,
      provider: a.provider,
      status: a.status,
      amount: rupees(a.requested),
      fee: rupees(fee.get(a.id) ?? 0),
      failureReason: a.failureReason || null,
      seller: order.get(a.orderId)?.seller ?? null,
      region: order.get(a.orderId)?.region ?? null,
      completedHours: hours(a.initiatedAt, a.completedAt),
    }));
  });
}
export function transactionRows(): DataRow[] {
  return memo('transactions', () => {
    const order = new Map(
      readOrders().orders.map((o) => [o.id, { seller: o.items[0]?.store ?? '', region: o.city }]),
    );
    return readPayments().transactions.map((t) => ({
      id: t.id,
      date: day(t.date),
      orderId: t.orderId,
      type: t.type,
      method: t.method,
      paymentMethod: t.method,
      methodType: t.methodType,
      provider: t.provider,
      status: t.status,
      amount: rupees(t.amount),
      fee: rupees(t.fee),
      failureReason: t.failureReason || null,
      seller: order.get(t.orderId)?.seller ?? null,
      region: order.get(t.orderId)?.region ?? null,
    }));
  });
}
export function shipmentRows(): DataRow[] {
  return memo('shipments', () => {
    const s = readShipping();
    const agent = new Map<string, string>();
    for (const a of s.assignments)
      if (a.status !== 'Cancelled')
        agent.set(a.shipmentId, a.type === 'Delivery Agent' ? a.assignee : '');
    return s.shipments.map((t) => ({
      id: t.id,
      date: day(t.createdAt),
      orderId: t.orderId,
      seller: t.store,
      region: t.city,
      partner: t.partner,
      service: t.service,
      agent: agent.get(t.id) || null,
      status: t.status,
      units: t.items.reduce((q, i) => q + i.quantity, 0),
      packages: t.packages.length,
      charge: rupees(t.charge),
      cost: rupees(t.actualCost),
      deliveryHours: hours(t.createdAt, t.deliveredAt),
      onTime:
        t.deliveredAt && t.promised
          ? day(t.deliveredAt) <= t.promised.slice(0, 10)
            ? 1
            : 0
          : null,
      attempts: t.attempts.length,
      origin: t.origin,
      failureReason:
        t.attempts.at(-1)?.status === 'Failed'
          ? ((t.attempts.at(-1) as { reason?: string }).reason ?? 'Failed attempt')
          : null,
    }));
  });
}
export function returnRows(): DataRow[] {
  return memo('returns', () => {
    const store = readReturns();
    const done = new Map<string, { asked: string; paid: string }>();
    for (const a of store.activity) {
      if (a.type === 'Refund Requested')
        done.set(a.returnId, { asked: a.date, paid: done.get(a.returnId)?.paid ?? '' });
      if (a.type === 'Refund Completed')
        done.set(a.returnId, { asked: done.get(a.returnId)?.asked ?? '', paid: a.date });
    }
    return allReturns(store).map((r) => {
      const asked = r.items.reduce((q, i) => q + i.requested, 0);
      const sold = r.items.reduce((q, i) => q + i.delivered, 0);
      const t = done.get(r.id);
      return {
        id: r.id,
        date: day(r.createdAt),
        orderId: r.orderId,
        seller: r.store,
        customerId: r.customerId,
        product: r.items[0]?.name ?? null,
        category: r.items[0]?.category ?? null,
        region: r.city,
        status: r.status,
        reason: r.reason,
        resolution: r.resolution,
        origin: r.origin,
        units: asked,
        delivered: sold,
        scope: asked >= sold ? 'Full' : 'Partial',
        refundHours: t?.asked && t.paid ? hours(t.asked, t.paid) : null,
        pickupHours: null,
        approved: ['Rejected', 'Cancelled', 'Requested', 'Under Review'].includes(r.status) ? 0 : 1,
        rejected: r.status === 'Rejected' ? 1 : 0,
        completed: r.status === 'Completed' ? 1 : 0,
        refundStatus:
          r.origin === 'Imported' ? 'Refunded' : r.requirementId ? 'Requested' : 'Not required',
      };
    });
  });
}
export function marketingRows(): DataRow[] {
  return memo('marketing', () => {
    const s = readPromotions();
    const byId = new Map(s.promotions.map((p) => [p.id, p]));
    const orders = new Map(readOrders().orders.map((o) => [o.id, aggregate(o).total / 100]));
    return s.redemptions
      .filter((r) => r.status === 'Redeemed' || r.countsUse)
      .map((r) => ({
        id: r.id,
        date: day(r.redeemedAt || r.reservedAt),
        code: r.code,
        name: r.name,
        type: r.type,
        campaign: r.campaignId || 'No campaign',
        owner: byId.get(r.promotionId)?.owner ?? null,
        orderId: r.orderId,
        customerId: r.customerId,
        status: r.status,
        discount: rupees(r.discount),
        platformFunded: rupees(r.platform),
        sellerFunded: rupees(r.seller),
        shippingDiscount: rupees(r.shipping),
        orderValue: orders.get(r.orderId) ?? null,
      }));
  });
}
export function supportRows(): DataRow[] {
  return memo('support', () => {
    const s = readSupport();
    const now = new Date().toISOString();
    const esc = new Set(s.escalations.map((e) => e.ticketId));
    const csat = new Map(s.satisfaction.map((x) => [x.ticketId, x.rating]));
    const agent = new Map(s.agents.map((a) => [a.id, a.name]));
    return s.tickets
      .filter((t) => !t.archived)
      .map((t) => {
        const resolved = Boolean(t.resolvedAt) && t.status !== 'Cancelled';
        return {
          id: t.id,
          date: day(t.createdAt),
          status: t.status,
          priority: t.priority,
          category: t.category,
          agent: agent.get(t.agentId) ?? 'Unassigned',
          requesterType: t.requesterType,
          open: doneStatuses.includes(t.status) ? 0 : 1,
          resolved: resolved ? 1 : 0,
          escalated: esc.has(t.id) ? 1 : 0,
          overdue: !doneStatuses.includes(t.status) && !t.sla.pausedAt && breached(t, now) ? 1 : 0,
          responseMinutes: t.firstResponseAt
            ? (Date.parse(t.firstResponseAt) - Date.parse(t.createdAt)) / 60_000
            : null,
          resolutionMinutes: resolved
            ? (Date.parse(t.resolvedAt) - Date.parse(t.createdAt)) / 60_000
            : null,
          slaMet: resolved && t.sla.resolutionDue ? (breached(t, now) ? 0 : 1) : null,
          satisfaction: csat.get(t.id) ?? null,
          reopened: t.activity.some((a) => /reopen/i.test(a.type)) ? 1 : 0,
        };
      });
  });
}
export function notificationRows(): DataRow[] {
  return memo('notifications', () => {
    const s = readNotifications();
    const nn = new Map(s.notifications.map((x) => [x.id, x]));
    return s.deliveries.map((d) => {
      const x = nn.get(d.notificationId);
      const delivered = d.status === 'Delivered';
      return {
        id: d.id,
        date: day(d.queuedAt),
        notificationId: d.notificationId,
        channel: d.channel,
        status: d.status,
        recipientType: d.recipientType,
        category: d.category,
        purpose: x?.purpose ?? null,
        source: x?.source ?? null,
        campaign: x?.title ?? null,
        opened:
          delivered && engagementChannels.Opened.includes(d.channel)
            ? d.engagement.Opened
              ? 1
              : 0
            : null,
        clicked:
          delivered && engagementChannels.Clicked.includes(d.channel)
            ? d.engagement.Clicked
              ? 1
              : 0
            : null,
        read:
          delivered && engagementChannels.Read.includes(d.channel)
            ? d.engagement.Read
              ? 1
              : 0
            : null,
        deliverySeconds: delivered ? hours(d.queuedAt, d.deliveredAt)! * 3600 : null,
        delivered: delivered ? 1 : 0,
        failed: d.status === 'Failed' ? 1 : 0,
        skipped: d.status === 'Skipped' ? 1 : 0,
      };
    });
  });
}
export const rowsOf: Record<DatasetId, () => DataRow[]> = {
  sales: salesRows,
  customers: customerRows,
  sellers: sellerRows,
  products: productRows,
  inventory: inventoryRows,
  movements: movementRows,
  warehouses: warehouseRows,
  payments: attemptRows,
  transactions: transactionRows,
  shipments: shipmentRows,
  returns: returnRows,
  marketing: marketingRows,
  support: supportRows,
  notifications: notificationRows,
};
export { bucketOf, support };
