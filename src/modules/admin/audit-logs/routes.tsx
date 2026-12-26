import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import type { AuditCategory } from '@/shared/audit/log';

const Overview = lazy(() => import('./pages/Overview'));
const Events = lazy(() => import('./pages/Events'));
const Detail = lazy(() => import('./pages/Detail'));
const Exports = lazy(() => import('./pages/Exports'));

const list = (path: string, title: string, description: string, category?: AuditCategory) => ({
  path,
  element: <Events key={path} title={title} description={description} category={category} />,
});

export const auditRoutes: RouteObject = {
  path: 'audit-logs',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    list('activities', 'All Activity Logs', 'Every audit event you may read.'),
    { path: 'activities/:eventId', element: <Detail /> },
    list('authentication', 'Authentication Logs', 'Mock sign-ins, sign-outs, expiry and lockouts. No IP or device data exists.', 'authentication'),
    list('access-control', 'Access Control Logs', 'Read from the Roles & Permissions access history.', 'access-control'),
    list('financial', 'Financial Activity Logs', 'Payment, refund and commission activity. Read-only.', 'financial'),
    list('configuration', 'Configuration Logs', 'Settings changes with previous and new values.', 'configuration'),
    list('system', 'System & Error Logs', 'Mock service failures, backups, maintenance and page errors. Not server monitoring.', 'system'),
    { path: 'exports', element: <Exports /> },
  ],
};
