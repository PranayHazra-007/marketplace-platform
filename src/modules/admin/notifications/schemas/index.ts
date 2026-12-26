import { z } from 'zod';
import {
  announcementAudiences,
  announcementTypes,
  audienceModes,
  categories,
  channels,
  dedupeModes,
  displayLocations,
  eventTypes,
  languages,
  operators,
  priorities,
  purposes,
  recipientTypes,
  recurrences,
  resolutions,
  zones,
} from '../constants';

const id = z.string().min(1);
const trimmed = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, 'Enter ' + what + '.')
    .max(max, what[0].toUpperCase() + what.slice(1) + ' can have up to ' + max + ' characters.');
const open = (max: number) => z.string().trim().max(max);
const condition = z.object({
  field: z.string().trim().min(1, 'Choose a field.'),
  op: z.enum(operators),
  value: z.string().trim().min(1, 'Enter a value.').max(80),
});
export const audienceSchema = z.object({
  mode: z.enum(audienceModes),
  ids: z.array(id).max(500),
  segmentId: z.string(),
  recipientType: z.enum(recipientTypes),
  conditions: z.array(condition).max(10),
});
export const contentSchema = z.object({
  subject: open(150),
  title: open(100),
  message: open(2000),
  html: open(20000),
  image: open(300),
  ctaLabel: open(40),
  ctaUrl: open(300),
  deepLink: open(200),
});
export const scheduleInput = z.object({
  at: z.string().min(1, 'Choose the date and time.'),
  zone: z.enum(zones),
  recurrence: z.enum(recurrences),
  until: z.string(),
});
export const notificationSchema = z.object({
  title: trimmed(3, 120, 'a title'),
  category: z.enum(categories),
  purpose: z.enum(purposes),
  description: open(500),
  priority: z.enum(priorities),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  audience: audienceSchema,
  channels: z.array(z.enum(channels)).min(1, 'Choose at least one channel.'),
  content: contentSchema,
  templateId: z.string(),
});
export type NotificationInput = z.infer<typeof notificationSchema>;

export const announcementSchema = z.object({
  title: trimmed(3, 120, 'a title'),
  description: open(300),
  content: trimmed(10, 5000, 'the announcement content'),
  type: z.enum(announcementTypes),
  priority: z.enum(priorities),
  audience: z.enum(announcementAudiences),
  segmentId: z.string(),
  location: z.enum(displayLocations),
  startAt: z.string().min(1, 'Choose when it starts.'),
  endAt: z.string().min(1, 'Choose when it ends.'),
  dismissible: z.boolean(),
  pinned: z.boolean(),
  acknowledgement: z.boolean(),
  ctaLabel: open(40),
  ctaUrl: open(300),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
export const templateSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(
      /^[a-z][a-z0-9_.-]{2,59}$/,
      'Use a key of 3 to 60 lowercase letters, numbers, dots, dashes or underscores.',
    ),
  name: trimmed(3, 100, 'a name'),
  description: open(300),
  templateCategory: z.string().min(1),
  category: z.enum(categories),
  purpose: z.enum(purposes),
  channels: z.array(z.enum(channels)).min(1, 'Choose at least one channel.'),
  language: z.enum(languages),
  event: z.union([z.enum(eventTypes), z.literal('')]),
  subject: open(150),
  title: open(100),
  body: open(2000),
  html: open(20000),
});
export type TemplateInput = z.infer<typeof templateSchema>;
export const ruleSchema = z.object({
  name: trimmed(3, 100, 'a name'),
  description: open(300),
  event: z.enum(eventTypes),
  conditions: z.array(condition).max(8),
  recipientType: z.enum(recipientTypes),
  resolution: z.enum(resolutions),
  segmentId: z.string(),
  templateId: id,
  channels: z.array(z.enum(channels)).min(1, 'Choose at least one channel.'),
  priority: z.enum(priorities),
  delayMinutes: z.number().int().min(0).max(10080),
  cooldownMinutes: z.number().int().min(0).max(43200),
  dedupe: z.enum(dedupeModes),
});
export type RuleInput = z.infer<typeof ruleSchema>;
export const segmentSchema = z.object({
  name: trimmed(3, 100, 'a name'),
  description: open(300),
  recipientType: z.enum(recipientTypes),
  type: z.enum(['Static', 'Dynamic']),
  conditions: z.array(condition).max(10),
  staticIds: z.array(id).max(500),
});
export type SegmentInput = z.infer<typeof segmentSchema>;
export const eventInput = z.object({
  type: z.enum(eventTypes),
  customerId: z.string(),
  sellerId: z.string(),
  agentId: z.string(),
  data: z.record(z.string(), z.union([z.string(), z.number()])),
});
export const settingsPatch = z.record(z.string(), z.unknown());

export const commandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    token: id,
    id: z.string().default(''),
    data: notificationSchema,
    delivery: z.object({
      mode: z.enum(['draft', 'now', 'schedule']),
      schedule: scheduleInput.optional(),
    }),
    confirmed: z.boolean().default(false),
  }),
  z.object({ action: z.literal('dispatch'), id, confirmed: z.boolean().default(false) }),
  z.object({ action: z.literal('schedule'), id, schedule: scheduleInput }),
  z.object({ action: z.literal('cancel'), id, reason: open(300).default('') }),
  z.object({ action: z.literal('archive'), id }),
  z.object({ action: z.literal('duplicate'), id }),
  z.object({ action: z.literal('delete'), id }),
  z.object({
    action: z.literal('bulk'),
    op: z.enum(['archive', 'cancel', 'dispatch', 'delete', 'retry']),
    ids: z.array(id).min(1, 'Select at least one record.').max(100),
  }),
  z.object({
    action: z.literal('retry'),
    ids: z.array(id).min(1).max(200),
    scope: z.enum(['delivery', 'notification']).default('delivery'),
  }),
  z.object({ action: z.literal('processDue') }),
  z.object({ action: z.literal('pauseSchedule'), id, paused: z.boolean() }),
  z.object({
    action: z.literal('announcement'),
    id: z.string().default(''),
    data: announcementSchema,
  }),
  z.object({
    action: z.literal('announcementOp'),
    id,
    op: z.enum(['publish', 'schedule', 'unpublish', 'duplicate', 'archive', 'acknowledge']),
    by: z.string().default(''),
  }),
  z.object({
    action: z.literal('template'),
    id: z.string().default(''),
    data: templateSchema,
    note: open(200).default(''),
  }),
  z.object({
    action: z.literal('templateOp'),
    id,
    op: z.enum(['activate', 'deactivate', 'archive', 'duplicate', 'restore']),
    version: z.number().int().optional(),
  }),
  z.object({ action: z.literal('rule'), id: z.string().default(''), data: ruleSchema }),
  z.object({
    action: z.literal('ruleOp'),
    id,
    op: z.enum(['enable', 'disable', 'duplicate', 'archive']),
  }),
  z.object({ action: z.literal('simulateEvent'), event: eventInput }),
  z.object({ action: z.literal('processEvents') }),
  z.object({ action: z.literal('segment'), id: z.string().default(''), data: segmentSchema }),
  z.object({
    action: z.literal('segmentOp'),
    id,
    op: z.enum(['activate', 'deactivate', 'duplicate', 'archive']),
  }),
  z.object({
    action: z.literal('inbox'),
    id: z.string().default(''),
    op: z.enum(['read', 'unread', 'all', 'dismiss', 'open', 'click']),
  }),
  z.object({
    action: z.literal('preference'),
    userId: id,
    data: z.object({
      promotional: z.boolean().optional(),
      channels: z.record(z.string(), z.boolean()).optional(),
      quietFrom: z.string().optional(),
      quietTo: z.string().optional(),
    }),
  }),
  z.object({ action: z.literal('settings'), data: settingsPatch }),
]);
export type Command = z.input<typeof commandSchema>;
export type Action = Command['action'];

/** One table for the client and the mock API, so the paths cannot differ. */
export const endpoints: Record<Action, [method: 'POST' | 'PATCH' | 'DELETE', path: string]> = {
  save: ['POST', 'notifications'],
  dispatch: ['POST', 'notifications/:id/dispatch'],
  schedule: ['POST', 'notifications/:id/schedule'],
  cancel: ['POST', 'notifications/:id/cancel'],
  archive: ['POST', 'notifications/:id/archive'],
  duplicate: ['POST', 'notifications/:id/duplicate'],
  delete: ['DELETE', 'notifications/:id'],
  bulk: ['POST', 'notifications/bulk'],
  retry: ['POST', 'notifications/deliveries/retry'],
  processDue: ['POST', 'notifications/scheduled/process-due'],
  pauseSchedule: ['PATCH', 'notifications/scheduled/:id'],
  announcement: ['POST', 'notifications/announcements'],
  announcementOp: ['POST', 'notifications/announcements/:id/action'],
  template: ['POST', 'notifications/templates'],
  templateOp: ['POST', 'notifications/templates/:id/action'],
  rule: ['POST', 'notifications/rules'],
  ruleOp: ['POST', 'notifications/rules/:id/action'],
  simulateEvent: ['POST', 'notifications/events/simulate'],
  processEvents: ['POST', 'notifications/events/process'],
  segment: ['POST', 'notifications/segments'],
  segmentOp: ['POST', 'notifications/segments/:id/action'],
  inbox: ['POST', 'notifications/inbox/action'],
  preference: ['PATCH', 'notifications/preferences/:userId'],
  settings: ['PATCH', 'notifications/settings'],
};
/** An existing record is changed with PATCH on its own path. */
export const editPath = (action: Action, id: string) =>
  (['save', 'announcement', 'template', 'rule', 'segment'] as Action[]).includes(action) && id
    ? ['PATCH', endpoints[action][1] + '/' + encodeURIComponent(id)]
    : endpoints[action];
export const lists = {
  dashboard: 'notifications/dashboard',
  all: 'notifications',
  announcements: 'notifications/announcements',
  templates: 'notifications/templates',
  rules: 'notifications/rules',
  segments: 'notifications/segments',
  scheduled: 'notifications/scheduled',
  deliveries: 'notifications/deliveries',
  analytics: 'notifications/analytics',
  executions: 'notifications/rules/executions',
  events: 'notifications/events',
} as const;
export type Section = keyof typeof lists;
