import { z } from 'zod';
import {
  articleCategories,
  attachmentTypes,
  availabilities,
  placeholders,
  priorities,
  queues,
  requesterTypes,
  statuses,
} from '../constants';

const text = (name: string, min = 1, max = 5000) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `${name} needs at least ${min} characters.` : `${name} is required.`)
    .max(max, `${name} is too long.`);
const whole = (min: number, max: number) => z.number().int().min(min).max(max);
const list = z.array(z.string().trim().min(1)).max(20);

export const attachmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  type: z.enum(attachmentTypes),
  size: z.number().nonnegative(),
  ref: z.string().max(200),
});
export const refsSchema = z.object({
  orderId: z.string(),
  paymentId: z.string(),
  shipmentId: z.string(),
  returnId: z.string(),
  refundId: z.string(),
  disputeId: z.string(),
});
export const ticketSchema = z.object({
  subject: text('Subject', 5, 150),
  requesterType: z.enum(requesterTypes),
  requesterId: text('Requester'),
  category: text('Category'),
  subcategory: text('Subcategory'),
  refs: refsSchema,
  description: text('Description', 10),
  priority: z.enum(priorities),
  agentId: z.string(),
  tags: list,
  attachments: z.array(attachmentSchema),
  note: z.string().max(5000),
  allowDuplicate: z.boolean(),
});
export const agentSchema = z.object({
  teamId: text('Team'),
  level: whole(1, 4),
  availability: z.enum(availabilities),
  assignable: z.boolean(),
  capacity: whole(1, 200),
});
export const slaPolicySchema = z
  .object({
    name: text('Policy name', 3, 80),
    priority: z.enum(priorities),
    category: z.string(),
    responseMinutes: whole(1, 100_000),
    resolutionMinutes: whole(1, 500_000),
    businessHours: z.boolean(),
    pauseOn: z.array(z.enum(statuses)),
    warnPercent: whole(1, 99),
    autoEscalate: z.boolean(),
    escalateLevel: whole(2, 4),
    active: z.boolean(),
  })
  .refine((p) => p.resolutionMinutes > p.responseMinutes, {
    path: ['resolutionMinutes'],
    message: 'The resolution target must be longer than the first response target.',
  });
export const articleSchema = z.object({
  title: text('Title', 5, 150),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.'),
  category: z.enum(articleCategories),
  content: text('Content', 20, 20_000),
  tags: list,
  visibility: z.enum(['Public', 'Internal']),
});
export const templateSchema = z.object({
  name: text('Template name', 3, 80),
  category: z.string(),
  subject: text('Subject', 3, 150),
  body: text('Message', 10),
  visibility: z.enum(['Shared', 'Private']),
  active: z.boolean(),
});
export const unknownPlaceholders = (value: string) =>
  [...value.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)]
    .map((m) => m[1])
    .filter((name) => !(placeholders as readonly string[]).includes(name));

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 09:30.');
const unique = (names: string[]) =>
  new Set(names.map((n) => n.toLowerCase())).size === names.length;
export const settingsSchema = z
  .object({
    supportEmail: z.email('Enter a valid email address.'),
    teams: z.array(z.object({ id: z.string().min(1), name: text('Team name', 2, 60) })).min(1),
    categories: z
      .array(
        z.object({
          name: text('Category name', 2, 60),
          queue: z.enum(queues),
          teamId: z.string().min(1),
          subcategories: list.min(1),
          active: z.boolean(),
        }),
      )
      .min(1),
    defaultPriority: z.enum(priorities),
    ticketPrefix: z
      .string()
      .regex(/^[A-Z]{2,6}$/, 'Use 2 to 6 capital letters for the ticket prefix.'),
    ticketDigits: whole(4, 10),
    dayStart: time,
    dayEnd: time,
    workingDays: z.array(whole(0, 6)).min(1, 'Choose at least one working day.'),
    autoAssign: z.boolean(),
    escalationDueHours: whole(1, 720),
    autoCloseDays: whole(1, 365),
    requireAssigneeToResolve: z.boolean(),
    allowReopen: z.boolean(),
    reopenDays: whole(1, 365),
    maxAttachments: whole(1, 10),
    maxAttachmentMb: whole(1, 5),
    allowedTypes: z.array(z.enum(attachmentTypes)).min(1, 'Allow at least one file type.'),
    satisfactionEnabled: z.boolean(),
    satisfactionPrompt: text('Feedback prompt', 5, 300),
  })
  .refine((s) => s.dayEnd > s.dayStart, {
    path: ['dayEnd'],
    message: 'The day must end after it starts.',
  })
  .refine((s) => unique(s.categories.map((c) => c.name)), {
    path: ['categories'],
    message: 'Category names must be unique.',
  })
  .refine((s) => unique(s.teams.map((t) => t.name)), {
    path: ['teams'],
    message: 'Team names must be unique.',
  });

const id = z.string().min(1);
const reply = {
  id,
  body: text('Message'),
  attachments: z.array(attachmentSchema),
};
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), data: ticketSchema }),
  z.object({ action: z.literal('update'), id, data: ticketSchema }),
  z.object({ action: z.literal('assign'), id, agentId: z.string().min(1, 'Choose an agent.') }),
  z.object({ action: z.literal('priority'), id, priority: z.enum(priorities) }),
  z.object({ action: z.literal('status'), id, status: z.enum(statuses), note: z.string() }),
  z.object({ action: z.literal('resolve'), id, note: text('Resolution notes', 10) }),
  z.object({ action: z.literal('reopen'), id, note: text('Reopening reason', 5) }),
  z.object({ action: z.literal('close'), id, note: z.string() }),
  z.object({ action: z.literal('archive'), id }),
  z.object({
    ...reply,
    action: z.literal('reply'),
    as: z.enum(['Agent', 'Admin', 'Requester', 'Seller']),
  }),
  z.object({ ...reply, action: z.literal('note') }),
  z.object({ action: z.literal('decision'), id, note: text('Decision', 10) }),
  z.object({
    action: z.literal('escalate'),
    id,
    level: whole(1, 4),
    agentId: z.string(),
    reason: text('Escalation reason', 5),
  }),
  z.object({
    action: z.literal('merge'),
    targetId: z.string().min(1, 'Choose the ticket to keep.'),
    ids: z.array(id).min(1, 'Choose a duplicate ticket.'),
  }),
  z.object({
    action: z.literal('bulk'),
    ids: z.array(id).min(1),
    op: z.enum(['assign', 'priority', 'close', 'archive']),
    value: z.string(),
  }),
  z.object({
    action: z.literal('escalation'),
    id,
    status: z.enum(['Acknowledged', 'Resolved', 'Cancelled']),
    note: text('Notes', 5),
  }),
  z.object({ action: z.literal('runRules') }),
  z.object({ action: z.literal('agent'), id, data: agentSchema }),
  z.object({ action: z.literal('transfer'), id, toId: z.string().min(1, 'Choose an agent.') }),
  z.object({ action: z.literal('policy'), id: z.string(), data: slaPolicySchema }),
  z.object({ action: z.literal('article'), id: z.string(), data: articleSchema }),
  z.object({
    action: z.literal('articleStatus'),
    id,
    status: z.enum(['Draft', 'Published', 'Archived']),
  }),
  z.object({ action: z.literal('template'), id: z.string(), data: templateSchema }),
  z.object({ action: z.literal('settings'), data: settingsSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
export type Reply = Extract<Command, { action: 'reply' | 'note' }>;
