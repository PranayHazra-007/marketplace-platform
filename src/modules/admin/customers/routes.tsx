import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Overview = lazy(() => import('./overview/Overview'));
const List = lazy(() => import('./management/List'));
const Groups = lazy(() => import('./groups/Groups'));
const Segments = lazy(() => import('./segments/Segments'));
const Addresses = lazy(() => import('./addresses/Addresses'));
const Purchases = lazy(() => import('./purchase-history/Purchases'));
const Wallet = lazy(() => import('./wallet-rewards/Wallet'));
const Activity = lazy(() => import('./activity/Activity'));
const Reports = lazy(() => import('./reports/Reports'));
const Settings = lazy(() => import('./settings/Settings'));
const Profile = lazy(() => import('./management/Profile'));
const Editor = lazy(() => import('./management/Editor'));
export const customerRoutes: RouteObject = {
  path: 'customers',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'list', element: <List /> },
    { path: 'groups', element: <Groups /> },
    { path: 'segments', element: <Segments /> },
    { path: 'addresses/:id?', element: <Addresses /> },
    { path: 'purchase-history/:customerId?', element: <Purchases /> },
    { path: 'wallet-rewards/:customerId?', element: <Wallet /> },
    { path: 'activity/:customerId?', element: <Activity /> },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
    { path: 'list/create', element: <Editor /> },
    { path: 'list/:id/edit', element: <Editor /> },
    { path: 'list/:id', element: <Profile /> },
    ...['/create', '/:id', '/:id/edit'].flatMap((s) => [
      { path: 'groups' + s, element: <Groups /> },
      { path: 'segments' + s, element: <Segments /> },
    ]),
  ],
};
