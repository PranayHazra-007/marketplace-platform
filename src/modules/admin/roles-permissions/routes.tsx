import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';

const Overview = lazy(() => import('./pages/overview/Overview'));
const RolesList = lazy(() => import('./pages/roles/RolesList'));
const RoleDetails = lazy(() => import('./pages/roles/RoleDetails'));
const RoleEditor = lazy(() => import('./pages/create-role/RoleEditor'));
const Permissions = lazy(() => import('./pages/permissions/Permissions'));
const Assignments = lazy(() => import('./pages/assignments/Assignments'));
const UserAssignments = lazy(() => import('./pages/assignments/UserAssignments'));
const Policies = lazy(() => import('./pages/policies/Policies'));
const PolicyEditor = lazy(() => import('./pages/policies/PolicyEditor'));
const Simulator = lazy(() => import('./pages/simulator/Simulator'));
const History = lazy(() => import('./pages/history/History'));

export const rolesPermissionsRoutes: RouteObject = {
  path: 'roles-permissions',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'roles', element: <RolesList /> },
    { path: 'roles/create', element: <RoleEditor /> },
    { path: 'roles/:roleId', element: <RoleDetails /> },
    { path: 'roles/:roleId/edit', element: <RoleEditor /> },
    { path: 'permissions', element: <Permissions /> },
    { path: 'assignments', element: <Assignments /> },
    { path: 'assignments/:userId', element: <UserAssignments /> },
    { path: 'policies', element: <Policies /> },
    { path: 'policies/create', element: <PolicyEditor /> },
    { path: 'policies/:policyId/edit', element: <PolicyEditor /> },
    { path: 'simulator', element: <Simulator /> },
    { path: 'history', element: <History /> },
  ],
};
