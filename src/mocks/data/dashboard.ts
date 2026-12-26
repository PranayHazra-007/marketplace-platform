import { customerData } from './customers';
import { type OrderRecord } from './purchases';
import { readOrders, orderVersion } from './order-store';
import { readPayments, paymentVersion } from './payment-store';
import { paymentQuery } from './payment-query';
import { readShipping, shippingVersion } from './shipping-store';
import { shippingAlerts } from './shipping-query';
import { readReturns, returnsVersion } from './returns-store';
import { readPromotions } from './promotion-store';
import { promotionPulse } from './promotion-query';
import { readCms } from './cms-store';
import { dashboardPulse } from './cms-query';
import { returnAlerts } from './returns-query';
import { readReviews, reviewsVersion } from './reviews-store';
import { readNotifications, notifVersion } from './notif-store';
import { reviewAlerts } from './reviews-query';
import { money, progress, portion } from '@/modules/admin/orders/shared/domain';
import { getInventorySnapshot } from '@/modules/admin/inventory/shared/services/repository';
import {
  orderStatuses,
  paymentMethods,
  type DashboardSections,
  type DateRange,
  type Order,
  type RevenuePoint,
  type StockStatus,
} from '@/modules/admin/dashboard/types';
import { dayKey, dayNumber, previousRange, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  approvalProducts,
  approvalSellers,
  categories,
  products,
  sellers,
  supportSubjects,
} from './catalog';
import { allProducts, productSummary } from './products';
import { productRepositoryRevision } from './product-read';

const sum = <T>(items: T[], value: (item: T) => number) =>
  items.reduce((total, item) => total + value(item), 0);
const countBy = <T, K>(items: T[], key: (item: T) => K) => {
  const counts = new Map<K, number>();
  items.forEach((item) => {
    const value = key(item);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  });
  return counts;
};

function makeDay(day: number, orders: OrderRecord[]) {
  const date = dayKey(day);

  const revenue: RevenuePoint = {
    date,
    gross: sum(orders, (o) => o.gross),
    revenue: sum(orders, (o) => (o.status === 'Delivered' ? o.fee : 0)),
    refunds: sum(orders, (o) => o.refund),
  };
  const newIds = new Set(orders.filter((o) => o.newCustomer).map((o) => o.customerId));
  const returningIds = new Set(orders.filter((o) => !o.newCustomer).map((o) => o.customerId));
  return {
    orders,
    revenue,
    customers: { date, newCustomers: newIds.size, returningCustomers: returningIds.size },
    metrics: {
      gmv: revenue.gross,
      revenue: revenue.revenue,
      refunds: revenue.refunds,
      orders: orders.length,
      customers: newIds.size + returningIds.size,
      sellers: new Set(orders.map((o) => o.seller)).size,
      products: new Set(orders.map((o) => o.product)).size,
      pendingOrders: orders.filter((o) => o.status === 'Pending').length,
    },
  };
}

function getDays(range: DateRange, historyStart: string) {
  const first = dayNumber(range.from < historyStart ? historyStart : range.from);
  const count = Math.max(0, dayNumber(range.to) - first + 1);
  const grouped = new Map<string, OrderRecord[]>();
  for (const o of customerData().orders) {
    if (o.date < range.from || o.date > range.to) continue;
    if (!grouped.has(o.date)) grouped.set(o.date, []);
    grouped.get(o.date)!.push(o);
  }
  return Array.from({ length: count }, (_, i) =>
    makeDay(first + i, grouped.get(dayKey(first + i)) ?? []),
  );
}

function getTotals(days: ReturnType<typeof getDays>) {
  const orders = days.flatMap((day) => day.orders);
  return {
    gmv: sum(days, (day) => day.metrics.gmv),
    revenue: sum(days, (day) => day.metrics.revenue),
    orders: orders.length,
    customers: new Set(orders.map((o) => o.customerId)).size,
    sellers: new Set(orders.map((o) => o.seller)).size,
    products: new Set(orders.map((o) => o.product)).size,
    pendingOrders: sum(days, (day) => day.metrics.pendingOrders),
    refunds: sum(days, (day) => day.metrics.refunds),
  };
}

let cached: { key: string; data: DashboardSections } | undefined;

export function getDashboardData(range: DateRange): DashboardSections | null {
  const year = Number(todayKey().slice(0, 4));
  const historyStart = String(year - 2) + '-01-01';
  if (range.to < historyStart) return null;

  // The first read adds the shipping and return examples, which also change orders, payments and stock.
  readShipping();
  readReturns();
  readReviews();
  const notes = readNotifications();
  // The promotion examples create orders, so they are added before any order is read.
  readPromotions();
  readCms();
  const payments = readPayments();
  const db = customerData();
  const key =
    db.state.events.length +
    '/' +
    todayKey() +
    '/' +
    historyStart +
    '/' +
    range.from +
    '/' +
    range.to +
    '/' +
    productRepositoryRevision() +
    orderVersion() +
    paymentVersion() +
    shippingVersion() +
    returnsVersion() +
    reviewsVersion() +
    notifVersion() +
    readPromotions().revision +
    readCms().revision +
    localStorage.getItem('commerce-admin-inventory-v1');
  if (cached?.key === key) return cached.data;

  const days = getDays(range, historyStart);
  const totals = getTotals(days);
  const previous = getTotals(
    range.from <= historyStart ? [] : getDays(previousRange(range), historyStart),
  );
  const summary = Object.fromEntries(
    (Object.keys(totals) as (keyof typeof totals)[]).map((metric) => [
      metric,
      {
        value: totals[metric],
        previous: previous[metric],
        trend: days.slice(-14).map((day) => day.metrics[metric]),
      },
    ]),
  ) as DashboardSections['summary'];
  const registrations = countBy(db.all, (p) => p.registered);
  const totalAt = (date: string) => db.all.filter((p) => p.registered <= date).length;
  summary.customers.value = totalAt(range.to);
  summary.customers.active = db.all.filter(
    (p) => p.status === 'Active' && p.registered <= range.to,
  ).length;
  summary.customers.previous = totalAt(previousRange(range).to);
  summary.customers.trend = days.slice(-14).map((d) => totalAt(d.customers.date));
  for (const d of days) d.customers.newCustomers = registrations.get(d.customers.date) ?? 0;
  summary.products.value = productSummary().total;
  summary.products.trend = [...summary.products.trend.slice(1), summary.products.value];
  const catalogProducts = allProducts();

  const allOrders = days.flatMap((day) => day.orders);
  const recent = allOrders.slice().reverse();
  const statusCounts = countBy(allOrders, (o) => o.status);
  const paymentCounts = countBy(allOrders, (o) => o.paymentMethod);
  if (!recent.length) return null;
  summary.revenue.estimated = sum(allOrders, (o) => o.fee);
  const ids = new Set(allOrders.filter((o) => o.managed).map((o) => o.id));
  const managed = readOrders().orders.filter((o) => ids.has(o.id));
  const splits = managed.flatMap((o) =>
    o.items.map((i) => {
      const cancelled = progress(o, i).cancelled;
      return {
        id: o.id,
        store: i.store,
        category: i.category,
        name: i.name,
        quantity: i.quantity - cancelled,
        gross: (i.total - portion(i.total, cancelled, i.quantity)) / 100,
      };
    }),
  );
  const inventory = getInventorySnapshot();
  const available = (id: string) =>
    sum(
      inventory.records.filter((r) => r.skuId === id),
      (r) => Math.max(0, r.onHand - r.reserved - r.unavailable),
    );
  const stock = products.map((product) => {
    const quantity = available('sku-' + product.sku.toLowerCase());
    const status: StockStatus =
      quantity === 0 ? 'Out of stock' : quantity <= product.threshold ? 'Low stock' : 'In stock';
    return {
      name: product.name,
      sku: product.sku,
      stock: quantity,
      threshold: product.threshold,
      status,
    };
  });

  const topProducts = products.map((product, index) => {
    const related = allOrders
      .filter((o) => !o.managed && o.productIndex === index && o.gross > 0 && !o.refund)
      .map((o) => ({ quantity: o.quantity, gross: o.gross }))
      .concat(splits.filter((x) => x.name === product.name));
    return {
      name: product.name,
      category: categories[product.category],
      imageIndex: index,
      image: catalogProducts.find((item) => item.code === product.sku)?.media[0]?.src,
      units: sum(related, (o) => o.quantity),
      revenue: sum(related, (o) => o.gross),
      status: stock[index].status,
    };
  });
  const topSellers: DashboardSections['top-sellers'] = sellers.map((seller, index) => {
    const related = allOrders
      .filter((o) => !o.managed && o.productIndex === index && o.gross > 0)
      .map((o) => ({ id: o.id, gross: o.gross }))
      .concat(splits.filter((x) => x.store === seller.store && x.gross > 0));
    return {
      ...seller,
      orders: new Set(related.map((x) => x.id)).size,
      sales: sum(related, (o) => o.gross),
      status: index === 7 ? 'Under review' : 'Active',
    };
  });

  const latest = recent[0];
  const paid = recent.find((o) => o.paymentStatus === 'Paid');
  const pending = recent.filter((o) => o.status === 'Pending');
  const pendingPreview = pending
    .slice(0, 5)
    .map((o) => ({ id: o.id, title: o.id, detail: o.customer + ' · ' + o.store }));
  const actionOffset = Math.abs(dayNumber(range.to)) % 3;
  const inRange = (date: string) => {
    const day = todayKey(new Date(date));
    return day >= range.from && day <= range.to;
  };
  const shipping = shippingAlerts();
  const returns = returnAlerts();
  const reviews = reviewAlerts();
  const promo = promotionPulse(range);
  const cms = dashboardPulse(range);
  const cash = paymentQuery('cod', { ...range, collection: 'Awaiting Collection' });
  const queue = (
    key: string,
    title: string,
    rows: { id: string; createdAt: string; detail: string }[],
  ) => {
    const found = rows.filter((r) => inRange(r.createdAt));
    return {
      key,
      title,
      count: found.length,
      items: found.slice(0, 5).map((r) => ({ id: r.id, title: r.id, detail: r.detail })),
    };
  };
  const parcels = (list: typeof shipping.pending) =>
    list.map((t) => ({
      id: t.id,
      createdAt: t.createdAt,
      detail: t.partner + ' · ' + t.status,
    }));
  const samples = (subjects: string[], prefix: string, detail: string, count: number) =>
    subjects.slice(0, count).map((title, index) => ({ id: prefix + (index + 1), title, detail }));

  const data: DashboardSections = {
    summary,
    revenue: days.map((day) => day.revenue),
    'order-status': orderStatuses.map((name) => ({ name, value: statusCounts.get(name) ?? 0 })),
    'category-sales': [...new Set([...categories, ...splits.map((x) => x.category)])]
      .map((name, index) => ({
        name,
        value: sum(
          allOrders
            .filter((o) => !o.managed && products[o.productIndex].category === index)
            .map((o) => ({ gross: o.gross }))
            .concat(splits.filter((x) => x.category === name)),
          (o) => o.gross,
        ),
      }))
      .sort((a, b) => b.value - a.value),
    'customer-growth': days.map((day) => day.customers),
    'payment-methods': paymentMethods.map((name) => ({
      name,
      value: paymentCounts.get(name) ?? 0,
    })),
    'recent-orders': recent.slice(0, 50).map((o): Order => ({
      id: o.id,
      customerId: o.customerId,
      customer: db.people.get(String(o.customerId))?.name ?? o.customer,
      seller: o.seller,
      store: o.store,
      date: o.date,
      total: o.total,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      status: o.status,
      product: o.product,
      quantity: o.quantity,
      city: o.city,
    })),
    'top-products': topProducts.sort((a, b) => b.units - a.units).slice(0, 5),
    'top-sellers': topSellers.sort((a, b) => b.sales - a.sales).slice(0, 5),
    'inventory-alerts': catalogProducts
      .flatMap((product) =>
        product.skus
          .filter((sku) => available(sku.id) <= sku.lowStockThreshold)
          .map((sku) => ({
            name: product.name,
            sku: sku.code,
            stock: available(sku.id),
            threshold: sku.lowStockThreshold,
            status: available(sku.id) === 0 ? ('Out of stock' as const) : ('Low stock' as const),
          })),
      )
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 12),
    'recent-activities': [
      ...managed
        .slice()
        .reverse()
        .flatMap((o) =>
          o.events.map((e) => ({
            id: e.id,
            kind: 'order',
            title: e.type,
            description: o.id,
            date: todayKey(new Date(e.date)),
          })),
        )
        .filter((e) => e.date >= range.from && e.date <= range.to)
        .slice(0, 4),
      ...payments.events
        .filter(
          (e) =>
            /Captured|Failed|Collection Recorded|Wallet Payment|Reversal|Dispute/.test(e.type) &&
            todayKey(new Date(e.date)) >= range.from &&
            todayKey(new Date(e.date)) <= range.to,
        )
        .slice(0, 3)
        .map((e) => ({
          id: e.id,
          kind: 'payment',
          title: e.type,
          description: e.reference,
          date: todayKey(new Date(e.date)),
        })),
      ...shipping.activity
        .filter((a) => inRange(a.date))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          kind: 'shipping',
          title: a.type,
          description: a.shipmentId || a.reference,
          date: todayKey(new Date(a.date)),
        })),
      ...notes.activity
        .filter((a) => a.notificationId && a.type !== 'Status changed' && inRange(a.at))
        .slice(-3)
        .map((a) => ({
          id: a.id,
          kind: 'notification',
          title: a.type,
          description: a.notificationId,
          date: todayKey(new Date(a.at)),
        })),
      ...reviews.activity
        .filter((a) => inRange(a.date))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          kind: 'review',
          title: a.type,
          description: a.reviewId,
          date: todayKey(new Date(a.date)),
        })),
      ...returns.activity
        .filter((a) => inRange(a.date))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          kind: 'refund',
          title: a.type,
          description: a.returnId || a.reference,
          date: todayKey(new Date(a.date)),
        })),
      ...promo.activity
        .filter((a) => inRange(a.date))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          kind: 'promotion',
          title: a.type,
          description: a.description || a.reference,
          date: todayKey(new Date(a.date)),
        })),
      ...cms.activity
        .filter((a) => inRange(a.date))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          kind: 'cms',
          title: a.type,
          description: a.description || a.entityId,
          date: todayKey(new Date(a.date)),
        })),
      ...db.state.events
        .filter((e) => e.date.slice(0, 10) >= range.from && e.date.slice(0, 10) <= range.to)
        .slice(0, 3)
        .map((e) => ({
          id: e.id,
          kind: 'customer',
          title: e.event,
          description: db.people.get(e.customerId)?.code ?? '',
          date: e.date.slice(0, 10),
        })),
      {
        id: 'a1',
        kind: 'order',
        title: 'New order placed',
        description: latest.id + ' by ' + latest.customer,
        date: latest.date,
      },
      {
        id: 'a2',
        kind: 'payment',
        title: 'Payment received',
        description: paid ? paid.paymentMethod + ' payment for ' + paid.id : 'Payment recorded',
        date: paid?.date ?? range.to,
      },
      {
        id: 'a3',
        kind: 'seller',
        title: 'New seller registered',
        description: approvalSellers[actionOffset] + ' is awaiting approval',
        date: range.to,
      },
      {
        id: 'a4',
        kind: 'product',
        title: catalogProducts[0] ? 'Product catalog updated' : 'Product added',
        description: catalogProducts[0]
          ? catalogProducts[0].name + ' · ' + catalogProducts.length + ' catalog records'
          : approvalProducts[actionOffset] + ' submitted for review',
        date: catalogProducts[0]?.updatedAt.slice(0, 10) ?? range.to,
      },
      {
        id: 'a6',
        kind: 'stock',
        title: 'Product stock running low',
        description: products[0].name + ' · ' + stock[0].stock + ' left',
        date: range.to,
      },
    ].sort((a, b) => b.date.localeCompare(a.date)) as DashboardSections['recent-activities'],
    'pending-actions': [
      {
        key: 'sellers',
        title: 'Pending seller approvals',
        count: 2 + actionOffset,
        items: samples(approvalSellers, 'SEL-', 'Application awaiting review', 2 + actionOffset),
      },
      { key: 'orders', title: 'Pending orders', count: pending.length, items: pendingPreview },
      ...(['pending', 'failed'] as const).map((section) => {
        const { rows, total } = paymentQuery(section, range);
        return {
          key: section === 'pending' ? 'payments' : 'failed-payments',
          title: section === 'pending' ? 'Pending payments' : 'Failed payment attempts',
          count: total,
          items: rows
            .slice(0, 5)
            .map((r) => ({
              id: r.id,
              title: String(r.values.Order),
              detail: String(r.values.Queue ?? r.values['Failure reason']),
            })),
        };
      }),
      queue('shipping-pending', 'Shipments awaiting pickup', parcels(shipping.pending)),
      queue('shipping-out', 'Shipments out for delivery', parcels(shipping.out)),
      queue('shipping-delayed', 'Delayed shipments', parcels(shipping.delayed)),
      queue('shipping-failed', 'Failed deliveries', parcels(shipping.failed)),
      queue(
        'shipping-rto',
        'Open returns to origin',
        shipping.rto.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          detail: r.shipmentId + ' · ' + r.status,
        })),
      ),
      {
        key: 'shipping-cod',
        title: 'COD awaiting collection',
        count: cash.total,
        items: cash.rows
          .slice(0, 5)
          .map((r) => ({ id: r.id, title: r.id, detail: String(r.values.Customer ?? '') })),
      },
      queue(
        'notification-failures',
        'Notifications with failed deliveries',
        notes.notifications
          .filter((n) => n.status === 'Partially Failed' || n.status === 'Failed')
          .map((n) => ({ id: n.id, createdAt: n.updatedAt, detail: n.title + ' · ' + n.status })),
      ),
      queue(
        'notifications-due',
        'Scheduled notifications that are due',
        notes.notifications
          .filter((n) => n.status === 'Scheduled' && n.schedule && !n.schedule.paused && n.schedule.at <= new Date().toISOString())
          .map((n) => ({ id: n.id, createdAt: n.schedule!.at, detail: n.title })),
      ),
      queue(
        'review-moderation',
        'Reviews awaiting moderation',
        reviews.pending.map((r) => ({
          id: r.id,
          createdAt: r.submittedAt,
          detail: r.kind + ' · ' + r.rating + ' star · ' + r.moderation,
        })),
      ),
      queue(
        'reported-reviews',
        'Reported reviews',
        reviews.reported.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          detail: r.reviewId + ' · ' + r.reason + ' · ' + r.status,
        })),
      ),
      queue(
        'return-approvals',
        'Returns awaiting approval',
        returns.approvals.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          detail: r.orderId + ' · ' + r.status,
        })),
      ),
      queue(
        'refunds',
        'Pending refund requests',
        returns.pending.map(({ o, x }) => ({
          id: x.id,
          createdAt: x.createdAt,
          detail: o.id + ' · ' + money(x.remaining) + ' · ' + x.status,
        })),
      ),
      queue(
        'promotion-approvals',
        'Promotion approvals',
        promo.pending.map((p) => ({
          id: p.id,
          createdAt: p.createdAt,
          detail: p.name + ' · ' + p.owner,
        })),
      ),
      queue(
        'cms-reviews',
        'Content awaiting review',
        cms.reviews.map((e) => ({ id: e.id, createdAt: e.updatedAt, detail: e.title + ' · ' + e.kind })),
      ),
      {
        key: 'products',
        title: 'Pending product approvals',
        count: productSummary().pending,
        items: catalogProducts
          .filter(
            (product) =>
              product.approval === 'pending-review' || product.approval === 'under-review',
          )
          .slice(0, 5)
          .map((product) => ({
            id: product.id,
            title: product.name,
            detail: product.sellerStore + ' · ' + product.categoryName,
          })),
      },
      {
        key: 'support',
        title: 'Customer support tickets',
        count: 4 + actionOffset,
        items: samples(supportSubjects, 'TKT-', 'Open support ticket', 4 + actionOffset),
      },
    ],
    promotions: [
      { name: 'Active promotions', value: String(promo.active), detail: 'Running now' },
      {
        name: 'Redemptions',
        value: String(promo.redemptions),
        detail: promo.reserved + ' reserved, not yet confirmed',
      },
      {
        name: 'Discount expense',
        value: money(promo.discount),
        detail: 'After cancellations and returns',
      },
      {
        name: 'Promotion-assisted order value',
        value: money(promo.orderValue),
        detail: 'Orders that used a promotion, not extra revenue',
      },
      { name: 'Platform-funded', value: money(promo.platform), detail: 'Paid by the marketplace' },
      { name: 'Seller-funded', value: money(promo.seller), detail: 'Paid by sellers' },
      ...promo.sellers.map((s) => ({
        name: 'Seller: ' + s.store,
        value: money(s.discount),
        detail: s.orders + ' order(s) with a promotion',
      })),
    ],
    cms: [
      { name: 'Active banners', value: String(cms.activeBanners), detail: 'Published and inside their dates' },
      { name: 'Scheduled content', value: String(cms.scheduled), detail: 'Releases waiting for their time' },
      { name: 'Published in the period', value: String(cms.published), detail: 'Publishing events' },
      { name: 'Awaiting review', value: String(cms.reviews.length), detail: 'Content submitted for review' },
    ],
  };
  cached = { key, data };
  return data;
}
