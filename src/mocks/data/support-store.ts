import type { SupportStore } from '@/modules/admin/customer-support/types';
import { seedSupport } from './support-demo';

// shortcut: one localStorage document, like the other modules (about 5 MB per origin). Move to tables with a backend.
export const supportKey = 'commerce-admin-support-v1';
export function readSupport(): SupportStore {
  const raw = localStorage.getItem(supportKey);
  if (raw) return JSON.parse(raw) as SupportStore;
  const s = seedSupport(import.meta.env.VITE_SUPER_ADMIN_EMAIL || 'admin@example.com');
  saveSupport(s);
  return s;
}
export function saveSupport(s: SupportStore) {
  try {
    localStorage.setItem(supportKey, JSON.stringify(s));
  } catch {
    throw new Error('Browser storage is full. Remove attachments or clear demo data.');
  }
}
