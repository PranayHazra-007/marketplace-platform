import {
  ChartColumn,
  ClipboardCheck,
  Flag,
  Images,
  LayoutDashboard,
  MessageSquareReply,
  Settings,
  Star,
  Truck,
  Store,
} from 'lucide-react';

const item = <I>(label: string, page: string, icon: I) => ({
  label,
  slug: 'reviews/' + page,
  icon,
  implemented: true,
});
export const reviewsNavigation = [
  item('Overview', 'overview', LayoutDashboard),
  item('Product Reviews', 'products', Star),
  item('Seller Ratings', 'sellers', Store),
  item('Delivery Feedback', 'delivery', Truck),
  item('Review Moderation', 'moderation', ClipboardCheck),
  item('Reported Reviews', 'reported', Flag),
  item('Review Media', 'media', Images),
  item('Review Replies', 'replies', MessageSquareReply),
  item('Review Reports', 'reports', ChartColumn),
  item('Review Settings', 'settings', Settings),
];
