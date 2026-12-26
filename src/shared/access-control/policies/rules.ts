import { moduleHas, type PermissionKey, type PermissionModule } from '../constants/permissions';
import type { ResourceRef } from '../types';

/**
 * Which permission a page or a mock API call needs. Both use fixed module prefixes, so a new
 * route or endpoint under an unknown name is denied to everyone except Super Admin.
 */
export type Rule = {
  /** `null`: any signed-in admin. `unknown`: not mapped, Super Admin only. */
  permission: PermissionKey | null | 'unknown';
  resource?: ResourceRef;
  /** A scoped grant is enough. Otherwise the page or endpoint needs an unscoped one. */
  scoped?: boolean;
};

const key = (prefix: PermissionModule, action: string): PermissionKey => {
  const chosen = [action, 'manage', 'update', 'view'].find((a) => moduleHas(prefix, a))!;
  return `${prefix}.${chosen}` as PermissionKey;
};

const pageModules: Record<string, PermissionModule> = {
  dashboard: 'dashboard', products: 'catalog.products', categories: 'catalog.categories', brands: 'catalog.brands',
  attributes: 'catalog.attributes', inventory: 'inventory', warehouses: 'warehouses', orders: 'orders',
  payments: 'payments', shipping: 'shipping', 'returns-refunds': 'returns', invoices: 'invoices',
  customers: 'customers', sellers: 'sellers', 'delivery-agents': 'delivery-agents', 'admin-users': 'users.admin',
  promotions: 'promotions', reviews: 'reviews', cms: 'cms', notifications: 'notifications', reports: 'reports',
  'customer-support': 'support', settlements: 'settlements', settings: 'settings', 'audit-logs': 'audit-logs',
};

const accessPages: [RegExp, PermissionKey][] = [
  [/^roles\/create$/, 'roles.create'],
  [/^roles\/[^/]+\/edit$/, 'roles.update'],
  [/^(overview|roles(\/[^/]+)?)?$/, 'roles.view'],
  [/^permissions$/, 'permissions.view'],
  [/^assignments(\/[^/]+)?$/, 'roles.assign'],
  [/^policies$/, 'access-policies.view'],
  [/^policies\/(create|[^/]+\/edit)$/, 'access-policies.manage'],
  [/^simulator$/, 'permissions.manage'],
  [/^history$/, 'access-history.view'],
];

/** Pages that a scoped admin (assigned warehouses, sellers or tickets) may open. */
const scopedPages: [RegExp, ResourceRef['type']?][] = [
  [/^warehouses$/],
  [/^warehouses\/list$/],
  [/^warehouses\/list\/(?!create$)([^/]+)(\/edit)?$/, 'warehouse'],
  [/^warehouses\/transfers(\/(?!create$)[^/]+)?$/],
  [/^sellers$/],
  [/^sellers\/list$/],
  [/^sellers\/list\/(?!create$)([^/]+)(\/edit)?$/, 'seller'],
  [/^customer-support$/],
  [/^customer-support\/tickets(\/(?!create$)[^/]+)?$/],
];

export function pageRule(pathname: string): Rule {
  const path = pathname.replace(/^\/admin\/?/, '').replace(/\/+$/, '');
  const [first = '', ...rest] = path.split('/');
  const tail = rest.join('/');
  if (!first || first === 'profile' || first === 'forbidden') return { permission: null };
  if (first === 'roles-permissions')
    return { permission: accessPages.find(([p]) => p.test(tail))?.[1] ?? 'unknown' };
  if (first === 'settings') {
    if (tail === 'system-information') return { permission: 'settings.system.view' };
    if (tail === 'backup-restore') return { permission: 'settings.backup.export' };
    return { permission: 'settings.view' };
  }
  if (first === 'audit-logs') {
    if (auditSections.includes(tail)) return { permission: `audit-logs.${tail}.view` as PermissionKey };
    return { permission: tail === 'exports' ? 'audit-logs.export' : 'audit-logs.view' };
  }
  let prefix = pageModules[first];
  if (!prefix) return { permission: 'unknown' };
  if (first === 'returns-refunds' && /^refund-/.test(tail)) prefix = 'refunds' as PermissionModule;
  const action =
    first === 'products' && tail === 'approvals' ? 'approve'
    : /(^|\/)settings$/.test(tail) ? 'manage'
    : /(^|\/)adjustments\/create$/.test(tail) ? 'adjust'
    : /(^|\/)transfers\/create$/.test(tail) ? 'transfer'
    : /(^|\/)(create|import)$/.test(tail) ? 'create'
    : /(^|\/)edit$/.test(tail) ? 'update'
    : 'view';
  const scoped = scopedPages.find(([p]) => p.test(path));
  const id = scoped?.[1] ? scoped[0].exec(path)?.[1] : undefined;
  return {
    permission: key(prefix, action),
    scoped: Boolean(scoped),
    ...(id ? { resource: { type: scoped![1]!, id } } : {}),
  };
}

/** First path segment of the admin API to the module that owns it. Order matters. */
const apiModules: [RegExp, PermissionModule][] = [
  [/^seller-orders|^order/, 'orders'],
  [/^seller-ratings|^product-reviews|^review|^delivery-feedback/, 'reviews'],
  [/^seller-promotions|^customer-offers|^promotion|^coupons|^automatic-discounts|^flash-sales|^bogo-offers|^free-shipping-offers|^campaigns/, 'promotions'],
  [/^refunds|^refund-/, 'refunds'],
  [/^seller-return-adjustments|^return|^reverse-pickups|^replacements/, 'returns'],
  [/^seller|^commission/, 'sellers'],
  [/^customer|^wallet-transactions|^loyalty-tiers|^rewards|^transactions/, 'customers'],
  [/^payment|^cod-collections|^wallet-payments|^reconciliation-items/, 'payments'],
  [/^shipping|^shipments|^delivery-assignments|^failed-deliveries|^rto-shipments/, 'shipping'],
  [/^warehouse/, 'warehouses'],
  [/^inventory/, 'inventory'],
  [/^products/, 'catalog.products'],
  [/^categories/, 'catalog.categories'],
  [/^brands/, 'catalog.brands'],
  [/^attribute/, 'catalog.attributes'],
  [/^dashboard/, 'dashboard'],
  [/^support/, 'support'],
  [/^cms/, 'cms'],
  [/^notifications/, 'notifications'],
  [/^settings/, 'settings'],
  [/^audit/, 'audit-logs'],
];

function accessApi(method: string, path: string): Rule {
  const read = method === 'GET';
  const [first, , third] = path.split('/');
  let permission: PermissionKey;
  if (first === 'access') {
    if (path === 'access/simulate') permission = 'permissions.manage';
    else if (path.startsWith('access/history')) permission = 'access-history.view';
    else permission = 'roles.view';
  } else if (first === 'roles') {
    permission = read ? 'roles.view'
      : method === 'DELETE' ? 'roles.delete'
      : method === 'POST' ? 'roles.create'
      : 'roles.update';
  } else if (first === 'permissions') permission = 'permissions.view';
  else if (first === 'role-assignments') permission = 'roles.assign';
  else if (first === 'access-policies') permission = read ? 'access-policies.view' : 'access-policies.manage';
  else if (read) permission = 'users.admin.view';
  else if (third === 'status') permission = 'users.admin.suspend';
  else permission = method === 'POST' ? 'users.admin.create' : 'users.admin.update';
  return { permission };
}

const auditSections = ['authentication', 'access-control', 'financial', 'configuration', 'system'];
const settingsWriters: Record<string, PermissionKey> = {
  general: 'settings.general.update', business: 'settings.business.update', localization: 'settings.localization.update',
  commission: 'settings.commission.update', tax: 'settings.tax.update', payment: 'settings.payment.update',
  shipping: 'settings.shipping.update', orders: 'settings.orders.update', 'returns-refunds': 'settings.returns.update',
  sellers: 'settings.sellers.update', customers: 'settings.customers.update', security: 'settings.security.update',
  integrations: 'settings.integrations.manage', legal: 'settings.legal.manage', maintenance: 'settings.maintenance.manage',
};

function systemApi(method: string, parts: string[]): Rule {
  const [first, second = '', third] = parts;
  if (first === 'audit') {
    if (auditSections.includes(second)) return { permission: `audit-logs.${second}.view` as PermissionKey };
    return { permission: second === 'exports' && (method !== 'GET' || third) ? 'audit-logs.export' : 'audit-logs.view' };
  }
  if (second === 'backup') return { permission: third === 'export' || third === 'datasets' ? 'settings.backup.export' : 'settings.backup.manage' };
  if (second === 'system-information') return { permission: 'settings.system.view' };
  if (method === 'GET') return { permission: 'settings.view' };
  return { permission: settingsWriters[second] ?? 'unknown' };
}

/** `path` is relative to `/admin/`. */
export function apiRule(method: string, path: string, search = new URLSearchParams()): Rule {
  const parts = path.replace(/\/+$/, '').split('/');
  const [first] = parts;
  // Everyone may read their own header list and inbox. Managing notifications needs a permission.
  if (first === 'auth' || (method === 'GET' && path === 'notifications') || /^notifications\/inbox(\/|$)/.test(path))
    return { permission: null };
  if (first === 'settings' || first === 'audit') return systemApi(method, parts);
  if (['access', 'roles', 'permissions', 'role-assignments', 'access-policies', 'users'].includes(first))
    return accessApi(method, parts.join('/'));
  let prefix = apiModules.find(([p]) => p.test(first))?.[1];
  if (!prefix) return { permission: 'unknown' };
  const rest = parts.slice(1).join('/');
  if (prefix === 'catalog.categories' && /attributes/.test(rest)) prefix = 'catalog.attributes';
  if (first === 'sellers' && rest.endsWith('rating-summary')) prefix = 'reviews';
  if (first === 'returns' && rest === 'refunds') prefix = 'returns';
  if (path === 'refunds/calculate') prefix = 'returns';
  const action = apiAction(method, prefix, first, rest, search);
  const rule: Rule = { permission: key(prefix, action) };

  // Only these calls are filtered or checked against a resource scope. Everything else needs an unscoped grant.
  if (first === 'warehouses' && !/^(summary|analytics|capacity|activities|settings|staff|reports|stock)/.test(rest) && ['GET', 'PATCH'].includes(method))
    return { ...rule, scoped: true, ...(parts[1] ? { resource: { type: 'warehouse', id: parts[1] } } : {}) };
  if (first === 'warehouse-transfers' && !(method === 'POST' && !rest)) return { ...rule, scoped: true };
  if (first === 'sellers' && (!rest || /^(?!summary|analytics)[^/]+(\/(activity|status|suspend|reinstate))?$/.test(rest)) && !(method === 'POST' && !rest))
    return { ...rule, scoped: true, ...(parts[1] ? { resource: { type: 'seller', id: parts[1] } } : {}) };
  if (first === 'support' && /^(tickets(\/(?!merge|bulk)[^/]+(\/(reply|notes|resolve|escalate|reopen|close))?)?|options|articles(\/[^/]+)?|templates)$/.test(rest) && !(method === 'POST' && rest === 'tickets') && (method === 'GET' || rest.startsWith('tickets/')))
    return { ...rule, scoped: true };
  return rule;
}

function apiAction(method: string, prefix: PermissionModule, first: string, rest: string, search: URLSearchParams) {
  if (method === 'GET') return search.get('export') === '1' || /(^|\/)export$/.test(rest) ? 'export' : 'view';
  const last = rest.split('/').pop() ?? '';
  // Reports are read-only for the business records. Saved reports are personal settings, so only files and schedules need their own grant.
  if (prefix === 'reports') return /^exports/.test(rest) ? 'export' : /^schedules/.test(rest) ? 'schedule' : 'view';
  // Calculations that change nothing.
  if (/^(calculate|check|check-eligibility|validate|quote|preview|evaluate|audience|resolve)$/.test(last) && (prefix !== 'support' && !(prefix === 'returns' && last === 'resolve') && !(prefix === 'orders' && last === 'resolve')))
    return 'view';
  if (/settings$/.test(first) || /(^|\/)settings$/.test(rest)) return 'manage';
  if (prefix === 'notifications') return /(send|retry|publish)$/.test(last) ? 'send' : 'manage';
  if (prefix === 'inventory') {
    if (/^adjustments/.test(rest) || /\/(post|reverse|reconcile)$/.test(rest)) return 'adjust';
    return method === 'POST' && !rest.includes('/') ? 'create' : 'update';
  }
  if (prefix === 'warehouses') {
    if (first === 'warehouse-transfers') return /(approve|reject)$/.test(last) ? 'approve' : 'transfer';
    if (/^(staff|[^/]+\/(default|status))/.test(rest)) return 'manage';
  }
  if (prefix === 'payments') {
    if (/reconcili/.test(first) || last === 'remit') return 'reconcile';
    if (/method|provider/.test(first)) return 'manage';
  }
  if (prefix === 'refunds') return last === 'approve' ? 'approve' : last === 'reject' ? 'reject' : 'process';
  if (prefix === 'support') {
    if (/^(agents|sla-policies|articles|templates|tickets\/(merge|bulk))/.test(rest)) return 'manage';
    if (/^escalations/.test(rest)) return 'escalate';
    if (/(resolve|reopen|close)$/.test(last)) return 'resolve';
    if (/(reply|notes)$/.test(last)) return 'reply';
    if (last === 'assign' || last === 'escalate') return last;
    return method === 'POST' && rest === 'tickets' ? 'create' : 'update';
  }
  if (prefix === 'cms') {
    if (/(publish|unpublish|restore-version|approve|review)$/.test(last) || /^(schedules|content\/(publish|unpublish))/.test(rest)) return 'publish';
    if (method === 'DELETE' || /content\/(delete|archive)$/.test(rest)) return 'delete';
  }
  if (prefix === 'promotions' && /(activate|pause|approve|reject|archive|status)$/.test(last)) return 'publish';
  if (prefix === 'promotions' && /^(reserve|redeem|release|expire)$/.test(last)) return 'manage';
  if (prefix === 'orders' && first === 'order-cancellations') return 'cancel';
  if (prefix === 'sellers') {
    if (/^(commission|seller-settlements)/.test(first)) return 'manage';
    if (first === 'seller-documents') return 'approve';
    if (first === 'seller-applications') return /reject/.test(last) ? 'reject' : 'approve';
    if (/(suspend|reinstate|status)$/.test(last)) return 'suspend';
  }
  if (prefix === 'customers' && first === 'loyalty-tiers') return method === 'DELETE' ? 'delete' : 'manage';
  if (prefix === 'customers' && /(suspend|block|reinstate|close|status)$/.test(last)) return 'suspend';
  if (method === 'DELETE') return 'delete';
  if (prefix === 'customers' && /(adjustments|wallet)/.test(rest)) return 'manage';
  if (/bulk|mock-submit|votes/.test(rest)) return 'manage';
  if (last === 'approve' || last === 'reject' || last === 'confirm' || last === 'cancel' || last === 'assign') return last;
  if (last === 'reassign') return 'assign';
  if (last === 'publication') return 'publish';
  if (last === 'approval') return 'approve';
  if (last === 'duplicate' || last === 'import') return 'create';
  if (method === 'POST' && !rest) return 'create';
  return 'update';
}
