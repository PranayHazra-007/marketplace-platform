import type { ChartType, DataRow, DatasetId, Predicate } from '../types';
import type { FilterKey, ReportKind } from './index';

export type ChartDef = {
  id: string;
  title: string;
  type: ChartType;
  description: string;
  ds: DatasetId;
  metrics: string[];
  /** `time` groups by the chosen period. Anything else is a dimension of the data set. */
  by: string;
  limit?: number;
  where?: Predicate;
  /** Sort the groups by this metric, highest first. */
  top?: string;
};
export type TableDef = {
  id: string;
  title: string;
  ds: DatasetId;
  by: string;
  byLabel: string;
  metrics: string[];
  limit?: number;
  where?: Predicate;
  sort?: string;
  dir?: 'asc' | 'desc';
  /** The record field that opens the existing details page, when it is not the group name. */
  link?: string;
  /** Adds the value for the comparison period and the change. */
  growth?: string;
  note?: string;
};
export type ReportDef = {
  kind: ReportKind;
  title: string;
  description: string;
  /** The data set that decides which filters the report offers. */
  primary: DatasetId;
  metrics: string[];
  charts: ChartDef[];
  tables: TableDef[];
  notes: string[];
};
const c = (
  id: string,
  title: string,
  type: ChartType,
  ds: DatasetId,
  metrics: string[],
  by: string,
  more: Partial<ChartDef> = {},
): ChartDef => ({ id, title, type, description: more.description ?? '', ds, metrics, by, ...more });
const t = (
  id: string,
  title: string,
  ds: DatasetId,
  by: string,
  byLabel: string,
  metrics: string[],
  more: Partial<TableDef> = {},
): TableDef => ({ id, title, ds, by, byLabel, metrics, ...more });
const dated = (ds: DatasetId, m: string[]) => m.map((x) => `${ds}:${x}`);

export const reportDefs: ReportDef[] = [
  {
    kind: 'overview',
    title: 'Analytics Overview',
    description:
      'The state of the marketplace across sales, customers, sellers, payments, shipping, returns and support.',
    primary: 'sales',
    metrics: [
      'sales:gmv',
      'sales:platformRevenue',
      'sales:netSales',
      'sales:validOrders',
      'sales:aov',
      'sales:units',
      'sales:newCustomers',
      'sellers:activeSellers',
      'products:activeProducts',
      'payments:successRate',
      'shipments:successRate',
      'sales:refunds',
      'sales:cancellationRate',
      'returns:requests',
      'support:open',
      'inventory:lowStock',
    ],
    charts: [
      c('gmv', 'GMV over time', 'area', 'sales', ['gmv'], 'time', {
        description: 'Value of orders that were not cancelled.',
      }),
      c('orders', 'Orders over time', 'line', 'sales', ['validOrders'], 'time'),
      c('revenue', 'Platform revenue over time', 'line', 'sales', ['platformRevenue'], 'time', {
        description: 'Commission on delivered orders.',
      }),
      c('gmv-vs', 'GMV against the comparison period', 'compare', 'sales', ['gmv'], 'time'),
      c('category', 'GMV by category', 'donut', 'sales', ['gmv'], 'category', {
        limit: 7,
        top: 'gmv',
      }),
      c('payment', 'Orders by payment method', 'pie', 'sales', ['validOrders'], 'paymentMethod', {
        top: 'validOrders',
      }),
      c('status', 'Orders by status', 'bar', 'sales', ['orders'], 'status', { top: 'orders' }),
      c('region', 'GMV by region', 'hbar', 'sales', ['gmv'], 'region', { limit: 8, top: 'gmv' }),
      c(
        'customers',
        'New and returning customers',
        'stacked',
        'sales',
        ['newCustomers', 'returningCustomers'],
        'time',
      ),
    ],
    tables: [
      t(
        'sellers',
        'Top sellers',
        'sales',
        'seller',
        'Seller',
        ['gmv', 'validOrders', 'platformRevenue'],
        { limit: 8, sort: 'gmv', link: 'seller' },
      ),
      t(
        'products',
        'Top products',
        'sales',
        'product',
        'Product',
        ['gmv', 'units', 'validOrders'],
        { limit: 8, sort: 'gmv', link: 'product' },
      ),
      t('growing', 'Fast-growing categories', 'sales', 'category', 'Category', ['gmv'], {
        limit: 6,
        growth: 'gmv',
        sort: 'change',
        note: 'Categories with sales in both periods, by change in GMV. Needs a comparison period.',
      }),
      t('under', 'Lowest-selling products', 'sales', 'product', 'Product', ['units', 'gmv'], {
        limit: 6,
        sort: 'units',
        dir: 'asc',
        link: 'product',
        note: 'Products that sold at least one unit in the period.',
      }),
    ],
    notes: [
      'This page is a summary across modules. The Dashboard shows what needs action today, and uses the same order values.',
      'Profit, conversion and traffic are not recorded and are not shown.',
    ],
  },
  {
    kind: 'sales',
    title: 'Sales Reports',
    description: 'Sales by time, product, category, seller and region.',
    primary: 'sales',
    metrics: dated('sales', [
      'gmv',
      'grossSales',
      'netSales',
      'refunds',
      'discounts',
      'units',
      'orders',
      'aov',
      'shippingRevenue',
      'taxCollected',
    ]),
    charts: [
      c('gmv', 'Sales over time', 'area', 'sales', ['gmv'], 'time'),
      c('compare', 'Sales against the comparison period', 'compare', 'sales', ['gmv'], 'time'),
      c('units', 'Units sold over time', 'bar', 'sales', ['units'], 'time'),
      c('category', 'Sales by category', 'hbar', 'sales', ['gmv'], 'category', {
        limit: 10,
        top: 'gmv',
      }),
      c('seller', 'Sales by seller', 'hbar', 'sales', ['gmv'], 'seller', { limit: 10, top: 'gmv' }),
      c('region', 'Sales by region', 'hbar', 'sales', ['gmv'], 'region', { limit: 10, top: 'gmv' }),
      c('payment', 'Sales by payment method', 'donut', 'sales', ['gmv'], 'paymentMethod', {
        top: 'gmv',
      }),
    ],
    tables: [
      t(
        'product',
        'Sales by product',
        'sales',
        'product',
        'Product',
        ['gmv', 'units', 'validOrders', 'refunds', 'aov'],
        { limit: 25, sort: 'gmv', link: 'product' },
      ),
      t(
        'category',
        'Sales by category',
        'sales',
        'category',
        'Category',
        ['gmv', 'units', 'validOrders', 'refunds'],
        { sort: 'gmv' },
      ),
      t(
        'seller',
        'Sales by seller',
        'sales',
        'seller',
        'Seller',
        ['gmv', 'units', 'validOrders', 'refunds'],
        { limit: 25, sort: 'gmv', link: 'seller' },
      ),
      t('region', 'Sales by region', 'sales', 'region', 'Region', ['gmv', 'units', 'validOrders'], {
        limit: 25,
        sort: 'gmv',
      }),
    ],
    notes: [
      'Discounts, shipping and tax are recorded only on orders from Order Management. Earlier orders show them as unavailable.',
      'Sales channel is not recorded, so there is no channel split.',
    ],
  },
  {
    kind: 'revenue-profit',
    title: 'Revenue & Profit',
    description: 'What the platform earns, apart from the value of orders.',
    primary: 'sales',
    metrics: dated('sales', [
      'gmv',
      'platformRevenue',
      'commission',
      'netSales',
      'refunds',
      'refundRate',
      'sellerEarnings',
      'discounts',
      'shippingRevenue',
      'taxCollected',
      'cogs',
      'grossProfit',
    ]),
    charts: [
      c('revenue', 'Platform revenue over time', 'area', 'sales', ['platformRevenue'], 'time'),
      c(
        'gmv-rev',
        'GMV and platform revenue',
        'line',
        'sales',
        ['gmv', 'platformRevenue'],
        'time',
        { description: 'Platform revenue is the commission only. It is a small part of GMV.' },
      ),
      c('refunds', 'Refunds over time', 'bar', 'sales', ['refunds'], 'time'),
      c('seller', 'Platform revenue by seller', 'hbar', 'sales', ['platformRevenue'], 'seller', {
        limit: 10,
        top: 'platformRevenue',
      }),
      c(
        'category',
        'Platform revenue by category',
        'donut',
        'sales',
        ['platformRevenue'],
        'category',
        { limit: 8, top: 'platformRevenue' },
      ),
    ],
    tables: [
      t(
        'seller',
        'Revenue by seller',
        'sales',
        'seller',
        'Seller',
        ['gmv', 'platformRevenue', 'refunds', 'sellerEarnings'],
        { limit: 25, sort: 'platformRevenue', link: 'seller' },
      ),
      t(
        'category',
        'Revenue by category',
        'sales',
        'category',
        'Category',
        ['gmv', 'platformRevenue', 'refunds'],
        { sort: 'platformRevenue' },
      ),
    ],
    notes: [
      'Order value is never counted as platform earnings. Platform revenue is the commission recorded on delivered orders.',
      'Profit needs the cost of each item. No order or product record has it, so cost, gross profit and margin are unavailable. No estimate is made.',
      'Payment gateway fees and settlement costs are not part of platform revenue here.',
    ],
  },
  {
    kind: 'orders',
    title: 'Order Analytics',
    description: 'Order volume, status, cancellations and fulfilment.',
    primary: 'sales',
    metrics: dated('sales', [
      'orders',
      'validOrders',
      'aov',
      'pendingOrders',
      'confirmedOrders',
      'processingOrders',
      'shippedOrders',
      'deliveredOrders',
      'cancelledOrders',
      'returnedOrders',
      'cancellationRate',
      'returnRate',
      'fulfillmentRate',
      'fulfillHours',
    ]),
    charts: [
      c('orders', 'Orders over time', 'line', 'sales', ['orders'], 'time'),
      c(
        'cancelled',
        'Cancelled and returned orders over time',
        'line',
        'sales',
        ['cancelledOrders', 'returnedOrders'],
        'time',
      ),
      c('status', 'Orders by status', 'bar', 'sales', ['orders'], 'status', { top: 'orders' }),
      c('payment', 'Orders by payment method', 'donut', 'sales', ['orders'], 'paymentMethod', {
        top: 'orders',
      }),
      c('region', 'Orders by region', 'hbar', 'sales', ['orders'], 'region', {
        limit: 10,
        top: 'orders',
      }),
      c(
        'type',
        'Orders from new and returning customers',
        'donut',
        'sales',
        ['orders'],
        'customerType',
      ),
    ],
    tables: [
      t('status', 'Orders by status', 'sales', 'status', 'Status', ['orders', 'units', 'gmv'], {
        sort: 'orders',
      }),
      t(
        'seller',
        'Orders by seller',
        'sales',
        'seller',
        'Seller',
        ['orders', 'cancelledOrders', 'returnedOrders', 'cancellationRate', 'returnRate'],
        { limit: 25, sort: 'orders', link: 'seller' },
      ),
      t(
        'region',
        'Orders by region',
        'sales',
        'region',
        'Region',
        ['orders', 'cancelledOrders', 'cancellationRate'],
        { limit: 25, sort: 'orders' },
      ),
    ],
    notes: [
      'Orders from before Order Management have one status and no history, so fulfilment time is worked out only for orders with a delivered shipment.',
      'An order that has several items counts once.',
    ],
  },
  {
    kind: 'products',
    title: 'Product Analytics',
    description: 'How products sell, return and rate.',
    primary: 'products',
    metrics: [
      'products:products',
      'products:activeProducts',
      'products:outOfStock',
      'products:avgPrice',
      'products:avgRating',
      'sales:units',
      'sales:gmv',
      'sales:refunds',
      'returns:requests',
      'returns:units',
    ],
    charts: [
      c('top', 'Top products by sales', 'hbar', 'sales', ['gmv'], 'product', {
        limit: 10,
        top: 'gmv',
      }),
      c('units', 'Top products by units', 'hbar', 'sales', ['units'], 'product', {
        limit: 10,
        top: 'units',
      }),
      c('category', 'Sales by category', 'donut', 'sales', ['gmv'], 'category', {
        limit: 8,
        top: 'gmv',
      }),
      c('brand', 'Sales by brand', 'hbar', 'sales', ['gmv'], 'brand', {
        limit: 8,
        top: 'gmv',
        where: (r) => r.brand !== null,
      }),
      c('catalog', 'Products by category', 'bar', 'products', ['products'], 'category', {
        limit: 10,
        top: 'products',
      }),
    ],
    tables: [
      t(
        'top',
        'Product performance',
        'sales',
        'product',
        'Product',
        ['gmv', 'units', 'validOrders', 'refunds', 'returnRate'],
        { limit: 25, sort: 'gmv', link: 'product' },
      ),
      t(
        'returned',
        'Most returned products',
        'returns',
        'product',
        'Product',
        ['requests', 'units'],
        { limit: 10, sort: 'units', where: (r) => r.product !== null },
      ),
      t('rated', 'Rating', 'products', 'name', 'Product', ['avgRating'], {
        limit: 10,
        sort: 'avgRating',
        where: (r) => r.rating !== null && Number(r.reviews) >= 1,
        link: 'id',
      }),
      t('low', 'Products without stock', 'products', 'name', 'Product', ['products'], {
        limit: 10,
        where: (r) => r.stockStatus === 'out-of-stock',
        link: 'id',
      }),
    ],
    notes: [
      'Product views, add-to-cart and conversion are not recorded, so they are not shown.',
      'Ratings count approved and published reviews only.',
    ],
  },
  {
    kind: 'inventory',
    title: 'Inventory Reports',
    description: 'Stock on hand, availability, value and movement.',
    primary: 'inventory',
    metrics: [
      'inventory:onHand',
      'inventory:available',
      'inventory:reserved',
      'inventory:damaged',
      'inventory:incoming',
      'inventory:lowStock',
      'inventory:outOfStock',
      'inventory:overstocked',
      'inventory:valuation',
      'movements:inbound',
      'movements:outbound',
    ],
    charts: [
      c('status', 'Stock records by status', 'donut', 'inventory', ['records'], 'stockStatus'),
      c(
        'warehouse',
        'Stock by warehouse',
        'bar',
        'inventory',
        ['onHand', 'available'],
        'warehouse',
        { top: 'onHand' },
      ),
      c('category', 'Stock by category', 'hbar', 'inventory', ['onHand'], 'category', {
        limit: 10,
        top: 'onHand',
      }),
      c('moves', 'Stock movement over time', 'line', 'movements', ['inbound', 'outbound'], 'time', {
        description: 'Units added to and taken from stock on hand.',
      }),
    ],
    tables: [
      t(
        'low',
        'Low and out-of-stock SKUs',
        'inventory',
        'sku',
        'SKU',
        ['available', 'onHand', 'reserved'],
        {
          limit: 20,
          sort: 'available',
          dir: 'asc',
          where: (r) => r.stockStatus === 'Low stock' || r.stockStatus === 'Out of stock',
          link: 'sku',
        },
      ),
      t(
        'warehouse',
        'Stock by warehouse',
        'inventory',
        'warehouse',
        'Warehouse',
        ['onHand', 'available', 'reserved', 'damaged', 'incoming', 'valuation'],
        { sort: 'onHand' },
      ),
      t(
        'seller',
        'Stock by seller',
        'inventory',
        'seller',
        'Seller',
        ['onHand', 'available', 'lowStock', 'outOfStock'],
        { limit: 25, sort: 'onHand' },
      ),
      t(
        'moves',
        'Movements by type',
        'movements',
        'type',
        'Movement type',
        ['movements', 'inbound', 'outbound'],
        { sort: 'movements' },
      ),
    ],
    notes: [
      'Stock shows the position now. Stock at an earlier date is not rebuilt, because movements do not cover every change.',
      'Valuation uses recorded average cost only. Stock without a cost is left out and the value is marked partial.',
      'Movements follow the selected period.',
    ],
  },
  {
    kind: 'warehouses',
    title: 'Warehouse Reports',
    description: 'Capacity, use and stock held by each warehouse.',
    primary: 'warehouses',
    metrics: [
      'warehouses:warehouses',
      'warehouses:active',
      'warehouses:capacity',
      'warehouses:used',
      'warehouses:free',
      'warehouses:utilization',
      'warehouses:onHand',
      'movements:inbound',
      'movements:outbound',
    ],
    charts: [
      c('util', 'Slot utilisation by warehouse', 'bar', 'warehouses', ['utilization'], 'name', {
        where: (r) => r.slotCapacity !== null,
      }),
      c('stock', 'Stored units by warehouse', 'bar', 'warehouses', ['onHand'], 'name', {
        top: 'onHand',
      }),
      c('state', 'Warehouses by state', 'hbar', 'warehouses', ['warehouses'], 'state', {
        top: 'warehouses',
      }),
      c('moves', 'Stock movement over time', 'line', 'movements', ['inbound', 'outbound'], 'time'),
    ],
    tables: [
      t(
        'wh',
        'Warehouses',
        'warehouses',
        'name',
        'Warehouse',
        ['onHand', 'capacity', 'used', 'free', 'utilization'],
        { sort: 'onHand', link: 'id' },
      ),
      t(
        'moves',
        'Movement by warehouse',
        'movements',
        'warehouse',
        'Warehouse',
        ['movements', 'inbound', 'outbound'],
        { sort: 'movements' },
      ),
    ],
    notes: [
      'Capacity counts only locations measured in slots. Locations measured in weight or volume are not added in, so warehouses that use only those units show capacity as unavailable.',
      'Dispatch speed and order processing time per warehouse are not recorded.',
    ],
  },
  {
    kind: 'customers',
    title: 'Customer Analytics',
    description: 'Who buys, how often and how much.',
    primary: 'sales',
    metrics: [
      'customers:customers',
      'sales:customers',
      'sales:newCustomers',
      'sales:returningCustomers',
      'customers:repeatRate',
      'customers:avgOrders',
      'customers:avgSpend',
      'customers:totalSpend',
      'sales:aov',
    ],
    charts: [
      c('new', 'New accounts over time', 'line', 'customers', ['customers'], 'time'),
      c(
        'type',
        'Customers over time',
        'stacked',
        'sales',
        ['newCustomers', 'returningCustomers'],
        'time',
      ),
      c('group', 'Customers by group', 'donut', 'customers', ['customers'], 'group', {
        top: 'customers',
      }),
      c('state', 'Customers by state', 'hbar', 'customers', ['customers'], 'state', {
        limit: 10,
        top: 'customers',
      }),
      c('tier', 'Customers by loyalty tier', 'bar', 'customers', ['customers'], 'tier', {
        top: 'customers',
      }),
    ],
    tables: [
      t(
        'top',
        'Top customers in the period',
        'sales',
        'customer',
        'Customer',
        ['gmv', 'validOrders', 'aov'],
        {
          limit: 15,
          sort: 'gmv',
          link: 'customerId',
          note: 'Names only. Contact details are not shown in reports.',
        },
      ),
      t(
        'group',
        'Customer groups',
        'sales',
        'customerGroup',
        'Group',
        ['customers', 'validOrders', 'gmv', 'aov'],
        { sort: 'gmv' },
      ),
    ],
    notes: [
      'Spend is historical spend. Lifetime value is not predicted.',
      'Account figures show the current state of customer records. Order figures follow the selected period.',
      'RFM scores and cohorts are worked out from orders. See the rules under each table.',
    ],
  },
  {
    kind: 'sellers',
    title: 'Seller Analytics',
    description: 'Seller accounts and how each seller performs.',
    primary: 'sales',
    metrics: [
      'sellers:sellers',
      'sellers:activeSellers',
      'sellers:approvedSellers',
      'sellers:suspendedSellers',
      'sales:sellers',
      'sellers:avgRating',
      'sales:gmv',
      'sales:platformRevenue',
      'sales:returnRate',
    ],
    charts: [
      c('gmv', 'GMV by seller', 'hbar', 'sales', ['gmv'], 'seller', { limit: 10, top: 'gmv' }),
      c('orders', 'Orders by seller', 'hbar', 'sales', ['orders'], 'seller', {
        limit: 10,
        top: 'orders',
      }),
      c('status', 'Sellers by account status', 'donut', 'sellers', ['sellers'], 'status'),
      c('new', 'New sellers over time', 'bar', 'sellers', ['sellers'], 'time'),
      c('state', 'Sellers by state', 'hbar', 'sellers', ['sellers'], 'state', {
        limit: 10,
        top: 'sellers',
      }),
    ],
    tables: [
      t(
        'perf',
        'Seller performance',
        'sales',
        'seller',
        'Seller',
        [
          'gmv',
          'validOrders',
          'units',
          'platformRevenue',
          'refunds',
          'cancellationRate',
          'returnRate',
        ],
        { limit: 30, sort: 'gmv', link: 'seller' },
      ),
      t(
        'returns',
        'Return requests by seller',
        'returns',
        'seller',
        'Seller',
        ['requests', 'units'],
        { limit: 15, sort: 'requests' },
      ),
      t('rated', 'Seller ratings', 'sellers', 'name', 'Seller', ['avgRating'], {
        limit: 15,
        sort: 'avgRating',
        where: (r) => r.rating !== null,
        link: 'id',
      }),
    ],
    notes: [
      'No combined score is shown. Each measure is given on its own.',
      'Account figures show the current state. Performance follows the selected period.',
      'Payout and settlement figures are in Payment Management and are not repeated here.',
    ],
  },
  {
    kind: 'payments',
    title: 'Payment Reports',
    description: 'Payment attempts, outcomes and money movement. Read-only.',
    primary: 'payments',
    metrics: [
      'payments:orders',
      'payments:attempts',
      'payments:successful',
      'payments:failed',
      'payments:pending',
      'payments:successRate',
      'payments:failureRate',
      'payments:amount',
      'transactions:captured',
      'transactions:cod',
      'transactions:prepaid',
      'transactions:refunded',
      'transactions:fees',
    ],
    charts: [
      c(
        'outcome',
        'Successful and failed attempts over time',
        'line',
        'payments',
        ['successful', 'failed'],
        'time',
      ),
      c('method', 'Attempts by payment method', 'donut', 'payments', ['attempts'], 'method', {
        top: 'attempts',
      }),
      c('amount', 'Captured amount by method', 'bar', 'transactions', ['captured'], 'method', {
        top: 'captured',
      }),
      c('reason', 'Failure reasons', 'hbar', 'payments', ['failed'], 'failureReason', {
        limit: 8,
        top: 'failed',
        where: (r) => r.failureReason !== null,
      }),
      c('provider', 'Success rate by gateway', 'bar', 'payments', ['successRate'], 'provider'),
    ],
    tables: [
      t(
        'method',
        'Payment methods',
        'payments',
        'method',
        'Method',
        ['attempts', 'successful', 'failed', 'pending', 'successRate', 'amount'],
        { sort: 'attempts' },
      ),
      t(
        'provider',
        'Gateways',
        'payments',
        'provider',
        'Gateway',
        ['attempts', 'successful', 'failed', 'successRate', 'fees'],
        { sort: 'attempts' },
      ),
      t(
        'type',
        'Transactions by type',
        'transactions',
        'type',
        'Type',
        ['transactions', 'captured', 'refunded', 'fees'],
        { sort: 'transactions' },
      ),
    ],
    notes: [
      'Several attempts for one order count once in the order figures. Success rate is worked out per attempt that ended.',
      'Captured, pending, failed and refunded amounts are kept apart.',
      'Payment records exist for orders from Order Management only. Earlier orders show their payment method and status in Sales and Orders reports.',
      'Settlement and payout figures are not part of this report.',
    ],
  },
  {
    kind: 'shipping',
    title: 'Shipping Analytics',
    description: 'Shipments, delivery speed and courier performance.',
    primary: 'shipments',
    metrics: dated('shipments', [
      'shipments',
      'pending',
      'inTransit',
      'delivered',
      'failed',
      'rto',
      'successRate',
      'onTime',
      'deliveryHours',
      'shippingCost',
      'avgShippingCost',
      'charges',
    ]),
    charts: [
      c('over', 'Shipments over time', 'line', 'shipments', ['shipments', 'delivered'], 'time'),
      c('status', 'Shipments by status', 'bar', 'shipments', ['shipments'], 'status', {
        top: 'shipments',
      }),
      c('partner', 'Shipments by courier', 'donut', 'shipments', ['shipments'], 'partner', {
        top: 'shipments',
      }),
      c(
        'hours',
        'Average delivery time by courier',
        'bar',
        'shipments',
        ['deliveryHours'],
        'partner',
      ),
      c('region', 'Shipments by region', 'hbar', 'shipments', ['shipments'], 'region', {
        limit: 10,
        top: 'shipments',
      }),
    ],
    tables: [
      t(
        'partner',
        'Couriers',
        'shipments',
        'partner',
        'Courier',
        [
          'shipments',
          'delivered',
          'failed',
          'successRate',
          'onTime',
          'deliveryHours',
          'shippingCost',
        ],
        { sort: 'shipments' },
      ),
      t(
        'region',
        'Regions',
        'shipments',
        'region',
        'Region',
        ['shipments', 'delivered', 'failed', 'successRate'],
        { limit: 25, sort: 'shipments' },
      ),
      t('reason', 'Failure reasons', 'shipments', 'failureReason', 'Reason', ['shipments'], {
        sort: 'shipments',
        where: (r) => r.failureReason !== null,
      }),
    ],
    notes: [
      'An order can have several shipments and a shipment can have several packages. The counts here are shipments.',
      'On-time delivery uses only shipments with a promised date and a delivery time.',
      'Shipping cost is the actual courier cost, where it was recorded. It is not the charge to the customer.',
    ],
  },
  {
    kind: 'returns-refunds',
    title: 'Returns & Refunds',
    description: 'Return requests, reasons and refunds.',
    primary: 'returns',
    metrics: [
      'returns:requests',
      'returns:approved',
      'returns:rejected',
      'returns:completed',
      'returns:units',
      'returns:partial',
      'returns:refundHours',
      'sales:refunds',
      'sales:refundRate',
      'sales:returnRate',
    ],
    charts: [
      c('over', 'Return requests over time', 'line', 'returns', ['requests'], 'time'),
      c('reason', 'Requests by reason', 'hbar', 'returns', ['requests'], 'reason', {
        limit: 8,
        top: 'requests',
      }),
      c('status', 'Requests by status', 'donut', 'returns', ['requests'], 'status', {
        top: 'requests',
      }),
      c('resolution', 'Requests by resolution', 'bar', 'returns', ['requests'], 'resolution', {
        top: 'requests',
      }),
      c('refunds', 'Refunds over time', 'bar', 'sales', ['refunds'], 'time'),
    ],
    tables: [
      t(
        'reason',
        'Reasons',
        'returns',
        'reason',
        'Reason',
        ['requests', 'units', 'approved', 'rejected'],
        { sort: 'requests' },
      ),
      t('seller', 'Sellers', 'returns', 'seller', 'Seller', ['requests', 'units', 'partial'], {
        limit: 20,
        sort: 'requests',
      }),
      t('category', 'Categories', 'returns', 'category', 'Category', ['requests', 'units'], {
        sort: 'requests',
        where: (r) => r.category !== null,
      }),
      t('scope', 'Full and partial returns', 'returns', 'scope', 'Scope', ['requests', 'units'], {
        sort: 'requests',
      }),
    ],
    notes: [
      'Requests and units are shown apart. A partial return counts the units asked for, not the whole order.',
      'Return rate in this report is by order. Refund value comes from the order records.',
    ],
  },
  {
    kind: 'marketing',
    title: 'Marketing Analytics',
    description: 'Coupons, discounts and notifications.',
    primary: 'marketing',
    metrics: [
      'marketing:redemptions',
      'marketing:discount',
      'marketing:platform',
      'marketing:seller',
      'marketing:orders',
      'marketing:sales',
      'notifications:deliveries',
      'notifications:deliveryRate',
      'notifications:openRate',
      'notifications:clickRate',
    ],
    charts: [
      c('over', 'Redemptions over time', 'line', 'marketing', ['redemptions'], 'time'),
      c('code', 'Discount by code', 'hbar', 'marketing', ['discount'], 'code', {
        limit: 10,
        top: 'discount',
      }),
      c('type', 'Discount by benefit type', 'donut', 'marketing', ['discount'], 'type', {
        top: 'discount',
      }),
      c(
        'funded',
        'Who funds the discount',
        'stacked',
        'marketing',
        ['platform', 'seller'],
        'code',
        { limit: 8, top: 'discount' },
      ),
      c(
        'channel',
        'Notifications by channel',
        'bar',
        'notifications',
        ['deliveries', 'delivered'],
        'channel',
        { top: 'deliveries' },
      ),
    ],
    tables: [
      t(
        'code',
        'Coupons and discounts',
        'marketing',
        'code',
        'Code',
        ['redemptions', 'discount', 'platform', 'seller', 'orders', 'sales'],
        { limit: 25, sort: 'discount' },
      ),
      t(
        'campaign',
        'Campaigns',
        'marketing',
        'campaign',
        'Campaign',
        ['redemptions', 'discount', 'orders'],
        { sort: 'discount' },
      ),
      t(
        'channel',
        'Notification channels',
        'notifications',
        'channel',
        'Channel',
        ['deliveries', 'deliveryRate', 'openRate', 'clickRate'],
        { sort: 'deliveries' },
      ),
    ],
    notes: [
      'Promotional sales are the value of orders that used a promotion. They are not extra sales that the promotion caused.',
      'There is no return on investment, because campaign cost and attribution are not recorded.',
      'Open and click rates exist only for channels that report them.',
    ],
  },
  {
    kind: 'support',
    title: 'Support Analytics',
    description: 'Ticket volume, speed and satisfaction. Uses the same rules as Customer Support.',
    primary: 'support',
    metrics: dated('support', [
      'tickets',
      'open',
      'resolved',
      'escalated',
      'overdue',
      'response',
      'resolution',
      'sla',
      'csat',
      'reopen',
    ]),
    charts: [
      c('over', 'Tickets over time', 'line', 'support', ['tickets', 'resolved'], 'time'),
      c('status', 'Tickets by status', 'donut', 'support', ['tickets'], 'status', {
        top: 'tickets',
      }),
      c('priority', 'Tickets by priority', 'bar', 'support', ['tickets'], 'priority', {
        top: 'tickets',
      }),
      c('category', 'Tickets by category', 'hbar', 'support', ['tickets'], 'category', {
        limit: 10,
        top: 'tickets',
      }),
      c('agent', 'Average resolution time by agent', 'hbar', 'support', ['resolution'], 'agent', {
        limit: 10,
        top: 'resolution',
      }),
    ],
    tables: [
      t(
        'category',
        'Categories',
        'support',
        'category',
        'Category',
        ['tickets', 'resolved', 'escalated', 'response', 'resolution', 'sla'],
        { sort: 'tickets' },
      ),
      t(
        'agent',
        'Agents',
        'support',
        'agent',
        'Agent',
        ['tickets', 'resolved', 'overdue', 'response', 'resolution', 'csat'],
        { sort: 'tickets' },
      ),
      t(
        'priority',
        'Priorities',
        'support',
        'priority',
        'Priority',
        ['tickets', 'overdue', 'response', 'sla'],
        { sort: 'tickets' },
      ),
    ],
    notes: [
      'Response, resolution and compliance use the Customer Support calculations, so the figures match that module.',
      'Customer satisfaction counts only tickets whose customer answered the survey.',
    ],
  },
  {
    kind: 'taxes',
    title: 'Tax Reports',
    description:
      'Tax collected on orders, for information. This is not a tax filing or an invoice.',
    primary: 'sales',
    metrics: dated('sales', ['taxCollected', 'taxable', 'intraTax', 'interTax', 'gmv']),
    charts: [
      c('over', 'Tax collected over time', 'bar', 'sales', ['taxCollected'], 'time', {
        where: (r) => r.tax !== null,
      }),
      c('rate', 'Tax by GST rate', 'donut', 'sales', ['taxCollected'], 'gstRate', {
        where: (r) => r.tax !== null,
      }),
      c('state', 'Tax by shipping state', 'hbar', 'sales', ['taxCollected'], 'state', {
        limit: 10,
        top: 'taxCollected',
        where: (r) => r.tax !== null && r.state !== null,
      }),
      c('category', 'Tax by category', 'hbar', 'sales', ['taxCollected'], 'category', {
        limit: 10,
        top: 'taxCollected',
        where: (r) => r.tax !== null,
      }),
    ],
    tables: [
      t(
        'rate',
        'By GST rate',
        'sales',
        'gstRate',
        'GST rate (%)',
        ['taxable', 'taxCollected', 'intraTax', 'interTax', 'validOrders'],
        { sort: 'taxCollected', where: (r) => r.tax !== null },
      ),
      t(
        'state',
        'By shipping state',
        'sales',
        'state',
        'State',
        ['taxable', 'taxCollected', 'validOrders'],
        { limit: 30, sort: 'taxCollected', where: (r) => r.tax !== null && r.state !== null },
      ),
      t('category', 'By category', 'sales', 'category', 'Category', ['taxable', 'taxCollected'], {
        sort: 'taxCollected',
        where: (r) => r.tax !== null,
      }),
    ],
    notes: [
      'The tax figures are mock data for information. They are not a return, a filing or an invoice.',
      'Tax is recorded only on orders from Order Management. Earlier orders show it as unavailable, and a missing tax is never guessed.',
      'The split into CGST and SGST (same state) and IGST (different states) is worked out only where both the seller state and the shipping state are known. SGST and CGST are equal halves of the first figure.',
      'HSN codes are not recorded, so there is no HSN summary.',
    ],
  },
];
export const defOf = (kind: string) => reportDefs.find((d) => d.kind === kind);
export const filtersOf = (keys: Partial<Record<FilterKey, string>>) => keys;
export type { DataRow };
