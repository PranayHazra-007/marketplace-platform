import type { NotificationSettings, NotificationStore } from '@/modules/admin/notifications/types';
import { pack, unpack } from '@/modules/admin/notifications/utils/pack';
import { seedNotifications } from './notif-demo';

// shortcut: one localStorage document per module, like the others. Move to tables with a backend.
export const notifKey = 'commerce-admin-notifications-v2';
export const notifVersion = () => localStorage.getItem(notifKey) ?? '';
// The store is packed, because the browser keeps only about 5 MB for every module together.
const mark = 'Z1:';
let cached: { raw: string; json: string } | undefined;
const textOf = (raw: string) => {
  if (!raw.startsWith(mark)) return raw;
  if (cached?.raw !== raw) cached = { raw, json: unpack(raw.slice(mark.length)) };
  return cached.json;
};

export const defaultSettings: NotificationSettings = {
  latency: 120,
  platformName: 'Commerce Admin',
  defaultLanguage: 'English',
  defaultZone: 'Asia/Kolkata',
  defaultPriority: 'Normal',
  defaultCategory: 'Platform Announcements',
  channelEnabled: { 'In-App': true, Email: true, SMS: true, Push: true, WhatsApp: true },
  senderName: 'Commerce Admin (mock)',
  senderEmail: 'no-reply@example.test',
  replyTo: 'support@example.test',
  emailFooter:
    'You get this message because you have an account on the marketplace. This is a simulated message.',
  supportContact: 'support@example.test',
  maxRetries: 3,
  retryDelayMinutes: 15,
  batchSize: 250,
  rateLimitPerMinute: 600,
  duplicatePrevention: true,
  retentionDays: 180,
  quietFrom: '22:00',
  quietTo: '07:00',
  automationEnabled: true,
  defaultRuleDelayMinutes: 0,
  duplicateEvents: 'Skip',
  failedExecution: 'Record and continue',
  announcementDays: 7,
  announcementPriority: 'Normal',
  announcementDismissible: true,
};
function initial(): NotificationStore {
  return {
    version: 1,
    seeded: false,
    sequence: 1000,
    revision: 0,
    notifications: [],
    deliveries: [],
    templates: [],
    rules: [],
    executions: [],
    segments: [],
    announcements: [],
    preferences: [],
    simulatedEvents: [],
    eventCursor: '',
    activity: [],
    settings: defaultSettings,
  };
}
/** Reads the store without the examples. */
export function storedNotifications(): NotificationStore {
  const raw = notifVersion();
  return raw ? (JSON.parse(textOf(raw)) as NotificationStore) : initial();
}
export function readNotifications(): NotificationStore {
  const s = storedNotifications();
  if (s.seeded) return s;
  // The flag is saved first, so a failed or repeated seed never adds the examples twice.
  s.seeded = true;
  saveNotifications(s);
  try {
    seedNotifications();
  } catch (e) {
    console.warn('Notification examples were not created.', e);
  }
  return storedNotifications();
}
export function saveNotifications(s: NotificationStore) {
  s.revision++;
  try {
    const json = JSON.stringify(s);
    const raw = mark + pack(json);
    localStorage.setItem(notifKey, raw);
    cached = { raw, json };
  } catch {
    throw new Error('Browser storage is full. Remove old demo data to continue.');
  }
}
