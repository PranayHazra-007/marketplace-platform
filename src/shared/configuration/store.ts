import { defaultsOf, type GroupId, type Values } from './groups';

export const settingsKey = 'commerce-admin-settings-v1';
export const settingsEvent = 'commerce-settings-changed';

export type FieldChange = { field: string; previous: unknown; next: unknown };
export type ConfigurationVersion = { id: string; group: string; version: number; at: string; by: string; reason: string; changes: FieldChange[]; values: Values };
export type GroupState = { values: Values; version: number; updatedAt: string; updatedBy: string };
export type TaxRule = {
  id: string; name: string; category: string; ratePercent: number; hsn: string; jurisdiction: string;
  exempt: boolean; startsAt: string; endsAt: string; status: 'active' | 'disabled' | 'archived';
};
export type Integration = {
  id: string; name: string; category: string; provider: string; enabled: boolean;
  connection: 'Not tested' | 'Simulated success' | 'Simulated failure'; testedAt: string;
};
export type ExportRecord = {
  id: string; type: string; filters: Record<string, string>; ids: string[]; format: 'CSV' | 'Excel' | 'PDF';
  records: number; bytes: number; by: string; at: string; status: 'Completed';
};
export type SettingsStore = {
  groups: Partial<Record<GroupId, GroupState>>;
  history: ConfigurationVersion[];
  taxRules: TaxRule[];
  integrations: Integration[];
  /** Policy key to CMS page id. */
  legal: Record<string, string>;
  exports: ExportRecord[];
};

const integration = (id: string, category: string, provider: string): Integration => ({
  id, name: category, category, provider, enabled: false, connection: 'Not tested', testedAt: '',
});
const seed = (): SettingsStore => ({
  groups: {},
  history: [],
  taxRules: [
    { id: 'tax-standard', name: 'Standard GST (example)', category: 'Standard', ratePercent: 18, hsn: '', jurisdiction: 'India', exempt: false, startsAt: '2026-01-01', endsAt: '', status: 'active' },
    { id: 'tax-exempt', name: 'Exempt goods (example)', category: 'Exempt', ratePercent: 0, hsn: '', jurisdiction: 'India', exempt: true, startsAt: '2026-01-01', endsAt: '', status: 'active' },
  ],
  integrations: [
    integration('int-payment', 'Payment gateway', 'Mock gateway'),
    integration('int-shipping', 'Shipping provider', 'Mock courier'),
    integration('int-email', 'Email service', 'Mock mailer'),
    integration('int-sms', 'SMS service', 'Mock SMS'),
    integration('int-whatsapp', 'WhatsApp messaging', 'Mock messaging'),
    integration('int-push', 'Push notifications', 'Mock push'),
    integration('int-storage', 'Cloud storage', 'Mock storage'),
    integration('int-analytics', 'Analytics service', 'Mock analytics'),
    integration('int-tax', 'Tax service', 'Mock tax'),
  ],
  legal: {},
  exports: [],
});

export function readSettings(): SettingsStore {
  const raw = localStorage.getItem(settingsKey);
  return raw ? { ...seed(), ...(JSON.parse(raw) as Partial<SettingsStore>) } : seed();
}
export function saveSettingsStore(store: SettingsStore) {
  // shortcut: one localStorage document. History and export metadata are capped.
  store.history = store.history.slice(-200);
  store.exports = store.exports.slice(-50);
  try {
    localStorage.setItem(settingsKey, JSON.stringify(store));
  } catch {
    throw new Error('Browser storage is full. Remove large logos or clear demo data.');
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(settingsEvent));
}

/** Saved values over defaults. Unreadable storage falls back to defaults so the app still loads. */
export function groupValues(id: GroupId): Values {
  try {
    return { ...defaultsOf(id), ...readSettings().groups[id]?.values };
  } catch {
    return defaultsOf(id);
  }
}

export function maintenanceActive(v = groupValues('maintenance'), now = Date.now()) {
  const start = String(v.startsAt), end = String(v.endsAt);
  return v.enabled === true && (!start || Date.parse(start) <= now) && (!end || Date.parse(end) > now);
}
