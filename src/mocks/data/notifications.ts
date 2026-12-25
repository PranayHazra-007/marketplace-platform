import { todayKey, shiftDay } from '@/modules/admin/dashboard/utils/dates';

export const notificationData = [
  {
    id: 'n-01',
    kind: 'inventory',
    title: 'Inventory threshold reached',
    detail: 'Studio Wireless Headphones fell below its minimum stock level.',
    date: todayKey(),
    unread: true,
  },
  {
    id: 'n-02',
    kind: 'seller',
    title: 'Seller application received',
    detail: 'Northstar Goods submitted its marketplace application.',
    date: todayKey(),
    unread: true,
  },
  {
    id: 'n-03',
    kind: 'refund',
    title: 'New refund request',
    detail: 'A return for a Terra Table Lamp is awaiting review.',
    date: shiftDay(todayKey(), -1),
    unread: true,
  },
  {
    id: 'n-04',
    kind: 'seller',
    title: 'Seller profile updated',
    detail: 'Urban Thread updated its store information.',
    date: shiftDay(todayKey(), -2),
    unread: false,
  },
] as const;
