import {
  BarChart3,
  Bell,
  CalendarClock,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  Megaphone,
  ScrollText,
  Settings,
  Users,
  Workflow,
} from 'lucide-react';

const item = <I>(label: string, page: string, icon: I) => ({
  label,
  slug: 'notifications/' + page,
  icon,
  implemented: true,
});
export const notificationNavigation = [
  item('Notification Dashboard', 'dashboard', LayoutDashboard),
  item('All Notifications', 'all', Bell),
  item('Create Notification', 'create', FilePlus2),
  item('Announcements', 'announcements', Megaphone),
  item('Notification Templates', 'templates', ClipboardList),
  item('Automated Rules', 'automated-rules', Workflow),
  item('Audience Segments', 'audience', Users),
  item('Scheduled Notifications', 'scheduled', CalendarClock),
  item('Delivery Logs', 'delivery-logs', ScrollText),
  item('Notification Analytics', 'analytics', BarChart3),
  item('Notification Settings', 'settings', Settings),
];
