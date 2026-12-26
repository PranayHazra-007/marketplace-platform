import type { Permission, PermissionAction, PermissionRiskLevel, ScopeType } from '../types';

type Def = {
  group: string;
  module: string;
  sub?: string;
  actions: readonly PermissionAction[];
  scopes?: ScopeType[];
  /** The module has no screens yet. Its permissions are contracts for a later phase. */
  planned?: boolean;
};

/** The registry is owned by the application. Administrators combine these keys but cannot invent new ones. */
const table = {
  dashboard: { group: 'Overview', module: 'Dashboard', actions: ['view', 'export'] },
  'catalog.products': { group: 'Catalog', module: 'Catalog', sub: 'Products', actions: ['view', 'create', 'update', 'delete', 'approve', 'reject', 'publish', 'export'] },
  'catalog.categories': { group: 'Catalog', module: 'Catalog', sub: 'Categories', actions: ['view', 'create', 'update', 'delete', 'export'] },
  'catalog.brands': { group: 'Catalog', module: 'Catalog', sub: 'Brands', actions: ['view', 'create', 'update', 'delete', 'export'] },
  'catalog.attributes': { group: 'Catalog', module: 'Catalog', sub: 'Attributes & Variants', actions: ['view', 'create', 'update', 'delete', 'export'] },
  inventory: { group: 'Inventory', module: 'Inventory', actions: ['view', 'create', 'update', 'adjust', 'transfer', 'export', 'manage'] },
  warehouses: { group: 'Warehouses', module: 'Warehouses', actions: ['view', 'create', 'update', 'delete', 'transfer', 'approve', 'manage', 'export'], scopes: ['all', 'assigned_warehouses', 'selected'] },
  orders: { group: 'Sales', module: 'Orders', actions: ['view', 'create', 'update', 'confirm', 'cancel', 'export', 'manage'] },
  invoices: { group: 'Sales', module: 'Invoices', actions: ['view', 'export'], planned: true },
  payments: { group: 'Payments', module: 'Payments', actions: ['view', 'create', 'update', 'reconcile', 'export', 'manage'] },
  shipping: { group: 'Shipping', module: 'Shipping', actions: ['view', 'create', 'update', 'assign', 'cancel', 'export', 'manage'] },
  'delivery-agents': { group: 'Shipping', module: 'Delivery Agents', actions: ['view', 'create', 'update', 'assign'], planned: true },
  returns: { group: 'Returns and Refunds', module: 'Returns', actions: ['view', 'create', 'update', 'approve', 'reject', 'export', 'manage'] },
  refunds: { group: 'Returns and Refunds', module: 'Refunds', actions: ['view', 'approve', 'reject', 'process', 'export'] },
  customers: { group: 'User Management', module: 'Customers', actions: ['view', 'create', 'update', 'delete', 'suspend', 'export', 'manage'] },
  sellers: { group: 'User Management', module: 'Sellers', actions: ['view', 'create', 'update', 'approve', 'reject', 'suspend', 'manage', 'export'], scopes: ['all', 'assigned_sellers', 'selected'] },
  settlements: { group: 'User Management', module: 'Settlements', actions: ['view', 'process', 'export'], planned: true },
  promotions: { group: 'Marketing', module: 'Coupons & Discounts', actions: ['view', 'create', 'update', 'publish', 'delete', 'export', 'manage'] },
  reviews: { group: 'Marketing', module: 'Reviews & Ratings', actions: ['view', 'update', 'approve', 'reject', 'delete', 'export', 'manage'] },
  cms: { group: 'Marketing', module: 'CMS & Banners', actions: ['view', 'create', 'update', 'publish', 'delete', 'manage'] },
  support: { group: 'Support', module: 'Customer Support', actions: ['view', 'create', 'update', 'reply', 'assign', 'escalate', 'resolve', 'export', 'manage'], scopes: ['all', 'assigned_tickets', 'own'] },
  notifications: { group: 'Notifications', module: 'Notifications', actions: ['view', 'send', 'manage'] },
  reports: { group: 'Reports and Analytics', module: 'Reports & Analytics', actions: ['view', 'export', 'schedule'], planned: true },
  'users.admin': { group: 'Access Control', module: 'Admin Users', actions: ['view', 'create', 'update', 'suspend', 'export'] },
  roles: { group: 'Access Control', module: 'Roles', actions: ['view', 'create', 'update', 'delete', 'assign', 'export'] },
  permissions: { group: 'Access Control', module: 'Permissions', actions: ['view', 'manage'] },
  'access-policies': { group: 'Access Control', module: 'Access Policies', actions: ['view', 'manage'] },
  'access-history': { group: 'Access Control', module: 'Access History', actions: ['view', 'export'] },
  settings: { group: 'System', module: 'System Settings', actions: ['view', 'update'] },
  'settings.general': { group: 'System', module: 'System Settings', sub: 'General', actions: ['update'] },
  'settings.business': { group: 'System', module: 'System Settings', sub: 'Business', actions: ['update'] },
  'settings.localization': { group: 'System', module: 'System Settings', sub: 'Localization', actions: ['update'] },
  'settings.commission': { group: 'System', module: 'System Settings', sub: 'Commission', actions: ['update'] },
  'settings.tax': { group: 'System', module: 'System Settings', sub: 'Tax', actions: ['update'] },
  'settings.payment': { group: 'System', module: 'System Settings', sub: 'Payment', actions: ['update'] },
  'settings.shipping': { group: 'System', module: 'System Settings', sub: 'Shipping', actions: ['update'] },
  'settings.orders': { group: 'System', module: 'System Settings', sub: 'Orders', actions: ['update'] },
  'settings.returns': { group: 'System', module: 'System Settings', sub: 'Returns', actions: ['update'] },
  'settings.sellers': { group: 'System', module: 'System Settings', sub: 'Sellers', actions: ['update'] },
  'settings.customers': { group: 'System', module: 'System Settings', sub: 'Customers', actions: ['update'] },
  'settings.security': { group: 'System', module: 'System Settings', sub: 'Security', actions: ['update'] },
  'settings.integrations': { group: 'System', module: 'System Settings', sub: 'Integrations', actions: ['manage'] },
  'settings.legal': { group: 'System', module: 'System Settings', sub: 'Legal policies', actions: ['manage'] },
  'settings.maintenance': { group: 'System', module: 'System Settings', sub: 'Maintenance', actions: ['manage'] },
  'settings.system': { group: 'System', module: 'System Settings', sub: 'System information', actions: ['view'] },
  'settings.backup': { group: 'System', module: 'System Settings', sub: 'Backup', actions: ['export', 'manage'] },
  'audit-logs': { group: 'System', module: 'Audit Logs', actions: ['view', 'export'] },
  'audit-logs.authentication': { group: 'System', module: 'Audit Logs', sub: 'Authentication', actions: ['view'] },
  'audit-logs.access-control': { group: 'System', module: 'Audit Logs', sub: 'Access control', actions: ['view'] },
  'audit-logs.financial': { group: 'System', module: 'Audit Logs', sub: 'Financial', actions: ['view'] },
  'audit-logs.configuration': { group: 'System', module: 'Audit Logs', sub: 'Configuration', actions: ['view'] },
  'audit-logs.system': { group: 'System', module: 'Audit Logs', sub: 'System and errors', actions: ['view'] },
} as const satisfies Record<string, Def>;

type Table = typeof table;
export type PermissionModule = keyof Table;
export type PermissionKey = {
  [M in PermissionModule]: `${M}.${Table[M]['actions'][number]}`;
}[PermissionModule];

const critical = new Set<string>([
  'users.admin.create', 'users.admin.update', 'users.admin.suspend', 'roles.create', 'roles.update',
  'roles.delete', 'roles.assign', 'permissions.manage', 'access-policies.manage', 'refunds.process',
  'settings.security.update', 'settings.backup.manage', 'settings.maintenance.manage',
]);
const high: PermissionAction[] = ['delete', 'approve', 'reconcile', 'process', 'suspend', 'adjust', 'manage', 'send'];
const riskOf = (key: string, action: PermissionAction): PermissionRiskLevel =>
  critical.has(key) ? 'critical' : high.includes(action) ? 'high' : action === 'view' ? 'low' : 'medium';

export const actionLabels: Record<PermissionAction, string> = {
  view: 'View', create: 'Create', update: 'Update', delete: 'Delete', export: 'Export', manage: 'Manage',
  approve: 'Approve', reject: 'Reject', publish: 'Publish / unpublish', assign: 'Assign', suspend: 'Suspend / restore',
  cancel: 'Cancel', confirm: 'Confirm', reconcile: 'Reconcile', process: 'Process', adjust: 'Adjust stock',
  transfer: 'Transfer stock', send: 'Send', schedule: 'Schedule', escalate: 'Escalate', resolve: 'Resolve', reply: 'Reply',
};

/** Extra dependencies beyond "every action needs view on the same module". */
const extra: Partial<Record<PermissionKey, PermissionKey[]>> = {
  'roles.assign': ['users.admin.view'],
  'refunds.view': ['returns.view'],
};

export const permissions: Permission[] = (Object.entries(table) as [PermissionModule, Def][]).flatMap(
  ([prefix, def]) =>
    def.actions.map((action) => {
      const key = `${prefix}.${action}` as PermissionKey;
      const subject = def.sub ?? def.module;
      return {
        key,
        name: `${actionLabels[action]} ${subject}`,
        description: `${actionLabels[action]} in ${subject}.` + (def.planned ? ' Reserved for a module that is not built yet.' : ''),
        group: def.group,
        module: def.module,
        submodule: def.sub,
        action,
        risk: riskOf(key, action),
        scopes: def.scopes ?? ['all'],
        dependencies: [
          ...(action !== 'view' && (def.actions as readonly string[]).includes('view') ? [`${prefix}.view` as PermissionKey] : []),
          ...(extra[key] ?? []),
          // System sub-permissions also need the parent page.
          ...(/^(settings|audit-logs)\./.test(prefix) ? [`${prefix.split('.')[0]}.view` as PermissionKey] : []),
        ],
        status: 'active' as const,
      };
    }),
);
export const permissionKeys = permissions.map((p) => p.key);
export const permissionMap = new Map<string, Permission>(permissions.map((p) => [p.key, p]));
export const groups = [...new Set(permissions.map((p) => p.group))];
export const isPermission = (key: string): key is PermissionKey => permissionMap.has(key);
export const moduleHas = (prefix: string, action: string) => permissionMap.has(`${prefix}.${action}`);
/** Keys added by their dependencies. */
export function withDependencies(keys: readonly PermissionKey[]): PermissionKey[] {
  const out = new Set<PermissionKey>();
  const add = (k: PermissionKey) => {
    if (out.has(k)) return;
    out.add(k);
    permissionMap.get(k)?.dependencies.forEach(add);
  };
  keys.forEach(add);
  return [...out];
}
export const missingDependencies = (keys: readonly PermissionKey[]) =>
  withDependencies(keys).filter((k) => !keys.includes(k));
