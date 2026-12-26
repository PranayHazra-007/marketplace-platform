import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { ReportPage } from './components/ReportPage';

const Overview = lazy(() => import('./pages/overview/Overview'));
const CustomReports = lazy(() => import('./pages/custom-reports/CustomReports'));
const CustomReportBuilder = lazy(() => import('./pages/custom-reports/CustomReportBuilder'));
const CustomReportView = lazy(() => import('./pages/custom-reports/CustomReportView'));
const SavedReports = lazy(() => import('./pages/saved-reports/SavedReports'));
const ScheduledReports = lazy(() => import('./pages/scheduled-reports/ScheduledReports'));
const ScheduleForm = lazy(() => import('./pages/scheduled-reports/ScheduleForm'));
const ExportHistory = lazy(() => import('./pages/export-history/ExportHistory'));

export const reportRoutes: RouteObject = {
  path: 'reports',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'sales', element: <ReportPage kind="sales" /> },
    { path: 'revenue-profit', element: <ReportPage kind="revenue-profit" /> },
    { path: 'orders', element: <ReportPage kind="orders" /> },
    { path: 'products', element: <ReportPage kind="products" /> },
    { path: 'inventory', element: <ReportPage kind="inventory" /> },
    { path: 'warehouses', element: <ReportPage kind="warehouses" /> },
    { path: 'customers', element: <ReportPage kind="customers" /> },
    { path: 'sellers', element: <ReportPage kind="sellers" /> },
    { path: 'payments', element: <ReportPage kind="payments" /> },
    { path: 'shipping', element: <ReportPage kind="shipping" /> },
    { path: 'returns-refunds', element: <ReportPage kind="returns-refunds" /> },
    { path: 'marketing', element: <ReportPage kind="marketing" /> },
    { path: 'support', element: <ReportPage kind="support" /> },
    { path: 'taxes', element: <ReportPage kind="taxes" /> },
    { path: 'custom', element: <CustomReports /> },
    { path: 'custom/create', element: <CustomReportBuilder /> },
    { path: 'custom/:reportId', element: <CustomReportView /> },
    { path: 'custom/:reportId/edit', element: <CustomReportBuilder /> },
    { path: 'saved', element: <SavedReports /> },
    { path: 'scheduled', element: <ScheduledReports /> },
    { path: 'scheduled/create', element: <ScheduleForm /> },
    { path: 'scheduled/:scheduleId/edit', element: <ScheduleForm /> },
    { path: 'export-history', element: <ExportHistory /> },
  ],
};
