export type DateRange = { from: string; to: string };
export type Aggregation = 'Daily' | 'Weekly' | 'Monthly';

export const orderStatuses = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
] as const;

export const paymentMethods = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Cash on Delivery',
  'Net Banking',
  'Wallet',
] as const;

export type OrderStatus = (typeof orderStatuses)[number];
export type PaymentMethod = (typeof paymentMethods)[number];
export type PaymentStatus = 'Paid' | 'Awaiting payment' | 'Refunded';
export type StockStatus = 'In stock' | 'Low stock' | 'Out of stock';

export type Order = {
  id: string;
  customerId?:number|string;
  customer: string;
  seller: string;
  store: string;
  date: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  product: string;
  quantity: number;
  city: string;
};

export type MetricKey =
  'gmv' | 'revenue' | 'orders' | 'customers' | 'sellers' | 'products' | 'pendingOrders' | 'refunds';
export type Metric = { estimated?:number;active?:number; value: number; previous: number; trend: number[] };
export type RevenuePoint = { date: string; gross: number; revenue: number; refunds: number };
export type CustomerPoint = { date: string; newCustomers: number; returningCustomers: number };
export type Breakdown = { name: string; value: number };
export type TopProduct = {
  name: string;
  category: string;
  imageIndex: number;
  image?: string;
  units: number;
  revenue: number;
  status: StockStatus;
};
export type TopSeller = {
  name: string;
  store: string;
  orders: number;
  sales: number;
  rating: number;
  status: 'Active' | 'Under review';
};
export type InventoryAlert = {
  name: string;
  sku: string;
  stock: number;
  threshold: number;
  status: Exclude<StockStatus, 'In stock'>;
};
export type Activity = {
  id: string;
  kind: 'customer' | 'order' | 'seller' | 'payment' | 'product' | 'refund' | 'stock' | 'shipping' | 'promotion' | 'review' | 'notification' | 'cms';
  title: string;
  description: string;
  date: string;
};
export type PromotionFigure = { name: string; value: string; detail: string };
export type PendingAction = {
  key: string;
  title: string;
  count: number;
  items: { id: string; title: string; detail: string }[];
};

export type DashboardSections = {
  summary: Record<MetricKey, Metric>;
  revenue: RevenuePoint[];
  'order-status': Breakdown[];
  'category-sales': Breakdown[];
  'customer-growth': CustomerPoint[];
  'payment-methods': Breakdown[];
  'recent-orders': Order[];
  'top-products': TopProduct[];
  'top-sellers': TopSeller[];
  'inventory-alerts': InventoryAlert[];
  'recent-activities': Activity[];
  'pending-actions': PendingAction[];
  promotions: PromotionFigure[];
  cms: PromotionFigure[];
};

export type DashboardSection = keyof DashboardSections;
export type MockScenario = 'empty' | 'error' | undefined;
export type DashboardRequest = DateRange & { scenario?: MockScenario };
export type DashboardResponse<T extends DashboardSection> = { data: DashboardSections[T] | null };
