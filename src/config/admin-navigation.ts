import { rolesPermissionsNavigation } from '@/modules/admin/roles-permissions/navigation';
import { supportNavigation } from '@/modules/admin/customer-support/navigation';
import { paymentNavigation } from '@/modules/admin/payments/navigation';
import { promotionNavigation } from '@/modules/admin/promotions/navigation';
import { notificationNavigation } from '@/modules/admin/notifications/navigation';
import { reportNavigation } from '@/modules/admin/reports-analytics/navigation';
import { cmsNavigation } from '@/modules/admin/cms/navigation';
import { reviewsNavigation } from '@/modules/admin/reviews/navigation';
import { returnsNavigation } from '@/modules/admin/returns-refunds/navigation';
import { shippingNavigation } from '@/modules/admin/shipping/navigation';
import { orderNavigation } from '@/modules/admin/orders/navigation';
import {customerNavigation} from '@/modules/admin/customers/navigation';
import { settingsNavigation } from '@/modules/admin/settings/navigation';
import { auditNavigation } from '@/modules/admin/audit-logs/navigation';
import { matchPath } from 'react-router-dom';
import {
  Archive,
  BadgePercent,
  Bell,
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  FileClock,
  FileText,
  Headset,
  Images,
  LayoutDashboard,
  ListTree,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  Truck,
  UserCog,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { inventoryNavigation } from '@/modules/admin/inventory/navigation';
import { warehouseNavigation } from '@/modules/admin/warehouses/navigation';
import { sellerNavigation } from '@/modules/admin/sellers/navigation';

type NavItem = { label: string; slug: string; icon: LucideIcon; implemented?: boolean; children?: NavItem[] };
type NavGroup = { label: string; icon: LucideIcon; items: NavItem[] };

export const adminNavigation: NavGroup[] = [
  {
    label: 'Overview',
    icon: LayoutDashboard,
    items: [{ label: 'Dashboard', slug: 'dashboard', icon: LayoutDashboard, implemented: true }],
  },
  {
    label: 'Catalog',
    icon: Boxes,
    items: [
      { label: 'Products', slug: 'products', icon: Package, implemented: true },
      { label: 'Categories', slug: 'categories', icon: ListTree, implemented: true },
      { label: 'Brands', slug: 'brands', icon: Tag, implemented: true },
      {
        label: 'Attributes & Variants',
        slug: 'attributes',
        icon: SlidersHorizontal,
        implemented: true,
      },
      { label: 'Inventory', slug: 'inventory', icon: Archive, implemented: true, children: [...inventoryNavigation] },
      { label: 'Warehouses', slug: 'warehouses', icon: Warehouse, implemented: true, children: [...warehouseNavigation] },
    ],
  },
  {
    label: 'Sales',
    icon: ClipboardList,
    items: [
      { label: 'Orders', slug: 'orders', icon: ClipboardList, implemented: true, children: [...orderNavigation] },
      { label: 'Payments', slug: 'payments', icon: CreditCard, implemented: true, children: [...paymentNavigation] },
      { label: 'Shipping', slug: 'shipping', icon: Truck, implemented: true, children: [...shippingNavigation] },
      { label: 'Returns & Refunds', slug: 'returns-refunds', icon: RotateCcw, implemented: true, children: [...returnsNavigation] },
      { label: 'Invoices', slug: 'invoices', icon: FileText },
    ],
  },
  {
    label: 'User Management',
    icon: Users,
    items: [
      { label: 'Customers', slug: 'customers', icon: Users, implemented:true, children:[...customerNavigation] },
      { label: 'Sellers', slug: 'sellers', icon: Store, implemented: true, children: [...sellerNavigation] },
      { label: 'Delivery Agents', slug: 'delivery-agents', icon: Truck },
      { label: 'Admin Users', slug: 'admin-users', icon: UserCog, implemented: true },
      { label: 'Roles & Permissions', slug: 'roles-permissions', icon: ShieldCheck, implemented: true, children: [...rolesPermissionsNavigation] },
    ],
  },
  {
    label: 'Marketing',
    icon: BadgePercent,
    items: [
      { label: 'Coupons & Discounts', slug: 'promotions', icon: BadgePercent, implemented: true, children: [...promotionNavigation] },
      { label: 'Reviews & Ratings', slug: 'reviews', icon: Star, implemented: true, children: [...reviewsNavigation] },
      { label: 'Banners & CMS', slug: 'cms', icon: Images, implemented: true, children: [...cmsNavigation] },
      { label: 'Notifications', slug: 'notifications', icon: Bell, implemented: true, children: [...notificationNavigation] },
    ],
  },
  {
    label: 'Business',
    icon: ChartNoAxesCombined,
    items: [
      { label: 'Reports & Analytics', slug: 'reports', icon: ChartNoAxesCombined, implemented: true, children: [...reportNavigation] },
      { label: 'Customer Support', slug: 'customer-support', icon: Headset, implemented: true, children: [...supportNavigation] },
      { label: 'Seller Settlements', slug: 'settlements', icon: Wallet },
    ],
  },
  {
    label: 'System',
    icon: Settings,
    items: [
      { label: 'Settings', slug: 'settings', icon: Settings, implemented: true, children: [...settingsNavigation] },
      { label: 'Audit Logs', slug: 'audit-logs', icon: FileClock, implemented: true, children: [...auditNavigation] },
    ],
  },
];

export const adminProfilePage = {
  label: 'My profile',
  slug: 'profile',
  path: '/admin/profile',
  group: 'Account',
  icon: UserRound,
  implemented: true,
};

export const adminPages = [
  ...adminNavigation.flatMap(({ label: group, items }) =>
    items.flatMap((item) => [
      { ...item, children: undefined, group, path: '/admin/' + item.slug },
      ...(item.children ?? []).map((child) => ({ ...child, group: item.label, path: '/admin/' + child.slug })),
    ]),
  ),
  adminProfilePage,
];

const catalogSubpages = [
  ['/admin/products/create', 'Add product', 'Products', '/admin/products'],
  ['/admin/products/approvals', 'Product approvals', 'Products', '/admin/products'],
  ['/admin/products/import', 'Bulk import & export', 'Products', '/admin/products'],
  ['/admin/products/:id/edit', 'Edit product', 'Products', '/admin/products'],
  ['/admin/products/:id/preview', 'Product preview', 'Products', '/admin/products'],
  ['/admin/products/:id', 'Product details', 'Products', '/admin/products'],
  ['/admin/inventory/stock/:skuId', 'SKU inventory details', 'Inventory', '/admin/inventory/stock'],
  ['/admin/inventory/stock-in/create', 'Create stock receipt', 'Stock In', '/admin/inventory/stock-in'],
  ['/admin/inventory/stock-in/:id/edit', 'Edit stock receipt', 'Stock In', '/admin/inventory/stock-in'],
  ['/admin/inventory/stock-in/:id', 'Stock receipt details', 'Stock In', '/admin/inventory/stock-in'],
  ['/admin/inventory/stock-out/create', 'Create stock issue', 'Stock Out', '/admin/inventory/stock-out'],
  ['/admin/inventory/stock-out/:id/edit', 'Edit stock issue', 'Stock Out', '/admin/inventory/stock-out'],
  ['/admin/inventory/stock-out/:id', 'Stock issue details', 'Stock Out', '/admin/inventory/stock-out'],
  ['/admin/inventory/adjustments/create', 'Create adjustment', 'Stock Adjustments', '/admin/inventory/adjustments'],
  ['/admin/inventory/adjustments/:id', 'Adjustment details', 'Stock Adjustments', '/admin/inventory/adjustments'],
  ['/admin/inventory/reservations/create', 'Create reservation', 'Reserved Stock', '/admin/inventory/reservations'],
  ['/admin/inventory/reservations/:id', 'Reservation details', 'Reserved Stock', '/admin/inventory/reservations'],
  ['/admin/inventory/movements/:id', 'Movement details', 'Stock Movements', '/admin/inventory/movements'],
  ['/admin/inventory/stock-count/create', 'Create stock count', 'Stock Count', '/admin/inventory/stock-count'],
  ['/admin/inventory/stock-count/:id/edit', 'Edit stock count', 'Stock Count', '/admin/inventory/stock-count'],
  ['/admin/inventory/stock-count/:id', 'Stock count details', 'Stock Count', '/admin/inventory/stock-count'],
  ['/admin/inventory/overview', 'Overview', 'Inventory', '/admin/inventory/overview'],
  ['/admin/inventory/stock', 'Stock Levels', 'Inventory', '/admin/inventory/stock'],
  ['/admin/inventory/stock-in', 'Stock In', 'Inventory', '/admin/inventory/stock-in'],
  ['/admin/inventory/stock-out', 'Stock Out', 'Inventory', '/admin/inventory/stock-out'],
  ['/admin/inventory/adjustments', 'Stock Adjustments', 'Inventory', '/admin/inventory/adjustments'],
  ['/admin/inventory/reservations', 'Reserved Stock', 'Inventory', '/admin/inventory/reservations'],
  ['/admin/inventory/movements', 'Stock Movements', 'Inventory', '/admin/inventory/movements'],
  ['/admin/inventory/stock-count', 'Stock Count', 'Inventory', '/admin/inventory/stock-count'],
  ['/admin/inventory/alerts', 'Inventory Alerts', 'Inventory', '/admin/inventory/alerts'],
  ['/admin/inventory/valuation', 'Inventory Valuation', 'Inventory', '/admin/inventory/valuation'],
  ['/admin/inventory/reports', 'Inventory Reports', 'Inventory', '/admin/inventory/reports'],
  ['/admin/inventory/settings', 'Inventory Settings', 'Inventory', '/admin/inventory/settings'],
  ['/admin/attributes/create', 'Create attribute', 'Attributes & Variants', '/admin/attributes'],
  ['/admin/attributes/groups', 'Attribute groups', 'Attributes & Variants', '/admin/attributes'],
  ['/admin/attributes/groups/create', 'Create group', 'Attributes & Variants', '/admin/attributes'],
  ['/admin/attributes/groups/:id/edit', 'Edit group', 'Attributes & Variants', '/admin/attributes'],
  [
    '/admin/attributes/category-mapping',
    'Category mapping',
    'Attributes & Variants',
    '/admin/attributes',
  ],
  [
    '/admin/attributes/category-mapping/:categoryId',
    'Category mapping',
    'Attributes & Variants',
    '/admin/attributes',
  ],
  [
    '/admin/attributes/variant-configuration',
    'Variant configuration',
    'Attributes & Variants',
    '/admin/attributes',
  ],
  [
    '/admin/attributes/:id/values',
    'Attribute values',
    'Attributes & Variants',
    '/admin/attributes',
  ],
  ['/admin/attributes/:id/edit', 'Edit attribute', 'Attributes & Variants', '/admin/attributes'],
  ['/admin/attributes/:id', 'Attribute details', 'Attributes & Variants', '/admin/attributes'],
  ['/admin/categories/create', 'Create category', 'Categories', '/admin/categories'],
  ['/admin/categories/:id/edit', 'Edit category', 'Categories', '/admin/categories'],
  ['/admin/categories/:id', 'Category details', 'Categories', '/admin/categories'],
  ['/admin/brands/create', 'Add brand', 'Brands', '/admin/brands'],
  ['/admin/brands/:id/edit', 'Edit brand', 'Brands', '/admin/brands'],
  ['/admin/brands/:id', 'Brand details', 'Brands', '/admin/brands'],
] as const;

type PageLink = { path: string; label: string };
export function getAdminPage(
  pathname: string,
): { group: string; label: string; parent?: PageLink; section?: PageLink } | undefined {
  if (pathname.startsWith('/admin/orders')) {
    const [, , , slug, id] = pathname.split('/');
    const parent = { path:'/admin/orders/overview', label:'Orders' };
    const section = { path:'/admin/orders/'+slug, label:orderNavigation.find(item => item.slug === 'orders/'+slug)?.label ?? 'Overview' };
    const subject = slug === 'list' ? 'order' : slug === 'seller-orders' ? 'seller order' : slug?.replace(/s$/, '') ?? 'order';
    return {group:'Sales', parent, ...(id ? {section} : {}), label:!id ? section.label : id === 'create' ? 'Create '+subject : subject[0].toUpperCase()+subject.slice(1)+' details'};
  }
  if (pathname.startsWith('/admin/payments')) {
    const [, , , slug = 'overview', id, edit] = pathname.split('/');
    const subjects: Record<string, string> = { transactions: 'transaction', methods: 'payment method', cod: 'COD collection', wallet: 'wallet payment', reconciliation: 'reconciliation batch', disputes: 'dispute' };
    const subject = subjects[slug] ?? 'payment';
    const section = { path: '/admin/payments/' + slug, label: paymentNavigation.find((item) => item.slug === 'payments/' + slug)?.label ?? 'Overview' };
    return { group: 'Sales', parent: { path: '/admin/payments/overview', label: 'Payments' }, ...(id ? { section } : {}), label: !id ? section.label : id === 'create' ? 'Create ' + subject : edit ? 'Edit ' + subject : subject[0].toUpperCase() + subject.slice(1) + ' details' };
  }
  if (pathname.startsWith('/admin/reports')) {
    const [, , , slug = 'overview', id, edit] = pathname.split('/');
    const section = { path: '/admin/reports/' + slug, label: reportNavigation.find((item) => item.slug === 'reports/' + slug)?.label ?? 'Analytics Overview' };
    const nested = (slug === 'custom' || slug === 'scheduled') && id;
    const noun = slug === 'custom' ? 'custom report' : 'schedule';
    return {
      group: 'Business',
      parent: { path: '/admin/reports/overview', label: 'Reports & Analytics' },
      ...(nested ? { section } : {}),
      label: !nested ? section.label : id === 'create' ? (slug === 'custom' ? 'Create custom report' : 'Schedule a report') : edit ? 'Edit ' + noun : 'Custom report',
    };
  }
  // Both sections have the same page structure.
  for (const { base, label: title, subjects, items } of [
    { base: 'shipping', label: 'Shipping', items: shippingNavigation, subjects: { shipments: 'shipment', partners: 'shipping partner', zones: 'shipping zone', rates: 'shipping rate', pickups: 'pickup', assignments: 'delivery assignment', tracking: 'tracking', 'failed-deliveries': 'failed delivery', rto: 'RTO' } as Record<string, string> },
    { base: 'notifications', label: 'Notifications', items: notificationNavigation, subjects: { all: 'notification', create: 'notification', announcements: 'announcement', templates: 'template', 'automated-rules': 'rule', audience: 'segment', 'delivery-logs': 'delivery' } as Record<string, string> },
    { base: 'cms', label: 'Banners & CMS', items: cmsNavigation, subjects: { homepage: 'homepage', banners: 'banner', 'hero-sliders': 'hero slider', 'featured-categories': 'category collection', 'featured-products': 'product collection', 'promotional-sections': 'promotional section', navigation: 'menu', pages: 'page', blogs: 'article', media: 'media file', publishing: 'schedule' } as Record<string, string> },
    { base: 'reviews', label: 'Reviews & Ratings', items: reviewsNavigation, subjects: { products: 'product review', sellers: 'seller rating', delivery: 'delivery feedback', moderation: 'moderation record', reported: 'review report', media: 'review media', replies: 'review reply' } as Record<string, string> },
    { base: 'promotions', label: 'Coupons & Discounts', items: promotionNavigation, subjects: { coupons: 'coupon', 'automatic-discounts': 'automatic discount', 'flash-sales': 'flash sale', bogo: 'BOGO offer', 'seller-promotions': 'seller promotion', 'customer-offers': 'customer offer', 'free-shipping': 'free shipping offer', campaigns: 'campaign', 'usage-history': 'redemption' } as Record<string, string> },
    { base: 'returns-refunds', label: 'Returns & Refunds', items: returnsNavigation, subjects: { requests: 'return', approvals: 'return approval', 'reverse-pickups': 'reverse pickup', inspections: 'inspection', replacements: 'replacement', 'refund-requests': 'refund', 'refund-transactions': 'refund transaction', 'seller-adjustments': 'seller adjustment', disputes: 'return dispute', policies: 'return policy' } as Record<string, string> },
  ]) {
    if (!pathname.startsWith('/admin/' + base)) continue;
    if (base === 'notifications') {
      const [, , , first = '', second = ''] = pathname.split('/');
      const parent = { path: '/admin/notifications/dashboard', label: 'Notifications' };
      if (/^NTF-/.test(first)) return { group: 'Marketing', parent, section: { path: '/admin/notifications/all', label: 'All Notifications' }, label: second === 'edit' ? 'Edit notification' : 'Notification details' };
      if (first === 'inbox') return { group: 'Marketing', parent, label: 'My notifications' };
    }
    const [, , , slug = 'overview', id, edit] = pathname.split('/');
    const subject = subjects[slug] ?? base;
    const section = { path: '/admin/' + base + '/' + slug, label: items.find((item) => item.slug === base + '/' + slug)?.label ?? 'Overview' };
    return { group: base === 'promotions' || base === 'reviews' || base === 'notifications' || base === 'cms' ? 'Marketing' : 'Sales', parent: { path: '/admin/' + base + (base === 'notifications' ? '/dashboard' : '/overview'), label: title }, ...(id ? { section } : {}), label: !id ? section.label : id === 'import' ? 'Import PIN codes' : id === 'simulator' ? 'Promotion simulator' : id === 'preview' ? 'Preview' : id === 'create' ? 'Create ' + subject : edit === 'preview' ? 'Preview ' + subject : edit ? 'Edit ' + subject : subject[0].toUpperCase() + subject.slice(1) + ' details' };
  }
  for (const { base, label: title, items } of [
    { base: 'settings', label: 'Settings', items: settingsNavigation },
    { base: 'audit-logs', label: 'Audit Logs', items: auditNavigation },
  ]) {
    if (!pathname.startsWith('/admin/' + base + '/')) continue;
    const [, , , slug, id] = pathname.split('/');
    const section = { path: '/admin/' + base + '/' + slug, label: items.find((item) => item.slug === base + '/' + slug)?.label ?? title };
    return { group: 'System', parent: { path: '/admin/' + base, label: title }, ...(id ? { section } : {}), label: id ? 'Event details' : section.label };
  }
  if (pathname.startsWith('/admin/customer-support')) {
    const [, , , slug = 'dashboard', id, edit] = pathname.split('/');
    const subject = slug === 'agents' ? 'agent' : slug === 'knowledge-base' ? 'article' : 'ticket';
    const section = { path: '/admin/customer-support/' + slug, label: supportNavigation.find((item) => item.slug === 'customer-support/' + slug)?.label ?? 'Support Dashboard' };
    const label = !id ? section.label : id === 'create' ? 'Create ' + subject : edit ? 'Edit ' + subject : subject[0].toUpperCase() + subject.slice(1) + ' details';
    return { group: 'Business', parent: { path: '/admin/customer-support/dashboard', label: 'Customer Support' }, ...(id ? { section } : {}), label };
  }
  if (pathname.startsWith('/admin/roles-permissions')) {
    const [, , , slug = 'overview', id, edit] = pathname.split('/');
    const subject = slug === 'policies' ? 'policy' : slug === 'assignments' ? 'assignment' : 'role';
    const section = { path: '/admin/roles-permissions/' + slug, label: rolesPermissionsNavigation.find((item) => item.slug === 'roles-permissions/' + slug)?.label ?? 'Access Overview' };
    const label = !id ? section.label : id === 'create' ? 'Create ' + subject : edit ? 'Edit ' + subject : subject[0].toUpperCase() + subject.slice(1) + ' details';
    return { group: 'User Management', parent: { path: '/admin/roles-permissions/overview', label: 'Roles & Permissions' }, ...(id ? { section } : {}), label };
  }
  if (pathname.startsWith('/admin/admin-users/')) {
    const [, , , id, edit] = pathname.split('/');
    return { group: 'User Management', parent: { path: '/admin/admin-users', label: 'Admin Users' }, label: id === 'create' ? 'Create admin user' : edit ? 'Edit admin user' : 'Admin user details' };
  }
  if (pathname.startsWith('/admin/customers')) {
 const parent={path:'/admin/customers/overview',label:'Customers'}
 const [, , ,slug,id,edit]=pathname.split('/')
 const section={path:'/admin/customers/'+slug,label:customerNavigation.find(item=>item.slug==='customers/'+slug)?.label??'Overview'}
 const subject=slug==='groups'?'group':slug==='segments'?'segment':slug==='addresses'?'address':'customer'
 return {group:'User Management',parent,...(id?{section}:{}),label:!id?section.label:id==='create'?'Create '+subject:edit?'Edit '+subject:subject[0].toUpperCase()+subject.slice(1)+' details'}
 }
  if (pathname.startsWith('/admin/sellers')) {
    const pages = sellerNavigation.map((item) => ({ path: '/admin/' + item.slug, label: item.label }));
    const active = pages.filter((item) => pathname === item.path || pathname.startsWith(item.path + '/')).sort((a,b)=>b.path.length-a.path.length)[0];
    if (pathname === '/admin/sellers' || !active) return { group:'User Management', label:'Overview', parent:{path:'/admin/sellers/overview',label:'Sellers'} };
    if (pathname === active.path) return { group:'User Management', label:active.label, parent:{path:'/admin/sellers/overview',label:'Sellers'} };
    const suffix=pathname.slice(active.path.length).split('/').filter(Boolean);
    const action=suffix.includes('create')?'Create':suffix.includes('edit')?'Edit':'Details';
    return {group:'User Management',label:`${action} ${active.label.replace(/s$/,'').toLowerCase()}`,parent:{path:'/admin/sellers/overview',label:'Sellers'},section:{path:active.path,label:active.label}};
  }
  if (pathname.startsWith('/admin/warehouses')) {
    const pages = warehouseNavigation.map((item) => ({ path: '/admin/' + item.slug, label: item.label }));
    const active = pages.filter((item) => pathname === item.path || pathname.startsWith(item.path + '/')).sort((a, b) => b.path.length - a.path.length)[0];
    if (pathname === '/admin/warehouses' || !active) return { group: 'Catalog', label: 'Overview', parent: { path: '/admin/warehouses/overview', label: 'Warehouses' } };
    if (pathname === active.path) return { group: 'Catalog', label: active.label, parent: { path: '/admin/warehouses/overview', label: 'Warehouses' } };
    const suffix = pathname.slice(active.path.length).split('/').filter(Boolean);
    const action = suffix.includes('create') ? 'Create' : suffix.includes('edit') ? 'Edit' : 'Details';
    return { group: 'Catalog', label: `${action} ${active.label.replace(/s$/, '').toLowerCase()}`, parent: { path: '/admin/warehouses/overview', label: 'Warehouses' }, section: { path: active.path, label: active.label } };
  }
  if (pathname.startsWith('/admin/inventory')) {
    const inventoryPages = inventoryNavigation.map((item) => ({
      path: '/admin/' + item.slug,
      label: item.label,
    }));
    const active = inventoryPages
      .filter((item) => pathname === item.path || pathname.startsWith(item.path + '/'))
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (!active) return { group: 'Catalog', label: 'Inventory' };
    if (pathname === active.path) {
      return { group: 'Catalog', label: active.label, parent: { path: '/admin/inventory/overview', label: 'Inventory' } };
    }
    const suffix = pathname.slice(active.path.length).split('/').filter(Boolean);
    const action = suffix[0] === 'create' ? 'Create' : suffix[1] === 'edit' ? 'Edit' : 'Details';
    const section = suffix[0] === 'create' || suffix.length > 1;
    return {
      group: 'Catalog',
      label: section ? `${action} ${active.label.replace(/s$/, '').toLowerCase()}` : `${active.label.replace(/s$/, '')} details`,
      parent: { path: '/admin/inventory/overview', label: 'Inventory' },
      section: { path: active.path, label: active.label },
    };
  }
  const page = adminPages.find((entry) => entry.path === pathname);
  if (page) return { group: page.group, label: page.label };
  const subpage = catalogSubpages.find(([pattern]) => matchPath(pattern, pathname));
  if (subpage) {
    const [, label, parentLabel, parentPath] = subpage;
    return { group: 'Catalog', label, parent: { path: parentPath, label: parentLabel } };
  }
}
