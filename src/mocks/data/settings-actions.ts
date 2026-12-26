import { z } from 'zod';
import {
  defaultsOf,
  groupOf,
  groups,
  schemaOf,
  type GroupId,
  type Values,
} from '@/shared/configuration/groups';
import {
  readSettings,
  saveSettingsStore,
  settingsKey,
  type SettingsStore,
  type TaxRule,
} from '@/shared/configuration/store';
import { diff, record, type AuditFieldChange, type AuditOutcome } from '@/shared/audit/log';
import {
  settingsSchema as orderSettingsSchema,
  defaults as orderDefaults,
} from '@/modules/admin/orders/shared/domain';
import * as sellers from '@/modules/admin/sellers/shared/services/repository';
import { evaluateAccess } from '@/shared/access-control/utils/evaluate';
import type { PermissionKey } from '@/shared/access-control/constants/permissions';
import { actorNow } from '../audit-hook';
import { readAccess } from './access-store';
import { execute } from './order-actions';
import { readOrders, saveOrders } from './order-store';
import { readPayments } from './payment-store';
import { readShipping } from './shipping-store';
import { storedReturns } from './returns-store';
import { storedCms } from './cms-store';
import { customerData } from './customers';

export class SettingsError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function requireCan(permission: PermissionKey) {
  const actor = actorNow();
  if (!evaluateAccess(readAccess(), { userId: actor.id, permission }).allowed)
    throw new SettingsError('You do not have permission for this operation.', 403);
  return actor;
}

export function log(
  type: string,
  module: string,
  action: string,
  extra: {
    target?: string;
    changes?: AuditFieldChange[];
    reason?: string;
    outcome?: AuditOutcome;
    system?: boolean;
    financial?: boolean;
  } = {},
) {
  record({
    type,
    module: 'System Settings',
    submodule: module,
    action,
    category: extra.system ? 'system' : extra.financial ? 'financial' : 'configuration',
    actor: actorNow(),
    target: { type: 'settings', id: extra.target ?? module, name: extra.target ?? module },
    changes: extra.changes,
    reason: extra.reason,
    outcome: extra.outcome ?? 'Success',
    severity: extra.outcome === 'Failed' ? 'Error' : 'Information',
    description: type,
    source: 'settings',
  });
}

/** Fields that Order Management already owns. They are read and written there, never copied. */
const orderOwned: Partial<Record<GroupId, string[]>> = {
  orders: [
    'numberFormat',
    'minimumMinor',
    'maximumQuantity',
    'manualConfirmation',
    'delayHours',
    'cancellation',
    'partialCancellation',
    'requireReason',
  ],
  tax: ['taxInclusive', 'taxBasisPoints'],
};
const pickKeys = (source: object, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, (source as Record<string, unknown>)[k]])) as Values;

function current(id: GroupId, store = readSettings()): Values {
  const owned = orderOwned[id];
  return {
    ...defaultsOf(id),
    ...store.groups[id]?.values,
    ...(owned ? pickKeys(readOrders().settings, owned) : {}),
  };
}
function factory(id: GroupId): Values {
  const owned = orderOwned[id];
  return { ...defaultsOf(id), ...(owned ? pickKeys(orderDefaults, owned) : {}) };
}
function need(id: string): GroupId {
  if (!groupOf(id)) throw new SettingsError('Unknown settings group.', 404);
  return id as GroupId;
}

const rupees = (minor: number | null | undefined) =>
  minor == null ? '—' : '₹' + (minor / 100).toLocaleString('en-IN');
const yes = (v: unknown) => (v ? 'Yes' : 'No');
type Summary = { title: string; columns: string[]; rows: string[][]; links: [string, string][] };

/** Read-only view of what the owning module holds, with the link to its editor. */
function summary(id: GroupId): Summary[] {
  if (id === 'payment') {
    const p = readPayments();
    return [
      {
        title: 'Payment methods',
        columns: ['Method', 'Enabled', 'Minimum', 'Maximum'],
        links: [
          ['Edit methods', '/admin/payments/methods'],
          ['Payment settings', '/admin/payments/settings'],
        ],
        rows: p.methods.map((m) => {
          const x = m as unknown as Record<string, unknown>;
          return [
            m.name,
            yes(x.active ?? x.enabled),
            rupees(x.minimum as number),
            rupees(x.maximum as number),
          ];
        }),
      },
      {
        title: 'Mock providers (test mode)',
        columns: ['Provider', 'Enabled', 'Simulated outcome'],
        links: [['COD collections', '/admin/payments/cod']],
        rows: p.providers.map((x) => [x.name, yes(x.active), x.outcome]),
      },
    ];
  }
  if (id === 'shipping') {
    const s = readShipping();
    return [
      {
        title: 'Shipping zones',
        columns: ['Zone', 'Country'],
        links: [
          ['Zones', '/admin/shipping/zones'],
          ['Serviceability and COD', '/admin/shipping/serviceability'],
        ],
        rows: s.zones.map((z) => [z.name, z.country]),
      },
      {
        title: 'Shipping rates',
        columns: ['Rate', 'Service'],
        links: [
          ['Rates and cost calculator', '/admin/shipping/rates'],
          ['Shipping settings', '/admin/shipping/settings'],
        ],
        rows: s.rates.map((r) => [r.name, r.service || 'Any']),
      },
    ];
  }
  if (id === 'returns-refunds') {
    return [
      {
        title: 'Return policies',
        columns: ['Policy', 'Code', 'Applies to', 'Earlier versions'],
        links: [
          ['Manage and preview policies', '/admin/returns-refunds/policies'],
          ['Return settings', '/admin/returns-refunds/settings'],
        ],
        rows: storedReturns().policies.map((p) => [
          p.name,
          p.code,
          p.scope,
          String(p.versions.length),
        ]),
      },
    ];
  }
  if (id === 'sellers') {
    const s = sellers.settings();
    return [
      {
        title: 'Onboarding rules',
        columns: ['Rule', 'Value'],
        links: [['Edit seller settings', '/admin/sellers/settings']],
        rows: [
          ['Registration enabled', yes(s.registrationEnabled)],
          ['Manual approval', yes(s.requireApplicationApproval)],
          ['Seller types', s.supportedSellerTypes.join(', ')],
          ['Required documents', s.requiredDocuments.join(', ')],
          ['Required business fields', s.requiredBusinessFields.join(', ')],
          ['Product approval', yes(s.requireProductApproval)],
          [
            'Default commission rule',
            sellers.listRules().find((r) => r.id === s.defaultCommissionRuleId)?.name ??
              s.defaultCommissionRuleId,
          ],
        ],
      },
    ];
  }
  if (id === 'customers') {
    const { settings } = customerData().state;
    return [
      {
        title: 'Account rules',
        columns: ['Rule', 'Value'],
        links: [['Edit customer settings', '/admin/customers/settings']],
        rows: Object.entries(settings).map(([k, v]) => [
          k,
          typeof v === 'boolean' ? yes(v) : String(v),
        ]),
      },
    ];
  }
  return [];
}

export function getGroup(id: string) {
  const key = need(id);
  const store = readSettings();
  const state = store.groups[key];
  return {
    values: current(key, store),
    defaults: factory(key),
    version: state?.version ?? 0,
    updatedAt: state?.updatedAt ?? '',
    updatedBy: state?.updatedBy ?? '',
    summary: summary(key),
  };
}
export const history = (id: string) =>
  readSettings()
    .history.filter((h) => h.group === need(id))
    .reverse();

const patchSchema = z.object({
  values: z.record(z.string(), z.unknown()),
  version: z.number(),
  reason: z.string().max(500).default(''),
});

export function patchGroup(id: string, input: unknown, verb: 'update' | 'reset' = 'update') {
  const key = need(id);
  const group = groupOf(key)!;
  const actor = requireCan(group.permission as PermissionKey);
  const { values, version, reason } = patchSchema.parse(input);
  const store = readSettings();
  const before = current(key, store);
  const state = store.groups[key];
  if ((state?.version ?? 0) !== version)
    throw new SettingsError('These settings changed in another tab. Reload and try again.', 409);
  const next = schemaOf(key).parse({ ...before, ...values }) as Values;
  const changes = diff(before, next);
  if (!changes.length) return getGroup(key);

  const owned = orderOwned[key];
  if (owned && changes.some((c) => owned.includes(c.field))) {
    const orders = readOrders().settings;
    execute({
      action: 'settings',
      settings: orderSettingsSchema.parse({ ...orders, ...pickKeys(next, owned) }),
    });
  }
  const at = new Date().toISOString();
  const stored = Object.fromEntries(
    Object.entries(next).filter(([k]) => !owned?.includes(k)),
  ) as Values;
  store.groups[key] = {
    values: stored,
    version: version + 1,
    updatedAt: at,
    updatedBy: actor.name,
  };
  store.history.push({
    id: crypto.randomUUID(),
    group: key,
    version: version + 1,
    at,
    by: actor.name,
    reason,
    changes,
    // Images are left out of snapshots to keep storage small.
    values: Object.fromEntries(
      Object.entries(next).map(([k, v]) => [k, String(v).startsWith('data:') ? '[image]' : v]),
    ) as Values,
  });
  saveSettingsStore(store);
  const maintenance = key === 'maintenance';
  log(
    maintenance
      ? 'Maintenance mode changed'
      : verb === 'reset'
        ? `${group.title} restored to defaults`
        : `${group.title} saved`,
    group.title,
    verb,
    { changes, reason, system: maintenance },
  );
  return getGroup(key);
}
export function resetGroup(id: string, input: unknown) {
  const key = need(id);
  const { version } = z.object({ version: z.number() }).parse(input);
  return patchGroup(
    key,
    { values: factory(key), version, reason: 'Restored factory defaults' },
    'reset',
  );
}
export const allGroups = () =>
  groups.map((g) => ({
    id: g.id,
    title: g.title,
    version: readSettings().groups[g.id]?.version ?? 0,
  }));

// Tax configurations
const taxSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2),
    category: z.string().trim().min(2),
    ratePercent: z.number().min(0).max(100),
    hsn: z.string().regex(/^(\d{4,8})?$/, 'HSN or SAC has 4 to 8 digits'),
    jurisdiction: z.string().trim().min(2),
    exempt: z.boolean(),
    startsAt: z.string().min(10, 'Choose a start date'),
    endsAt: z.string(),
    status: z.enum(['active', 'disabled', 'archived']),
  })
  .refine((r) => !r.endsAt || r.endsAt >= r.startsAt, {
    message: 'End date must be on or after the start date',
    path: ['endsAt'],
  })
  .refine((r) => !r.exempt || r.ratePercent === 0, {
    message: 'An exempt category has a 0% rate',
    path: ['ratePercent'],
  });

export const taxRules = () => readSettings().taxRules;
export function saveTaxRule(input: unknown, id?: string) {
  requireCan('settings.tax.update');
  const data = taxSchema.parse(input);
  const store = readSettings();
  const prior = store.taxRules.find((r) => r.id === id);
  if (id && !prior) throw new SettingsError('Tax configuration not found.', 404);
  const next: TaxRule = { ...data, id: id ?? 'tax-' + crypto.randomUUID().slice(0, 8) };
  const clash = store.taxRules.find(
    (r) =>
      r.id !== next.id &&
      r.status === 'active' &&
      next.status === 'active' &&
      r.category.toLowerCase() === next.category.toLowerCase() &&
      r.jurisdiction === next.jurisdiction &&
      r.startsAt <= (next.endsAt || '9999') &&
      (r.endsAt || '9999') >= next.startsAt,
  );
  if (clash)
    throw new SettingsError(
      `Overlaps with “${clash.name}” for the same category, jurisdiction and dates.`,
      409,
    );
  store.taxRules = prior
    ? store.taxRules.map((r) => (r.id === id ? next : r))
    : [...store.taxRules, next];
  saveSettingsStore(store);
  log(
    prior ? 'Tax configuration changed' : 'Tax configuration created',
    'Tax Settings',
    prior ? 'update' : 'create',
    { target: next.name, changes: diff(prior ?? {}, next) },
  );
  return next;
}

// Integrations
export const integrations = () => readSettings().integrations;
export function updateIntegration(id: string, change: { enabled: boolean } | 'test') {
  requireCan('settings.integrations.manage');
  const store = readSettings();
  const item = store.integrations.find((i) => i.id === id);
  if (!item) throw new SettingsError('Integration not found.', 404);
  const before = { ...item };
  if (change === 'test') {
    item.connection = item.enabled ? 'Simulated success' : 'Simulated failure';
    item.testedAt = new Date().toISOString();
  } else item.enabled = z.boolean().parse(change.enabled);
  saveSettingsStore(store);
  log(
    change === 'test' ? 'Simulated connection test' : 'Integration changed',
    'Integration Settings',
    change === 'test' ? 'test' : 'update',
    {
      target: item.name,
      changes: diff(before, item),
      outcome: item.connection === 'Simulated failure' && change === 'test' ? 'Failed' : 'Success',
    },
  );
  return item;
}

// Legal policy references
export const policyKinds = [
  'Terms and Conditions',
  'Privacy Policy',
  'Return and Refund Policy',
  'Shipping Policy',
  'Cancellation Policy',
  'Seller Agreement',
  'Marketplace Guidelines',
  'Cookie Policy',
  'Acceptable Use Policy',
];
export function legal() {
  const { legal: links } = readSettings();
  const pages = storedCms()
    .entries.filter((e) => e.kind === 'page')
    .map((e) => {
      const x = e as unknown as { updatedAt?: string; publishedAt?: string };
      return {
        id: e.id,
        title: e.title,
        status: e.status,
        version: e.publishedVersion ?? e.latest,
        updatedAt: x.updatedAt ?? '',
        effective: x.publishedAt ?? '',
      };
    });
  return {
    pages,
    policies: policyKinds.map((kind) => ({
      kind,
      audience:
        kind === 'Seller Agreement'
          ? 'Sellers'
          : kind === 'Marketplace Guidelines' || kind === 'Acceptable Use Policy'
            ? 'All users'
            : 'Customers',
      pageId: links[kind] ?? '',
      page: pages.find((p) => p.id === links[kind]) ?? null,
    })),
  };
}
export function linkPolicy(input: unknown) {
  requireCan('settings.legal.manage');
  const { kind, pageId } = z.object({ kind: z.string(), pageId: z.string() }).parse(input);
  if (!policyKinds.includes(kind)) throw new SettingsError('Unknown policy.', 404);
  if (pageId && !legal().pages.some((p) => p.id === pageId))
    throw new SettingsError('CMS page not found.', 404);
  const store = readSettings();
  const previous = store.legal[kind] ?? '';
  store.legal[kind] = pageId;
  saveSettingsStore(store);
  log('Policy reference changed', 'Legal & Policy Settings', 'update', {
    target: kind,
    changes: diff({ pageId: previous }, { pageId }),
  });
  return legal();
}

// Backup and restore
export const datasets: Record<string, [label: string, key: string]> = {
  settings: ['Application settings', settingsKey],
  categories: ['Categories', 'commerce-admin-categories-v1'],
  brands: ['Brands', 'commerce-admin-brands-snapshot-v1'],
  attributes: ['Attributes', 'commerce-admin-attributes-v1'],
  products: ['Products', 'commerce-admin-products-v1'],
  inventory: ['Inventory', 'commerce-admin-inventory-v1'],
  warehouses: ['Warehouses', 'commerce-admin-warehouses-v1'],
  orders: ['Orders', 'commerce-admin-orders-v1'],
  payments: ['Payments', 'commerce-admin-payments-v1'],
  shipping: ['Shipping', 'commerce-admin-shipping-v1'],
  returns: ['Returns and refunds', 'commerce-admin-returns-v1'],
  promotions: ['Promotions', 'commerce-admin-promotions-v1'],
  reviews: ['Reviews', 'commerce-admin-reviews-v1'],
  cms: ['CMS', 'commerce-admin-cms-v1'],
  notifications: ['Notifications', 'commerce-admin-notifications-v2'],
  customers: ['Customers', 'commerce-admin-customers-v1'],
  sellers: ['Sellers', 'commerce-admin-sellers-v1'],
  support: ['Customer support', 'commerce-admin-support-v1'],
};
export const backupSchema = 1;
const secretKey = /^(password|passwordHash|secret|apiKey|accessToken|refreshToken)$/i;
function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(strip);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !secretKey.test(k) && k !== '__proto__')
      .map(([k, v]) => [k, strip(v)]),
  );
}
const stored = (name: string): Record<string, unknown> | undefined => {
  const raw = localStorage.getItem(datasets[name][1]);
  if (!raw) return undefined;
  const data = JSON.parse(raw) as unknown;
  return (Array.isArray(data) ? { rows: data } : data) as Record<string, unknown>;
};
const count = (data: Record<string, unknown>) =>
  Object.values(data).reduce<number>((n, v) => n + (Array.isArray(v) ? v.length : 0), 0);

export const available = () =>
  Object.entries(datasets).map(([id, [label]]) => {
    const data = stored(id);
    return { id, label, present: Boolean(data), records: data ? count(data) : 0 };
  });

export function exportBackup(input: unknown) {
  const actor = requireCan('settings.backup.export');
  const { include } = z
    .object({ include: z.array(z.string()).min(1, 'Choose at least one dataset') })
    .parse(input);
  const data: Record<string, unknown> = {};
  for (const name of include) {
    if (!datasets[name]) throw new SettingsError('Unknown dataset: ' + name);
    const found = stored(name);
    if (!found) continue;
    // History and export metadata stay behind, so a restore cannot rewrite them.
    const settings = { ...found };
    delete settings.history;
    delete settings.exports;
    data[name] = strip(name === 'settings' ? settings : found);
  }
  const manifest = {
    application: 'commerce-admin-mock',
    schema: backupSchema,
    createdAt: new Date().toISOString(),
    createdBy: actor.name,
    modules: Object.keys(data),
  };
  log('Backup generated', 'Backup & Restore', 'export', {
    target: manifest.modules.join(', '),
    system: true,
  });
  return { manifest, data };
}

const fileSchema = z.object({
  manifest: z.object({
    application: z.literal('commerce-admin-mock'),
    schema: z.literal(backupSchema),
    createdAt: z.string(),
    createdBy: z.string(),
    modules: z.array(z.string()),
  }),
  data: z.record(z.string(), z.record(z.string(), z.unknown())),
});
const restoreSchema = z.object({
  file: z.unknown(),
  include: z.array(z.string()).default([]),
  mode: z.enum(['merge', 'replace']).default('merge'),
  confirm: z.boolean().default(false),
});

type Row = { id: string };
const isRows = (v: unknown): v is Row[] =>
  Array.isArray(v) &&
  v.every((x) => x && typeof x === 'object' && typeof (x as Row).id === 'string');

/** Returns a problem, or nothing when the dataset can be restored. */
function invalid(
  name: string,
  incoming: Record<string, unknown>,
  all: Record<string, Record<string, unknown>>,
): string | undefined {
  if (!datasets[name])
    return 'Not a restorable dataset (access control, sessions and audit history never are).';
  const now = stored(name);
  if (now && name !== 'settings') {
    const bad = Object.keys(now).find(
      (k) => k in incoming && Array.isArray(now[k]) !== Array.isArray(incoming[k]),
    );
    const missing = Object.keys(now).find((k) => Array.isArray(now[k]) && !(k in incoming));
    if (bad || missing) return `Structure does not match at “${bad ?? missing}”.`;
  }
  if (name === 'orders' && !orderSettingsSchema.safeParse(incoming.settings).success)
    return 'Order settings are invalid.';
  if (name === 'sellers') {
    const known = new Set(((all.sellers?.sellers ?? []) as Row[]).map((s) => s.id));
    const orphan = ((incoming.rules ?? []) as { sellerId?: string; name: string }[]).find(
      (r) => r.sellerId && !known.has(r.sellerId),
    );
    if (orphan) return `Commission rule “${orphan.name}” points to a missing seller.`;
  }
  if (name === 'settings') {
    const bad = Object.entries((incoming.groups ?? {}) as SettingsStore['groups']).find(
      ([id, g]) =>
        !groupOf(id) || !schemaOf(id).safeParse({ ...defaultsOf(id), ...g.values }).success,
    );
    if (bad) return `Settings group “${bad[0]}” is invalid.`;
    if (incoming.taxRules && !z.array(taxSchema).safeParse(incoming.taxRules).success)
      return 'Tax configurations are invalid.';
  }
}

function plan(input: unknown) {
  const request = restoreSchema.parse(input);
  const parsed = fileSchema.safeParse(request.file);
  if (!parsed.success)
    throw new SettingsError(
      'This is not a compatible backup file (schema ' + backupSchema + ').',
      422,
    );
  const data = strip(parsed.data.data) as Record<string, Record<string, unknown>>;
  const items = Object.entries(data).map(([name, incoming]) => {
    const now = stored(name in datasets ? name : 'settings') ?? {};
    let added = 0,
      conflicts = 0;
    for (const [k, v] of Object.entries(incoming)) {
      if (!isRows(v)) continue;
      const mine = new Map(
        isRows(now[k]) ? (now[k] as Row[]).map((r) => [r.id, JSON.stringify(r)]) : [],
      );
      for (const row of v) {
        if (!mine.has(row.id)) added++;
        else if (mine.get(row.id) !== JSON.stringify(row)) conflicts++;
      }
    }
    return {
      id: name,
      label: datasets[name]?.[0] ?? name,
      records: count(incoming),
      added,
      conflicts,
      error: invalid(name, incoming, data) ?? '',
    };
  });
  return { request, manifest: parsed.data.manifest, data, items };
}

export function previewRestore(input: unknown) {
  requireCan('settings.backup.manage');
  const { manifest, items } = plan(input);
  return { manifest, items };
}

export function restore(input: unknown) {
  requireCan('settings.backup.manage');
  const { request, data, items } = plan(input);
  if (!request.confirm || !request.include.length)
    throw new SettingsError('Choose datasets and confirm the restore.');
  const results = request.include.map((name) => {
    const item = items.find((i) => i.id === name);
    if (!item || item.error)
      return { id: name, ok: false, records: 0, message: item?.error || 'Not in this file.' };
    const key = datasets[name][1];
    const previous = localStorage.getItem(key);
    try {
      const incoming = data[name];
      const now = stored(name);
      if (name === 'settings') {
        const store = readSettings();
        const patch = incoming as Partial<SettingsStore>;
        // Security rules are never imported, so a file cannot weaken sign-in.
        const restored = { ...patch.groups };
        delete restored.security;
        for (const [id, g] of Object.entries(restored)) {
          const at = store.groups[id as GroupId];
          if (request.mode === 'merge' && at) continue;
          store.groups[id as GroupId] = { ...g!, version: (at?.version ?? 0) + 1 };
        }
        if (patch.taxRules)
          store.taxRules =
            request.mode === 'replace'
              ? patch.taxRules
              : [
                  ...store.taxRules,
                  ...patch.taxRules.filter((r) => !store.taxRules.some((x) => x.id === r.id)),
                ];
        if (patch.legal)
          store.legal =
            request.mode === 'replace' ? patch.legal : { ...patch.legal, ...store.legal };
        saveSettingsStore(store);
      } else {
        const next =
          request.mode === 'replace' || !now
            ? incoming
            : Object.fromEntries(
                Object.entries({ ...incoming, ...now }).map(([k, v]) => {
                  const extra = incoming[k];
                  return [
                    k,
                    isRows(v) && isRows(extra)
                      ? [...v, ...extra.filter((r) => !v.some((x) => x.id === r.id))]
                      : v,
                  ];
                }),
              );
        const wasList = previous?.trimStart().startsWith('[');
        localStorage.setItem(
          key,
          JSON.stringify(wasList ? (next as { rows: unknown }).rows : next),
        );
        if (name === 'orders') saveOrders(readOrders());
      }
      return {
        id: name,
        ok: true,
        records: request.mode === 'replace' ? item.records : item.added,
        message: request.mode === 'replace' ? 'Replaced' : 'Merged',
      };
    } catch (e) {
      if (previous !== null) localStorage.setItem(key, previous);
      return {
        id: name,
        ok: false,
        records: 0,
        message: e instanceof Error ? e.message : 'Restore failed.',
      };
    }
  });
  const failed = results.some((r) => !r.ok);
  log('Restore executed', 'Backup & Restore', 'restore', {
    target: request.include.join(', '),
    system: true,
    outcome: failed ? 'Failed' : 'Success',
    reason: request.mode,
  });
  return { results };
}

export function systemInformation() {
  return {
    groups: groups.length,
    datasets: available(),
    storageBytes: Object.keys(localStorage).reduce(
      (n, k) => n + (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2,
      0,
    ),
  };
}
