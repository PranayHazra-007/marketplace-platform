import {
  orderStatuses,
  paymentMethods,
  type DashboardSections,
  type DateRange,
  type Order,
  type PaymentMethod,
  type RevenuePoint,
  type StockStatus,
} from '@/modules/admin/dashboard/types';
import { dayKey, dayNumber, previousRange, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  approvalProducts,
  approvalSellers,
  categories,
  cities,
  firstNames,
  lastNames,
  products,
  sellers,
  supportSubjects,
} from './catalog';
import { allProducts, productSummary } from './products';
import { productRepositoryRevision } from './product-read';

type OrderRecord = Order & {
  productIndex: number;
  customerId: number;
  newCustomer: boolean;
  gross: number;
  fee: number;
  refund: number;
};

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

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const paymentWeights = [46, 17, 12, 15, 6, 4];
const statusWeights = [6, 5, 6, 5, 8, 6, 59, 3, 2];
const productWeights = [17, 14, 13, 9, 10, 12, 13, 6, 6];
function weightedIndex(random: number, weights: number[]) {
  let remaining = random * 100;
  return weights.findIndex((weight) => (remaining -= weight) < 0);
}

function createOrders(day: number, date: string): OrderRecord[] {
  const random = randomSource(day * 353);
  const season = Math.sin(day * 0.067) * 12 + Math.sin(day * 0.61) * 8;
  const count = Math.round(53 + season + random() * 20 + Math.max(0, (day - 20_000) / 55));
  return Array.from({ length: count }, (_, index) => {
    const productIndex = weightedIndex(random(), productWeights);
    const product = products[productIndex];
    const seller = sellers[productIndex];
    const status = orderStatuses[weightedIndex(random(), statusWeights)];
    const paymentMethod: PaymentMethod = paymentMethods[weightedIndex(random(), paymentWeights)];
    const quantity = random() < 0.82 ? 1 : 2 + Math.floor(random() * 2);
    const total = quantity * product.price;
    const gross = status === 'Cancelled' ? 0 : total;
    const refund = status === 'Returned' ? total : 0;
    const newCustomer = random() < 0.38;
    const customerId = newCustomer ? day * 200 + index : Math.floor(random() * 2200);
    const paymentStatus =
      status === 'Returned'
        ? 'Refunded'
        : status === 'Cancelled' || (paymentMethod === 'Cash on Delivery' && status !== 'Delivered')
          ? 'Awaiting payment'
          : 'Paid';
    return {
      id: 'ORD-' + (day * 1000 + index).toString(36).toUpperCase(),
      customer:
        firstNames[customerId % firstNames.length] +
        ' ' +
        lastNames[Math.floor(customerId / firstNames.length) % lastNames.length],
      seller: seller.name,
      store: seller.store,
      date,
      total,
      paymentMethod,
      paymentStatus,
      status,
      product: product.name,
      quantity,
      city: cities[Math.floor(random() * cities.length)],
      productIndex,
      customerId,
      newCustomer,
      gross,
      refund,
      fee: Math.round((gross - refund) * (0.09 + productIndex * 0.004)),
    };
  });
}

function makeDay(day: number) {
  const date = dayKey(day);
  const orders = createOrders(day, date);
  const revenue: RevenuePoint = {
    date,
    gross: sum(orders, (o) => o.gross),
    revenue: sum(orders, (o) => o.fee),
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
  return Array.from({ length: count }, (_, index) => makeDay(first + index));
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

  const key = historyStart + '/' + range.from + '/' + range.to + '/' + productRepositoryRevision();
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
  summary.products.value = productSummary().total;
  summary.products.trend = [...summary.products.trend.slice(1), summary.products.value];
  const catalogProducts = allProducts();

  const allOrders = days.flatMap((day) => day.orders);
  const recent = allOrders.slice().reverse();
  const statusCounts = countBy(allOrders, (o) => o.status);
  const paymentCounts = countBy(allOrders, (o) => o.paymentMethod);
  const stock = products.map((product, index) => {
    const quantity =
      index === 2
        ? 0
        : index === 0 || index === 4
          ? 2 + (dayNumber(range.to) % 5)
          : 24 + ((dayNumber(range.to) + index * 13) % 33);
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
    const related = allOrders.filter((o) => o.productIndex === index && o.gross > 0 && !o.refund);
    return {
      name: product.name,
      category: categories[product.category],
      imageIndex: index,
      units: sum(related, (o) => o.quantity),
      revenue: sum(related, (o) => o.gross),
      status: stock[index].status,
    };
  });
  const topSellers: DashboardSections['top-sellers'] = sellers.map((seller, index) => {
    const related = allOrders.filter((o) => o.productIndex === index && o.gross > 0);
    return {
      ...seller,
      orders: related.length,
      sales: sum(related, (o) => o.gross),
      status: index === 7 ? 'Under review' : 'Active',
    };
  });

  const latest = recent[0];
  const paid = recent.find((o) => o.paymentStatus === 'Paid');
  const returned = recent.find((o) => o.status === 'Returned');
  const pending = recent.filter((o) => o.status === 'Pending');
  const pendingPreview = pending
    .slice(0, 5)
    .map((o) => ({ id: o.id, title: o.id, detail: o.customer + ' · ' + o.store }));
  const refundPreview = recent.filter((o) => o.status === 'Returned' && o.customerId % 3 === 0);
  const actionOffset = Math.abs(dayNumber(range.to)) % 3;
  const samples = (subjects: string[], prefix: string, detail: string, count: number) =>
    subjects.slice(0, count).map((title, index) => ({ id: prefix + (index + 1), title, detail }));

  const data: DashboardSections = {
    summary,
    revenue: days.map((day) => day.revenue),
    'order-status': orderStatuses.map((name) => ({ name, value: statusCounts.get(name) ?? 0 })),
    'category-sales': categories
      .map((name, index) => ({
        name,
        value: sum(
          allOrders.filter((o) => products[o.productIndex].category === index),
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
      customer: o.customer,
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
          .filter((sku) => (sku.stockQuantity ?? 0) <= sku.lowStockThreshold)
          .map((sku) => ({
            name: product.name,
            sku: sku.code,
            stock: sku.stockQuantity ?? 0,
            threshold: sku.lowStockThreshold,
            status:
              (sku.stockQuantity ?? 0) === 0 ? ('Out of stock' as const) : ('Low stock' as const),
          })),
      )
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 12),
    'recent-activities': [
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
        id: 'a5',
        kind: 'refund',
        title: 'Refund requested',
        description: returned
          ? 'Return submitted for ' + returned.id
          : 'Return submitted by a customer',
        date: returned?.date ?? range.to,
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
      {
        key: 'refunds',
        title: 'Pending refund requests',
        count: refundPreview.length,
        items: refundPreview.slice(0, 5).map((o) => ({ id: o.id, title: o.id, detail: o.product })),
      },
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
  };
  cached = { key, data };
  return data;
}
