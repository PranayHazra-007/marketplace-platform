import { orderNavigation } from '@/modules/admin/orders/navigation';
import {customerNavigation} from '@/modules/admin/customers/navigation';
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
      { label: 'Payments', slug: 'payments', icon: CreditCard },
      { label: 'Shipping', slug: 'shipping', icon: Truck },
      { label: 'Returns & Refunds', slug: 'returns', icon: RotateCcw },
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
      { label: 'Admin Users', slug: 'admin-users', icon: UserCog },
      { label: 'Roles & Permissions', slug: 'roles', icon: ShieldCheck },
    ],
  },
  {
    label: 'Marketing',
    icon: BadgePercent,
    items: [
      { label: 'Coupons & Discounts', slug: 'coupons', icon: BadgePercent },
      { label: 'Reviews & Ratings', slug: 'reviews', icon: Star },
      { label: 'Banners & CMS', slug: 'cms', icon: Images },
      { label: 'Notifications', slug: 'notifications', icon: Bell },
    ],
  },
  {
    label: 'Business',
    icon: ChartNoAxesCombined,
    items: [
      { label: 'Reports & Analytics', slug: 'reports', icon: ChartNoAxesCombined },
      { label: 'Customer Support', slug: 'support', icon: Headset },
      { label: 'Seller Settlements', slug: 'settlements', icon: Wallet },
    ],
  },
  {
    label: 'System',
    icon: Settings,
    items: [
      { label: 'Settings', slug: 'settings', icon: Settings },
      { label: 'Audit Logs', slug: 'audit-logs', icon: FileClock },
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

export function getAdminPage(pathname: string) {
  if (pathname.startsWith('/admin/orders')) {
    const [, , , slug, id] = pathname.split('/');
    const parent = { path:'/admin/orders/overview', label:'Orders' };
    const section = { path:'/admin/orders/'+slug, label:orderNavigation.find(item => item.slug === 'orders/'+slug)?.label ?? 'Overview' };
    const subject = slug === 'list' ? 'order' : slug === 'seller-orders' ? 'seller order' : slug?.replace(/s$/, '') ?? 'order';
    return {group:'Sales', parent, ...(id ? {section} : {}), label:!id ? section.label : id === 'create' ? 'Create '+subject : subject[0].toUpperCase()+subject.slice(1)+' details'};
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
