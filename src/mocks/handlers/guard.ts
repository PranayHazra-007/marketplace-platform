import { getResponse, http, HttpResponse, type HttpHandler } from 'msw';
import { env } from '@/config/env';
import { transferDetail } from '@/modules/admin/warehouses/shared/services/repository';
import { record } from '@/shared/audit/log';
import { groupValues } from '@/shared/configuration/store';
import { permissionMap } from '@/shared/access-control/constants/permissions';
import { apiRule } from '@/shared/access-control/policies/rules';
import type {
  AccessStore,
  AdminAccount,
  PermissionKey,
  ResourceRef,
} from '@/shared/access-control/types';
import { covers, evaluateAccess } from '@/shared/access-control/utils/evaluate';
import { hasSuper } from '../data/access-actions';
import {
  addEvent,
  endSession,
  readAccess,
  readSession,
  saveAccess,
  sessionStorageKey,
} from '../data/access-store';
import { ticketRows } from '../data/support-query';
import { readSupport } from '../data/support-store';
import { sellerHandlers } from './sellers';
import { warehouseHandlers } from './warehouses';

/**
 * Runs before every admin handler. Returning nothing passes the request on.
 * This simulates what a server must do. It runs in the browser and is not a security boundary.
 */

const refuse = (status: 401 | 403, message: string) => HttpResponse.json({ message }, { status });

function logDenied(store: AccessStore, user: AdminAccount, permission: string, request: string) {
  if (!groupValues('security').recordDenied) return;
  const recent = new Date(Date.now() - 60_000).toISOString();
  if (
    store.history.some(
      (e) =>
        e.outcome === 'Denied' && e.targetId === user.id && e.next === permission && e.at > recent,
    )
  )
    return;
  const critical = permissionMap.get(permission)?.risk === 'critical';
  addEvent(store, {
    type: critical ? 'High-privilege action attempted' : 'Access denied',
    actor: user.name,
    target: user.name,
    targetId: user.id,
    module: permissionMap.get(permission)?.module ?? 'Admin API',
    action: request,
    next: permission,
    outcome: 'Denied',
  });
  saveAccess(store);
}

/** Bulk and generic action endpoints name the operation in the body. It needs its own permission. */
async function bodyPermission(request: Request, path: string, base: PermissionKey) {
  if (request.method !== 'POST' || !/(bulk-actions|bulk\/actions|\/actions|\/bulk)$/.test(path))
    return undefined;
  const body = (await request
    .clone()
    .json()
    .catch(() => ({}))) as { action?: unknown; operation?: unknown };
  const verb = String(body.operation ?? body.action ?? '').toLowerCase();
  const prefix = base.slice(0, base.lastIndexOf('.'));
  const action = /delete|remove/.test(verb)
    ? 'delete'
    : /publish|archive|feature/.test(verb)
      ? 'publish'
      : /approve/.test(verb)
        ? 'approve'
        : /reject|request-changes/.test(verb)
          ? 'reject'
          : /status|suspend|block/.test(verb)
            ? 'suspend'
            : /confirm/.test(verb)
              ? 'confirm'
              : 'update';
  const key = `${prefix}.${action}`;
  return permissionMap.has(key) ? (key as PermissionKey) : (`${prefix}.update` as PermissionKey);
}

export const guardHandler = http.all(env.apiBaseUrl + '/admin/*', async ({ request }) => {
  const url = new URL(request.url);
  const path = url.pathname
    .slice(url.pathname.indexOf('/admin/') + '/admin/'.length)
    .replace(/\/+$/, '');
  // Sign-in and sign-out. `auth/me/permissions` checks the session itself.
  if (path.startsWith('auth/')) return;

  const session = readSession();
  if (!session) {
    // A stored but expired session is logged once, then removed.
    if (localStorage.getItem(sessionStorageKey)) {
      record({
        type: 'Session expired',
        category: 'authentication',
        module: 'Authentication',
        action: 'expire',
        source: 'mock-api',
      });
      endSession();
    }
    return refuse(401, 'Your session has expired. Sign in again.');
  }
  const store = readAccess();
  const user = store.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'ACTIVE') {
    endSession();
    return refuse(401, 'This account is not active.');
  }
  const rule = apiRule(request.method, path, url.searchParams);
  if (rule.permission === null || hasSuper(store, user.id)) return;
  const label = `${request.method} ${path}`;
  if (rule.permission === 'unknown') {
    logDenied(store, user, 'unmapped', label);
    return refuse(403, 'You do not have access to this operation.');
  }

  const needed = [rule.permission, await bodyPermission(request, path, rule.permission)].filter(
    Boolean,
  ) as PermissionKey[];
  const decide = (permission: PermissionKey, resource?: ResourceRef) =>
    evaluateAccess(store, { userId: user.id, permission, resource });
  let scopes: ReturnType<typeof decide>['applicableScopes'] = [];
  for (const permission of needed) {
    // Ticket ownership is only known after reading the ticket, so it is checked below.
    const decision = decide(
      permission,
      rule.resource?.type === 'ticket' ? undefined : rule.resource,
    );
    if (!decision.allowed) {
      logDenied(store, user, permission, label);
      return refuse(403, `You do not have permission: ${permissionMap.get(permission)!.name}.`);
    }
    scopes = decision.applicableScopes;
    if (!scopes.some((s) => s.type === 'all') && (!rule.scoped || needed.length > 1)) {
      logDenied(store, user, permission, label);
      return refuse(
        403,
        'Your access is limited to assigned resources, and this operation is not.',
      );
    }
  }
  if (scopes.some((s) => s.type === 'all')) return;

  // From here the admin only has scoped access.
  const allows = (resource: ResourceRef) => scopes.some((s) => covers(s, resource, user));
  const outside = () => {
    logDenied(store, user, needed[0], label);
    return refuse(403, 'This record is outside your assigned scope.');
  };
  const [first, id] = path.split('/');

  if (first === 'support') {
    const [, section, ticketId] = path.split('/');
    if (section !== 'tickets') return;
    const mine = (t: { id: string; agentId: string }) =>
      allows({ type: 'ticket', id: t.id, ownerId: t.agentId });
    if (!ticketId) {
      if (request.method !== 'GET') return outside();
      return HttpResponse.json(ticketRows(Object.fromEntries(url.searchParams), mine));
    }
    const ticket = readSupport().tickets.find((t) => t.id === decodeURIComponent(ticketId));
    return !ticket || mine(ticket) ? undefined : outside();
  }
  if (first === 'warehouse-transfers') {
    const both = (t: { sourceWarehouseId: string; destinationWarehouseId: string }) =>
      allows({ type: 'warehouse', id: t.sourceWarehouseId }) &&
      allows({ type: 'warehouse', id: t.destinationWarehouseId });
    if (!id)
      return request.method === 'GET' ? filterList(warehouseHandlers, request, both) : outside();
    try {
      return both(transferDetail(decodeURIComponent(id))) ? undefined : outside();
    } catch {
      return; // The handler reports the missing record.
    }
  }
  // Single warehouses and sellers were already checked against the scope.
  if (id) return;
  if (request.method !== 'GET') return outside();
  if (first === 'warehouses')
    return filterList(warehouseHandlers, request, (w: { id: string }) =>
      allows({ type: 'warehouse', id: w.id }),
    );
  if (first === 'sellers')
    return filterList(sellerHandlers, request, (s: { id: string }) =>
      allows({ type: 'seller', id: s.id }),
    );
  return outside();
});

/** Ask the real handler for everything, keep what is in scope, then paginate again. */
async function filterList<T>(
  handlers: HttpHandler[],
  request: Request,
  keep: (item: T) => boolean,
) {
  const wanted = new URL(request.url);
  const page = Number(wanted.searchParams.get('page') || 1);
  const pageSize = Number(wanted.searchParams.get('pageSize') || 10);
  // shortcut: the handlers cap a page at 100 rows. Filter inside the repository if a list outgrows that.
  wanted.searchParams.set('page', '1');
  wanted.searchParams.set('pageSize', '100');
  const response = await getResponse(handlers, new Request(wanted, { headers: request.headers }));
  const data = (await response?.json()) as { items?: T[] } | undefined;
  if (!data?.items) return refuse(403, 'This list cannot be limited to your scope.');
  const items = data.items.filter(keep);
  return HttpResponse.json({
    ...data,
    items: items.slice((page - 1) * pageSize, page * pageSize),
    total: items.length,
    page,
    pageSize,
  });
}
