import { Navigate, Outlet, useOutletContext, useLocation, useSearchParams } from 'react-router-dom';
import { PageSkeleton } from '../components/feedback';
import { useCustomer } from '../stores/customer';
import { safeDestination } from './contracts';
export function CustomerProtectedRoute() {
  const context = useOutletContext();
  const { initialized, session } = useCustomer(),
    l = useLocation();
  if (!initialized) return <PageSkeleton />;
  return session && session.expires > Date.now() ? (
    <Outlet context={context} />
  ) : (
    <Navigate
      replace
      to={'/login?next=' + encodeURIComponent(safeDestination(l.pathname + l.search + l.hash))}
    />
  );
}
export function CustomerGuestRoute() {
  const context = useOutletContext(),
    { initialized, session } = useCustomer(),
    [params] = useSearchParams();
  if (!initialized) return <PageSkeleton />;
  return session && session.expires > Date.now() ? (
    <Navigate replace to={safeDestination(params.get('next'))} />
  ) : (
    <Outlet context={context} />
  );
}
