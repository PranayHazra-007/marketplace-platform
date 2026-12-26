import { listSellers } from '@/modules/admin/sellers/shared/services/repository';
import { groupValues } from '@/shared/configuration/store';
import { superRoleId, systemRoles } from '@/shared/access-control/constants/roles';
import type {
  AccessHistoryEvent,
  AccessPolicy,
  AccessStore,
  AdminAccount,
  ResourceScope,
  Role,
  RoleAssignment,
} from '@/shared/access-control/types';
import { readSupport } from './support-store';

// shortcut: one localStorage document, like the other modules. History is capped at 1000 events.
export const accessStorageKey = 'commerce-admin-access-v1';
export const sessionStorageKey = 'commerce-admin-mock-session';
export const bootstrapUserId = 'adm-001';

export function readAccess(): AccessStore {
  const raw = localStorage.getItem(accessStorageKey);
  if (raw) return JSON.parse(raw) as AccessStore;
  const seeded = seed();
  saveAccess(seeded);
  return seeded;
}
export function saveAccess(store: AccessStore) {
  store.history = store.history.slice(-1000);
  try {
    localStorage.setItem(accessStorageKey, JSON.stringify(store));
  } catch {
    throw new Error('Browser storage is full. Clear demo data and try again.');
  }
}

export type Session = { userId: string; expiresAt: string };
export function readSession(): Session | null {
  const raw = localStorage.getItem(sessionStorageKey);
  const session = raw ? (JSON.parse(raw) as Session) : null;
  return session && session.expiresAt > new Date().toISOString() ? session : null;
}
export function startSession(userId: string) {
  const session = {
    userId,
    expiresAt: new Date(
      Date.now() + Number(groupValues('security').sessionHours) * 3_600_000,
    ).toISOString(),
  };
  localStorage.setItem(sessionStorageKey, JSON.stringify(session));
  const store = readAccess();
  const user = store.users.find((u) => u.id === userId);
  if (user) user.lastLoginAt = new Date().toISOString();
  saveAccess(store);
}
export const endSession = () => localStorage.removeItem(sessionStorageKey);

export function addEvent(
  store: AccessStore,
  event: Partial<AccessHistoryEvent> &
    Pick<AccessHistoryEvent, 'type' | 'actor' | 'target' | 'module' | 'action'>,
) {
  store.sequence += 1;
  store.history.push({
    id: 'evt-' + String(store.sequence).padStart(5, '0'),
    targetId: '',
    previous: '',
    next: '',
    outcome: 'Success',
    reason: '',
    at: new Date().toISOString(),
    ...event,
  });
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();

const extraUsers: [string, string, string][] = [
  ['Meera Joshi', 'Operations', 'Platform Administrator'],
  ['Aditya Kulkarni', 'Catalog', 'Catalog Lead'],
  ['Farah Khan', 'Supply', 'Inventory Controller'],
  ['Harish Patel', 'Supply', 'Warehouse Supervisor'],
  ['Ishita Banerjee', 'Marketplace', 'Seller Success Lead'],
  ['Joseph Mathew', 'Customer Experience', 'Customer Lead'],
  ['Kavya Reddy', 'Operations', 'Order Desk Lead'],
  ['Manish Gupta', 'Finance', 'Finance Controller'],
  ['Nisha Pillai', 'Logistics', 'Logistics Lead'],
  ['Omkar Shetty', 'Marketing', 'Growth Manager'],
  ['Pooja Saxena', 'Marketing', 'Content Editor'],
  ['Ravi Chandran', 'Strategy', 'Business Analyst'],
  ['Sunita Rao', 'Compliance', 'Internal Auditor'],
];

function seed(): AccessStore {
  const agents = readSupport().agents;
  const profile = (
    i: number,
    name: string,
    email: string,
    department: string,
    designation: string,
  ): AdminAccount => ({
    id: 'adm-' + String(i).padStart(3, '0'),
    name,
    email,
    phone: '+91 90000 ' + String(10000 + i),
    avatar: '',
    department,
    designation,
    status: 'ACTIVE',
    lastLoginAt: i % 4 ? day(-(i % 9)) : '',
    createdAt: day(-200 + i * 3),
  });
  // Support agents are already admin identities. Reuse them instead of creating second copies.
  const users = agents.map((a, i) => ({
    ...profile(
      i + 1,
      a.name,
      a.email,
      i ? 'Customer Experience' : 'Administration',
      i ? 'Support Specialist' : 'Owner',
    ),
    supportAgentId: a.id,
  }));
  extraUsers.forEach(([name, department, designation]) => {
    const email = name.split(' ')[0].toLowerCase() + '@admin.example.test';
    users.push(
      profile(users.length + 1, name, email, department, designation) as (typeof users)[number],
    );
  });
  const byName = (name: string) => users.find((u) => u.name === name)!.id;
  users.find((u) => u.id === byName('Karan Bose'))!.status = 'INACTIVE';
  users.find((u) => u.id === byName('Divya Rao'))!.status = 'SUSPENDED';

  const roles: Role[] = systemRoles.map((r) => ({
    ...r,
    type: 'system',
    status: 'active',
    isSuper: r.id === superRoleId,
    createdBy: 'System',
    createdAt: day(-300),
    updatedAt: day(-300),
  }));
  const custom = (
    key: string,
    name: string,
    description: string,
    permissions: Role['permissions'],
    status: Role['status'] = 'active',
  ): Role => ({
    id: 'role-' + key.replaceAll('_', '-'),
    key,
    name,
    description,
    type: 'custom',
    status,
    color: '#0f766e',
    permissions,
    createdBy: users[0].name,
    createdAt: day(-60),
    updatedAt: day(-12),
  });
  roles.push(
    custom('catalog_reviewer', 'Catalog Reviewer', 'Reviews and approves product submissions.', [
      'catalog.products.view',
      'catalog.products.approve',
      'catalog.products.reject',
    ]),
    custom('seller_auditor', 'Seller Auditor', 'Read-only access to sellers.', [
      'sellers.view',
      'sellers.export',
    ]),
    custom(
      'seasonal_marketing',
      'Seasonal Marketing',
      'Temporary campaign support.',
      ['promotions.view', 'promotions.create', 'promotions.update'],
      'disabled',
    ),
  );

  const sellerIds = listSellers({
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
    pageSize: 3,
  }).items.map((s) => s.id);

  const assignments: RoleAssignment[] = [];
  const give = (
    name: string,
    roleKey: string,
    scope: ResourceScope = { type: 'all', ids: [] },
    from = -90,
    to?: number,
  ) => {
    assignments.push({
      id: 'asg-' + String(assignments.length + 1).padStart(3, '0'),
      userId: byName(name),
      roleId: 'role-' + roleKey.replaceAll('_', '-'),
      scope,
      status: 'active',
      startsAt: day(from),
      expiresAt: to === undefined ? '' : day(to),
      assignedBy: users[0].name,
      assignedAt: day(Math.min(from, -1)),
      reason: 'Initial demo setup',
    });
  };
  const tickets: ResourceScope = { type: 'assigned_tickets', ids: [] };
  give(users[0].name, 'super_admin', undefined, -300);
  give('Asha Verma', 'support_agent', tickets);
  give('Vikram Nair', 'support_agent', tickets);
  give('Neha Kapoor', 'support_agent', tickets);
  give('Arjun Das', 'support_manager');
  give('Sana Sheikh', 'support_agent', tickets);
  give('Rahul Iyer', 'support_manager');
  give('Priya Menon', 'support_agent', tickets);
  give('Priya Menon', 'content_manager', undefined, -30, 30);
  give('Karan Bose', 'support_agent', tickets);
  give('Divya Rao', 'support_agent', tickets);
  give('Meera Joshi', 'platform_admin');
  give('Aditya Kulkarni', 'catalog_manager');
  give('Aditya Kulkarni', 'catalog_reviewer');
  give('Farah Khan', 'inventory_manager');
  give('Harish Patel', 'warehouse_manager', {
    type: 'assigned_warehouses',
    ids: ['warehouse-kolkata'],
  });
  give('Ishita Banerjee', 'seller_manager', {
    type: 'assigned_sellers',
    ids: sellerIds.slice(0, 2),
  });
  give('Joseph Mathew', 'customer_manager');
  give('Kavya Reddy', 'order_manager');
  give('Manish Gupta', 'finance_manager');
  give('Nisha Pillai', 'logistics_manager');
  give('Omkar Shetty', 'marketing_manager');
  give('Omkar Shetty', 'content_manager', undefined, -120, -5);
  give('Pooja Saxena', 'content_manager');
  give('Ravi Chandran', 'analyst');
  give('Sunita Rao', 'auditor');

  const policy = (
    i: number,
    p: Pick<
      AccessPolicy,
      'name' | 'description' | 'effect' | 'status' | 'roleIds' | 'permissions' | 'conditions'
    >,
  ): AccessPolicy => ({
    id: 'pol-' + String(i).padStart(3, '0'),
    userIds: [],
    scope: { type: 'all', ids: [] },
    validFrom: '',
    validUntil: '',
    createdBy: users[0].name,
    createdAt: day(-40),
    updatedAt: day(-40),
    ...p,
  });
  const policies = [
    policy(1, {
      name: 'No customer export for Platform Admin',
      description: 'Keeps bulk customer data with customer managers.',
      effect: 'deny',
      status: 'active',
      roleIds: ['role-platform-admin'],
      permissions: ['customers.export'],
      conditions: [],
    }),
    policy(2, {
      name: 'Refunds in business hours',
      description: 'Blocks refund processing outside 09:00 to 19:00 on weekdays.',
      effect: 'deny',
      status: 'disabled',
      roleIds: ['role-finance-manager'],
      permissions: ['refunds.process'],
      conditions: [
        { type: 'business_hours', startHour: 19, endHour: 24, days: [0, 1, 2, 3, 4, 5, 6] },
      ],
    }),
    policy(3, {
      name: 'Inactive accounts cannot export',
      description: 'Defence in depth for exports.',
      effect: 'deny',
      status: 'active',
      roleIds: [],
      permissions: ['payments.export'],
      conditions: [{ type: 'account_status', values: ['INACTIVE', 'SUSPENDED'] }],
    }),
  ];

  const store: AccessStore = { users, roles, assignments, policies, history: [], sequence: 0 };
  const actor = users[0].name;
  addEvent(store, {
    type: 'Role created',
    actor,
    target: 'Catalog Reviewer',
    targetId: 'role-catalog-reviewer',
    module: 'Roles',
    action: 'create',
    next: '3 permissions',
    at: day(-60),
  });
  addEvent(store, {
    type: 'Permission revoked',
    actor,
    target: 'Seller Auditor',
    targetId: 'role-seller-auditor',
    module: 'Roles',
    action: 'update',
    previous: 'sellers.update',
    reason: 'Read-only role',
    at: day(-20),
  });
  addEvent(store, {
    type: 'Admin account status changed',
    actor,
    target: 'Divya Rao',
    targetId: byName('Divya Rao'),
    module: 'Admin Users',
    action: 'status',
    previous: 'ACTIVE',
    next: 'SUSPENDED',
    at: day(-9),
  });
  assignments
    .slice(-6)
    .forEach((a, i) =>
      addEvent(store, {
        type: 'Role assigned',
        actor,
        target: users.find((u) => u.id === a.userId)!.name,
        targetId: a.userId,
        module: 'Role Assignment',
        action: 'assign',
        next: roles.find((r) => r.id === a.roleId)!.name,
        at: day(-6 + i),
      }),
    );
  return store;
}
