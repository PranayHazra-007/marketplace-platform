import { z } from 'zod';
import { permissionKeys, type PermissionKey } from '@/shared/access-control/constants/permissions';

const permission = z.enum(permissionKeys as [PermissionKey, ...PermissionKey[]]);
const date = z.string().regex(/^(\d{4}-\d{2}-\d{2}(T.*)?)?$/, 'Use a valid date.');
export const scopeSchema = z.object({
  type: z.enum(['all', 'assigned_warehouses', 'assigned_sellers', 'assigned_regions', 'assigned_tickets', 'own', 'selected']),
  ids: z.array(z.string()).max(200),
});

export const roleSchema = z.object({
  name: z.string().trim().min(3, 'Use at least 3 characters.').max(60),
  key: z.string().regex(/^[a-z][a-z0-9_]{2,40}$/, 'Use lower case letters, numbers and underscores, starting with a letter.'),
  description: z.string().trim().min(5, 'Describe what the role is for.').max(300),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  status: z.enum(['active', 'disabled']),
  permissions: z.array(permission).min(1, 'Choose at least one permission.'),
});
export type RoleInput = z.infer<typeof roleSchema>;
export const confirmations = {
  confirm: z.boolean().optional(),
  confirmHighPrivilege: z.boolean().optional(),
};

export const assignmentSchema = z.object({
  userIds: z.array(z.string()).min(1, 'Choose at least one admin.'),
  roleIds: z.array(z.string()).min(1, 'Choose at least one role.'),
  mode: z.enum(['add', 'replace']),
  scope: scopeSchema,
  startsAt: date,
  expiresAt: date,
  reason: z.string().trim().max(300),
  preview: z.boolean().optional(),
  ...confirmations,
});
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const userSchema = z.object({
  name: z.string().trim().min(2, 'Enter the full name.').max(80),
  email: z.email('Enter a valid email.'),
  phone: z.string().trim().regex(/^$|^\+?[\d ()-]{7,20}$/, 'Enter a valid phone number.'),
  avatar: z.string().trim().max(500).refine((v) => !v || v.startsWith('https://') || v.startsWith('/'), 'Use an https or site image address.'),
  department: z.string().trim().min(2, 'Enter the department.').max(60),
  designation: z.string().trim().min(2, 'Enter the designation.').max(60),
});
export type UserInput = z.infer<typeof userSchema>;
export const statusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']),
  reason: z.string().trim().min(3, 'Give a reason.').max(300),
});

const accountStatus = z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']);
/** Only these condition types exist. There is no expression language. */
export const conditionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('account_status'), values: z.array(accountStatus).min(1) }),
  z.object({ type: z.literal('assignment_status'), values: z.array(z.enum(['current', 'expired', 'none'])).min(1) }),
  z.object({ type: z.literal('resource_assigned') }),
  z.object({ type: z.literal('ownership') }),
  z.object({ type: z.literal('date_range'), from: date, to: date }),
  z.object({
    type: z.literal('business_hours'),
    startHour: z.number().int().min(0).max(23),
    endHour: z.number().int().min(1).max(24),
    days: z.array(z.number().int().min(0).max(6)).min(1),
  }),
]);
export const policySchema = z
  .object({
    name: z.string().trim().min(3, 'Use at least 3 characters.').max(80),
    description: z.string().trim().max(300),
    effect: z.enum(['allow', 'deny']),
    status: z.enum(['active', 'disabled', 'archived']),
    roleIds: z.array(z.string()),
    userIds: z.array(z.string()),
    permissions: z.array(permission).min(1, 'Choose at least one permission.'),
    scope: scopeSchema,
    conditions: z.array(conditionSchema),
    validFrom: date,
    validUntil: date,
  })
  .refine((p) => !p.validFrom || !p.validUntil || p.validFrom <= p.validUntil, { message: 'The end date is before the start date.', path: ['validUntil'] })
  .refine((p) => p.effect === 'deny' || p.roleIds.length + p.userIds.length > 0, { message: 'An allow policy must name roles or admins.', path: ['roleIds'] })
  .refine((p) => p.conditions.every((c) => c.type !== 'business_hours' || c.startHour < c.endHour), { message: 'Business hours must start before they end.', path: ['conditions'] });
export type PolicyInput = z.infer<typeof policySchema>;

export const simulationSchema = z.object({
  userId: z.string().min(1, 'Choose an admin.'),
  roleIds: z.array(z.string()).optional(),
  permission,
  resource: z.object({ type: z.enum(['warehouse', 'seller', 'ticket', 'region', 'record']), id: z.string().optional(), ownerId: z.string().optional() }).optional(),
  now: z.string().optional(),
});
