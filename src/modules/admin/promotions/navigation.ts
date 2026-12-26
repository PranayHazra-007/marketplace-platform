import {
  BadgePercent,
  ChartColumn,
  Gift,
  History,
  LayoutDashboard,
  Megaphone,
  Settings,
  Store,
  Tag,
  Truck,
  UsersRound,
  Zap,
} from 'lucide-react';

const item = <I>(label: string, page: string, icon: I) => ({
  label,
  slug: 'promotions/' + page,
  icon,
  implemented: true,
});
export const promotionNavigation = [
  item('Overview', 'overview', LayoutDashboard),
  item('Coupons', 'coupons', Tag),
  item('Automatic Discounts', 'automatic-discounts', BadgePercent),
  item('Flash Sales', 'flash-sales', Zap),
  item('BOGO Offers', 'bogo', Gift),
  item('Seller Promotions', 'seller-promotions', Store),
  item('Customer Group Offers', 'customer-offers', UsersRound),
  item('Free Shipping Offers', 'free-shipping', Truck),
  item('Campaigns', 'campaigns', Megaphone),
  item('Usage History', 'usage-history', History),
  item('Reports & Analytics', 'reports', ChartColumn),
  item('Promotion Settings', 'settings', Settings),
];
