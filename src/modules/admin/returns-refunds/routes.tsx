import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Overview = lazy(() => import('./overview/Overview'));
const Requests = lazy(() => import('./requests/Requests'));
const CreateReturn = lazy(() => import('./requests/Create'));
const ReturnDetails = lazy(() => import('./requests/Details'));
const Approvals = lazy(() => import('./approvals/Approvals'));
const ApprovalDetails = lazy(() => import('./approvals/ApprovalDetails'));
const Pickups = lazy(() => import('./reverse-pickups/Pickups'));
const PickupDetails = lazy(() => import('./reverse-pickups/PickupDetails'));
const Inspections = lazy(() => import('./inspections/Inspections'));
const InspectionDetails = lazy(() => import('./inspections/InspectionDetails'));
const Replacements = lazy(() => import('./replacements/Replacements'));
const ReplacementDetails = lazy(() => import('./replacements/ReplacementDetails'));
const RefundRequests = lazy(() => import('./refund-requests/RefundRequests'));
const RefundDetails = lazy(() => import('./refund-requests/RefundDetails'));
const Transactions = lazy(() => import('./refund-transactions/Transactions'));
const TransactionDetails = lazy(() => import('./refund-transactions/TransactionDetails'));
const Adjustments = lazy(() => import('./seller-adjustments/Adjustments'));
const AdjustmentDetails = lazy(() => import('./seller-adjustments/AdjustmentDetails'));
const Disputes = lazy(() => import('./disputes/Disputes'));
const CreateDispute = lazy(() => import('./disputes/CreateDispute'));
const DisputeDetails = lazy(() => import('./disputes/DisputeDetails'));
const Reports = lazy(() => import('./reports/Reports'));
const Policies = lazy(() => import('./policies/Policies'));
const PolicyEditor = lazy(() => import('./policies/PolicyEditor'));
const PolicyDetails = lazy(() => import('./policies/PolicyDetails'));
const Settings = lazy(() => import('./settings/Settings'));

export const returnRoutes: RouteObject = {
  path: 'returns-refunds',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'requests', element: <Requests /> },
    { path: 'requests/create', element: <CreateReturn /> },
    { path: 'requests/:id', element: <ReturnDetails /> },
    { path: 'approvals', element: <Approvals /> },
    { path: 'approvals/:id', element: <ApprovalDetails /> },
    { path: 'reverse-pickups', element: <Pickups /> },
    { path: 'reverse-pickups/:id', element: <PickupDetails /> },
    { path: 'inspections', element: <Inspections /> },
    { path: 'inspections/:id', element: <InspectionDetails /> },
    { path: 'replacements', element: <Replacements /> },
    { path: 'replacements/:id', element: <ReplacementDetails /> },
    { path: 'refund-requests', element: <RefundRequests /> },
    { path: 'refund-requests/:id', element: <RefundDetails /> },
    { path: 'refund-transactions', element: <Transactions /> },
    { path: 'refund-transactions/:id', element: <TransactionDetails /> },
    { path: 'seller-adjustments', element: <Adjustments /> },
    { path: 'seller-adjustments/:id', element: <AdjustmentDetails /> },
    { path: 'disputes', element: <Disputes /> },
    { path: 'disputes/create', element: <CreateDispute /> },
    { path: 'disputes/:id', element: <DisputeDetails /> },
    { path: 'reports', element: <Reports /> },
    { path: 'policies', element: <Policies /> },
    { path: 'policies/create', element: <PolicyEditor /> },
    { path: 'policies/:id', element: <PolicyDetails /> },
    { path: 'policies/:id/edit', element: <PolicyEditor /> },
    { path: 'settings', element: <Settings /> },
  ],
};
