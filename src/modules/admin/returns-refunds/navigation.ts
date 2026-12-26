import {
  BadgeIndianRupee,
  ChartColumn,
  ClipboardCheck,
  FileText,
  Handshake,
  LayoutDashboard,
  MessageSquareWarning,
  PackageSearch,
  Receipt,
  Repeat2,
  Settings,
  Truck,
  Undo2,
} from 'lucide-react';

const item = <I>(label: string, page: string, icon: I) => ({
  label,
  slug: 'returns-refunds/' + page,
  icon,
  implemented: true,
});
export const returnsNavigation = [
  item('Overview', 'overview', LayoutDashboard),
  item('Return Requests', 'requests', Undo2),
  item('Return Approvals', 'approvals', ClipboardCheck),
  item('Reverse Pickups', 'reverse-pickups', Truck),
  item('Quality Inspection', 'inspections', PackageSearch),
  item('Replacements', 'replacements', Repeat2),
  item('Refund Requests', 'refund-requests', BadgeIndianRupee),
  item('Refund Transactions', 'refund-transactions', Receipt),
  item('Seller Adjustments', 'seller-adjustments', Handshake),
  item('Return Disputes', 'disputes', MessageSquareWarning),
  item('Reports & Analytics', 'reports', ChartColumn),
  item('Return Policies', 'policies', FileText),
  item('Return Settings', 'settings', Settings),
];
