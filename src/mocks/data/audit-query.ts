import { z } from 'zod';
import {
  auditCategories,
  auditSeverities,
  readAuditLog,
  record,
  type AuditCategory,
  type AuditEvent,
} from '@/shared/audit/log';
import { readSettings, saveSettingsStore, type ExportRecord } from '@/shared/configuration/store';
import { evaluateAccess } from '@/shared/access-control/utils/evaluate';
import type { PermissionKey } from '@/shared/access-control/constants/permissions';
import type { AccessHistoryEvent } from '@/shared/access-control/types';
import { csvLine } from '@/modules/admin/audit-logs/utils/csv';
import { actorNow } from '../audit-hook';
import { readAccess } from './access-store';
import { SettingsError, requireCan } from './settings-actions';

const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
/** Examples so a fresh browser has something to filter. Always marked synthetic. */
const synthetic: AuditEvent[] = (
  [
    ['Login succeeded', 'authentication', 'Authentication', 'login', 'Success', 'Information'],
    ['Product approved', 'operations', 'Catalog', 'approve', 'Success', 'Information'],
    ['Refund approved', 'financial', 'Refunds', 'approve', 'Success', 'Information'],
    ['Stock adjustment failed', 'system', 'Inventory', 'adjust', 'Failed', 'Warning'],
  ] as const
).map(([type, category, module, action, outcome, severity], i) => ({
  id: 'syn-' + (i + 1),
  type,
  category,
  module,
  submodule: '',
  action,
  outcome,
  severity,
  actor: { id: 'synthetic', name: 'Sample administrator', role: 'Sample' },
  target: { type: 'sample', id: 'sample-' + (i + 1), name: 'Sample record' },
  changes: [],
  reason: '',
  description: 'Synthetic example record',
  at: day(20 - i),
  correlationId: 'synthetic',
  source: 'synthetic',
}));

const authTypes = /login|logout|session|lock/i;
/** Access history stays the only store of authorization events. It is read here, not copied. */
function fromAccess(
  e: AccessHistoryEvent,
  roles: Map<string, string>,
  ids: Map<string, string>,
): AuditEvent {
  const actorId = ids.get(e.actor) ?? '';
  const denied = e.outcome === 'Denied';
  return {
    id: e.id,
    type: e.type,
    category: authTypes.test(e.type) ? 'authentication' : 'access-control',
    module: e.module,
    submodule: '',
    action: e.action,
    actor: { id: actorId, name: e.actor, role: roles.get(actorId) ?? '' },
    target: { type: e.module, id: e.targetId, name: e.target },
    outcome: denied ? 'Denied' : 'Success',
    severity: e.type.startsWith('High-privilege') ? 'Critical' : denied ? 'Warning' : 'Information',
    changes:
      e.previous || e.next
        ? [{ field: e.action, previous: e.previous || undefined, next: e.next || undefined }]
        : [],
    reason: e.reason,
    description: e.type + ' · ' + e.target,
    at: e.at,
    correlationId: e.id,
    // The first nine events are the demo seed.
    source: Number(e.id.slice(4)) <= 9 ? 'synthetic' : 'access-history',
  };
}

export function allEvents(): AuditEvent[] {
  const store = readAccess();
  const ids = new Map(store.users.map((u) => [u.name, u.id]));
  // shortcut: role for access history events is the current one; the history never stored it.
  const roles = new Map(
    store.users.map((u) => [
      u.id,
      store.assignments
        .filter((a) => a.userId === u.id && a.status === 'active')
        .map((a) => store.roles.find((r) => r.id === a.roleId)?.name)
        .join(', '),
    ]),
  );
  return [
    ...synthetic,
    ...readAuditLog(),
    ...store.history.map((e) => fromAccess(e, roles, ids)),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

const restricted: Partial<Record<AuditCategory, PermissionKey>> = {
  authentication: 'audit-logs.authentication.view' as PermissionKey,
  'access-control': 'audit-logs.access-control.view' as PermissionKey,
  financial: 'audit-logs.financial.view' as PermissionKey,
  configuration: 'audit-logs.configuration.view' as PermissionKey,
  system: 'audit-logs.system.view' as PermissionKey,
};
/** Only the categories this administrator may read. Lists, details, overview and exports all use it. */
export function visibleEvents() {
  const userId = actorNow().id;
  const store = readAccess();
  const allowed = new Set(
    auditCategories.filter(
      (c) =>
        !restricted[c] || evaluateAccess(store, { userId, permission: restricted[c]! }).allowed,
    ),
  );
  return allEvents().filter((e) => allowed.has(e.category));
}

const text = z.string().max(200).default('');
export const filterSchema = z.object({
  search: text,
  actor: text,
  role: text,
  module: text,
  category: text,
  action: text,
  outcome: text,
  severity: text,
  target: text,
  from: text,
  to: text,
  sort: z
    .enum([
      'at',
      'id',
      'actor',
      'role',
      'module',
      'action',
      'target',
      'outcome',
      'severity',
      'description',
    ])
    .default('at'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type AuditFilter = z.infer<typeof filterSchema>;

const has = (value: string, wanted: string) =>
  !wanted || value.toLowerCase().includes(wanted.toLowerCase());
function apply(events: AuditEvent[], f: AuditFilter) {
  const key = (e: AuditEvent): string =>
    f.sort === 'actor'
      ? e.actor.name
      : f.sort === 'role'
        ? e.actor.role
        : f.sort === 'target'
          ? e.target.name
          : f.sort === 'severity'
            ? String(auditSeverities.indexOf(e.severity))
            : e[f.sort];
  const rows = events.filter(
    (e) =>
      has(e.id, f.search) &&
      has(e.actor.name, f.actor) &&
      has(e.actor.role, f.role) &&
      (!f.module || e.module === f.module) &&
      (!f.category || e.category === f.category) &&
      has(e.action, f.action) &&
      (!f.outcome || e.outcome === f.outcome) &&
      (!f.severity || e.severity === f.severity) &&
      has(e.target.name + ' ' + e.target.id, f.target) &&
      (!f.from || e.at.slice(0, 10) >= f.from) &&
      (!f.to || e.at.slice(0, 10) <= f.to),
  );
  return rows.sort((a, b) => key(a).localeCompare(key(b)) * (f.direction === 'asc' ? 1 : -1));
}

export function listEvents(params: Record<string, string>) {
  const f = filterSchema.parse(params);
  const events = visibleEvents();
  const rows = apply(events, f);
  return {
    items: rows.slice((f.page - 1) * f.pageSize, f.page * f.pageSize),
    total: rows.length,
    page: f.page,
    pageSize: f.pageSize,
    modules: [...new Set(events.map((e) => e.module))].sort(),
  };
}

export function eventDetail(id: string) {
  const events = visibleEvents();
  const event = events.find((e) => e.id === id);
  if (!event) throw new SettingsError('Audit event not found, or you may not read it.', 404);
  const related = events
    .filter(
      (e) =>
        e.id !== id &&
        (e.correlationId === event.correlationId ||
          (event.target.id && e.target.id === event.target.id)),
    )
    .slice(0, 10);
  return { event, related };
}

const tally = (events: AuditEvent[], key: (e: AuditEvent) => string) => {
  const map = new Map<string, number>();
  events.forEach((e) => map.set(key(e), (map.get(key(e)) ?? 0) + 1));
  return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};
export function overview() {
  const events = visibleEvents();
  const count = (f: (e: AuditEvent) => boolean) => events.filter(f).length;
  const admins = events.filter((e) => e.actor.id && e.actor.id !== 'synthetic');
  const byDay = (list: AuditEvent[]) =>
    tally(list, (e) => e.at.slice(0, 10))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(-30);
  return {
    metrics: {
      'Total audit events': events.length,
      'Successful operations': count((e) => e.outcome === 'Success'),
      'Failed operations': count((e) => e.outcome === 'Failed'),
      'Access denials': count((e) => e.outcome === 'Denied'),
      'Authentication events': count((e) => e.category === 'authentication'),
      'Financial activity events': count((e) => e.category === 'financial'),
      'Configuration changes': count((e) => e.category === 'configuration'),
      'Critical events': count((e) => e.severity === 'Critical'),
      'Active administrators': new Set(admins.filter((e) => e.at > day(30)).map((e) => e.actor.id))
        .size,
    },
    charts: {
      'Activity over time': byDay(events),
      'By module': tally(events, (e) => e.module).slice(0, 10),
      'By administrator': tally(admins, (e) => e.actor.name).slice(0, 8),
      'By category': tally(events, (e) => e.category),
      'Success versus failure': tally(events, (e) => e.outcome),
      'By severity': tally(events, (e) => e.severity),
      'Configuration changes over time': byDay(
        events.filter((e) => e.category === 'configuration'),
      ),
    },
    lists: {
      'Recent events': events.slice(0, 6),
      'Critical activity': events.filter((e) => e.severity === 'Critical').slice(0, 6),
      'Recent access denials': events.filter((e) => e.outcome === 'Denied').slice(0, 6),
      'Recent financial actions': events.filter((e) => e.category === 'financial').slice(0, 6),
      'Recent configuration changes': events
        .filter((e) => e.category === 'configuration')
        .slice(0, 6),
    },
  };
}

const exportSchema = z.object({
  type: z.string().max(60).default('All activity'),
  format: z.enum(['CSV', 'Excel', 'PDF']),
  filters: z.record(z.string(), z.string()).default({}),
  ids: z.array(z.string()).max(2000).default([]),
});
export const exports = () => readSettings().exports.slice().reverse();

function exportRows(filters: Record<string, string>, ids: string[]) {
  const rows = apply(visibleEvents(), filterSchema.parse(filters));
  return ids.length ? rows.filter((e) => ids.includes(e.id)) : rows;
}

export function createExport(input: unknown) {
  requireCan('audit-logs.export' as PermissionKey);
  const data = exportSchema.parse(input);
  const events = exportRows(data.filters, data.ids);
  if (!events.length)
    throw new SettingsError('No events match, so there is nothing to export.', 422);
  const actor = actorNow();
  const entry: ExportRecord = {
    id: 'exp-' + crypto.randomUUID().slice(0, 8),
    ...data,
    records: events.length,
    bytes: new Blob([events.map(csvLine).join('\r\n')]).size,
    by: actor.name,
    at: new Date().toISOString(),
    status: 'Completed',
  };
  const store = readSettings();
  store.exports.push(entry);
  saveSettingsStore(store);
  record({
    type: 'Audit export generated',
    category:
      events.some((e) => e.category === 'financial') && data.type.includes('Financial')
        ? 'financial'
        : 'system',
    module: 'Audit Logs',
    action: 'export',
    actor,
    target: { type: 'export', id: entry.id, name: data.type + ' ' + data.format },
    source: 'settings',
  });
  return { entry, events };
}

/** Files are not stored. A download runs the saved filters again with today's permissions. */
export function exportDetail(id: string) {
  requireCan('audit-logs.export' as PermissionKey);
  const entry = readSettings().exports.find((e) => e.id === id);
  if (!entry) throw new SettingsError('Export not found.', 404);
  return { entry, events: exportRows(entry.filters, entry.ids) };
}
