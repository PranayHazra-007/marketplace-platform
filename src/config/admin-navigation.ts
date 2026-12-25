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

type NavItem = { label: string; slug: string; icon: LucideIcon; implemented?: boolean };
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
      { label: 'Inventory', slug: 'inventory', icon: Archive },
      { label: 'Warehouses', slug: 'warehouses', icon: Warehouse },
    ],
  },
  {
    label: 'Sales',
    icon: ClipboardList,
    items: [
      { label: 'Orders', slug: 'orders', icon: ClipboardList },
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
      { label: 'Customers', slug: 'customers', icon: Users },
      { label: 'Sellers', slug: 'sellers', icon: Store },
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
    items.map((item) => ({ ...item, group, path: '/admin/' + item.slug })),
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
  const page = adminPages.find((entry) => entry.path === pathname);
  if (page) return { group: page.group, label: page.label };
  const subpage = catalogSubpages.find(([pattern]) => matchPath(pattern, pathname));
  if (subpage) {
    const [, label, parentLabel, parentPath] = subpage;
    return { group: 'Catalog', label, parent: { path: parentPath, label: parentLabel } };
  }
}
