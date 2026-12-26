import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { SupportError } from './components/SupportError';

const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Tickets = lazy(() => import('./pages/tickets/Tickets'));
const TicketForm = lazy(() => import('./pages/tickets/TicketForm'));
const TicketDetails = lazy(() => import('./pages/tickets/TicketDetails'));
const Complaints = lazy(() => import('./pages/complaints/Complaints'));
const SellerDisputes = lazy(() => import('./pages/seller-disputes/SellerDisputes'));
const OrderIssues = lazy(() => import('./pages/order-issues/OrderIssues'));
const PaymentIssues = lazy(() => import('./pages/payment-issues/PaymentIssues'));
const RefundIssues = lazy(() => import('./pages/refund-issues/RefundIssues'));
const Agents = lazy(() => import('./pages/agents/Agents'));
const AgentDetails = lazy(() => import('./pages/agents/AgentDetails'));
const Escalations = lazy(() => import('./pages/escalations/Escalations'));
const Articles = lazy(() => import('./pages/knowledge-base/Articles'));
const ArticleEditor = lazy(() => import('./pages/knowledge-base/ArticleEditor'));
const ArticleDetails = lazy(() => import('./pages/knowledge-base/ArticleDetails'));
const Reports = lazy(() => import('./pages/reports/Reports'));
const Settings = lazy(() => import('./pages/settings/Settings'));

export const supportRoutes: RouteObject = {
  path: 'customer-support',
  errorElement: <SupportError />,
  children: [
    { index: true, element: <Navigate to="dashboard" replace /> },
    { path: 'dashboard', element: <Dashboard /> },
    { path: 'tickets', element: <Tickets /> },
    { path: 'tickets/create', element: <TicketForm /> },
    { path: 'tickets/:ticketId', element: <TicketDetails /> },
    { path: 'tickets/:ticketId/edit', element: <TicketForm /> },
    { path: 'complaints', element: <Complaints /> },
    { path: 'seller-disputes', element: <SellerDisputes /> },
    { path: 'order-issues', element: <OrderIssues /> },
    { path: 'payment-issues', element: <PaymentIssues /> },
    { path: 'refund-issues', element: <RefundIssues /> },
    { path: 'agents', element: <Agents /> },
    { path: 'agents/:agentId', element: <AgentDetails /> },
    { path: 'escalations', element: <Escalations /> },
    { path: 'knowledge-base', element: <Articles /> },
    { path: 'knowledge-base/create', element: <ArticleEditor /> },
    { path: 'knowledge-base/:articleId', element: <ArticleDetails /> },
    { path: 'knowledge-base/:articleId/edit', element: <ArticleEditor /> },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
  ],
};
