import {
  LayoutDashboard,
  Users,
  UsersRound,
  Tags,
  MapPin,
  ShoppingBag,
  Wallet,
  History,
  ChartColumn,
  Settings,
} from 'lucide-react';
export const customerNavigation = [
  { label: 'Overview', slug: 'customers/overview', icon: LayoutDashboard, implemented: true },
  { label: 'All Customers', slug: 'customers/list', icon: Users, implemented: true },
  { label: 'Customer Groups', slug: 'customers/groups', icon: UsersRound, implemented: true },
  { label: 'Customer Segments', slug: 'customers/segments', icon: Tags, implemented: true },
  { label: 'Customer Addresses', slug: 'customers/addresses', icon: MapPin, implemented: true },
  {
    label: 'Purchase History',
    slug: 'customers/purchase-history',
    icon: ShoppingBag,
    implemented: true,
  },
  { label: 'Wallet & Rewards', slug: 'customers/wallet-rewards', icon: Wallet, implemented: true },
  { label: 'Customer Activity', slug: 'customers/activity', icon: History, implemented: true },
  { label: 'Reports & Analytics', slug: 'customers/reports', icon: ChartColumn, implemented: true },
  { label: 'Customer Settings', slug: 'customers/settings', icon: Settings, implemented: true },
] as const;
