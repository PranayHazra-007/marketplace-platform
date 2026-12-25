import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';

export function HomeRedirect() {
  const user = useAuthStore((state) => state.user);
  return <Navigate to={user ? '/admin/dashboard' : '/admin/login'} replace />;
}
