import { env } from '@/config/env';
import { diff, record, redact, type AuditCategory, type AuditInput } from '@/shared/audit/log';
import { groupValues } from '@/shared/configuration/store';
import { permissionMap } from '@/shared/access-control/constants/permissions';
import { apiRule } from '@/shared/access-control/policies/rules';
import { myAccess } from './data/access-query';
import { readAccess, readSession } from './data/access-store';
import { readOrders } from './data/order-store';
import {
  listRules,
  settings as sellerSettings,
} from '@/modules/admin/sellers/shared/services/repository';

/** Records the outcome of every mock mutation at the service boundary, so no screen has to. */

type Pending = {
  path: string;
  method: string;
  search: URLSearchParams;
  body: Record<string, unknown>;
  actor: ReturnType<typeof actorNow>;
  before?: Record<string, unknown>;
};

/** Configuration owned by other modules, read before the change so the event has previous values. */
function snapshot(path: string): Record<string, unknown> | undefined {
  if (path === 'order-settings') return readOrders().settings;
  if (path === 'seller-settings') return sellerSettings();
  if (path.startsWith('commission-rules/'))
    return listRules().find((r) => r.id === path.split('/')[1]);
}
type Listener = (e: { request: Request; requestId: string; response?: Response }) => void;
type Emitter = { on: (name: 'request:start' | 'response:mocked', listener: Listener) => void };

export function actorNow(userId = readSession()?.userId) {
  const user = readAccess().users.find((u) => u.id === userId);
  if (!user) return { id: '', name: 'Unknown', role: '' };
  const role = myAccess({ userId: user.id, expiresAt: '' })
    .roles.map((r) => r.name)
    .join(', ');
  return { id: user.id, name: user.name, role };
}

const auth = (
  path: string,
  p: Pending,
  status: number,
  data: Record<string, unknown>,
): AuditInput => {
  const ok = status < 400;
  const email = String(p.body.email ?? '');
  const user = readAccess().users.find(
    (u) => u.id === (data.id ?? p.body.userId) || (email && u.email === email),
  );
  const who =
    path === 'auth/logout'
      ? p.actor
      : ok && user
        ? actorNow(user.id)
        : { id: user?.id ?? '', name: user?.name ?? (email || 'Unknown'), role: '' };
  const type =
    path === 'auth/logout'
      ? 'Logout'
      : ok
        ? path === 'auth/demo-login'
          ? 'Test session login'
          : 'Login succeeded'
        : status === 429
          ? 'Account locked (simulated)'
          : status === 403
            ? 'Suspended or inactive account sign-in'
            : 'Login failed';
  return {
    type,
    category: 'authentication',
    module: 'Authentication',
    action: path.split('/')[1],
    actor: who,
    target: { type: 'account', id: who.id, name: who.name },
    outcome: ok ? 'Success' : status === 403 ? 'Denied' : 'Failed',
    severity: ok ? 'Information' : 'Warning',
    reason: ok ? '' : String(data.message ?? ''),
    source: 'mock-api',
  };
};

function toEvent(
  p: Pending,
  status: number,
  data: Record<string, unknown>,
): AuditInput | undefined {
  const { path, method } = p;
  if (path.startsWith('auth/'))
    return ['auth/login', 'auth/demo-login', 'auth/logout'].includes(path)
      ? auth(path, p, status, data)
      : undefined;
  // Settings and audit write their own richer events. The guard records denials in access history.
  if (/^(settings|audit|notifications)(\/|$)/.test(path) || status === 401 || status === 403)
    return;
  const isExport = p.search.get('export') === '1' || /(^|\/)export$/.test(path);
  if (method === 'GET' && !isExport) return;
  const rule = apiRule(method, path, p.search);
  const permission =
    typeof rule.permission === 'string' ? permissionMap.get(rule.permission) : undefined;
  const [first, second, third] = path.split('/');
  const access = [
    'access',
    'roles',
    'permissions',
    'role-assignments',
    'access-policies',
    'users',
  ].includes(first);
  // Successful access changes already live in the access history, which the audit views merge in.
  if (access && (status < 400 || path === 'access/simulate')) return;
  // Previews and calculations change nothing.
  if (method === 'POST' && !isExport && permission?.action === 'view') return;
  if (!isExport && status < 400 && !groupValues('security').recordActivity) return;

  const money =
    /^(payments|refunds)/.test(permission?.key ?? '') ||
    /^(commission|seller-settlements)/.test(first);
  const category: AuditCategory =
    status >= 500
      ? 'system'
      : money
        ? 'financial'
        : /settings|sla-policies|return-policies/.test(path)
          ? 'configuration'
          : access
            ? 'access-control'
            : status >= 400
              ? 'system'
              : 'operations';
  const action = isExport
    ? 'export'
    : String(
        p.body.action ?? p.body.operation ?? third ?? permission?.action ?? method.toLowerCase(),
      );
  const module = permission?.module ?? (access ? 'Access Control' : first);
  const id = String(second ?? data.id ?? p.body.id ?? '');
  const name = String(data.name ?? data.title ?? p.body.name ?? p.body.title ?? id);
  const outcome = status < 400 ? 'Success' : 'Failed';
  return {
    type: `${module}: ${action}`,
    category,
    module,
    submodule: permission?.submodule ?? first,
    action,
    actor: p.actor,
    target: { type: first, id, name },
    outcome,
    severity:
      status >= 500
        ? 'Error'
        : status >= 400
          ? 'Warning'
          : permission?.risk === 'critical'
            ? 'Critical'
            : 'Information',
    reason: String(p.body.reason ?? (status >= 400 ? (data.message ?? '') : '')),
    description: `${method} ${path}`,
    // Without a snapshot only the submitted fields are known.
    changes:
      p.before && status < 400
        ? diff(p.before, { ...p.before, ...p.body })
        : Object.entries(redact(p.body) as object)
            .filter(([k]) => !['action', 'operation', 'reason', 'token'].includes(k))
            .map(([field, next]) => ({ field, previous: undefined, next })),
    source: 'mock-api',
  };
}

export function attachAudit(events: Emitter) {
  const pending = new Map<string, Promise<Pending>>();
  events.on('request:start', ({ request, requestId }) => {
    const url = new URL(request.url);
    const marker = env.apiBaseUrl.replace(/^https?:\/\/[^/]+/, '') + '/admin/';
    const at = url.pathname.indexOf(marker);
    if (at < 0) return;
    const path = url.pathname.slice(at + marker.length).replace(/\/+$/, '');
    if (request.method === 'GET' && url.searchParams.get('export') !== '1' && !/export$/.test(path))
      return;
    const actor = actorNow();
    const copy = request.clone();
    const before = request.method === 'GET' ? undefined : structuredClone(snapshot(path));
    pending.set(
      requestId,
      copy
        .json()
        .catch(() => ({}))
        .then((body) => ({
          path,
          method: request.method,
          search: url.searchParams,
          body: body && typeof body === 'object' ? body : {},
          actor,
          before,
        })),
    );
  });
  events.on('response:mocked', ({ requestId, response }) => {
    const found = pending.get(requestId);
    if (!found || !response) return;
    pending.delete(requestId);
    const copy = response.clone();
    void Promise.all([found, copy.json().catch(() => ({}))]).then(([p, data]) => {
      const event = toEvent(p, response.status, data && typeof data === 'object' ? data : {});
      if (event) record({ ...event, correlationId: requestId });
    });
  });
}
