import {
  Activity, AlertTriangle, BarChart3, Boxes, ClipboardCheck, ClipboardPlus,
  ClipboardMinus, Gauge, ListChecks, PackageSearch, Settings2,
  WalletCards,
} from 'lucide-react';

export const inventoryNavigation = [
  { label: 'Overview', slug: 'inventory/overview', icon: Gauge, implemented: true },
  { label: 'Stock Levels', slug: 'inventory/stock', icon: PackageSearch, implemented: true },
  { label: 'Stock In', slug: 'inventory/stock-in', icon: ClipboardPlus, implemented: true },
  { label: 'Stock Out', slug: 'inventory/stock-out', icon: ClipboardMinus, implemented: true },
  { label: 'Stock Adjustments', slug: 'inventory/adjustments', icon: Boxes, implemented: true },
  { label: 'Reserved Stock', slug: 'inventory/reservations', icon: ListChecks, implemented: true },
  { label: 'Stock Movements', slug: 'inventory/movements', icon: Activity, implemented: true },
  { label: 'Stock Count', slug: 'inventory/stock-count', icon: ClipboardCheck, implemented: true },
  { label: 'Inventory Alerts', slug: 'inventory/alerts', icon: AlertTriangle, implemented: true },
  { label: 'Inventory Valuation', slug: 'inventory/valuation', icon: WalletCards, implemented: true },
  { label: 'Inventory Reports', slug: 'inventory/reports', icon: BarChart3, implemented: true },
  { label: 'Inventory Settings', slug: 'inventory/settings', icon: Settings2, implemented: true },
] as const;
