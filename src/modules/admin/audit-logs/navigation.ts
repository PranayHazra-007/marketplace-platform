import { Activity, Banknote, Download, KeyRound, LayoutDashboard, LogIn, ServerCog, Settings2 } from 'lucide-react';

const item = (label: string, path: string, icon: typeof Activity) => ({ label, slug: 'audit-logs/' + path, icon, implemented: true });
export const auditNavigation = [
  item('Audit Overview', 'overview', LayoutDashboard),
  item('All Activity Logs', 'activities', Activity),
  item('Authentication Logs', 'authentication', LogIn),
  item('Access Control Logs', 'access-control', KeyRound),
  item('Financial Activity Logs', 'financial', Banknote),
  item('Configuration Logs', 'configuration', Settings2),
  item('System & Error Logs', 'system', ServerCog),
  item('Export History', 'exports', Download),
];
