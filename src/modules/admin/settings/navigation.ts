import { Briefcase, Cable, Database, FileCheck, Globe, Info, Lock, Percent, Receipt, RotateCcw, ShoppingCart, SlidersHorizontal, Store, Truck, Users, Wallet, Wrench } from 'lucide-react';

const item = (label: string, path: string, icon: typeof Info) => ({ label, slug: 'settings/' + path, icon, implemented: true });
export const settingsNavigation = [
  item('General Settings', 'general', SlidersHorizontal),
  item('Business Settings', 'business', Briefcase),
  item('Localization', 'localization', Globe),
  item('Commission Settings', 'commission', Percent),
  item('Tax Settings', 'tax', Receipt),
  item('Payment Settings', 'payment', Wallet),
  item('Shipping Settings', 'shipping', Truck),
  item('Order Settings', 'orders', ShoppingCart),
  item('Return & Refund Settings', 'returns-refunds', RotateCcw),
  item('Seller Settings', 'sellers', Store),
  item('Customer Settings', 'customers', Users),
  item('Security Settings', 'security', Lock),
  item('Integration Settings', 'integrations', Cable),
  item('Legal & Policy Settings', 'legal', FileCheck),
  item('Maintenance Mode', 'maintenance', Wrench),
  item('System Information', 'system-information', Info),
  item('Backup & Restore', 'backup-restore', Database),
];
