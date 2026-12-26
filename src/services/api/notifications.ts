import { apiRequest } from './client';

/** One item of the notification center of the signed-in administrator. */
export type InboxItem = {
  id: string;
  notificationId: string;
  title: string;
  message: string;
  category: string;
  priority: string;
  at: string;
  read: boolean;
  link: string;
  linkLabel: string;
};
export type Inbox = { items: InboxItem[]; total: number; unread: number; categories: string[] };
export const getInbox = (params: Record<string, string> = {}, signal?: AbortSignal) =>
  apiRequest<Inbox>('/admin/notifications/inbox?' + new URLSearchParams(params), { signal });
export const markRead = (id: string) =>
  apiRequest<{ id: string }>('/admin/notifications/inbox/' + encodeURIComponent(id) + '/read', {
    method: 'PATCH',
    body: '{}',
  });
export const markAllRead = () =>
  apiRequest<{ id: string }>('/admin/notifications/inbox/read-all', { method: 'POST', body: '{}' });
export const inboxAction = (id: string, op: 'unread' | 'dismiss' | 'open' | 'click') =>
  apiRequest<{ id: string }>('/admin/notifications/inbox/action', {
    method: 'POST',
    body: JSON.stringify({ id, op }),
  });
