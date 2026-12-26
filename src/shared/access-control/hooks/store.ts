import { create } from 'zustand';
import { permissionMap } from '../constants/permissions';
import { pageRule } from '../policies/rules';
import type { MyAccess, PermissionKey, ResourceRef } from '../types';
import { covers } from '../utils/evaluate';

/** The current session's access, as last reported by the service. Never persisted. */
export const useAccessStore = create<{ me: MyAccess | null }>(() => ({ me: null }));

export function canAccess(me: MyAccess | null, permission: PermissionKey, resource?: ResourceRef) {
  const found = me?.effective.find((e) => e.key === permission);
  return Boolean(found && found.scopes.some((s) => covers(s, resource, me!.user)));
}
const unscoped = (me: MyAccess, permission: PermissionKey) =>
  Boolean(me.effective.find((e) => e.key === permission)?.scopes.some((s) => s.type === 'all'));

export function canOpen(me: MyAccess | null, path: string) {
  if (!me) return false;
  const rule = pageRule(path.split('?')[0]);
  if (rule.permission === null) return true;
  if (me.isSuper) return true;
  if (rule.permission === 'unknown') return false;
  return canAccess(me, rule.permission, rule.resource) && (rule.scoped || unscoped(me, rule.permission));
}

/** Export needs the module's export permission, where the module has one. */
export function canExport(me: MyAccess | null, path: string) {
  const { permission } = pageRule(path);
  if (!permission || permission === 'unknown') return true;
  const key = permission.slice(0, permission.lastIndexOf('.')) + '.export';
  return !permissionMap.has(key) || canAccess(me, key as PermissionKey);
}

/** Verbs in row menu labels, matched in order. Anything that is not clearly read-only needs a write action. */
const menuVerbs: [RegExp, string[]][] = [
  [/^(view|open|track|show|profile|details|history|print|download invoice)/i, []],
  [/export|download/i, ['export']],
  [/delete/i, ['delete']],
  [/approve/i, ['approve']],
  [/reject/i, ['reject']],
  [/suspend|block|reinstate/i, ['suspend']],
  [/publish/i, ['publish']],
  [/reconcile|match|remit/i, ['reconcile']],
  [/assign/i, ['assign']],
  [/cancel/i, ['cancel']],
  [/duplicate|create|add/i, ['create']],
];

/** Hides row-menu commands in the module of the current page. The mock service enforces the real rule. */
export function canRunMenu(me: MyAccess | null, path: string, label: string) {
  // These modules decide for themselves which entries to offer.
  if (/^\/admin\/(roles-permissions|admin-users|settings|audit-logs|notifications|cms)(\/|$)/.test(path)) return true;
  const { permission } = pageRule(path);
  if (!me || me.isSuper || !permission || permission === 'unknown') return true;
  const prefix = permission.slice(0, permission.lastIndexOf('.'));
  const actions = menuVerbs.find(([pattern]) => pattern.test(label))?.[1] ?? ['update'];
  if (!actions.length) return true;
  const key = [...actions, 'manage', 'update'].map((a) => `${prefix}.${a}`).find((k) => permissionMap.has(k));
  return !key || canAccess(me, key as PermissionKey);
}

export const useCan = (permission: PermissionKey, resource?: ResourceRef) =>
  useAccessStore((s) => canAccess(s.me, permission, resource));
export const useCanOpen = () => {
  const me = useAccessStore((s) => s.me);
  return (path: string) => canOpen(me, path);
};
export function usePermissions() {
  const me = useAccessStore((s) => s.me);
  return {
    hasPermission: (p: PermissionKey) => canAccess(me, p),
    hasAnyPermission: (list: PermissionKey[]) => list.some((p) => canAccess(me, p)),
    hasAllPermissions: (list: PermissionKey[]) => list.every((p) => canAccess(me, p)),
    hasRole: (key: string) => Boolean(me?.roles.some((r) => r.key === key)),
  };
}
export const useRole = (key: string) => useAccessStore((s) => Boolean(s.me?.roles.some((r) => r.key === key)));
export const useEffectivePermissions = () => useAccessStore((s) => s.me?.effective) ?? [];
export const useAccessibleModules = () => [
  ...new Set(useEffectivePermissions().map((e) => permissionMap.get(e.key)!.module)),
];
export function useResourceAccess(permission: PermissionKey) {
  const me = useAccessStore((s) => s.me);
  return (resource: ResourceRef) => canAccess(me, permission, resource);
}
export const useAuth = () => {
  const me = useAccessStore((s) => s.me);
  return { user: me?.user ?? null, roles: me?.roles ?? [], isSuper: Boolean(me?.isSuper) };
};
