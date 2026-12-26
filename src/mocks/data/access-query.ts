import type { Cell, Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { listSellers } from '@/modules/admin/sellers/shared/services/repository';
import { listWarehouses } from '@/modules/admin/warehouses/shared/services/repository';
import { permissionMap, permissions } from '@/shared/access-control/constants/permissions';
import type {
  AccessStore,
  AdminAccount,
  MyAccess,
  Role,
  RoleAssignment,
} from '@/shared/access-control/types';
import { getEffectivePermissions, isCurrent } from '@/shared/access-control/utils/evaluate';
import { AccessError, hasSuper } from './access-actions';
import { readAccess, type Session } from './access-store';

const nowIso = () => new Date().toISOString();
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase();
const day = (v: string) => (v ? v.slice(0, 10) : '—');
const stamp = (v: string) => (v ? v.slice(0, 16).replace('T', ' ') : '—');
const count = <T>(list: T[], key: (item: T) => string) =>
  list.reduce<Record<string, number>>(
    (out, item) => ((out[key(item)] = (out[key(item)] ?? 0) + 1), out),
    {},
  );
const get = <T extends { id: string }>(list: T[], id: string, what: string): T => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new AccessError(404, what + ' not found.');
  return found;
};

const assignmentState = (a: RoleAssignment, now = nowIso()) =>
  a.status === 'revoked'
    ? 'Removed'
    : a.expiresAt && a.expiresAt <= now
      ? 'Expired'
      : a.startsAt > now
        ? 'Scheduled'
        : 'Active';
const scopeLabel = (a: RoleAssignment) =>
  a.scope.type === 'all'
    ? 'All resources'
    : a.scope.type.replaceAll('_', ' ') + (a.scope.ids.length ? ': ' + a.scope.ids.join(', ') : '');
const live = (store: AccessStore, roleId: string) =>
  store.assignments.filter(
    (a) => a.roleId === roleId && ['Active', 'Scheduled'].includes(assignmentState(a)),
  );
const liveRoles = (store: AccessStore, userId: string) =>
  store.assignments
    .filter((a) => a.userId === userId && assignmentState(a) === 'Active')
    .map((a) => store.roles.find((r) => r.id === a.roleId)!)
    .filter((r) => r?.status === 'active');
const permissionCount = (r: Role) => (r.isSuper ? permissions.length : r.permissions.length);
const privilege = (r: Role) =>
  r.isSuper || r.permissions.some((k) => permissionMap.get(k)!.risk === 'critical')
    ? 'High'
    : 'Standard';
const userName = (store: AccessStore, id: string) =>
  store.users.find((u) => u.id === id)?.name ?? id;

/** Search, sort, paginate and export for the shared table. */
function table(
  rows: Row[],
  f: Filters,
  options: Record<string, string[]> = {},
  summary: Record<string, Cell> = {},
): Result {
  const term = (f.search ?? '').toLowerCase();
  const selected = f.selected?.split(',');
  const found = rows.filter(
    (r) =>
      (!term || Object.values(r.values).join(' ').toLowerCase().includes(term)) &&
      (!selected || selected.includes(r.id)),
  );
  const sort = f.sort;
  if (sort)
    found.sort(
      (a, b) =>
        String(a.values[sort] ?? '').localeCompare(String(b.values[sort] ?? ''), undefined, {
          numeric: true,
        }) * (f.dir === 'desc' ? -1 : 1),
    );
  const page = Number(f.page || 1);
  return {
    rows: f.export || selected ? found : found.slice((page - 1) * 15, page * 15),
    total: found.length,
    summary,
    options,
    charts: {},
    panels: {},
  };
}
const inRange = (value: string, from?: string, to?: string) =>
  (!from || value.slice(0, 10) >= from) && (!to || value.slice(0, 10) <= to);

export function roleRows(f: Filters) {
  const store = readAccess();
  const rows = store.roles.flatMap((r): Row[] => {
    const assigned = live(store, r.id);
    const modules = [
      ...new Set(
        (r.isSuper ? permissions.map((p) => p.key) : r.permissions).map(
          (k) => permissionMap.get(k)!.module,
        ),
      ),
    ];
    if (
      (f.type && r.type !== f.type) ||
      (f.status ? r.status !== f.status : r.status === 'archived') ||
      (f.module && !modules.includes(f.module)) ||
      (f.minUsers && assigned.length < Number(f.minUsers)) ||
      !inRange(r.createdAt, f.createdFrom, f.createdTo)
    )
      return [];
    const scopes = [...new Set(assigned.map((a) => a.scope.type.replaceAll('_', ' ')))];
    return [
      {
        id: r.id,
        context: { type: r.type, status: r.status, isSuper: r.isSuper ? 'yes' : '' },
        values: {
          'Role name': r.name,
          'Role ID': r.id,
          'Role key': r.key,
          Type: r.type,
          Description: r.description,
          'Assigned users': assigned.length,
          Permissions: permissionCount(r),
          'Access scope': scopes.join(', ') || '—',
          Status: cap(r.status),
          Created: day(r.createdAt),
          Updated: day(r.updatedAt),
        },
      },
    ];
  });
  return table(rows, f, {
    type: ['system', 'custom'],
    status: ['active', 'disabled', 'archived'],
    module: [...new Set(permissions.map((p) => p.module))],
  });
}

export function roleDetail(id: string) {
  const store = readAccess();
  const role = get(store.roles, id, 'Role');
  return {
    role,
    permissionCount: permissionCount(role),
    privilege: privilege(role),
    assignments: store.assignments
      .filter((a) => a.roleId === id)
      .map((a) => ({
        ...a,
        userName: userName(store, a.userId),
        state: assignmentState(a),
        scopeLabel: scopeLabel(a),
      })),
    history: store.history.filter((e) => e.targetId === id).reverse(),
  };
}

export function userRows(f: Filters) {
  const store = readAccess();
  const rows = store.users.flatMap((u): Row[] => {
    const roles = liveRoles(store, u.id);
    if (
      (f.status && u.status !== f.status) ||
      (f.department && u.department !== f.department) ||
      (f.role && !roles.some((r) => r.name === f.role))
    )
      return [];
    return [
      {
        id: u.id,
        context: { status: u.status, superUser: hasSuper(store, u.id) ? 'yes' : '' },
        values: {
          Name: u.name,
          'Admin ID': u.id,
          Email: u.email,
          Phone: u.phone,
          Department: u.department,
          Designation: u.designation,
          Roles: roles.map((r) => r.name).join(', ') || 'No role',
          Status: cap(u.status),
          'Last login': stamp(u.lastLoginAt),
          Created: day(u.createdAt),
        },
      },
    ];
  });
  return table(rows, f, {
    status: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    department: [...new Set(store.users.map((u) => u.department))],
    role: store.roles.map((r) => r.name),
  });
}
export function userDetail(id: string) {
  const store = readAccess();
  return {
    user: get(store.users, id, 'Admin user'),
    isSuper: hasSuper(store, id),
    assignments: store.assignments
      .filter((a) => a.userId === id)
      .map((a) => ({
        ...a,
        roleName: store.roles.find((r) => r.id === a.roleId)?.name ?? a.roleId,
        state: assignmentState(a),
        scopeLabel: scopeLabel(a),
      })),
    history: store.history.filter((e) => e.targetId === id).reverse(),
  };
}
export function effectivePermissions(id: string) {
  const store = readAccess();
  get(store.users, id, 'Admin user');
  return getEffectivePermissions(store, id);
}

export function assignmentRows(f: Filters) {
  const store = readAccess();
  const rows = store.assignments.flatMap((a): Row[] => {
    const user = store.users.find((u) => u.id === a.userId)!;
    const role = store.roles.find((r) => r.id === a.roleId)?.name ?? a.roleId;
    const state = assignmentState(a);
    if (
      (f.state && state !== f.state) ||
      (f.role && role !== f.role) ||
      (f.account && user.status !== f.account)
    )
      return [];
    return [
      {
        id: a.id,
        context: { userId: a.userId, state },
        values: {
          'Admin user': user.name,
          'Assignment ID': a.id,
          Role: role,
          'Account status': cap(user.status),
          'Assignment status': state,
          Scope: scopeLabel(a),
          'Assigned by': a.assignedBy,
          Assigned: day(a.assignedAt),
          'Valid from': day(a.startsAt),
          Expires: day(a.expiresAt),
        },
      },
    ];
  });
  return table(rows, f, {
    state: ['Active', 'Scheduled', 'Expired', 'Removed'],
    account: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    role: store.roles.map((r) => r.name),
  });
}

export function policyRows(f: Filters) {
  const store = readAccess();
  const rows = store.policies.flatMap((p): Row[] => {
    if (
      (f.effect && p.effect !== f.effect) ||
      (f.status ? p.status !== f.status : p.status === 'archived')
    )
      return [];
    const targets = [
      ...p.roleIds.map((id) => store.roles.find((r) => r.id === id)?.name ?? id),
      ...p.userIds.map((id) => userName(store, id)),
    ];
    return [
      {
        id: p.id,
        context: { status: p.status },
        values: {
          Policy: p.name,
          'Policy ID': p.id,
          Effect: cap(p.effect),
          Target: targets.join(', ') || 'Every admin',
          Permissions: p.permissions.join(', '),
          Conditions: p.conditions.map((c) => c.type.replaceAll('_', ' ')).join(', ') || 'Always',
          'Valid from': day(p.validFrom),
          'Valid until': day(p.validUntil),
          Status: cap(p.status),
          'Created by': p.createdBy,
        },
      },
    ];
  });
  return table(rows, f, { effect: ['allow', 'deny'], status: ['active', 'disabled', 'archived'] });
}
export const policyDetail = (id: string) => get(readAccess().policies, id, 'Policy');

export function historyRows(f: Filters) {
  const store = readAccess();
  const rows = [...store.history].reverse().flatMap((e): Row[] => {
    if (
      (f.type && e.type !== f.type) ||
      (f.actor && e.actor !== f.actor) ||
      (f.module && e.module !== f.module) ||
      (f.outcome && e.outcome !== f.outcome) ||
      !inRange(e.at, f.from, f.to)
    )
      return [];
    return [
      {
        id: e.id,
        values: {
          'Event ID': e.id,
          'Event type': e.type,
          Actor: e.actor,
          Target: e.target,
          Module: e.module,
          Action: e.action,
          'Previous value': e.previous || '—',
          'New value': e.next || '—',
          Outcome: e.outcome,
          Reason: e.reason || '—',
          Timestamp: stamp(e.at),
        },
      },
    ];
  });
  const unique = (values: string[]) => [...new Set(values)].sort();
  return table(rows, f, {
    type: unique(store.history.map((e) => e.type)),
    actor: unique(store.history.map((e) => e.actor)),
    module: unique(store.history.map((e) => e.module)),
    outcome: ['Success', 'Denied'],
  });
}
export const historyDetail = (id: string) => get(readAccess().history, id, 'Event');

/** Every permission with the roles that hold it and the admins who effectively have it. */
export function permissionUsage() {
  const store = readAccess();
  const effective = store.users.map((u) => ({
    u,
    keys: new Set(getEffectivePermissions(store, u.id).map((e) => e.key)),
  }));
  return permissions.map((p) => ({
    key: p.key,
    roles: store.roles
      .filter((r) => r.status !== 'archived' && (r.isSuper || r.permissions.includes(p.key)))
      .map((r) => ({ id: r.id, name: r.name })),
    users: effective.filter((x) => x.keys.has(p.key)).map((x) => ({ id: x.u.id, name: x.u.name })),
  }));
}
export function permissionDetail(key: string) {
  const definition = permissionMap.get(key);
  if (!definition) throw new AccessError(404, 'Permission not found.');
  return { ...definition, ...permissionUsage().find((p) => p.key === key)! };
}

/** Choices for the access forms. */
export function options() {
  const store = readAccess();
  const all = { search: '', page: 1, pageSize: 100 } as const;
  return {
    roles: store.roles.filter((r) => r.status !== 'archived'),
    users: store.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      status: u.status,
      supportAgentId: u.supportAgentId,
    })),
    warehouses: listWarehouses({
      ...all,
      type: 'all',
      ownership: 'all',
      seller: '',
      state: '',
      city: '',
      status: 'all',
      utilization: 'all',
      sort: 'name',
      direction: 'asc',
    }).items.map((w) => ({ id: w.id, name: w.name })),
    sellers: listSellers({
      ...all,
      status: 'all',
      verification: 'all',
      type: 'all',
      category: '',
      state: '',
      city: '',
      tier: 'all',
      commissionPlan: '',
      registeredFrom: '',
      registeredTo: '',
      sort: 'name',
      direction: 'asc',
    }).items.map((s) => ({ id: s.id, name: s.name })),
  };
}
export type AccessOptions = ReturnType<typeof options>;
export type RoleDetail = ReturnType<typeof roleDetail>;
export type UserDetail = ReturnType<typeof userDetail>;
export type PermissionUsage = ReturnType<typeof permissionUsage>[number];

export function overview() {
  const store = readAccess();
  const now = nowIso();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const roles = store.roles.filter((r) => r.status !== 'archived');
  const current = store.assignments.filter((a) => isCurrent(a, now));
  const denied = store.history.filter((e) => e.outcome === 'Denied' && e.at >= since);
  const changes = store.history.filter((e) => e.outcome === 'Success' && e.at >= since);
  const month = (at: string) => at.slice(0, 7);
  const recent = <T extends { [k: string]: unknown }>(list: T[], key: keyof T) =>
    [...list].sort((a, b) => String(b[key]).localeCompare(String(a[key]))).slice(0, 5);
  const restricted = store.users.filter(
    (u) => u.status !== 'ACTIVE' || !liveRoles(store, u.id).length,
  );
  const link = (id: string, text: string, detail: string) => ({ id, text, detail });
  const events = (types: string[]) =>
    [...store.history]
      .reverse()
      .filter((e) => types.includes(e.type))
      .slice(0, 5)
      .map((e) => link(e.id, `${e.target}: ${e.next || e.previous}`, stamp(e.at)));
  const expiring = current.filter(
    (a) => a.expiresAt && a.expiresAt < new Date(Date.now() + 45 * 86_400_000).toISOString(),
  );
  return {
    cards: {
      'Total admin users': store.users.length,
      'Active admin users': store.users.filter((u) => u.status === 'ACTIVE').length,
      'Total roles': roles.length,
      'System roles': roles.filter((r) => r.type === 'system').length,
      'Custom roles': roles.filter((r) => r.type === 'custom').length,
      'Active roles': roles.filter((r) => r.status === 'active').length,
      'Registered permissions': permissions.length,
      'Active role assignments': current.length,
      'Restricted users': restricted.length,
      'Access denials (30 days)': denied.length,
      'Permission changes (30 days)': changes.filter((e) => e.type.startsWith('Permission')).length,
    },
    charts: {
      'Users by role': Object.fromEntries(
        Object.entries(count(current, (a) => store.roles.find((r) => r.id === a.roleId)!.name)),
      ),
      'Permissions by module': count(permissions, (p) => p.group),
      'Role assignments over time': count(
        [...store.assignments].sort((a, b) => a.assignedAt.localeCompare(b.assignedAt)),
        (a) => month(a.assignedAt),
      ),
      'Access changes over time': count(changes, (e) => day(e.at)),
      'Granted and denied checks': { Changes: changes.length, Denied: denied.length },
      'Admin account status': count(store.users, (u) => u.status),
    },
    lists: {
      'Recently created roles': recent(roles, 'createdAt').map((r) =>
        link(r.id, r.name, day(r.createdAt)),
      ),
      'Recently modified roles': recent(roles, 'updatedAt').map((r) =>
        link(r.id, r.name, day(r.updatedAt)),
      ),
      'Recent role assignments': events(['Role assigned']),
      'Recently revoked permissions': events(['Permission revoked', 'Role removed']),
      'High-privilege roles': roles
        .filter((r) => privilege(r) === 'High')
        .map((r) => link(r.id, r.name, `${live(store, r.id).length} assigned`)),
      'Access alerts': [
        ...expiring.map((a) =>
          link(a.id, `${userName(store, a.userId)}: temporary role expires`, day(a.expiresAt)),
        ),
        ...restricted
          .filter((u) => u.status === 'ACTIVE')
          .map((u) => link(u.id, `${u.name} has no active role`, u.department)),
        ...denied.slice(-3).map((e) => link(e.id, `Denied: ${e.actor} – ${e.next}`, stamp(e.at))),
      ],
    },
  };
}
export type Overview = ReturnType<typeof overview>;

export function myAccess(session: Session): MyAccess {
  const store = readAccess();
  const user: AdminAccount = get(store.users, session.userId, 'Admin user');
  const roles = liveRoles(store, user.id);
  return {
    user,
    roles: roles.map((r) => ({ id: r.id, key: r.key, name: r.name })),
    isSuper: user.status === 'ACTIVE' && roles.some((r) => r.isSuper),
    effective: getEffectivePermissions(store, user.id),
    expiresAt: session.expiresAt,
  };
}
