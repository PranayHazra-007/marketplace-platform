import { z } from 'zod';
import * as s from '@/modules/admin/roles-permissions/schemas';
import {
  missingDependencies,
  permissionKeys,
  permissionMap,
} from '@/shared/access-control/constants/permissions';
import { superRoleId } from '@/shared/access-control/constants/roles';
import type {
  AccessPolicy,
  AccessStore,
  AdminAccount,
  PermissionKey,
  Role,
  RoleAssignment,
} from '@/shared/access-control/types';
import { getEffectivePermissions, isCurrent } from '@/shared/access-control/utils/evaluate';
import { addEvent, bootstrapUserId, readAccess, saveAccess } from './access-store';

/** Every access mutation. Protection rules live here, so no screen can skip them. */

export class AccessError extends Error {
  constructor(
    public readonly status: 403 | 404 | 409 | 422,
    message: string,
  ) {
    super(message);
  }
}
const fail = (status: AccessError['status'], message: string): never => {
  throw new AccessError(status, message);
};

type Context = {
  store: AccessStore;
  actor: AdminAccount;
  isSuper: boolean;
  grantable: Set<PermissionKey>;
  now: string;
};

export const hasSuper = (store: AccessStore, userId: string, now = new Date().toISOString()) =>
  store.assignments.some(
    (a) => a.userId === userId && a.roleId === superRoleId && isCurrent(a, now),
  );

/** At least one permanent, active Super Admin, and the bootstrap identity stays one. */
function assertSuperRemains(store: AccessStore, now: string) {
  const permanent = (userId: string) =>
    store.users.some((u) => u.id === userId && u.status === 'ACTIVE') &&
    store.assignments.some(
      (a) => a.userId === userId && a.roleId === superRoleId && isCurrent(a, now) && !a.expiresAt,
    );
  if (!store.users.some((u) => permanent(u.id)))
    fail(409, 'At least one active Super Admin must remain.');
  if (!permanent(bootstrapUserId))
    fail(409, 'The bootstrap Super Admin cannot lose access, be disabled or expire.');
}

function run<T>(actorId: string, fn: (ctx: Context) => T, dryRun = false): T {
  const store = readAccess();
  const actor = store.users.find((u) => u.id === actorId) ?? fail(403, 'Unknown session.');
  const now = new Date().toISOString();
  const isSuper = hasSuper(store, actorId, now);
  // Delegation scope: only what the actor holds without a resource restriction.
  const grantable = new Set(
    isSuper
      ? permissionKeys
      : getEffectivePermissions(store, actorId, now)
          .filter((e) => e.scopes.some((x) => x.type === 'all'))
          .map((e) => e.key),
  );
  const result = fn({ store, actor, isSuper, grantable, now });
  assertSuperRemains(store, now);
  if (!dryRun) saveAccess(store);
  return result;
}

const find = <T extends { id: string }>(list: T[], id: string, what: string): T =>
  list.find((x) => x.id === id) ?? fail(404, what + ' not found.');
const nextId = (store: AccessStore, prefix: string) => {
  store.sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${store.sequence}`;
};
function assertCanGrant({ grantable }: Context, keys: readonly PermissionKey[], what: string) {
  const missing = keys.filter((k) => !grantable.has(k));
  if (missing.length)
    fail(
      403,
      `${what} includes permissions you do not hold: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}.`,
    );
}
const isCritical = (keys: readonly PermissionKey[]) =>
  keys.filter((k) => permissionMap.get(k)!.risk === 'critical');
const holds = (ctx: Context, roleId: string) =>
  ctx.store.assignments.some(
    (a) => a.userId === ctx.actor.id && a.roleId === roleId && isCurrent(a, ctx.now),
  );

/* Roles */

function assertUnique(store: AccessStore, input: { name: string; key: string }, id?: string) {
  if (store.roles.some((r) => r.id !== id && r.key === input.key))
    fail(409, 'A role with this key already exists.');
  if (store.roles.some((r) => r.id !== id && r.name.toLowerCase() === input.name.toLowerCase()))
    fail(409, 'A role with this name already exists.');
}
function assertValidSet(keys: readonly PermissionKey[]) {
  const missing = missingDependencies(keys);
  if (missing.length) fail(422, 'Missing required permissions: ' + missing.join(', ') + '.');
}

const createBody = s.roleSchema.extend({
  ...s.confirmations,
  assignUserIds: z.array(z.string()).optional(),
});
export function createRole(actorId: string, body: unknown) {
  const input = createBody.parse(body);
  return run(actorId, (ctx) => {
    const { store, actor, now } = ctx;
    assertUnique(store, input);
    assertValidSet(input.permissions);
    assertCanGrant(ctx, input.permissions, 'This role');
    if (isCritical(input.permissions).length && !input.confirmHighPrivilege)
      fail(422, 'Confirm that you want to create a high-privilege role.');
    const role: Role = {
      id: nextId(store, 'role'),
      name: input.name,
      key: input.key,
      description: input.description,
      color: input.color,
      status: input.status,
      permissions: input.permissions,
      type: 'custom',
      createdBy: actor.name,
      createdAt: now,
      updatedAt: now,
    };
    store.roles.push(role);
    addEvent(store, {
      type: 'Role created',
      actor: actor.name,
      target: role.name,
      targetId: role.id,
      module: 'Roles',
      action: 'create',
      next: role.permissions.join(', '),
    });
    if (input.assignUserIds?.length)
      assignInto(ctx, {
        userIds: input.assignUserIds,
        roleIds: [role.id],
        mode: 'add',
        scope: { type: 'all', ids: [] },
        startsAt: '',
        expiresAt: '',
        reason: 'Assigned at role creation',
      });
    return { id: role.id };
  });
}

export function duplicateRole(actorId: string, id: string) {
  return run(actorId, (ctx) => {
    const { store, actor, now } = ctx;
    const source = find(store.roles, id, 'Role');
    if (source.isSuper) fail(403, 'The Super Admin role cannot be duplicated.');
    assertCanGrant(ctx, source.permissions, 'This role');
    let n = 2;
    let name = source.name + ' copy';
    let key = source.key + '_copy';
    while (store.roles.some((r) => r.key === key || r.name === name)) {
      name = `${source.name} copy ${n}`;
      key = `${source.key}_copy${n++}`;
    }
    const role: Role = {
      ...source,
      id: nextId(store, 'role'),
      name,
      key,
      type: 'custom',
      status: 'active',
      createdBy: actor.name,
      createdAt: now,
      updatedAt: now,
    };
    store.roles.push(role);
    addEvent(store, {
      type: 'Role duplicated',
      actor: actor.name,
      target: role.name,
      targetId: role.id,
      module: 'Roles',
      action: 'duplicate',
      previous: source.name,
    });
    return { id: role.id };
  });
}

const updateBody = s.roleSchema
  .partial()
  .extend({ status: z.enum(['active', 'disabled', 'archived']).optional(), ...s.confirmations });
export function updateRole(actorId: string, id: string, body: unknown) {
  const { confirm, confirmHighPrivilege, ...patch } = updateBody.parse(body);
  return run(actorId, (ctx) => {
    const { store, actor, now, isSuper } = ctx;
    const role = find(store.roles, id, 'Role');
    if (role.isSuper) fail(403, 'The Super Admin role is protected.');
    const edits = Object.keys(patch).filter((k) => k !== 'status');
    if (role.type === 'system') {
      if (edits.length)
        fail(403, 'System roles cannot be edited. Duplicate the role and edit the copy.');
      if (!isSuper) fail(403, 'Only a Super Admin can change the status of a system role.');
    }
    assertCanGrant(ctx, role.permissions, 'This role');
    assertUnique(store, { name: patch.name ?? role.name, key: patch.key ?? role.key }, id);
    const permissions = patch.permissions ?? role.permissions;
    const added = permissions.filter((k) => !role.permissions.includes(k));
    const removed = role.permissions.filter((k) => !permissions.includes(k));
    assertValidSet(permissions);
    assertCanGrant(ctx, added, 'This change');
    if (isCritical(added).length && !confirmHighPrivilege)
      fail(422, 'Confirm the high-privilege permissions you are adding.');
    const turnsOff = patch.status && patch.status !== 'active' && role.status === 'active';
    if ((removed.length || turnsOff) && holds(ctx, id) && !confirm)
      fail(422, 'You hold this role. Confirm that you accept losing access.');
    const assigned = store.assignments.filter(
      (a) => a.roleId === id && a.status === 'active' && (!a.expiresAt || a.expiresAt > now),
    );
    if (patch.status === 'archived' && assigned.length)
      fail(409, `Remove the ${assigned.length} assignment(s) before archiving.`);
    const before = role.status;
    Object.assign(role, patch, { updatedAt: now });
    const event = { actor: actor.name, target: role.name, targetId: role.id, module: 'Roles' };
    if (patch.status && patch.status !== before)
      addEvent(store, {
        ...event,
        type:
          patch.status === 'active'
            ? 'Role activated'
            : patch.status === 'disabled'
              ? 'Role deactivated'
              : 'Role archived',
        action: 'status',
        previous: before,
        next: patch.status,
      });
    if (edits.length)
      addEvent(store, { ...event, type: 'Role updated', action: 'update', next: edits.join(', ') });
    if (added.length)
      addEvent(store, {
        ...event,
        type: 'Permission granted',
        action: 'update',
        next: added.join(', '),
      });
    if (removed.length)
      addEvent(store, {
        ...event,
        type: 'Permission revoked',
        action: 'update',
        previous: removed.join(', '),
      });
    return { id };
  });
}

export function deleteRole(actorId: string, id: string, replacementId?: string) {
  return run(actorId, (ctx) => {
    const { store, actor, now } = ctx;
    const role = find(store.roles, id, 'Role');
    if (role.type === 'system') fail(403, 'System roles cannot be deleted.');
    assertCanGrant(ctx, role.permissions, 'This role');
    const live = store.assignments.filter(
      (a) => a.roleId === id && a.status === 'active' && (!a.expiresAt || a.expiresAt > now),
    );
    if (live.length) {
      if (!replacementId)
        fail(409, `${live.length} assignment(s) use this role. Choose a replacement role first.`);
      const next = find(store.roles, replacementId!, 'Replacement role');
      if (next.id === id || next.status !== 'active' || next.isSuper)
        fail(422, 'Choose another active role that is not Super Admin.');
      assertCanGrant(ctx, next.permissions, 'The replacement role');
      for (const a of live) {
        if (
          store.assignments.some(
            (x) =>
              x !== a && x.userId === a.userId && x.roleId === next.id && x.status === 'active',
          )
        )
          a.status = 'revoked';
        else a.roleId = next.id;
      }
    }
    store.assignments = store.assignments.filter((a) => a.roleId !== id);
    for (const p of store.policies.filter((p) => p.roleIds.includes(id))) {
      p.roleIds = p.roleIds.filter((r) => r !== id);
      // Without a target the policy would suddenly apply to everyone.
      if (!p.roleIds.length && !p.userIds.length) p.status = 'archived';
    }
    store.roles = store.roles.filter((r) => r.id !== id);
    addEvent(store, {
      type: 'Role deleted',
      actor: actor.name,
      target: role.name,
      targetId: id,
      module: 'Roles',
      action: 'delete',
      previous: role.permissions.join(', '),
      next: replacementId ? 'Replaced by ' + replacementId : '',
    });
    return { id };
  });
}

/* Assignments */

function assertMayManage(ctx: Context, userId: string) {
  if (ctx.isSuper) return;
  if (userId === ctx.actor.id) fail(403, 'You cannot change your own role assignments.');
  if (hasSuper(ctx.store, userId, ctx.now))
    fail(403, 'Only a Super Admin can manage a Super Admin account.');
}
function assertMayUseRole(ctx: Context, role: Role) {
  if (role.isSuper && !ctx.isSuper)
    fail(403, 'Only a Super Admin can assign or remove Super Admin.');
  assertCanGrant(ctx, role.permissions, `The role "${role.name}"`);
}
function assertScope(role: Role, scope: RoleAssignment['scope']) {
  if (scope.type === 'all') return;
  if (role.isSuper) fail(422, 'Super Admin cannot be limited to a resource scope.');
  if (!role.permissions.some((k) => permissionMap.get(k)!.scopes.includes(scope.type)))
    fail(
      422,
      `"${role.name}" has no permission that supports this scope, so it would grant nothing.`,
    );
  if (!['assigned_tickets', 'own'].includes(scope.type) && !scope.ids.length)
    fail(422, 'Choose at least one resource for the scope.');
}
function assertDates(startsAt: string, expiresAt: string, now: string) {
  if (expiresAt && (expiresAt <= startsAt || expiresAt <= now))
    fail(422, 'Expiry must be after the start and in the future.');
}

type AssignInput = Omit<s.AssignmentInput, 'preview'>;
function revoke(ctx: Context, a: RoleAssignment, reason: string) {
  const role = find(ctx.store.roles, a.roleId, 'Role');
  assertMayUseRole(ctx, role);
  if (a.userId === ctx.actor.id && role.isSuper && a.userId === bootstrapUserId)
    fail(409, 'The bootstrap Super Admin role cannot be removed.');
  a.status = 'revoked';
  addEvent(ctx.store, {
    type: 'Role removed',
    actor: ctx.actor.name,
    target: find(ctx.store.users, a.userId, 'Admin').name,
    targetId: a.userId,
    module: 'Role Assignment',
    action: 'remove',
    previous: role.name,
    reason,
  });
}
function assignInto(ctx: Context, input: AssignInput) {
  const { store, actor, now } = ctx;
  const startsAt = input.startsAt ? new Date(input.startsAt).toISOString() : now;
  const expiresAt = input.expiresAt ? new Date(input.expiresAt).toISOString() : '';
  assertDates(startsAt, expiresAt, now);
  const roles = input.roleIds.map((id) => find(store.roles, id, 'Role'));
  for (const role of roles) {
    if (role.status !== 'active') fail(422, `"${role.name}" is not active.`);
    assertMayUseRole(ctx, role);
    assertScope(role, input.scope);
  }
  for (const userId of new Set(input.userIds)) {
    const user = find(store.users, userId, 'Admin user');
    assertMayManage(ctx, userId);
    const open = () =>
      store.assignments.filter(
        (a) => a.userId === userId && a.status === 'active' && (!a.expiresAt || a.expiresAt > now),
      );
    if (input.mode === 'replace') {
      if (userId === actor.id && !input.confirm)
        fail(422, 'Confirm that you want to replace your own roles.');
      open().forEach((a) => revoke(ctx, a, input.reason || 'Replaced'));
    }
    for (const role of roles) {
      if (open().some((a) => a.roleId === role.id))
        fail(409, `${user.name} already has "${role.name}".`);
      store.assignments.push({
        id: nextId(store, 'asg'),
        userId,
        roleId: role.id,
        scope: input.scope,
        status: 'active',
        startsAt,
        expiresAt,
        assignedBy: actor.name,
        assignedAt: now,
        reason: input.reason,
      });
      addEvent(store, {
        type: 'Role assigned',
        actor: actor.name,
        target: user.name,
        targetId: userId,
        module: 'Role Assignment',
        action: 'assign',
        next:
          role.name +
          (input.scope.type === 'all'
            ? ''
            : ` (${input.scope.type}: ${input.scope.ids.join(', ')})`),
        reason: input.reason,
      });
    }
  }
}

export function assign(actorId: string, body: unknown) {
  const { preview, ...input } = s.assignmentSchema.parse(body);
  return run(
    actorId,
    (ctx) => {
      const before = new Map(
        input.userIds.map((id) => [id, getEffectivePermissions(ctx.store, id).map((e) => e.key)]),
      );
      assignInto(ctx, input);
      return {
        saved: !preview,
        changes: input.userIds.map((id) => {
          const after = getEffectivePermissions(ctx.store, id).map((e) => e.key);
          return {
            userId: id,
            name: find(ctx.store.users, id, 'Admin user').name,
            gained: after.filter((k) => !before.get(id)!.includes(k)),
            lost: before.get(id)!.filter((k) => !after.includes(k)),
          };
        }),
      };
    },
    preview,
  );
}

const assignmentPatch = z.object({
  scope: s.scopeSchema.optional(),
  expiresAt: z.string().optional(),
  startsAt: z.string().optional(),
  reason: z.string().max(300).optional(),
});
export function updateAssignment(actorId: string, id: string, body: unknown) {
  const patch = assignmentPatch.parse(body);
  return run(actorId, (ctx) => {
    const a = find(ctx.store.assignments, id, 'Assignment');
    if (a.status === 'revoked') fail(409, 'A revoked assignment cannot be changed.');
    assertMayManage(ctx, a.userId);
    const role = find(ctx.store.roles, a.roleId, 'Role');
    assertMayUseRole(ctx, role);
    const scope = patch.scope ?? a.scope;
    const startsAt = patch.startsAt ? new Date(patch.startsAt).toISOString() : a.startsAt;
    const expiresAt =
      patch.expiresAt === undefined
        ? a.expiresAt
        : patch.expiresAt && new Date(patch.expiresAt).toISOString();
    assertScope(role, scope);
    assertDates(startsAt, expiresAt, ctx.now);
    const previous = JSON.stringify({ scope: a.scope, expiresAt: a.expiresAt });
    Object.assign(a, { scope, startsAt, expiresAt });
    addEvent(ctx.store, {
      type: 'Assignment updated',
      actor: ctx.actor.name,
      target: find(ctx.store.users, a.userId, 'Admin').name,
      targetId: a.userId,
      module: 'Role Assignment',
      action: 'update',
      previous,
      next: JSON.stringify({ scope, expiresAt }),
      reason: patch.reason ?? '',
    });
    return { id };
  });
}
export function revokeAssignment(actorId: string, id: string, confirm: boolean) {
  return run(actorId, (ctx) => {
    const a = find(ctx.store.assignments, id, 'Assignment');
    if (a.status === 'revoked') fail(409, 'This assignment is already removed.');
    assertMayManage(ctx, a.userId);
    if (a.userId === ctx.actor.id && !confirm)
      fail(422, 'Confirm that you want to remove your own role.');
    revoke(ctx, a, '');
    return { id };
  });
}

/* Admin users */

function assertEmail(store: AccessStore, email: string, id?: string) {
  if (store.users.some((u) => u.id !== id && u.email.toLowerCase() === email.toLowerCase()))
    fail(409, 'Another admin already uses this email.');
}
export function createUser(actorId: string, body: unknown) {
  const input = s.userSchema.parse(body);
  return run(actorId, ({ store, actor, now }) => {
    assertEmail(store, input.email);
    // A new account holds no role, so it grants nothing until one is assigned.
    const user: AdminAccount = {
      ...input,
      id: nextId(store, 'adm'),
      status: 'ACTIVE',
      lastLoginAt: '',
      createdAt: now,
    };
    store.users.push(user);
    addEvent(store, {
      type: 'Admin account created',
      actor: actor.name,
      target: user.name,
      targetId: user.id,
      module: 'Admin Users',
      action: 'create',
    });
    return { id: user.id };
  });
}
export function updateUser(actorId: string, id: string, body: unknown) {
  const input = s.userSchema.parse(body);
  return run(actorId, (ctx) => {
    const user = find(ctx.store.users, id, 'Admin user');
    if (!ctx.isSuper && hasSuper(ctx.store, id, ctx.now))
      fail(403, 'Only a Super Admin can edit a Super Admin account.');
    assertEmail(ctx.store, input.email, id);
    // The bootstrap sign-in comes from the environment, so its email is fixed.
    if (id === bootstrapUserId && input.email !== user.email)
      fail(403, 'The bootstrap email cannot be changed here.');
    Object.assign(user, input);
    addEvent(ctx.store, {
      type: 'Admin account updated',
      actor: ctx.actor.name,
      target: user.name,
      targetId: id,
      module: 'Admin Users',
      action: 'update',
    });
    return { id };
  });
}
export function setUserStatus(actorId: string, id: string, body: unknown) {
  const input = s.statusSchema.parse(body);
  return run(actorId, (ctx) => {
    const user = find(ctx.store.users, id, 'Admin user');
    if (id === ctx.actor.id) fail(403, 'You cannot change your own account status.');
    if (!ctx.isSuper && hasSuper(ctx.store, id, ctx.now))
      fail(403, 'Only a Super Admin can change a Super Admin account.');
    if (user.status === input.status) fail(409, 'The account already has this status.');
    addEvent(ctx.store, {
      type: 'Admin account status changed',
      actor: ctx.actor.name,
      target: user.name,
      targetId: id,
      module: 'Admin Users',
      action: 'status',
      previous: user.status,
      next: input.status,
      reason: input.reason,
    });
    user.status = input.status;
    return { id };
  });
}

/* Policies */

const policyBody = s.policySchema.and(z.object({ preview: z.boolean().optional() }));
export function savePolicy(actorId: string, body: unknown, id?: string) {
  const { preview, ...input } = policyBody.parse(body);
  return run(
    actorId,
    (ctx) => {
      const { store, actor, now } = ctx;
      const existing = id ? find(store.policies, id, 'Policy') : undefined;
      if (
        store.policies.some(
          (p) =>
            p.id !== id &&
            p.status !== 'archived' &&
            p.name.toLowerCase() === input.name.toLowerCase(),
        )
      )
        fail(409, 'A policy with this name already exists.');
      input.roleIds.forEach((r) => {
        if (find(store.roles, r, 'Role').isSuper)
          fail(422, 'Policies never apply to Super Admin, so do not target that role.');
      });
      input.userIds.forEach((u) => find(store.users, u, 'Admin user'));
      // Allow policies grant access. Deny policies remove it. Both need the actor to hold the permission.
      assertCanGrant(ctx, [...input.permissions, ...(existing?.permissions ?? [])], 'This policy');
      if (input.effect === 'allow' && !ctx.isSuper) {
        const mine = store.assignments
          .filter((a) => a.userId === actor.id && isCurrent(a, now))
          .map((a) => a.roleId);
        if (input.userIds.includes(actor.id) || input.roleIds.some((r) => mine.includes(r)))
          fail(403, 'You cannot write an allow policy that applies to yourself.');
      }
      const users = store.users.filter((u) => !hasSuper(store, u.id, now));
      const snapshot = () =>
        new Map(
          users.map((u) => [u.id, getEffectivePermissions(store, u.id, now).map((e) => e.key)]),
        );
      const before = snapshot();
      const policy: AccessPolicy = {
        ...input,
        id: existing?.id ?? nextId(store, 'pol'),
        createdBy: existing?.createdBy ?? actor.name,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      store.policies = existing
        ? store.policies.map((p) => (p.id === policy.id ? policy : p))
        : [...store.policies, policy];
      const after = snapshot();
      const affected = users.flatMap((u) => {
        const gained = after.get(u.id)!.filter((k) => !before.get(u.id)!.includes(k));
        const lost = before.get(u.id)!.filter((k) => !after.get(u.id)!.includes(k));
        return gained.length || lost.length ? [{ userId: u.id, name: u.name, gained, lost }] : [];
      });
      addEvent(store, {
        type: !existing
          ? 'Access policy created'
          : policy.status === 'disabled' && existing.status === 'active'
            ? 'Access policy disabled'
            : 'Access policy updated',
        actor: actor.name,
        target: policy.name,
        targetId: policy.id,
        module: 'Access Policies',
        action: existing ? 'update' : 'create',
        next: `${policy.effect} ${policy.permissions.join(', ')} (${policy.status})`,
      });
      return { id: policy.id, saved: !preview, changes: affected };
    },
    preview,
  );
}
export function archivePolicy(actorId: string, id: string) {
  return run(actorId, (ctx) => {
    const policy = find(ctx.store.policies, id, 'Policy');
    assertCanGrant(ctx, policy.permissions, 'This policy');
    policy.status = 'archived';
    policy.updatedAt = ctx.now;
    addEvent(ctx.store, {
      type: 'Access policy updated',
      actor: ctx.actor.name,
      target: policy.name,
      targetId: id,
      module: 'Access Policies',
      action: 'archive',
      next: 'archived',
    });
    return { id };
  });
}
