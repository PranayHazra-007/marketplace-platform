import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';

const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const AdminUserForm = lazy(() => import('./pages/AdminUserForm'));
const AdminUserDetails = lazy(() => import('./pages/AdminUserDetails'));

export const adminUserRoutes: RouteObject = {
  path: 'admin-users',
  children: [
    { index: true, element: <AdminUsers /> },
    { path: 'create', element: <AdminUserForm /> },
    { path: ':userId', element: <AdminUserDetails /> },
    { path: ':userId/edit', element: <AdminUserForm /> },
  ],
};
