import { asPurchase, orderVersion, readOrders } from './order-store';
import { dayKey, dayNumber, shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  daysAgo,
  emptyAddress,
  matches,
  type State,
  type Customer,
  type Stats,
  type Person,
  type Segment,
  type Entry,
} from '@/modules/admin/customers/shared/domain';
import { createOrders, type OrderRecord } from './purchases';
import { cities } from './catalog';

const key = 'commerce-admin-customers-v1';
const states = [
  'Maharashtra',
  'Karnataka',
  'Delhi',
  'Maharashtra',
  'Telangana',
  'Tamil Nadu',
  'West Bengal',
  'Rajasthan',
];
function legacy(id: string, name: string, date: string): Customer {
  const [firstName, lastName] = name.split(' '),
    n = Number(id) || 0;
  return {
    id,
    code: 'CUS-' + id,
    firstName,
    lastName,
    email: 'shopper' + id + '@example.test',
    phone: '900' + id.padStart(7, '0'),
    image: '',
    birth: '',
    gender: '',
    language: 'English',
    type: n % 43 === 0 ? 'Corporate' : n % 11 === 0 ? 'Wholesale' : 'Individual',
    groups: [
      n % 43 === 0 ? 'corporate' : n % 11 === 0 ? 'wholesale' : n % 17 === 0 ? 'vip' : 'regular',
    ],
    tags: '',
    source: n % 2 ? 'Website' : 'Mobile',
    emailCheck: n % 7 ? 'Verified' : 'Pending',
    phoneCheck: n % 5 ? 'Verified' : 'Unverified',
    status: n % 31 ? 'Active' : 'Inactive',
    registered: date,
    lastLogin: '',
    lastActivity: date,
    closedAt: '',
    payment: 'UPI',
    channel: 'Email',
    emailAlerts: true,
    sms: false,
    marketing: false,
    consent: false,
    createdAt: date,
    updatedAt: date,
    createdBy: 'Demo migration',
    unknown: false,
    frozen: false,
  };
}
function seed(): State {
  const date = todayKey(),
    stamp = { createdAt: date, updatedAt: date };
  const state: State = {
    start: Number(date.slice(0, 4)) - 2 + '-01-01',
    customers: {},
    addresses: [],
    events: [],
    entries: [],
    notes: [],
    restrictions: {},
    groups: ['Regular', 'VIP', 'Premium', 'Wholesale', 'Corporate', 'Employee'].map((name, i) => ({
      id: name.toLowerCase(),
      name,
      code: name.toUpperCase(),
      description: name + ' customers',
      membership: 'Manual',
      order: i,
      color: ['#5362d7', '#9744ca', '#b55a13', '#098071', '#426188', '#855342'][i],
      active: true,
      discount: '',
      coupon: '',
      shipping: '',
      priority: 'Standard',
      multiplier: 1,
      ...stamp,
    })),
    tiers: ['Bronze', 'Silver', 'Gold', 'Platinum'].map((name, i) => ({
      id: name,
      name,
      order: i,
      points: i * 100,
      spending: i * 1000,
      multiplier: 1 + i / 4,
      active: true,
      benefits: '',
    })),
    segments: [],
    settings: {
      registration: true,
      requireBirth: false,
      requireGender: false,
      requireEmail: false,
      requirePhone: false,
      sources: 'Admin, Website, Mobile',
      defaultGroup: 'regular',
      updates: true,
      maxAddresses: 10,
      restrictions: true,
      closure: true,
      multipleGroups: true,
      benefitPriority: 'Display order',
      wallet: true,
      promotions: true,
      refunds: true,
      manual: true,
      freezeOnRestriction: true,
      rewards: true,
      defaultTier: 'Bronze',
      pointsPer100: 1,
      minRedemption: 50,
      expiryDays: 365,
      emailAlerts: true,
      sms: false,
      consent: false,
      language: 'English',
      newDays: 30,
      frequentOrders: 5,
      loyalOrders: 12,
      riskDays: 60,
      dormantDays: 120,
    },
  };
  const rules: [
    string,
    Segment['rules'][number]['field'],
    Segment['rules'][number]['op'],
    string,
  ][] = [
    ['New in 30 days', 'daysRegistered', '<=', '30'],
    ['Over five orders', 'orders', '>', '5'],
    ['High spend', 'spending', '>=', '20000'],
    ['Repeat buyers', 'completed', '>=', '2'],
    ['No recent purchase', 'daysSincePurchase', '>=', '90'],
    ['Wallet credit', 'balance', '>', '0'],
    ['Frequent returns', 'returnRate', '>', '20'],
    ['Verified email', 'emailCheck', '=', 'Verified'],
  ];
  state.segments = rules.map(([name, field, op, value], i) => ({
    id: 'segment-' + i,
    name,
    description: '',
    rules: [{ field, op, value }],
    join: 'AND',
    active: true,
    createdBy: 'Demo',
    evaluated: date,
    ...stamp,
  }));
  ['Maya Sen', 'Neil Roy', 'Diya Paul', 'Amal Das'].forEach((name, i) => {
    const id = String(5000 + i),
      c = legacy(id, name, shiftDay(date, -i));
    state.customers[id] = c;
    c.status = i === 1 ? 'Blocked' : i === 2 ? 'Suspended' : 'Active';
    c.unknown = i === 3;
    if (i === 1 || i === 2)
      state.restrictions[id] = {
        status: c.status,
        reason: 'Demo account review',
        notes: '',
        effective: date,
        review: '',
        capabilities: ['New orders', 'Mock login'],
      };
    for (let j = 0; j < (i ? 1 : 2); j++)
      state.addresses.push({
        ...emptyAddress,
        id: 'addr-' + id + j,
        customerId: id,
        label: j ? 'Office' : 'Home',
        type: j ? 'Work' : 'Home',
        line1: '12 Demo Lane',
        recipient: name,
        phone: c.phone,
        city: cities[i],
        district: cities[i],
        state: states[i],
        pin: '400001',
        defaultShipping: !j,
        defaultBilling: !j,
        ...stamp,
      });
    for (const ledger of ['Wallet', 'Rewards'] as const) {
      const amount = ledger === 'Wallet' ? 12500 : 150;
      state.entries.push({
        id: ledger + id,
        ledger,
        customerId: id,
        walletId: 'wallet-' + id,
        date,
        by: 'Demo',
        amount,
        type: ledger === 'Wallet' ? 'Promotional credit' : 'Welcome points',
        reference: ledger + id,
        referenceType: 'Adjustment',
        referenceId: ledger + id,
        reason: 'Demo welcome',
        notes: '',
        before: 0,
        after: amount,
        status: 'Posted',
        expires: ledger === 'Rewards' ? shiftDay(date, 20) : '',
      });
    }
  });
  return state;
}
export function readCustomers(): State {
  const raw = localStorage.getItem(key);
  if (raw) return JSON.parse(raw);
  const state = seed();
  saveCustomers(state);
  return state;
}
export function saveCustomers(state: State) {
  localStorage.setItem(key, JSON.stringify(state));
}
export function purchaseStats(rows: OrderRecord[], unknown = false): Stats {
  const completed = rows.filter((o) => o.status === 'Delivered'),
    returned = rows.filter((o) => o.status === 'Returned' || o.returnedUnits).length,
    cancelled = rows.filter((o) => o.status === 'Cancelled').length;
  const spending = completed.reduce((s, o) => s + o.total - o.refund, 0),
    closed = completed.length + cancelled + rows.filter((o) => o.status === 'Returned').length;
  return {
    orders: unknown ? null : rows.length,
    completed: unknown ? null : completed.length,
    cancelled: unknown ? null : cancelled,
    returned: unknown ? null : returned,
    pending: unknown ? null : rows.length - closed,
    spending: unknown ? null : spending,
    average: completed.length ? Math.round((spending * 100) / completed.length) / 100 : null,
    firstPurchase: completed[0]?.date ?? '',
    lastPurchase: completed.at(-1)?.date ?? '',
    returnRate: rows.length ? (100 * returned) / rows.length : null,
  };
}
function legacyHistory(start: string) {
  const orders: OrderRecord[] = [],
    byId = new Map<string, OrderRecord[]>(),
    base = new Map<string, Customer>();
  for (let d = dayNumber(start), end = dayNumber(todayKey()); d <= end; d++) {
    for (const o of createOrders(d, dayKey(d))) {
      const id = String(o.customerId);
      if (!byId.has(id)) {
        byId.set(id, []);
        base.set(id, legacy(id, o.customer, o.newCustomer ? o.date : shiftDay(start, -1)));
      }
      orders.push(o);
      byId.get(id)!.push(o);
      base.get(id)!.lastActivity = o.date;
    }
  }
  return { orders, byId, base };
}
let original: ReturnType<typeof legacyHistory> | undefined,
  legacyKey = '';
function history(start: string) {
  if (!original || legacyKey !== start + todayKey()) {
    original = legacyHistory(start);
    legacyKey = start + todayKey();
  }
  const { base } = original,
    orders = original.orders.slice(),
    byId = new Map(original.byId);
  for (const order of readOrders().orders) {
    const row = asPurchase(order),
      id = String(row.customerId);
    orders.push(row);
    byId.set(id, (byId.get(id) ?? []).slice());
    byId.get(id)!.push(row);
  }
  orders.sort((a, b) => a.date.localeCompare(b.date));

  return { orders, byId, base };
}
let records: ReturnType<typeof history>,
  windowKey = '';
function project(state: State) {
  const now = todayKey();
  const previous = snapshot;
  const revisionKey = state.start + now + orderVersion();
  const reusable =
    previous &&
    windowKey === revisionKey &&
    JSON.stringify([state.tiers, state.settings, state.segments]) ===
      JSON.stringify([previous.state.tiers, previous.state.settings, previous.state.segments]);
  if (windowKey !== revisionKey) {
    records = history(state.start);
    windowKey = revisionKey;
  }
  const customers = new Map(records.base);
  for (const c of Object.values(state.customers)) customers.set(c.id, c);
  const people = new Map<string, Person>(),
    s = state.settings;
  const balances = new Map<string, number>();
  for (const e of state.entries) {
    const k = e.ledger + e.customerId;
    balances.set(k, (balances.get(k) ?? 0) + e.amount);
  }
  const ranking = state.tiers
    .filter((t) => t.active)
    .sort((a, b) => b.order - a.order || a.id.localeCompare(b.id));
  const addresses = new Map(
    state.addresses
      .filter((a) => a.active)
      .sort((a, b) => Number(a.defaultShipping) - Number(b.defaultShipping))
      .map((a) => [a.customerId, a]),
  );
  for (const c of customers.values()) {
    if (reusable && previous.customers.get(c.id) === c) {
      people.set(c.id, previous.people.get(c.id)!);
      continue;
    }
    const rows = records.byId.get(c.id) ?? [],
      stats = purchaseStats(rows, c.unknown),
      a = addresses.get(c.id);
    const city = a?.city ?? rows[0]?.city ?? '',
      points = balances.get('Rewards' + c.id) ?? 0;
    const daysRegistered = daysAgo(c.registered),
      daysSincePurchase = stats.lastPurchase
        ? daysAgo(stats.lastPurchase)
        : c.unknown
          ? null
          : daysRegistered;
    const n = stats.completed ?? 0;
    const engagement =
      daysSincePurchase === null
        ? 'Unavailable'
        : daysSincePurchase >= s.dormantDays
          ? 'Dormant'
          : daysSincePurchase >= s.riskDays
            ? 'At-risk'
            : n >= s.loyalOrders
              ? 'Loyal'
              : n >= s.frequentOrders
                ? 'Frequent'
                : n >= 2
                  ? 'Returning'
                  : daysRegistered <= s.newDays
                    ? 'New'
                    : 'Occasional';
    const p: Person = {
      ...c,
      ...stats,
      name: c.firstName + ' ' + c.lastName,
      city,
      state: a?.state ?? states[cities.indexOf(city)] ?? '',
      balance: (balances.get('Wallet' + c.id) ?? 0) / 100,
      points,
      tier:
        ranking.find(
          (t) =>
            points >= t.points &&
            (t.spending === 0 || (stats.spending !== null && stats.spending >= t.spending)),
        )?.id ?? s.defaultTier,
      engagement,
      segments: [],
      daysRegistered,
      daysSincePurchase,
    };
    p.segments = state.segments.filter((x) => x.active && matches(p, x)).map((x) => x.id);
    people.set(p.id, p);
  }
  return { ...records, people, customers, all: Array.from(people.values()), state };
}
let snapshot: ReturnType<typeof project> | undefined,
  revision = '';
export function customerData() {
  const raw = localStorage.getItem(key),
    version = todayKey() + raw + orderVersion();
  if (!snapshot || version !== revision) {
    snapshot = project(readCustomers());
    revision = todayKey() + localStorage.getItem(key) + orderVersion();
  }
  return snapshot;
}
export function expiring(entries: Entry[]) {
  const lots: { amount: number; expires: string }[] = [];
  for (const e of entries.filter((x) => x.ledger === 'Rewards')) {
    if (e.amount > 0) lots.push({ amount: e.amount, expires: e.expires });
    else {
      let left = -e.amount;
      lots.sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
      for (const lot of lots) {
        const used = Math.min(left, lot.amount);
        lot.amount -= used;
        left -= used;
      }
    }
  }
  return lots.filter((x) => x.amount && x.expires && daysAgo(x.expires) >= -30);
}
