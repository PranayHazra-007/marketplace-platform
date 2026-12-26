import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const AllNotifications = lazy(() => import('./pages/all-notifications/AllNotifications'));
const NotificationDetails = lazy(() => import('./pages/all-notifications/NotificationDetails'));
const Composer = lazy(() => import('./pages/create-notification/Composer'));
const Announcements = lazy(() => import('./pages/announcements/Announcements'));
const AnnouncementForm = lazy(() => import('./pages/announcements/AnnouncementForm'));
const AnnouncementDetails = lazy(() => import('./pages/announcements/AnnouncementDetails'));
const Templates = lazy(() => import('./pages/templates/Templates'));
const TemplateForm = lazy(() => import('./pages/templates/TemplateForm'));
const TemplateDetails = lazy(() => import('./pages/templates/TemplateDetails'));
const Rules = lazy(() => import('./pages/automated-rules/Rules'));
const RuleForm = lazy(() => import('./pages/automated-rules/RuleForm'));
const RuleDetails = lazy(() => import('./pages/automated-rules/RuleDetails'));
const Segments = lazy(() => import('./pages/audience/Segments'));
const SegmentForm = lazy(() => import('./pages/audience/SegmentForm'));
const SegmentDetails = lazy(() => import('./pages/audience/SegmentDetails'));
const Scheduled = lazy(() => import('./pages/scheduled/Scheduled'));
const DeliveryLogs = lazy(() => import('./pages/delivery-logs/DeliveryLogs'));
const DeliveryDetails = lazy(() => import('./pages/delivery-logs/DeliveryDetails'));
const Analytics = lazy(() => import('./pages/analytics/Analytics'));
const Settings = lazy(() => import('./pages/settings/Settings'));
const Inbox = lazy(() => import('./pages/inbox/Inbox'));

export const notificationRoutes: RouteObject = {
  path: 'notifications',
  children: [
    { index: true, element: <Navigate to="dashboard" replace /> },
    { path: 'dashboard', element: <Dashboard /> },
    { path: 'all', element: <AllNotifications /> },
    { path: 'create', element: <Composer /> },
    { path: 'announcements', element: <Announcements /> },
    { path: 'announcements/create', element: <AnnouncementForm /> },
    { path: 'announcements/:announcementId', element: <AnnouncementDetails /> },
    { path: 'announcements/:announcementId/edit', element: <AnnouncementForm /> },
    { path: 'templates', element: <Templates /> },
    { path: 'templates/create', element: <TemplateForm /> },
    { path: 'templates/:templateId', element: <TemplateDetails /> },
    { path: 'templates/:templateId/edit', element: <TemplateForm /> },
    { path: 'automated-rules', element: <Rules /> },
    { path: 'automated-rules/create', element: <RuleForm /> },
    { path: 'automated-rules/:ruleId', element: <RuleDetails /> },
    { path: 'automated-rules/:ruleId/edit', element: <RuleForm /> },
    { path: 'audience', element: <Segments /> },
    { path: 'audience/create', element: <SegmentForm /> },
    { path: 'audience/:segmentId', element: <SegmentDetails /> },
    { path: 'audience/:segmentId/edit', element: <SegmentForm /> },
    { path: 'scheduled', element: <Scheduled /> },
    { path: 'delivery-logs', element: <DeliveryLogs /> },
    { path: 'delivery-logs/:deliveryId', element: <DeliveryDetails /> },
    { path: 'analytics', element: <Analytics /> },
    { path: 'settings', element: <Settings /> },
    { path: 'inbox', element: <Inbox /> },
    { path: ':notificationId', element: <NotificationDetails /> },
    { path: ':notificationId/edit', element: <Composer /> },
  ],
};
