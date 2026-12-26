import { permissionKeys, permissions, withDependencies, type PermissionKey } from './permissions';

export const superRoleId = 'role-super-admin';

/** `prefix:a,b,c`. `*` expands now, into explicit keys that are stored on the role. */
function grant(...specs: string[]): PermissionKey[] {
  return withDependencies(
    specs.flatMap((spec) => {
      const [prefix, list] = spec.split(':');
      const actions = list.split(',');
      const keys = permissions.filter(
        (p) => p.key === `${prefix}.${p.action}` && (list === '*' || actions.includes(p.action)),
      );
      if (keys.length !== (list === '*' ? keys.length : actions.length) || !keys.length)
        throw new Error('Unknown permission in role template: ' + spec);
      return keys.map((p) => p.key);
    }),
  );
}
const everyView = permissionKeys.filter(
  (k) => k.endsWith('.view') && !/^(permissions|access-policies|users\.admin|roles|settings)\./.test(k),
);

export type RoleTemplate = { id: string; key: string; name: string; description: string; color: string; permissions: PermissionKey[] };
const role = (key: string, name: string, color: string, description: string, keys: PermissionKey[]): RoleTemplate => ({
  id: 'role-' + key.replaceAll('_', '-'),
  key,
  name,
  color,
  description,
  permissions: keys,
});

export const systemRoles: RoleTemplate[] = [
  role('super_admin', 'Super Admin', '#dc2626', 'Complete administrative access. Protected.', []),
  role('platform_admin', 'Platform Admin', '#7c3aed', 'Runs routine marketplace operations. Cannot manage access control.', [
    ...grant(
      'dashboard:view,export', 'catalog.products:view,create,update,approve,reject,publish,export',
      'catalog.categories:view,create,update,export', 'catalog.brands:view,create,update,export',
      'catalog.attributes:view,create,update,export', 'inventory:view,create,update,export',
      'warehouses:view,create,update,export', 'orders:view,update,confirm,cancel,export',
      'payments:view,export', 'shipping:view,update,assign,export', 'returns:view,update,approve,reject,export',
      'refunds:view', 'customers:view,update,export', 'sellers:view,update,approve,reject,export',
      'promotions:view,create,update,publish,export', 'reviews:view,update,approve,reject',
      'cms:view,create,update,publish', 'support:view,update,assign,export', 'notifications:view',
      'users.admin:view', 'roles:view',
    ),
  ]),
  role('catalog_manager', 'Catalog Manager', '#2563eb', 'Products, categories, brands, attributes and approvals.', grant(
    'dashboard:view', 'catalog.products:*', 'catalog.categories:*', 'catalog.brands:*', 'catalog.attributes:*',
  )),
  role('inventory_manager', 'Inventory Manager', '#0891b2', 'Stock levels, adjustments, movements and stock reports.', grant(
    'dashboard:view', 'inventory:*', 'catalog.products:view', 'catalog.categories:view', 'catalog.brands:view', 'warehouses:view',
  )),
  role('warehouse_manager', 'Warehouse Manager', '#0d9488', 'Assigned warehouses, their stock and transfers.', grant(
    'warehouses:view,update,transfer,export', 'inventory:view,export',
  )),
  role('seller_manager', 'Seller Manager', '#16a34a', 'Seller onboarding, verification and accounts.', grant(
    'sellers:view,create,update,approve,reject,suspend,export', 'catalog.categories:view', 'catalog.brands:view', 'warehouses:view',
  )),
  role('customer_manager', 'Customer Manager', '#65a30d', 'Customers, groups and account status.', grant(
    'customers:view,create,update,suspend,export',
  )),
  role('order_manager', 'Order Manager', '#ca8a04', 'Order processing and fulfilment coordination.', grant(
    'dashboard:view', 'orders:view,create,update,confirm,cancel,export', 'shipping:view', 'customers:view',
  )),
  role('finance_manager', 'Finance Manager', '#ea580c', 'Payments, refunds and financial reporting.', grant(
    'dashboard:view,export', 'payments:*', 'refunds:*', 'returns:view', 'orders:view', 'sellers:view,export',
    'reports:view,export', 'settlements:view,export',
  )),
  role('logistics_manager', 'Logistics Manager', '#d97706', 'Shipping, delivery operations and assignment.', grant(
    'dashboard:view', 'shipping:*', 'delivery-agents:view,assign', 'orders:view', 'warehouses:view',
  )),
  role('marketing_manager', 'Marketing Manager', '#db2777', 'Coupons, campaigns, promotional content and marketing notifications.', grant(
    'dashboard:view', 'promotions:*', 'cms:view,create,update,publish', 'notifications:view,send', 'catalog.products:view',
  )),
  role('support_manager', 'Support Manager', '#9333ea', 'Support operations, agents, SLA and escalations.', grant(
    'support:*', 'orders:view', 'customers:view',
  )),
  role('support_agent', 'Support Agent', '#a855f7', 'Works assigned support tickets.', grant(
    'support:view,reply,update,resolve,escalate',
  )),
  role('content_manager', 'Content Manager', '#c026d3', 'CMS, banners, media and static pages.', grant(
    'cms:view,create,update,publish,delete',
  )),
  role('analyst', 'Analyst', '#475569', 'Reports and analytics. No operational changes.', grant(
    'dashboard:view,export', 'reports:view,export', 'orders:view,export', 'catalog.products:view,export',
  )),
  role('auditor', 'Auditor', '#334155', 'Read-only access to records and access history.', [
    ...everyView, 'users.admin.view', 'roles.view', 'access-history.export',
  ]),
];
