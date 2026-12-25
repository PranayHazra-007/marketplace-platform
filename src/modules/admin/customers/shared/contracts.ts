import type {
  Address,
  Customer,
  Group,
  Segment,
  Tier,
  Settings,
  Person,
  Note,
  Restriction,
  Entry,
} from './domain';
export const reports = [
  'Registration',
  'Active and inactive',
  'Groups',
  'Segments',
  'Geography',
  'Spending',
  'Repeat purchase',
  'Retention',
  'Purchase history',
  'Wallet transactions',
  'Loyalty and rewards',
  'Account restrictions',
  'Activity',
];
export type Filters = Record<string, string>;
export type Cell = string | number | null;
export type Row = {
  id: string;
  customerId?: string;
  context?:Record<string,string>;
  image?: string;
  index?: number;
  status?: Customer['status'];
  values: Record<string, Cell>;
  details?: Record<string, Cell>;
};
export type Result = {
  rows: Row[];
  total: number;
  summary: Record<string, Cell>;
  options: Record<string, string[]>;
  charts: Record<string, Record<string, number>>;
  panels: Record<string, Row[]>;
};
export type Config = { groups: Group[]; segments: Segment[]; tiers: Tier[]; settings: Settings };
export type Detail = {
  defaultShippingAddressId: string | null;
  defaultBillingAddressId: string | null;
  person: Person;
  addresses: Address[];
  notes: Note[];
  restriction?: Restriction;
  wallet: { id: string; currency: string; status: string; createdAt: string; updatedAt: string };
  expiring: { amount: number; expires: string }[];
  entries: Entry[];
};
export type Dataset =
  | 'customers'
  | 'customer-addresses'
  | 'customer-groups'
  | 'customer-segments'
  | 'customers/purchase-history'
  | 'customer-activity'
  | 'customer-wallets'
  | 'customer-reports'
  | 'customers/analytics'
  | 'customers/summary'
  | 'transactions'
  | 'rewards';
export type Query = { resource: Dataset; filters: Filters; preview?: Segment };
export const paths = {
  profile: 'customers',
  group: 'customer-groups',
  segment: 'customer-segments',
  tier: 'loyalty-tiers',
  settings: 'customer-settings',
  address: 'customer-addresses',
  bulk: 'customers/bulk',
  status: 'customers/status',
  note: 'customers/notes',
  freeze: 'customers/wallet/status',
  adjust: 'customers/adjustments',
  deleteAddress: 'customer-addresses',
  deleteGroup: 'customer-groups',
  deleteSegment: 'customer-segments',
};
