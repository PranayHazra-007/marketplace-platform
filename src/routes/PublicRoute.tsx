import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';

export function PublicRoute() {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  const from: unknown = location.state?.from;
  const target =
    typeof from === 'string' && from.startsWith('/admin/') && from !== '/admin/login'
      ? from
      : '/admin/dashboard';
  return user?.id ? <Navigate to={user.status === 'ACTIVE' ? target : '/403'} replace /> : <Outlet />;
}
