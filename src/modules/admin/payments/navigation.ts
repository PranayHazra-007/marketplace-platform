import {
  ArrowLeftRight,
  Banknote,
  ChartColumn,
  CircleX,
  Clock,
  CreditCard,
  LayoutDashboard,
  MessageSquareWarning,
  Scale,
  Settings,
  Wallet,
} from 'lucide-react';

export const paymentNavigation = [
  { label: 'Overview', slug: 'payments/overview', icon: LayoutDashboard, implemented: true },
  {
    label: 'All Transactions',
    slug: 'payments/transactions',
    icon: ArrowLeftRight,
    implemented: true,
  },
  { label: 'Payment Methods', slug: 'payments/methods', icon: CreditCard, implemented: true },
  { label: 'Pending Payments', slug: 'payments/pending', icon: Clock, implemented: true },
  { label: 'Failed Payments', slug: 'payments/failed', icon: CircleX, implemented: true },
  { label: 'COD Payments', slug: 'payments/cod', icon: Banknote, implemented: true },
  { label: 'Wallet Payments', slug: 'payments/wallet', icon: Wallet, implemented: true },
  {
    label: 'Payment Reconciliation',
    slug: 'payments/reconciliation',
    icon: Scale,
    implemented: true,
  },
  {
    label: 'Payment Disputes',
    slug: 'payments/disputes',
    icon: MessageSquareWarning,
    implemented: true,
  },
  { label: 'Payment Reports', slug: 'payments/reports', icon: ChartColumn, implemented: true },
  { label: 'Payment Settings', slug: 'payments/settings', icon: Settings, implemented: true },
] as const;
