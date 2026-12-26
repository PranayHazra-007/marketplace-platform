import { z } from 'zod';

export type FieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'multi' | 'date' | 'datetime' | 'color' | 'image';
export type Value = string | number | boolean | string[];
export type Values = Record<string, Value>;
export type Field = {
  key: string;
  label: string;
  type: FieldType;
  value: Value;
  options?: string[];
  min?: number;
  max?: number;
  help?: string;
  /** `email` and `url` are checked when filled in. */
  format?: 'email' | 'url' | 'gstin' | 'phone';
  required?: boolean;
  /** The frontend mock actually applies this value. Everything else is a stored preference. */
  enforced?: boolean;
};
export type Group = { id: GroupId; title: string; description: string; permission: string; note?: string; fields: Field[] };

export const groupIds = [
  'general', 'business', 'localization', 'commission', 'tax', 'payment', 'shipping', 'orders',
  'returns-refunds', 'sellers', 'customers', 'security', 'integrations', 'legal', 'maintenance',
] as const;
export type GroupId = (typeof groupIds)[number];

type Extra = Partial<Omit<Field, 'key' | 'label' | 'type' | 'value'>>;
const f = (type: FieldType, key: string, label: string, value: Value, extra: Extra = {}): Field => ({ type, key, label, value, ...extra });
const text = (k: string, l: string, v = '', e?: Extra) => f('text', k, l, v, e);
const area = (k: string, l: string, v = '', e?: Extra) => f('textarea', k, l, v, e);
const num = (k: string, l: string, v: number, min: number, max: number, e?: Extra) => f('number', k, l, v, { min, max, ...e });
const bool = (k: string, l: string, v: boolean, e?: Extra) => f('boolean', k, l, v, e);
const pick = (k: string, l: string, options: string[], v = options[0], e?: Extra) => f('select', k, l, v, { options, ...e });
const many = (k: string, l: string, options: string[], v: string[], e?: Extra) => f('multi', k, l, v, { options, ...e });
const on = { enforced: true };

const group = (id: GroupId, title: string, description: string, permission: string, fields: Field[], note?: string): Group => ({ id, title, description, permission, fields, note });

export const groups: Group[] = [
  group('general', 'General Settings', 'Platform identity, contacts and branding.', 'settings.general.update', [
    text('platformName', 'Platform name', 'Commerce Admin', { required: true, ...on }),
    text('shortName', 'Short name', 'Commerce', { required: true }),
    area('description', 'Platform description'),
    f('image', 'logo', 'Main logo', '', on),
    f('image', 'logoSecondary', 'Secondary logo', ''),
    f('image', 'logoDark', 'Dark-mode logo', '', on),
    f('image', 'favicon', 'Favicon', '', on),
    f('color', 'primaryColor', 'Brand primary color', '#4359d8', on),
    f('color', 'secondaryColor', 'Brand secondary color', '#0f766e'),
    text('supportEmail', 'Support email', '', { format: 'email' }),
    text('businessEmail', 'Business email', '', { format: 'email' }),
    text('supportPhone', 'Support phone', '', { format: 'phone' }),
    area('contactAddress', 'Contact address'),
    text('website', 'Website URL', '', { format: 'url' }),
    ...['Facebook', 'Instagram', 'LinkedIn', 'YouTube', 'X'].map((n) => text('social' + n, n + ' link', '', { format: 'url' })),
    area('socialOther', 'Other social links', '', { help: 'One “Name https://link” per line.' }),
  ]),
  group('business', 'Business Settings', 'Registered business and marketplace operations.', 'settings.business.update', [
    text('legalName', 'Registered business name'),
    text('displayName', 'Display name'),
    pick('businessType', 'Business type', ['Not set', 'Sole proprietorship', 'Partnership', 'LLP', 'Private limited', 'Public limited']),
    text('registrationNumber', 'Registration number'),
    text('gstin', 'GSTIN', '', { format: 'gstin', help: 'Format check only. Not verified with any government service.' }),
    text('contact', 'Business contact details'),
    area('registeredAddress', 'Registered office address'),
    area('operationalAddress', 'Operational address'),
    pick('financialYearStart', 'Financial year starts', ['April', 'January', 'July', 'October']),
    pick('model', 'Marketplace model', ['Multi-vendor marketplace', 'Marketplace with own inventory', 'Managed marketplace']),
    many('sellerTypes', 'Supported seller types', ['Individual', 'Business'], ['Individual', 'Business']),
    many('operatingDays', 'Operating days', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
    text('operatingHours', 'Operating hours', '09:00-19:00'),
    text('defaultRegion', 'Default business region', 'India'),
    text('supportedRegions', 'Supported countries and regions', 'India'),
  ]),
  group('localization', 'Localization', 'Formats used across the admin panel.', 'settings.localization.update', [
    pick('language', 'Default language', ['English'], 'English', { help: 'Only English translations exist.' }),
    pick('currency', 'Default currency', ['INR'], 'INR', { help: 'Stored amounts are INR. No exchange rates exist, so no other currency is offered.' }),
    pick('currencyDisplay', 'Currency display', ['symbol', 'code', 'name'], 'symbol', on),
    pick('locale', 'Number and date locale', ['en-IN', 'en-US', 'en-GB'], 'en-IN', on),
    pick('dateStyle', 'Date format', ['medium', 'short', 'long'], 'medium', on),
    pick('timeFormat', 'Time format', ['12-hour', '24-hour']),
    pick('timeZone', 'Time zone', ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Europe/London', 'America/New_York'], 'Asia/Kolkata', on),
    pick('firstDay', 'First day of week', ['Monday', 'Sunday']),
    pick('units', 'Measurement units', ['Metric', 'Imperial']),
    pick('addressFormat', 'Address format', ['India', 'International']),
  ], 'Format changes apply after a page reload, to screens that use the shared formatters.'),
  group('commission', 'Commission Settings', 'Marketplace commission rules, shared with Seller Management.', 'settings.commission.update', []),
  group('tax', 'Tax Settings', 'Mock tax configuration for new orders. Not a legal tax engine.', 'settings.tax.update', [
    bool('enabled', 'Tax enabled', true, on),
    bool('taxInclusive', 'Prices include tax', true, { help: 'Saved in Order Management settings.', ...on }),
    num('taxBasisPoints', 'Default rate (basis points, 1800 = 18%)', 0, 0, 10000, { help: 'Saved in Order Management settings.', ...on }),
    pick('rounding', 'Rounding', ['Half up, per order'], 'Half up, per order', on),
    text('jurisdiction', 'Default jurisdiction'),
  ]),
  group('payment', 'Payment Settings', 'Payment methods and providers live in Payment Management.', 'settings.payment.update', [],
    'No credentials, API keys or payment tokens are requested or stored.'),
  group('shipping', 'Shipping Settings', 'Zones, serviceability and rates live in Shipping.', 'settings.shipping.update', [],
    'No courier APIs are called. Existing orders keep their charges and estimates.'),
  group('orders', 'Order Settings', 'Rules for new mock orders. Existing orders are never renumbered or changed.', 'settings.orders.update', [
    text('numberFormat', 'Order number format', 'ORD-ADMIN-{SEQ}', { required: true, help: 'Include {SEQ} once.', ...on }),
    num('minimumMinor', 'Minimum order amount (paise)', 1, 0, 1_000_000_000, on),
    num('maximumMinor', 'Maximum order amount (paise, 0 = no limit)', 0, 0, 1_000_000_000, on),
    num('maximumQuantity', 'Maximum quantity per line', 100, 1, 10000, on),
    bool('manualConfirmation', 'Orders need manual confirmation', true, on),
    num('delayHours', 'Processing duration before an order is late (hours)', 48, 1, 720, on),
    bool('cancellation', 'Cancellation allowed', true, on),
    bool('partialCancellation', 'Partial cancellation allowed', true, on),
    bool('requireReason', 'Cancellation needs a reason', true, on),
    num('cancelWindowHours', 'Cancellation time window (hours)', 24, 0, 720),
    num('paymentTimeoutMinutes', 'Payment pending timeout (minutes)', 30, 1, 10080),
    bool('orderNotes', 'Customer order notes', true),
    bool('guestCheckout', 'Guest checkout', false),
    bool('notifyCustomer', 'Notify customer on order events', true),
  ]),
  group('returns-refunds', 'Return & Refund Settings', 'Return policies live in Returns & Refunds. Orders keep their own policy snapshot.', 'settings.returns.update', [],
    'No money moves from this page.'),
  group('sellers', 'Seller Settings', 'Onboarding rules live in Seller Management.', 'settings.sellers.update', [
    area('accountPolicy', 'Seller account policy'),
    num('productLimit', 'Products per seller (0 = no limit)', 0, 0, 100000),
    bool('notifySellers', 'Notify sellers about account events', true),
    text('agreementReference', 'Seller agreement reference'),
    area('checklist', 'Onboarding checklist', 'Business details\nTax information\nVerification documents\nBank proof', { help: 'One requirement per line.' }),
  ], 'Changing a setting never marks a seller verified.'),
  group('customers', 'Customer Settings', 'Account rules live in Customer Management.', 'settings.customers.update', [
    bool('guestCheckout', 'Guest checkout preference', false),
    bool('marketingDefault', 'New accounts subscribe to marketing', false),
    pick('reviewEligibility', 'Who may review', ['Verified buyers', 'Any signed-in customer']),
    num('inactivityDays', 'Account inactivity policy (days)', 365, 30, 3650),
    area('closurePolicy', 'Account cancellation policy'),
  ], 'Existing customer preferences are never reset. No real verification or deletion happens.'),
  group('security', 'Security Settings', 'Mock session and sign-in behaviour.', 'settings.security.update', [
    num('sessionHours', 'Session duration (hours)', 8, 1, 24, on),
    num('idleMinutes', 'Inactivity timeout (minutes, 0 = off)', 0, 0, 480, on),
    bool('rememberMe', 'Offer “remember me”', false),
    num('maxAttempts', 'Failed sign-ins before lockout', 5, 3, 10, on),
    num('lockMinutes', 'Lockout duration (minutes)', 5, 1, 60, on),
    bool('singleSession', 'One administrative session per account', false),
    num('passwordMinLength', 'Password minimum length', 12, 8, 64),
    bool('passwordSymbols', 'Password needs a symbol', true),
    bool('twoFactor', 'Two-factor authentication preference', false, { help: 'Not implemented. Needs a backend.' }),
    bool('recordActivity', 'Record administrative activity', true, { help: 'Configuration and sign-in events are always recorded.', ...on }),
    bool('recordDenied', 'Record access-denied events', true, on),
  ], 'This is a browser simulation and not a security boundary. Trusted IPs, device verification, password hashing, session revocation and rate limiting need a backend.'),
  group('integrations', 'Integration Settings', 'Simulated integrations. Credentials are never collected.', 'settings.integrations.manage', []),
  group('legal', 'Legal & Policy Settings', 'Links to CMS pages. Content is edited only in the CMS.', 'settings.legal.manage', []),
  group('maintenance', 'Maintenance Mode', 'Simulated maintenance notice.', 'settings.maintenance.manage', [
    bool('enabled', 'Maintenance mode on', false, on),
    text('title', 'Title', 'Scheduled maintenance', { required: true }),
    area('message', 'Message', 'We are making improvements and will be back shortly.', { required: true }),
    f('datetime', 'startsAt', 'Start', '', { help: 'Empty = immediately.', ...on }),
    f('datetime', 'endsAt', 'Expected end', '', on),
    many('interfaces', 'Affected future interfaces', ['Customer website', 'Seller panel', 'Delivery panel'], ['Customer website']),
    area('notes', 'Internal notes'),
  ], 'This does not control a real server. Administrators keep access, and the schedule is checked only while the app is open.'),
];

export const groupOf = (id: string) => groups.find((g) => g.id === id);
export const defaultsOf = (id: string): Values => Object.fromEntries((groupOf(id)?.fields ?? []).map((x) => [x.key, x.value]));

const formats = {
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email'],
  url: [/^https?:\/\/[^\s]+\.[^\s]+$/, 'Enter a full http(s) URL'],
  phone: [/^\+?[\d\s-]{7,16}$/, 'Enter a valid phone number'],
  gstin: [/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'GSTIN format is invalid'],
} as const;

function fieldSchema(x: Field): z.ZodType {
  if (x.type === 'boolean') return z.boolean();
  if (x.type === 'number') return z.number('Enter a number').int('Use a whole number').min(x.min!).max(x.max!);
  if (x.type === 'multi') return z.array(z.enum(x.options!)).min(1, 'Choose at least one');
  if (x.type === 'select') return z.enum(x.options!);
  if (x.type === 'image')
    return z.string().max(600_000, 'Image is too large').refine((v) => !v || /^data:image\/(png|jpeg|webp);base64,/.test(v), 'Use a JPEG, PNG or WebP image');
  if (x.type === 'color') return z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a #rrggbb color');
  let s: z.ZodType<string> = z.string().max(2000);
  if (x.required) s = s.refine((v) => v.trim(), 'Required');
  if (x.format) s = s.refine((v) => !v || formats[x.format!][0].test(v), formats[x.format][1]);
  return s;
}

export const schemaOf = (id: string) =>
  z.object(Object.fromEntries((groupOf(id)?.fields ?? []).map((x) => [x.key, fieldSchema(x)]))).superRefine((v, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (id === 'orders') {
      if (Number(v.maximumMinor) && Number(v.maximumMinor) < Number(v.minimumMinor)) fail('maximumMinor', 'Maximum must not be below the minimum');
      if (!/^[A-Z0-9-]*\{SEQ\}[A-Z0-9-]*$/.test(String(v.numberFormat))) fail('numberFormat', 'Include {SEQ} once, using uppercase letters, digits and hyphens');
    }
    if (id === 'maintenance' && v.startsAt && v.endsAt && String(v.endsAt) <= String(v.startsAt)) fail('endsAt', 'End must be after start');
  });
