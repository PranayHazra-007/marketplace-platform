import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { cloneElement, Fragment, useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { ApiError, apiRequest } from '@/services/api/client';
import { useAuthStore } from '@/stores/auth';
import { permissionMap } from '../constants/permissions';
import { canOpen, useAccessStore, useCan, useRole } from '../hooks/store';
import { pageRule } from '../policies/rules';
import type { MyAccess, PermissionKey, ResourceRef } from '../types';

const accessKey = ['access', 'me'];
const accessStorageKey = 'commerce-admin-access-v1';

export function PermissionGate({
  permission,
  context,
  fallback = null,
  children,
}: {
  permission: PermissionKey;
  context?: ResourceRef;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return useCan(permission, context) ? children : fallback;
}

export function PermissionGuard(props: { permission: PermissionKey; context?: ResourceRef; children: ReactNode }) {
  return <PermissionGate {...props} fallback={<ForbiddenPage permission={props.permission} />} />;
}

export function RoleGuard({ role, fallback = null, children }: { role: string; fallback?: ReactNode; children: ReactNode }) {
  return useRole(role) ? children : fallback;
}

/** Keeps the control visible but disabled, and says why. */
export function RestrictedAction({
  permission,
  reason,
  children,
}: {
  permission: PermissionKey;
  reason?: string;
  children: ReactElement<{ disabled?: boolean }>;
}) {
  const allowed = useCan(permission);
  if (allowed) return children;
  const why = reason ?? `Requires ${permissionMap.get(permission)?.name ?? permission}. Ask your administrator.`;
  return (
    <span title={why}>
      {cloneElement(children, { disabled: true })}
      <span className="sr-only">{why}</span>
    </span>
  );
}

const sections = ['/admin/dashboard', '/admin/products', '/admin/categories', '/admin/brands', '/admin/attributes',
  '/admin/inventory/overview', '/admin/warehouses/overview', '/admin/warehouses/list', '/admin/orders/overview',
  '/admin/payments/overview', '/admin/shipping/overview', '/admin/returns-refunds/overview', '/admin/customers/overview',
  '/admin/sellers/overview', '/admin/sellers/list', '/admin/promotions/overview', '/admin/reviews/overview',
  '/admin/customer-support/dashboard', '/admin/customer-support/tickets', '/admin/admin-users',
  '/admin/roles-permissions/overview'];
const firstAccessiblePath = (me: MyAccess | null) => sections.find((p) => canOpen(me, p)) ?? '/admin/profile';

export function ForbiddenPage({ permission }: { permission?: PermissionKey }) {
  const me = useAccessStore((s) => s.me);
  const navigate = useNavigate();
  const definition = permission ? permissionMap.get(permission) : undefined;
  return (
    <section className="surface grid justify-items-center gap-3 px-6 py-12 text-center" role="alert">
      <ShieldAlert size={40} aria-hidden="true" />
      <h1>Access denied</h1>
      <p>
        You do not have permission to open this page
        {definition ? ` in ${definition.module} (needs “${definition.name}”)` : ''}.
      </p>
      <p>Ask an administrator with role assignment access if you need it.</p>
      <p>
        <Button asChild>
          <Link to={firstAccessiblePath(me)}>Go to an authorised page</Link>
        </Button>{' '}
        <Button variant="outline" onClick={() => navigate(-1)}>
          Back
        </Button>
      </p>
    </section>
  );
}

function useAccessQuery() {
  const signedIn = useAuthStore((s) => Boolean(s.user));
  return useQuery({
    queryKey: accessKey,
    queryFn: () => apiRequest<MyAccess>('/admin/auth/me/permissions'),
    enabled: signedIn,
    staleTime: 0,
    refetchInterval: 30_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 2,
  });
}

/**
 * Wraps every admin page. Nothing protected renders until access is known, and a change in access
 * drops cached data and remounts the page, which closes open forms and dialogs.
 */
export function AccessBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const client = useQueryClient();
  const query = useAccessQuery();
  const setUser = useAuthStore((s) => s.setUser);
  const stored = useAccessStore((s) => s.me);
  const me = query.data ?? null;
  const signature = me ? JSON.stringify([me.user.id, me.user.status, me.isSuper, me.effective]) : '';
  const previous = useRef('');
  const expired = query.error instanceof ApiError && query.error.status === 401;

  useEffect(() => {
    useAccessStore.setState({ me });
  }, [me]);
  useEffect(() => {
    if (!signature) return;
    if (previous.current && previous.current !== signature) void client.resetQueries({ queryKey: ['admin'] });
    previous.current = signature;
  }, [signature, client]);
  useEffect(() => {
    if (!expired) return;
    useAccessStore.setState({ me: null });
    client.removeQueries({ queryKey: ['admin'] });
    client.removeQueries({ queryKey: accessKey });
    setUser(null);
  }, [expired, client, setUser]);
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === accessStorageKey) void client.invalidateQueries({ queryKey: accessKey });
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [client]);

  if (query.error && !expired)
    return <ErrorState message="Your permissions could not be loaded." onRetry={() => void query.refetch()} />;
  // `stored` lags one render behind the query. Children read the store, so wait for it.
  if (!me || stored !== me) return <LoadingSkeleton className="route-skeleton" label="Checking access" />;
  if (!canOpen(me, pathname)) {
    if (pathname === '/admin/dashboard' && firstAccessiblePath(me) !== pathname)
      return <Navigate to={firstAccessiblePath(me)} replace />;
    const { permission } = pageRule(pathname);
    return <ForbiddenPage permission={permission && permission !== 'unknown' ? permission : undefined} />;
  }
  return <Fragment key={signature}>{children}</Fragment>;
}
