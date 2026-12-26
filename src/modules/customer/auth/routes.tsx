import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { CustomerAuthLayout } from '../layouts/Boundaries';
import { CustomerGuestRoute } from './guards';
const Login = lazy(() => import('./pages/Login')),
  Register = lazy(() => import('./pages/Register')),
  Verify = lazy(() => import('./pages/Verify')),
  Locked = lazy(() => import('./pages/Locked'));
export const accountRoute: RouteObject = {
  path: 'account',
  handle: { title: 'My account', layout: 'account' },
  lazy: async () => ({ Component: (await import('./pages/Account')).default }),
};
export const authRoutes: RouteObject = {
  element: <CustomerGuestRoute />,
  children: [
    {
      element: <CustomerAuthLayout />,
      children: [
        { path: 'login', element: <Login />, handle: { title: 'Sign in' } },
        { path: 'register', element: <Register />, handle: { title: 'Create account' } },
        {
          path: 'forgot-password',
          element: <Login forgot />,
          handle: { title: 'Recover password' },
        },
        { path: 'account-locked', element: <Locked />, handle: { title: 'Account unavailable' } },
        ...['verify-email', 'verify-phone', 'reset-password'].map((path) => ({
          path,
          element: <Verify />,
          handle: { title: path === 'reset-password' ? 'Reset password' : 'Verify code' },
        })),
      ],
    },
  ],
};
