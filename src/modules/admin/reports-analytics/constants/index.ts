export const root = '/admin/reports/';
export const timeZone = 'Asia/Kolkata';
export const currency = 'INR';

export const presets = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last7', 'Last 7 Days'],
  ['last30', 'Last 30 Days'],
  ['last90', 'Last 90 Days'],
  ['thisMonth', 'This Month'],
  ['lastMonth', 'Last Month'],
  ['thisQuarter', 'This Quarter'],
  ['lastQuarter', 'Last Quarter'],
  ['thisYear', 'This Year'],
  ['lastYear', 'Last Year'],
  ['financialYear', 'Financial Year'],
  ['custom', 'Custom Date Range'],
] as const;
export type Preset = (typeof presets)[number][0];
export const groupings = [
  ['hour', 'Hour'],
  ['day', 'Day'],
  ['week', 'Week'],
  ['month', 'Month'],
  ['quarter', 'Quarter'],
  ['year', 'Year'],
] as const;
export type Grouping = (typeof groupings)[number][0];
export const comparisons = [
  ['previous', 'Previous equivalent period'],
  ['lastYear', 'Same period last year'],
  ['custom', 'Custom comparison period'],
  ['none', 'No comparison'],
] as const;
export type CompareMode = (typeof comparisons)[number][0];
export const filterLabels = {
  seller: 'Seller',
  customerGroup: 'Customer group',
  category: 'Category',
  brand: 'Brand',
  product: 'Product',
  warehouse: 'Warehouse',
  region: 'Region',
  status: 'Status',
  paymentMethod: 'Payment method',
  channel: 'Sales channel',
} as const;
export type FilterKey = keyof typeof filterLabels;
export const exportFormats = ['CSV', 'Excel', 'PDF', 'Chart image'] as const;
export type ExportFormat = (typeof exportFormats)[number];
export const extensions: Record<ExportFormat, string> = {
  CSV: 'csv',
  Excel: 'xlsx',
  PDF: 'pdf',
  'Chart image': 'png',
};
export const mimeTypes: Record<ExportFormat, string> = {
  CSV: 'text/csv;charset=utf-8',
  Excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  PDF: 'application/pdf',
  'Chart image': 'image/png',
};
export const frequencies = ['One-time', 'Daily', 'Weekly', 'Monthly', 'Quarterly'] as const;
export const exportStatuses = ['Pending', 'Generating', 'Completed', 'Failed', 'Expired'] as const;
export const visualizations = ['table', 'line', 'bar', 'area', 'pie', 'donut', 'cards'] as const;
export const reportKinds = [
  'overview',
  'sales',
  'revenue-profit',
  'orders',
  'products',
  'inventory',
  'warehouses',
  'customers',
  'sellers',
  'payments',
  'shipping',
  'returns-refunds',
  'marketing',
  'support',
  'taxes',
] as const;
export type ReportKind = (typeof reportKinds)[number];
/** An export file stays available for this long. After that the entry is expired. */
export const exportRetentionDays = 7;
