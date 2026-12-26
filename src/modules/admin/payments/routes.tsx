import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Overview = lazy(() => import('./overview/Overview'));
const Transactions = lazy(() => import('./transactions/Transactions'));
const Details = lazy(() => import('./transactions/Details'));
const Methods = lazy(() => import('./methods/Methods'));
const MethodDetails = lazy(() => import('./methods/MethodDetails'));
const MethodEditor = lazy(() => import('./methods/MethodEditor'));
const Pending = lazy(() => import('./pending/Pending'));
const Failed = lazy(() => import('./failed/Failed'));
const Cod = lazy(() => import('./cod/Cod'));
const CodDetails = lazy(() => import('./cod/CodDetails'));
const Wallet = lazy(() => import('./wallet/Wallet'));
const WalletDetails = lazy(() => import('./wallet/WalletDetails'));
const Reconciliation = lazy(() => import('./reconciliation/Reconciliation'));
const CreateBatch = lazy(() => import('./reconciliation/CreateBatch'));
const BatchDetails = lazy(() => import('./reconciliation/BatchDetails'));
const Disputes = lazy(() => import('./disputes/Disputes'));
const CreateDispute = lazy(() => import('./disputes/CreateDispute'));
const DisputeDetails = lazy(() => import('./disputes/DisputeDetails'));
const Reports = lazy(() => import('./reports/Reports'));
const Settings = lazy(() => import('./settings/Settings'));

export const paymentRoutes: RouteObject = {
  path: 'payments',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'transactions', element: <Transactions /> },
    { path: 'transactions/:id', element: <Details /> },
    { path: 'methods', element: <Methods /> },
    { path: 'methods/create', element: <MethodEditor /> },
    { path: 'methods/:id', element: <MethodDetails /> },
    { path: 'methods/:id/edit', element: <MethodEditor /> },
    { path: 'pending', element: <Pending /> },
    { path: 'failed', element: <Failed /> },
    { path: 'cod', element: <Cod /> },
    { path: 'cod/:id', element: <CodDetails /> },
    { path: 'wallet', element: <Wallet /> },
    { path: 'wallet/:id', element: <WalletDetails /> },
    { path: 'reconciliation', element: <Reconciliation /> },
    { path: 'reconciliation/create', element: <CreateBatch /> },
    { path: 'reconciliation/:id', element: <BatchDetails /> },
    { path: 'disputes', element: <Disputes /> },
    { path: 'disputes/create', element: <CreateDispute /> },
    { path: 'disputes/:id', element: <DisputeDetails /> },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
  ],
};
