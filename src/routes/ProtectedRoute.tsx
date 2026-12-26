import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { AdminRole } from '@/modules/admin/auth/types';
import { useAuthStore } from '@/stores/auth';

export function ProtectedRoute({ roles }: { roles?: readonly AdminRole[] }) {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  // `id` is missing in sessions saved before access control existed.
  if (!user?.id)
    return (
      <Navigate to="/admin/login" state={{ from: location.pathname + location.search }} replace />
    );
  if (user.status !== 'ACTIVE' || (roles && !roles.includes(user.role)))
    return <Navigate to="/403" replace />;
  return <Outlet />;
}
