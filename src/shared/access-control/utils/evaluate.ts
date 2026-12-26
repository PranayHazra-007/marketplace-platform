import { isPermission, permissionKeys, permissionMap } from '../constants/permissions';
import type {
  AccessData,
  AccessDecision,
  AccessPolicy,
  AccessRequest,
  AdminAccount,
  EffectivePermission,
  PermissionKey,
  PolicyCondition,
  ResourceRef,
  ResourceScope,
  Role,
  RoleAssignment,
} from '../types';

/** One evaluator for the guard, the client and the simulator. Pure: all inputs are arguments. */

const all: ResourceScope = { type: 'all', ids: [] };
export const isCurrent = (a: RoleAssignment, now: string) =>
  a.status === 'active' && a.startsAt <= now && (!a.expiresAt || a.expiresAt > now);
const grantsOf = (role: Role) => (role.isSuper ? permissionKeys : role.permissions);

export function covers(scope: ResourceScope, resource: ResourceRef | undefined, user: AdminAccount) {
  if (scope.type === 'all' || !resource) return true;
  const owned = Boolean(resource.ownerId) && (resource.ownerId === user.id || resource.ownerId === user.supportAgentId);
  const listed = Boolean(resource.id) && scope.ids.includes(resource.id!);
  switch (scope.type) {
    case 'assigned_warehouses':
      return resource.type === 'warehouse' && listed;
    case 'assigned_sellers':
      return resource.type === 'seller' && listed;
    case 'assigned_regions':
      return resource.type === 'region' && listed;
    case 'assigned_tickets':
      return resource.type === 'ticket' && (owned || listed);
    case 'own':
      return owned;
    case 'selected':
      return listed;
  }
}

/** `unknown` means the request lacks the information. Deny policies then apply and allow policies do not. */
function check(
  c: PolicyCondition,
  user: AdminAccount,
  assignments: RoleAssignment[],
  scopes: ResourceScope[],
  resource: ResourceRef | undefined,
  now: string,
): boolean | 'unknown' {
  switch (c.type) {
    case 'account_status':
      return c.values.includes(user.status);
    case 'assignment_status': {
      const state = assignments.some((a) => isCurrent(a, now)) ? 'current' : assignments.length ? 'expired' : 'none';
      return c.values.includes(state);
    }
    case 'resource_assigned':
      if (!resource?.id) return 'unknown';
      return scopes.some((s) => s.type !== 'all' && covers(s, resource, user));
    case 'ownership':
      if (!resource?.ownerId) return 'unknown';
      return resource.ownerId === user.id || resource.ownerId === user.supportAgentId;
    case 'date_range':
      return (!c.from || now.slice(0, 10) >= c.from) && (!c.to || now.slice(0, 10) <= c.to);
    case 'business_hours': {
      // Browser local time. A real service must use its own trusted clock and time zone.
      const d = new Date(now);
      return c.days.includes(d.getDay()) && d.getHours() >= c.startHour && d.getHours() < c.endHour;
    }
  }
}

export function policyTargets(p: AccessPolicy, userId: string, roleIds: string[]) {
  if (!p.roleIds.length && !p.userIds.length) return true;
  return p.userIds.includes(userId) || p.roleIds.some((r) => roleIds.includes(r));
}

export function evaluateAccess(data: AccessData, request: AccessRequest): AccessDecision {
  const now = request.now ?? new Date().toISOString();
  const d: AccessDecision = {
    allowed: false,
    reason: '',
    matchedRoles: [],
    matchedPermissions: [],
    matchedPolicies: [],
    applicableScopes: [],
    missingPermissions: [],
    expiredAssignments: [],
    inactiveRoles: [],
  };
  const deny = (reason: string) => ({ ...d, allowed: false, reason });
  const { permission, resource } = request;
  const definition = permissionMap.get(permission);
  if (!definition || !isPermission(permission) || definition.status !== 'active')
    return deny('The permission is not registered or is deprecated.');
  const user = data.users.find((u) => u.id === request.userId);
  if (!user) return deny('Unknown admin user.');
  if (user.status !== 'ACTIVE') return deny(`The account is ${user.status.toLowerCase()}.`);

  const own = data.assignments.filter((a) => a.userId === user.id);
  const candidates = request.roleIds
    ? request.roleIds.map((roleId) => ({ roleId, scope: all, current: true, id: 'simulated' }))
    : own.map((a) => ({ roleId: a.roleId, scope: a.scope, current: isCurrent(a, now), id: a.id }));
  const live: { role: Role; scope: ResourceScope }[] = [];
  for (const c of candidates) {
    const role = data.roles.find((r) => r.id === c.roleId);
    if (!role) continue;
    if (!c.current) d.expiredAssignments.push(`${c.id} (${role.name})`);
    else if (role.status !== 'active') d.inactiveRoles.push(role.name);
    else live.push({ role, scope: c.scope });
  }

  // Recovery rule: a current Super Admin assignment grants every registered permission
  // and no access policy can remove it, so a bad policy can always be undone.
  const superRole = live.find((l) => l.role.isSuper);
  if (superRole)
    return {
      ...d,
      allowed: true,
      reason: 'Super Admin: full access. Access policies do not apply to this role.',
      matchedRoles: [superRole.role.name],
      matchedPermissions: [permission],
      applicableScopes: [all],
    };

  const roleIds = live.map((l) => l.role.id);
  const scopes: ResourceScope[] = [];
  for (const { role, scope } of live) {
    if (!grantsOf(role).includes(permission)) continue;
    // Fail closed: a scoped assignment grants nothing where the scope is not enforced.
    if (scope.type !== 'all' && !definition.scopes.includes(scope.type)) continue;
    scopes.push(scope);
    d.matchedRoles.push(role.name);
    d.matchedPermissions = [permission];
  }

  const policies = data.policies.filter(
    (p) =>
      p.status === 'active' &&
      p.permissions.includes(permission) &&
      policyTargets(p, user.id, roleIds) &&
      (!p.validFrom || now.slice(0, 10) >= p.validFrom) &&
      (!p.validUntil || now.slice(0, 10) <= p.validUntil),
  );
  const assignedScopes = live.map((l) => l.scope);
  const results = (p: AccessPolicy) => p.conditions.map((c) => check(c, user, own, assignedScopes, resource, now));
  for (const p of policies.filter((p) => p.effect === 'allow')) {
    if (!results(p).every((r) => r === true)) continue;
    if (p.scope.type !== 'all' && !definition.scopes.includes(p.scope.type)) continue;
    scopes.push(p.scope);
    d.matchedPolicies.push(p.name);
    d.matchedPermissions = [permission];
  }
  d.applicableScopes = scopes;

  for (const p of policies.filter((p) => p.effect === 'deny')) {
    // A deny policy with a resource scope only blocks resources inside that scope.
    const inScope = p.scope.type === 'all' || !resource || covers(p.scope, resource, user);
    const blocksList = p.scope.type === 'all' || Boolean(resource);
    if (inScope && blocksList && results(p).every((r) => r !== false)) {
      d.matchedPolicies.push(p.name);
      return deny(`Denied by access policy "${p.name}".`);
    }
  }

  if (!scopes.length) {
    d.missingPermissions = [permission];
    if (d.expiredAssignments.length && !live.length) return deny('Every role assignment is expired, revoked or not yet started.');
    if (d.inactiveRoles.length && !live.length) return deny('Every assigned role is inactive.');
    return deny('No active grant for this permission.');
  }
  for (const dependency of definition.dependencies) {
    const needed = evaluateAccess(data, { ...request, permission: dependency, resource: undefined, now });
    if (!needed.allowed) {
      d.missingPermissions = [dependency];
      return deny(`Requires ${dependency}: ${needed.reason}`);
    }
  }
  if (resource && !scopes.some((s) => covers(s, resource, user)))
    return deny('The resource is outside the assigned scope.');
  return { ...d, allowed: true, reason: 'Granted.' };
}

export function getEffectivePermissions(data: AccessData, userId: string, now = new Date().toISOString()): EffectivePermission[] {
  return permissionKeys.flatMap((key) => {
    const d = evaluateAccess(data, { userId, permission: key, now });
    return d.allowed ? [{ key, scopes: d.applicableScopes, roles: d.matchedRoles }] : [];
  });
}
export const getAccessibleModules = (data: AccessData, userId: string) => [
  ...new Set(getEffectivePermissions(data, userId).map((e) => permissionMap.get(e.key)!.module)),
];
export const getAllowedResourceScopes = (data: AccessData, userId: string, permission: PermissionKey) =>
  evaluateAccess(data, { userId, permission }).applicableScopes;
