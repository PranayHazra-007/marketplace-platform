import {
  AlarmClock,
  BookOpen,
  ChartColumn,
  CreditCard,
  Handshake,
  Inbox,
  LayoutDashboard,
  MessageSquareWarning,
  PackageSearch,
  Settings,
  Undo2,
  Users,
} from 'lucide-react';

const item = <I>(label: string, page: string, icon: I) => ({
  label,
  slug: 'customer-support/' + page,
  icon,
  implemented: true,
});
export const supportNavigation = [
  item('Support Dashboard', 'dashboard', LayoutDashboard),
  item('All Tickets', 'tickets', Inbox),
  item('Customer Complaints', 'complaints', MessageSquareWarning),
  item('Seller Disputes', 'seller-disputes', Handshake),
  item('Order Issues', 'order-issues', PackageSearch),
  item('Payment Issues', 'payment-issues', CreditCard),
  item('Return & Refund Issues', 'refund-issues', Undo2),
  item('Agent Management', 'agents', Users),
  item('SLA & Escalations', 'escalations', AlarmClock),
  item('Knowledge Base', 'knowledge-base', BookOpen),
  item('Support Reports', 'reports', ChartColumn),
  item('Support Settings', 'settings', Settings),
];
