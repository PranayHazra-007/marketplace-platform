import { mockAgents } from '@/modules/admin/shipping/shared/domain';
import { listSellers } from '@/modules/admin/sellers/shared/services/repository';
import type {
  AudienceCondition,
  NotificationChannel,
  NotificationPurpose,
  Recipient,
  RecipientType,
  NotificationStore,
  PreferenceSet,
} from '@/modules/admin/notifications/types';
import { inQuietHours } from '@/modules/admin/notifications/utils/time';
import { customerData } from './customers';
import { readShipping } from './shipping-store';

/** Hash of a text. The mock outcomes use it, so the same record always gives the same result. */
export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}
export const currentAdmin = 'admin-super';
const adminEmail = String(import.meta.env.VITE_SUPER_ADMIN_EMAIL || 'admin@example.test');
/** Admin Users Management does not exist yet. These fictional accounts stand in for it. */
const admins: Recipient[] = [
  ['admin-super', 'Super Admin', adminEmail, 'Super Admin', 'Platform'],
  [
    'admin-ops',
    'Meera Joshi (demo)',
    'meera.demo@example.test',
    'Operations Manager',
    'Operations',
  ],
  ['admin-support', 'Rahul Menon (demo)', 'rahul.demo@example.test', 'Support Lead', 'Support'],
  ['admin-catalog', 'Sana Iyer (demo)', 'sana.demo@example.test', 'Catalog Manager', 'Catalog'],
].map(([id, name, email, role, team], i) => ({
  id,
  type: 'Admin' as const,
  name,
  email,
  phone: i ? '90000011' + i + '0' : '',
  deviceRegistered: true,
  attrs: { role, team, status: i === 3 ? 'Inactive' : 'Active' },
}));
const money = (minor: number | null) => Math.round((minor ?? 0) / 100);

function* customers(): Generator<Recipient> {
  for (const p of customerData().all)
    yield {
      id: p.id,
      type: 'Customer',
      name: p.name,
      email: p.email,
      phone: p.phone,
      deviceRegistered: hash('device' + p.id) > 0.3,
      attrs: {
        status: p.status,
        registered: p.registered,
        city: p.city,
        orders: p.orders ?? 0,
        spending: money(p.spending),
        lastPurchase: p.lastPurchase ?? '',
        group: p.groups.join(', '),
        marketing: p.marketing ? 'Opted in' : 'Opted out',
      },
    };
}
function sellers(): Recipient[] {
  const page = listSellers({
    search: '',
    status: 'all',
    verification: 'all',
    type: 'all',
    category: '',
    state: '',
    city: '',
    tier: 'all',
    commissionPlan: '',
    registeredFrom: '',
    registeredTo: '',
    sort: 'name',
    direction: 'asc',
    page: 1,
    pageSize: 1000,
  });
  return page.items.map((s) => ({
    id: s.id,
    type: 'Seller' as const,
    name: s.storeName || s.name,
    email: s.email,
    phone: s.phone,
    deviceRegistered: hash('device' + s.id) > 0.2,
    attrs: {
      approval: s.onboardingStatus,
      status: s.accountStatus,
      category: s.categoryIds[0] ?? '',
      registered: s.registrationDate.slice(0, 10),
      products: s.productCount,
      sales: money(s.salesMinor),
      city: s.businessAddress.city,
    },
  }));
}
function agents(): Recipient[] {
  const s = readShipping();
  const done = (id: string) =>
    s.assignments.filter((a) => a.agentId === id && a.status === 'Completed').length;
  return (s.agents.length ? s.agents : mockAgents()).map((a, i) => ({
    id: a.id,
    type: 'Delivery Agent' as const,
    name: a.name,
    email: '',
    phone: '9000002' + String(i).padStart(3, '0'),
    deviceRegistered: true,
    attrs: { status: a.status, zone: a.zoneIds.join(', ') || 'All zones', deliveries: done(a.id) },
  }));
}
export function* people(type: RecipientType): Generator<Recipient> {
  if (type === 'Customer') yield* customers();
  else yield* type === 'Seller' ? sellers() : type === 'Admin' ? admins : agents();
}
export function findPerson(type: RecipientType, id: string): Recipient | undefined {
  if (type === 'Customer') {
    const p = customerData().people.get(id);
    return p
      ? [...[p]].map((x) => ({
          id: x.id,
          type,
          name: x.name,
          email: x.email,
          phone: x.phone,
          deviceRegistered: hash('device' + x.id) > 0.3,
          attrs: {
            status: x.status,
            registered: x.registered,
            city: x.city,
            orders: x.orders ?? 0,
            spending: money(x.spending),
            lastPurchase: x.lastPurchase ?? '',
            group: x.groups.join(', '),
            marketing: x.marketing ? 'Opted in' : 'Opted out',
          },
        }))[0]
      : undefined;
  }
  for (const r of people(type)) if (r.id === id) return r;
  return undefined;
}
export function searchPeople(type: RecipientType, term: string, limit = 20) {
  const t = term.trim().toLowerCase();
  const out: Recipient[] = [];
  for (const r of people(type)) {
    if (t && !(r.name + ' ' + r.email + ' ' + r.id).toLowerCase().includes(t)) continue;
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
export function matches(attrs: Recipient['attrs'], conditions: AudienceCondition[]) {
  return conditions.every(({ field, op, value }) => {
    const have = attrs[field];
    if (have === undefined || have === '') return false;
    const numeric = typeof have === 'number' && value.trim() !== '' && !Number.isNaN(Number(value));
    const a = numeric ? (have as number) : String(have).toLowerCase();
    const b = numeric ? Number(value) : value.toLowerCase();
    if (op === 'contains') return String(a).includes(String(b));
    if (op === '=') return a === b;
    if (op === '!=') return a !== b;
    if (op === '>') return a > b;
    if (op === '>=') return a >= b;
    if (op === '<') return a < b;
    return a <= b;
  });
}

// Preferences. A recipient that nobody changed gets a fixed default made from the id.

export function preferenceOf(
  s: NotificationStore,
  r: Pick<Recipient, 'id' | 'type'>,
): PreferenceSet {
  const saved = s.preferences.find((p) => p.userId === r.id);
  if (saved) return saved;
  const h = (k: string) => hash(k + r.id);
  return {
    userId: r.id,
    channels: {
      'In-App': true,
      Email: h('e') > 0.04,
      SMS: h('s') > 0.12,
      Push: h('p') > 0.18,
      WhatsApp: h('w') > 0.3,
    },
    promotional:
      r.type === 'Customer' ? h('promo') > 0.28 : r.type === 'Seller' ? h('promo') > 0.1 : false,
    categories: {},
    quietFrom: '',
    quietTo: '',
    language: 'English',
    zone: 'Asia/Kolkata',
  };
}
export type Eligibility = { ok: boolean; status: 'Pending' | 'Skipped' | 'Failed'; reason: string };
/**
 * Whether a message can go to a person on a channel. Security and system messages ignore opt-outs.
 * Promotional messages never bypass an opt-out. Nothing here changes the stored preferences.
 */
export function canReach(
  s: NotificationStore,
  r: Recipient,
  channel: NotificationChannel,
  n: { purpose: NotificationPurpose; category: string },
  at: string,
): Eligibility {
  const no = (status: 'Skipped' | 'Failed', reason: string): Eligibility => ({
    ok: false,
    status,
    reason,
  });
  if (!s.settings.channelEnabled[channel]) return no('Skipped', 'Channel disabled');
  if (channel === 'Email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email))
    return no('Failed', r.email ? 'Invalid recipient address' : 'Invalid recipient address');
  if (
    (channel === 'SMS' || channel === 'WhatsApp') &&
    !/^\d{8,15}$/.test(r.phone.replace(/\D/g, ''))
  )
    return no('Skipped', 'Missing phone number');
  if (channel === 'Push' && !r.deviceRegistered) return no('Skipped', 'No registered device');
  const p = preferenceOf(s, r);
  const must = n.purpose === 'Security' || n.purpose === 'System';
  if (!must) {
    if (!p.channels[channel]) return no('Skipped', 'Recipient preference restriction');
    if (
      n.purpose === 'Promotional' &&
      (!p.promotional || p.categories[n.category as never] === false)
    )
      return no('Skipped', 'Recipient preference restriction');
    const [from, to] = [p.quietFrom || s.settings.quietFrom, p.quietTo || s.settings.quietTo];
    if (n.purpose === 'Promotional' && inQuietHours(at, from, to, p.zone))
      return no('Skipped', 'Quiet hours');
  }
  return { ok: true, status: 'Pending', reason: '' };
}
