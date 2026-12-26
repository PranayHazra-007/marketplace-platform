import type { PermissionKey } from '../constants/permissions';

export type { PermissionKey };

export type AdminAccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
/** An administrator identity. External marketplace accounts (sellers, customers) are never stored here. */
export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  department: string;
  designation: string;
  status: AdminAccountStatus;
  lastLoginAt: string;
  createdAt: string;
  /** Links the identity to its support agent record. */
  supportAgentId?: string;
};

export type PermissionRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ScopeType =
  | 'all'
  | 'assigned_warehouses'
  | 'assigned_sellers'
  | 'assigned_regions'
  | 'assigned_tickets'
  | 'own'
  | 'selected';
export type ResourceScope = { type: ScopeType; ids: string[] };
export type ResourceType = 'warehouse' | 'seller' | 'ticket' | 'region' | 'record';
export type ResourceRef = { type: ResourceType; id?: string; ownerId?: string };

export type PermissionAction =
  | 'view' | 'create' | 'update' | 'delete' | 'export' | 'manage' | 'approve' | 'reject'
  | 'publish' | 'assign' | 'suspend' | 'cancel' | 'confirm' | 'reconcile' | 'process'
  | 'adjust' | 'transfer' | 'send' | 'schedule' | 'escalate' | 'resolve' | 'reply';

export type Permission = {
  key: PermissionKey;
  name: string;
  description: string;
  group: string;
  module: string;
  submodule?: string;
  action: PermissionAction;
  risk: PermissionRiskLevel;
  scopes: ScopeType[];
  dependencies: PermissionKey[];
  status: 'active' | 'deprecated';
};

export type RoleKey = string;
export type RoleType = 'system' | 'custom';
export type RoleStatus = 'active' | 'disabled' | 'archived';
export type RolePermission = PermissionKey;
export type Role = {
  id: string;
  key: RoleKey;
  name: string;
  description: string;
  type: RoleType;
  status: RoleStatus;
  color: string;
  /** Empty for the Super Admin role, which always holds every registered permission. */
  permissions: RolePermission[];
  isSuper?: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type AssignmentStatus = 'active' | 'revoked';
export type RoleAssignment = {
  id: string;
  userId: string;
  roleId: string;
  scope: ResourceScope;
  status: AssignmentStatus;
  startsAt: string;
  expiresAt: string;
  assignedBy: string;
  assignedAt: string;
  reason: string;
};

export type PolicyEffect = 'allow' | 'deny';
export type PolicyCondition =
  | { type: 'account_status'; values: AdminAccountStatus[] }
  | { type: 'assignment_status'; values: ('current' | 'expired' | 'none')[] }
  | { type: 'resource_assigned' }
  | { type: 'ownership' }
  | { type: 'date_range'; from: string; to: string }
  | { type: 'business_hours'; startHour: number; endHour: number; days: number[] };
export type AccessPolicy = {
  id: string;
  name: string;
  description: string;
  effect: PolicyEffect;
  status: 'active' | 'disabled' | 'archived';
  /** Targets. Both empty means every admin. */
  roleIds: string[];
  userIds: string[];
  permissions: PermissionKey[];
  scope: ResourceScope;
  conditions: PolicyCondition[];
  validFrom: string;
  validUntil: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type AccessData = {
  users: AdminAccount[];
  roles: Role[];
  assignments: RoleAssignment[];
  policies: AccessPolicy[];
};

export type AuthorizationContext = { resource?: ResourceRef; now?: string };
export type AccessRequest = AuthorizationContext & {
  userId: string;
  permission: PermissionKey;
  /** Simulation only: evaluate these roles instead of the user's assignments. */
  roleIds?: string[];
};
export type AccessDecision = {
  allowed: boolean;
  reason: string;
  matchedRoles: string[];
  matchedPermissions: PermissionKey[];
  matchedPolicies: string[];
  applicableScopes: ResourceScope[];
  missingPermissions: PermissionKey[];
  expiredAssignments: string[];
  inactiveRoles: string[];
};
export type EffectivePermission = { key: PermissionKey; scopes: ResourceScope[]; roles: string[] };
export type AccessSimulation = AccessRequest & { decision: AccessDecision };

export type AccessHistoryEvent = {
  id: string;
  type: string;
  actor: string;
  target: string;
  targetId: string;
  module: string;
  action: string;
  previous: string;
  next: string;
  outcome: 'Success' | 'Denied';
  reason: string;
  at: string;
};

export type AccessStore = AccessData & { history: AccessHistoryEvent[]; sequence: number };

/** What the client learns about its own session. Computed by the mock service, never by the caller. */
export type MyAccess = {
  user: AdminAccount;
  roles: { id: string; key: RoleKey; name: string }[];
  isSuper: boolean;
  effective: EffectivePermission[];
  expiresAt: string;
};
