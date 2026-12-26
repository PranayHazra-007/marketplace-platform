import { FlaskConical, FileClock, KeyRound, LayoutDashboard, ListChecks, PlusCircle, ShieldCheck, UserCheck } from 'lucide-react';

export const rolesPermissionsNavigation = [
  { label: 'Access Overview', slug: 'roles-permissions/overview', icon: LayoutDashboard, implemented: true },
  { label: 'All Roles', slug: 'roles-permissions/roles', icon: ShieldCheck, implemented: true },
  { label: 'Create Role', slug: 'roles-permissions/roles/create', icon: PlusCircle, implemented: true },
  { label: 'Permission Management', slug: 'roles-permissions/permissions', icon: KeyRound, implemented: true },
  { label: 'Role Assignment', slug: 'roles-permissions/assignments', icon: UserCheck, implemented: true },
  { label: 'Access Policies', slug: 'roles-permissions/policies', icon: ListChecks, implemented: true },
  { label: 'Access Simulator', slug: 'roles-permissions/simulator', icon: FlaskConical, implemented: true },
  { label: 'Access History', slug: 'roles-permissions/history', icon: FileClock, implemented: true },
];
