import type { FieldChange } from '../configuration/store';

export const auditKey = 'commerce-admin-audit-v1';

export const auditCategories = ['operations', 'authentication', 'access-control', 'financial', 'configuration', 'system'] as const;
export type AuditCategory = (typeof auditCategories)[number];
export const auditSeverities = ['Debug', 'Information', 'Warning', 'Error', 'Critical'] as const;
export type AuditSeverity = (typeof auditSeverities)[number];
export type AuditOutcome = 'Success' | 'Failed' | 'Denied';
export type AuditActor = { id: string; name: string; role: string };
export type AuditResource = { type: string; id: string; name: string };
export type AuditFieldChange = FieldChange;
export type AuditEvent = {
  id: string;
  type: string;
  category: AuditCategory;
  module: string;
  submodule: string;
  action: string;
  actor: AuditActor;
  target: AuditResource;
  outcome: AuditOutcome;
  severity: AuditSeverity;
  changes: AuditFieldChange[];
  reason: string;
  description: string;
  at: string;
  correlationId: string;
  source: 'mock-api' | 'settings' | 'access-history' | 'app' | 'synthetic';
};
export type AuditInput = Partial<AuditEvent> & Pick<AuditEvent, 'type' | 'category' | 'module' | 'action'>;

const sensitive = /pass|token|secret|otp|cvv|cardnumber|accountnumber|bankaccount|ifsc|apikey|api_key|authorization|cookie|sessionid/i;
/** Text and objects under a sensitive key are removed. Numbers and switches (password length, 2FA) stay. */
export function redact(value: unknown, key = '', depth = 0): unknown {
  if (sensitive.test(key) && (typeof value === 'string' || (typeof value === 'object' && value))) return '[redacted]';
  if (typeof value === 'string') {
    if (value.startsWith('data:')) return '[file]';
    if (/\b\d{13,19}\b/.test(value)) return value.replace(/\b\d{13,19}\b/g, '[redacted]');
    return value.length > 300 ? value.slice(0, 300) + '…' : value;
  }
  if (!value || typeof value !== 'object') return value;
  if (depth > 3) return '[nested]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, key, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v, k, depth + 1)]));
}

export function diff(previous: Record<string, unknown>, next: Record<string, unknown>): AuditFieldChange[] {
  return [...new Set([...Object.keys(previous), ...Object.keys(next)])]
    .filter((k) => JSON.stringify(previous[k]) !== JSON.stringify(next[k]))
    .map((field) => ({ field, previous: previous[field], next: next[field] }));
}

export function readAuditLog(): AuditEvent[] {
  try {
    return JSON.parse(localStorage.getItem(auditKey) ?? '[]') as AuditEvent[];
  } catch {
    return [];
  }
}

/** The only writer. Events are appended and never edited. A full storage never breaks the business action. */
export function record(input: AuditInput): AuditEvent | undefined {
  const events = readAuditLog();
  const event: AuditEvent = {
    id: 'aud-' + crypto.randomUUID().slice(0, 12),
    submodule: '',
    actor: { id: '', name: 'System', role: '' },
    target: { type: '', id: '', name: '' },
    outcome: 'Success',
    severity: 'Information',
    reason: '',
    description: input.type,
    at: new Date().toISOString(),
    correlationId: crypto.randomUUID(),
    source: 'app',
    ...input,
    changes: (input.changes ?? []).map((c) => ({ field: c.field, previous: redact(c.previous, c.field), next: redact(c.next, c.field) })),
  };
  // Retries and double submits within two seconds are one event.
  const print = (e: AuditEvent) => JSON.stringify([e.type, e.actor.id, e.target.id, e.outcome, e.description, e.changes]);
  const recent = new Date(Date.parse(event.at) - 2000).toISOString();
  if (events.some((e) => e.at >= recent && print(e) === print(event))) return;
  // shortcut: newest 2000 events in localStorage. A backend must own retention and integrity.
  try {
    localStorage.setItem(auditKey, JSON.stringify([...events, event].slice(-2000)));
  } catch {
    console.warn('Audit event not stored: browser storage is full.');
    return;
  }
  return event;
}
