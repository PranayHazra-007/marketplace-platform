import { apiRequest } from './client';

export type AdminNotification = {
  id: string;
  kind: 'inventory' | 'seller' | 'refund';
  title: string;
  detail: string;
  date: string;
  unread: boolean;
};

export const getNotifications = (signal?: AbortSignal) =>
  apiRequest<AdminNotification[]>('/admin/notifications', { signal });
