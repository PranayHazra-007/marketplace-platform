import { Activity, Boxes, Building2, ChartNoAxesCombined, ClipboardCheck, ClipboardPlus, ClipboardX, Gauge, MapPinned, UsersRound, WalletCards } from 'lucide-react';

export const warehouseNavigation = [
  { label: 'Overview', slug: 'warehouses/overview', icon: Gauge, implemented: true },
  { label: 'All Warehouses', slug: 'warehouses/list', icon: Building2, implemented: true },
  { label: 'Storage Locations', slug: 'warehouses/locations', icon: MapPinned, implemented: true },
  { label: 'Warehouse Stock', slug: 'warehouses/stock', icon: Boxes, implemented: true },
  { label: 'Stock Transfers', slug: 'warehouses/transfers', icon: Activity, implemented: true },
  { label: 'Inbound Operations', slug: 'warehouses/inbound', icon: ClipboardPlus, implemented: true },
  { label: 'Outbound Operations', slug: 'warehouses/outbound', icon: ClipboardX, implemented: true },
  { label: 'Capacity Management', slug: 'warehouses/capacity', icon: ClipboardCheck, implemented: true },
  { label: 'Warehouse Staff', slug: 'warehouses/staff', icon: UsersRound, implemented: true },
  { label: 'Reports & Analytics', slug: 'warehouses/reports', icon: ChartNoAxesCombined, implemented: true },
  { label: 'Warehouse Settings', slug: 'warehouses/settings', icon: WalletCards, implemented: true },
] as const;
