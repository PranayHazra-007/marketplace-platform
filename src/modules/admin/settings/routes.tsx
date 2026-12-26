import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { groups } from '@/shared/configuration/groups';

const GroupPage = lazy(() => import('./pages/GroupPage'));
const Commission = lazy(() => import('./pages/Commission'));
const Integrations = lazy(() => import('./pages/Integrations'));
const Legal = lazy(() => import('./pages/Legal'));
const System = lazy(() => import('./pages/System'));
const Backup = lazy(() => import('./pages/Backup'));

const custom = { commission: <Commission />, integrations: <Integrations />, legal: <Legal /> };

export const settingsRoutes: RouteObject = {
  path: 'settings',
  children: [
    { index: true, element: <Navigate to="general" replace /> },
    ...groups.map((g) => ({ path: g.id, element: custom[g.id as keyof typeof custom] ?? <GroupPage key={g.id} id={g.id} /> })),
    { path: 'system-information', element: <System /> },
    { path: 'backup-restore', element: <Backup /> },
  ],
};
