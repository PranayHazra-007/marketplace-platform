import { isValidElement, type ReactNode } from 'react';
import type { PermissionKey } from '../types';
import { canAccess, canOpen, useAccessStore } from './store';

export type { PermissionKey };

/**
 * For shared controls: `permission` hides an action, and a link child is hidden when its page
 * may not be opened. Before access is loaded only explicit permissions hide anything.
 */
export function useAllowed(permission?: PermissionKey, child?: ReactNode) {
  const to = isValidElement<{ to?: unknown }>(child) ? child.props.to : undefined;
  return useAccessStore((s) => {
    if (permission && !canAccess(s.me, permission)) return false;
    return !(s.me && typeof to === 'string' && to.startsWith('/admin/') && !canOpen(s.me, to));
  });
}
