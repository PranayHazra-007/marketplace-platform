import {
  BadgeIndianRupee,
  Box,
  CircleDollarSign,
  Clock3,
  PackageCheck,
  RotateCcw,
  Store,
  Users,
} from 'lucide-react';
import type { DashboardSection, MetricKey } from '../types';

export const dashboardSections = [
  'summary',
  'revenue',
  'order-status',
  'category-sales',
  'customer-growth',
  'payment-methods',
  'recent-orders',
  'top-products',
  'top-sellers',
  'inventory-alerts',
  'recent-activities',
  'pending-actions',
  'promotions',
  'cms',
] as const satisfies DashboardSection[];

export const metrics = [
  {
    key: 'gmv',
    label: 'Gross Merchandise Value',
    icon: BadgeIndianRupee,
    tone: 'blue',
    currency: true,
  },
  {
    key: 'revenue',
    label: 'Platform Revenue',
    icon: CircleDollarSign,
    tone: 'violet',
    currency: true,
  },
  { key: 'orders', label: 'Total Orders', icon: PackageCheck, tone: 'blue', currency: false },
  { key: 'customers', label: 'Total Customers', icon: Users, tone: 'teal', currency: false },
  { key: 'sellers', label: 'Active Sellers', icon: Store, tone: 'teal', currency: false },
  { key: 'products', label: 'Total Products', icon: Box, tone: 'violet', currency: false },
  { key: 'pendingOrders', label: 'Pending Orders', icon: Clock3, tone: 'amber', currency: false },
  { key: 'refunds', label: 'Total Refunds', icon: RotateCcw, tone: 'rose', currency: true },
] as const satisfies readonly {
  key: MetricKey;
  label: string;
  icon: typeof Box;
  tone: string;
  currency: boolean;
}[];

export const statusColors = [
  '#e4a447',
  '#8f80dc',
  '#7292e7',
  '#77a4d4',
  '#4071dd',
  '#49a6b0',
  '#32a683',
  '#a8b2c4',
  '#dc7e90',
];
export const chartColors = ['#4f65e5', '#22a785', '#ed9a58', '#9271d9', '#44a5b8', '#919cb3'];
