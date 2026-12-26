import {
  conditionFields,
  engagementChannels,
  eventTypes,
  moneyKeys,
  notificationFlow,
  retriable,
  segmentFields,
  variableDefs,
  variablesFor,
  allVariableKeys,
  type EventType,
} from '@/modules/admin/notifications/constants';
import { commandSchema, type Command } from '@/modules/admin/notifications/schemas';
import type {
  Announcement,
  AudienceSegment,
  AudienceSpec,
  AutomatedNotificationRule,
  DomainEvent,
  Notification,
  NotificationChannel,
  NotificationContent,
  NotificationDelivery,
  NotificationStatus,
  NotificationStore,
  NotificationTemplate,
  Recipient,
  RecipientSnapshot,
  RecipientType,
  RuleCondition,
  RuleExecution,
  Schedule,
} from '@/modules/admin/notifications/types';
import {
  checkPlaceholders,
  contentIssues,
  emptyContent,
  fillContent,
  maskEmail,
  manualVariables,
  maskPhone,
} from '@/modules/admin/notifications/utils/render';
import { nextRun, zonedToIso } from '@/modules/admin/notifications/utils/time';
import { check } from '@/modules/admin/orders/shared/domain';
import { now } from './clock';
import { allEvents, eventLink } from './notif-events';
import {
  canReach,
  currentAdmin,
  findPerson,
  hash,
  matches,
  people,
  preferenceOf,
} from './notif-people';
import { readNotifications, saveNotifications } from './notif-store';

const actor = 'Super Admin';
export type Context = { s: NotificationStore };
type Input<A extends Command['action']> = Extract<
  ReturnType<typeof commandSchema.parse>,
  { action: A }
>;
type Parsed = ReturnType<typeof commandSchema.parse>;
const uid = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
const ref = (s: NotificationStore, prefix: string) => prefix + ++s.sequence;
/** Stored times drop the milliseconds. A record then takes less room in the browser. */
const short = (iso: string) => iso.slice(0, 19) + 'Z';
const seconds = (iso: string, n: number) =>
  short(new Date(Date.parse(iso) + n * 1000).toISOString());

export function note(
  s: NotificationStore,
  notificationId: string,
  type: string,
  description = '',
  previous = '',
  next = '',
  reference = notificationId,
) {
  s.activity.push({
    id: uid('ACT'),
    notificationId,
    reference,
    type,
    description,
    previous,
    next,
    by: actor,
    at: short(now()),
  });
}
export function notificationOf(s: NotificationStore, id: string) {
  const n = s.notifications.find((x) => x.id === id);
  check(n, 'Notification not found.');
  return n;
}
export function move(
  s: NotificationStore,
  n: Notification,
  to: NotificationStatus,
  description = '',
  quiet = false,
) {
  check(
    notificationFlow[n.status].includes(to),
    'A notification that is ' + n.status.toLowerCase() + ' cannot become ' + to.toLowerCase() + '.',
  );
  if (!quiet) note(s, n.id, 'Status changed', description, n.status, to);
  n.status = to;
  n.updatedAt = now();
}

// Audience

const active = (r: Recipient) =>
  r.type === 'Customer'
    ? r.attrs.status === 'Active'
    : r.type === 'Seller'
      ? r.attrs.status === 'active'
      : r.type === 'Admin'
        ? r.attrs.status === 'Active'
        : true;
const allTypes: RecipientType[] = ['Customer', 'Seller', 'Delivery Agent', 'Admin'];
function* candidates(s: NotificationStore, a: AudienceSpec): Generator<Recipient> {
  const typed = (t: RecipientType) => people(t);
  switch (a.mode) {
    case 'All eligible users':
      for (const t of allTypes) yield* typed(t);
      return;
    case 'All customers':
      yield* typed('Customer');
      return;
    case 'All sellers':
      yield* typed('Seller');
      return;
    case 'All delivery agents':
      yield* typed('Delivery Agent');
      return;
    case 'All admin users':
      yield* typed('Admin');
      return;
    case 'Specific customers':
    case 'Specific sellers':
    case 'Specific delivery agents':
    case 'Specific admin users': {
      const type: RecipientType =
        a.mode === 'Specific customers'
          ? 'Customer'
          : a.mode === 'Specific sellers'
            ? 'Seller'
            : a.mode === 'Specific admin users'
              ? 'Admin'
              : 'Delivery Agent';
      for (const id of a.ids) {
        const r = findPerson(type, id);
        if (r) yield r;
      }
      return;
    }
    case 'Audience segment': {
      const seg = s.segments.find((x) => x.id === a.segmentId);
      if (!seg) return;
      yield* segmentMembers(seg);
      return;
    }
    case 'Custom filters':
      for (const r of people(a.recipientType)) if (matches(r.attrs, a.conditions)) yield r;
  }
}
export function* segmentMembers(
  seg: Pick<AudienceSegment, 'type' | 'recipientType' | 'staticIds' | 'conditions'>,
): Generator<Recipient> {
  if (seg.type === 'Static') {
    for (const id of seg.staticIds) {
      const r = findPerson(seg.recipientType, id);
      if (r) yield r;
    }
  } else for (const r of people(seg.recipientType)) if (matches(r.attrs, seg.conditions)) yield r;
}
/** Everyone who matches, once. People that appear in several selections are counted once. */
export function resolveAudience(s: NotificationStore, a: AudienceSpec, limit: number) {
  const seen = new Set<string>();
  const list: Recipient[] = [];
  let eligible = 0;
  for (const r of candidates(s, a)) {
    const key = r.type + ':' + r.id;
    if (seen.has(key) || !active(r)) continue;
    seen.add(key);
    eligible++;
    if (list.length < limit) list.push(r);
  }
  return { eligible, people: list };
}

// Rendering data

const rupees = (v: number) =>
  '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayText = (iso: string) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
/** The text of each placeholder for one recipient and, for automated messages, one event. */
export function dataFor(
  s: NotificationStore,
  r: Recipient,
  event?: DomainEvent,
): Record<string, string> {
  const d: Record<string, string> = {
    platformName: s.settings.platformName,
    supportEmail: s.settings.supportContact,
  };
  if (r.type === 'Customer') d.customerName = r.name;
  if (r.type === 'Seller') d.sellerName = r.name;
  if (r.type === 'Delivery Agent') d.deliveryAgentName = r.name;
  if (event) {
    for (const [k, v] of Object.entries(event.data))
      d[k] =
        moneyKeys.includes(k) && typeof v === 'number'
          ? rupees(v)
          : k === 'estimatedDeliveryDate'
            ? dayText(String(v))
            : String(v);
    if (!d.customerName && event.customerId)
      d.customerName = findPerson('Customer', event.customerId)?.name ?? '';
    if (!d.sellerName && event.sellerId)
      d.sellerName = findPerson('Seller', event.sellerId)?.name ?? '';
    if (!d.deliveryAgentName && event.agentId)
      d.deliveryAgentName = findPerson('Delivery Agent', event.agentId)?.name ?? '';
    if (d.stockQuantity === undefined && typeof event.data.stockQuantity === 'number')
      d.stockQuantity = String(event.data.stockQuantity);
  }
  return d;
}
const textOf = (c: NotificationContent) => [
  c.subject,
  c.title,
  c.message,
  c.html,
  c.ctaLabel,
  c.ctaUrl,
  c.deepLink,
];

// Delivery

const FAIL = { timeout: 'Simulated provider timeout', rate: 'Simulated rate limit' };
/** The result of a send attempt. It depends only on the delivery and the attempt number. */
function attempt(key: string, n: number, channel: NotificationChannel) {
  const h = hash(key + ':' + n);
  const pass = n === 1 ? 0.9 : 0.75;
  if (h < pass) return { ok: true, reason: '' };
  const limited = channel === 'SMS' || channel === 'WhatsApp' ? 0.45 : 0.25;
  return { ok: false, reason: hash(key + ':r' + n) < limited ? FAIL.rate : FAIL.timeout };
}
/** Read, open and click times. Only channels that can report an event get one. */
function engage(d: NotificationDelivery, base: string) {
  const h = (k: string) => hash(d.id + k);
  const at = (hours: number) => seconds(base, Math.floor(hours * 3600));
  const can = (e: string) => engagementChannels[e].includes(d.channel);
  if (can('Read') && h('r') < 0.55) d.engagement.Read = at(1 + h('rt') * 20);
  if (can('Opened') && h('o') < (d.channel === 'Email' ? 0.38 : 0.5))
    d.engagement.Opened = at(0.5 + h('ot') * 18);
  if (can('Clicked') && (d.engagement.Opened || d.engagement.Read) && h('c') < 0.3)
    d.engagement.Clicked = at(1 + h('ct') * 24);
  if (can('Dismissed') && !d.engagement.Read && !d.engagement.Opened && h('d') < 0.12)
    d.engagement.Dismissed = at(2 + h('dt') * 20);
}
const contact = (r: Recipient, c: NotificationChannel) =>
  c === 'Email'
    ? maskEmail(r.email)
    : c === 'SMS' || c === 'WhatsApp'
      ? maskPhone(r.phone)
      : c === 'Push'
        ? 'Device of ' + r.name.split(' ')[0]
        : 'Inbox of ' + r.name;

/** Settles the status of a notification from its delivery records. */
export function settle(s: NotificationStore, n: Notification) {
  const ds = s.deliveries.filter((d) => d.notificationId === n.id);
  const failed = ds.filter((d) => d.status === 'Failed').length;
  const delivered = ds.filter((d) => d.status === 'Delivered').length;
  const next: NotificationStatus =
    failed === 0 ? 'Completed' : delivered > 0 ? 'Partially Failed' : 'Failed';
  if (
    n.status === 'Processing' ||
    n.status === 'Partially Failed' ||
    n.status === 'Failed' ||
    n.status === 'Completed'
  ) {
    if (n.status !== next) move(s, n, next, delivered + ' delivered, ' + failed + ' failed');
  }
}
/**
 * Sends one notification in the mock. There is no real provider. The same call queues, processes
 * and records every delivery, then settles the status.
 */
export function dispatchNow(
  s: NotificationStore,
  n: Notification,
  options: { event?: DomainEvent; run?: string; limit?: number; recipients?: Recipient[] } = {},
) {
  const at = short(now());
  const limit = options.limit ?? s.settings.batchSize;
  const picked = options.recipients
    ? { eligible: options.recipients.length, people: options.recipients.slice(0, limit) }
    : resolveAudience(s, n.audience, limit);
  check(picked.eligible > 0, 'No eligible recipient matches this audience.');
  const recurring = n.schedule && n.schedule.recurrence !== 'Once';
  if (!recurring) {
    // Queued and processing are real states, but one history entry for the whole dispatch is enough.
    if (n.status === 'Draft' || n.status === 'Scheduled') move(s, n, 'Queued', '', true);
    move(s, n, 'Processing', '', true);
    note(
      s,
      n.id,
      'Dispatched',
      picked.people.length + ' recipients in the mock batch. No real message is sent.',
      '',
      'Processing',
    );
  }
  const run = options.run ?? '';
  const taken = new Set(
    s.settings.duplicatePrevention
      ? s.deliveries
          .filter((d) => d.notificationId === n.id)
          .map((d) => d.recipientType + d.recipientId + d.channel + d.run)
      : [],
  );
  const template = s.templates.find((t) => t.id === n.templateId);
  if (template) n.templateVersion = template.version;
  n.sentAt ||= at;
  n.snapshot = {
    eligible: picked.eligible,
    processed: picked.people.length,
    capped: picked.eligible > picked.people.length,
    takenAt: at,
    people: picked.people.map((r) => ({ id: r.id, type: r.type })),
  } satisfies RecipientSnapshot;
  let created = 0;
  for (const r of picked.people)
    for (const channel of n.channels) {
      if (taken.has(r.type + r.id + channel + run)) continue;
      taken.add(r.type + r.id + channel + run);
      const filled = fillContent(n.content, dataFor(s, r, options.event));
      const d: NotificationDelivery = {
        id: ref(s, 'DLV-'),
        notificationId: n.id,
        recipientId: r.id,
        recipientType: r.type,
        recipientName: r.name,
        contact: contact(r, channel),
        channel,
        status: 'Queued',
        attempts: [],
        queuedAt: at,
        sentAt: '',
        deliveredAt: '',
        failedAt: '',
        failureReason: '',
        engagement: {},
        // Only an administrator's own copy is kept in full, because it shows in the notification center.
        title:
          r.type === 'Admin'
            ? filled.content.title || filled.content.subject || filled.content.message.slice(0, 50)
            : '',
        message: (filled.content.message || filled.content.subject).slice(
          0,
          r.type === 'Admin' ? 2000 : 90,
        ),
        category: n.category,
        priority: n.priority,
        run,
      };
      const e = canReach(s, r, channel, n, at);
      const missing = filled.missing.length ? 'Missing template variables' : '';
      if (!e.ok || missing) {
        const reason = missing || e.reason;
        const status = missing ? 'Failed' : e.status === 'Failed' ? 'Failed' : 'Skipped';
        d.status = status;
        d.failureReason = reason;
        if (status === 'Failed') d.failedAt = seconds(at, 1);
        d.attempts.push({ n: 1, at: seconds(at, 1), result: status, reason });
      } else {
        const key = n.id + r.id + channel + run;
        const res = attempt(key, 1, channel);
        d.sentAt = seconds(at, 1 + Math.floor(hash(key) * 3));
        d.attempts.push({
          n: 1,
          at: d.sentAt,
          result: res.ok ? 'Delivered' : 'Failed',
          reason: res.reason,
        });
        if (res.ok) {
          d.status = 'Delivered';
          d.deliveredAt = seconds(
            d.sentAt,
            channel === 'Email'
              ? 2 + Math.floor(hash(key + 'd') * 40)
              : 1 + Math.floor(hash(key + 'd') * 4),
          );
          engage(d, d.deliveredAt);
        } else {
          d.status = 'Failed';
          d.failureReason = res.reason;
          d.failedAt = d.sentAt;
        }
      }
      s.deliveries.push(d);
      created++;
    }
  if (!recurring) settle(s, n);
  else {
    note(s, n.id, 'Run completed', created + ' simulated deliveries', 'Processing', 'Scheduled');
  }
  return created;
}

export function retryDelivery(s: NotificationStore, d: NotificationDelivery) {
  const max = 1 + s.settings.maxRetries;
  check(d.status === 'Failed', 'Only a failed delivery can be retried.');
  check(
    retriable.includes(d.failureReason),
    d.failureReason + ' needs a change in the recipient data first. Retrying cannot fix it.',
  );
  check(d.attempts.length < max, 'The retry limit of ' + s.settings.maxRetries + ' was reached.');
  const key = d.notificationId + d.recipientId + d.channel + d.run;
  const n = d.attempts.length + 1;
  const at = short(now());
  const res = attempt(key, n, d.channel);
  d.attempts.push({ n, at, result: res.ok ? 'Delivered' : 'Failed', reason: res.reason });
  d.sentAt = at;
  if (res.ok) {
    d.status = 'Delivered';
    d.deliveredAt = seconds(at, 2);
    d.failedAt = '';
    d.failureReason = '';
    engage(d, d.deliveredAt);
  } else {
    d.failedAt = at;
    d.failureReason = res.reason;
  }
  return res.ok;
}
export const retryable = (s: NotificationStore, d: NotificationDelivery) =>
  d.status === 'Failed' &&
  retriable.includes(d.failureReason) &&
  d.attempts.length < 1 + s.settings.maxRetries;
function retryMany(s: NotificationStore, list: NotificationDelivery[]) {
  const touched = new Set<string>();
  let fixed = 0;
  let skipped = 0;
  for (const d of list) {
    if (!retryable(s, d)) {
      skipped++;
      continue;
    }
    if (retryDelivery(s, d)) fixed++;
    touched.add(d.notificationId);
  }
  for (const id of touched) {
    const n = s.notifications.find((x) => x.id === id);
    if (n) {
      note(s, n.id, 'Retry processed', '', '', '');
      if (!(n.schedule && n.schedule.recurrence !== 'Once')) settle(s, n);
    }
  }
  return (
    'Retried ' +
    touched.size +
    ' notifications: ' +
    fixed +
    ' delivered, ' +
    skipped +
    ' not eligible.'
  );
}

// Schedules

export function makeSchedule(
  input: { at: string; zone: Schedule['zone']; recurrence: Schedule['recurrence']; until: string },
  past = false,
): Schedule {
  const at = /Z$/.test(input.at) ? input.at : zonedToIso(input.at, input.zone);
  check(at, 'Choose a valid date and time.');
  check(past || Date.parse(at) > Date.parse(now()) + 30_000, 'Choose a time in the future.');
  const until = input.until
    ? /Z$/.test(input.until)
      ? input.until
      : zonedToIso(input.until, input.zone)
    : '';
  check(
    input.recurrence === 'Once' || !until || Date.parse(until) >= Date.parse(at),
    'The end of a repeating schedule must be after its start.',
  );
  return {
    at,
    zone: input.zone,
    recurrence: input.recurrence,
    until,
    paused: false,
    lastRunKey: '',
    runs: [],
  };
}
export const runKey = (n: Notification) => n.id + '@' + (n.schedule?.at ?? '');
/** Runs every due schedule once. A run that already happened is never sent again. */
export function processDue(s: NotificationStore) {
  const at = Date.parse(now());
  let done = 0;
  let duplicate = 0;
  for (const n of s.notifications) {
    if (
      n.status !== 'Scheduled' ||
      !n.schedule ||
      n.schedule.paused ||
      Date.parse(n.schedule.at) > at
    )
      continue;
    const sc = n.schedule;
    const key = runKey(n);
    if (sc.lastRunKey === key || sc.runs.some((r) => r.key === key)) {
      duplicate++;
      continue;
    }
    sc.lastRunKey = key;
    try {
      const created = dispatchNow(s, n, { run: sc.recurrence === 'Once' ? '' : key });
      sc.runs.push({ key, at: now(), result: created + ' deliveries' });
    } catch (e) {
      sc.runs.push({
        key,
        at: now(),
        result: 'Failed: ' + (e instanceof Error ? e.message : 'error'),
      });
      if (sc.recurrence === 'Once') n.status = 'Failed';
    }
    if (sc.recurrence !== 'Once' && n.status === 'Scheduled') {
      const next = nextRun(sc.at, sc.recurrence);
      if (!next || (sc.until && Date.parse(next) > Date.parse(sc.until))) {
        sc.paused = false;
        n.status = 'Processing';
        settle(s, n);
        note(s, n.id, 'Schedule ended', 'The last run was ' + sc.at, 'Scheduled', n.status);
      } else sc.at = next;
    }
    done++;
  }
  // Announcements open and close at their times.
  for (const a of s.announcements) {
    if (a.status === 'Scheduled' && Date.parse(a.startAt) <= at) publishAnnouncement(s, a);
    else if (a.status === 'Published' && Date.parse(a.endAt) <= at) {
      a.status = 'Expired';
      a.updatedAt = now();
      note(s, a.id, 'Announcement expired', a.title, 'Published', 'Expired');
    }
  }
  return (
    'Processed ' +
    done +
    ' due notifications' +
    (duplicate ? ', ' + duplicate + ' already run' : '') +
    '.'
  );
}

// Notifications

function placeholderChecks(
  s: NotificationStore,
  c: NotificationContent,
  a: AudienceSpec,
  templateId: string,
) {
  const allowed = manualVariables(a);
  const t = s.templates.find((x) => x.id === templateId);
  const extra = t?.event ? variablesFor(t.event) : [];
  const r = checkPlaceholders(textOf(c), [...allowed, ...extra]);
  check(!r.forbidden, 'A notification must never carry a password, token or other secret.');
  check(
    !r.unknown.length,
    'Unknown placeholders: ' + r.unknown.map((k) => '{{' + k + '}}').join(', ') + '.',
  );
  return r;
}
function validateAudience(s: NotificationStore, a: AudienceSpec) {
  const specific = a.mode.startsWith('Specific');
  check(!specific || a.ids.length > 0, 'Choose at least one recipient.');
  if (a.mode === 'Audience segment') {
    const seg = s.segments.find((x) => x.id === a.segmentId);
    check(seg, 'Choose an audience segment.');
    check(seg.status === 'Active', 'The audience segment is ' + seg.status.toLowerCase() + '.');
  }
  if (a.mode === 'Custom filters') {
    check(a.conditions.length > 0, 'Add at least one filter.');
    const fields = segmentFields[a.recipientType].map((f) => f.key);
    check(
      a.conditions.every((c) => fields.includes(c.field)),
      'A filter uses a field that this recipient type does not have.',
    );
  }
}
function validateForSend(
  s: NotificationStore,
  n: Pick<Notification, 'channels' | 'content' | 'audience' | 'templateId'>,
) {
  for (const c of n.channels)
    check(s.settings.channelEnabled[c], c + ' is turned off in the settings.');
  const issues = contentIssues(n.channels, n.content);
  check(!issues.length, issues[0]);
  const r = placeholderChecks(s, n.content, n.audience, n.templateId);
  const allowed = new Set([
    ...manualVariables(n.audience),
    ...(s.templates.find((x) => x.id === n.templateId)?.event
      ? variablesFor(s.templates.find((x) => x.id === n.templateId)!.event)
      : []),
  ]);
  const unfilled = r.used.filter((k) => !allowed.has(k));
  check(
    !unfilled.length,
    'These placeholders have no value for this audience: ' +
      unfilled.map((k) => '{{' + k + '}}').join(', ') +
      '. Remove them, or use an automated rule that has the event data.',
  );
  const picked = resolveAudience(s, n.audience, 1);
  check(picked.eligible > 0, 'No eligible recipient matches this audience.');
  return picked.eligible;
}
function saveNotification(x: Context, c: Input<'save'>) {
  const { s } = x;
  const d = c.data;
  validateAudience(s, d.audience);
  // The same token is the same click. A repeated click never creates a second notification.
  const existing = c.id
    ? notificationOf(s, c.id)
    : s.notifications.find((n) => n.source === 'Manual' && n.eventId === c.token);
  if (existing && !['Draft', 'Scheduled'].includes(existing.status)) {
    check(
      !c.id,
      'A notification that was already sent cannot be edited. Duplicate it into a new draft.',
    );
    return existing.id;
  }
  const t = d.templateId ? s.templates.find((x) => x.id === d.templateId) : undefined;
  check(!d.templateId || t, 'The template does not exist.');
  const n: Notification = existing ?? {
    id: ref(s, 'NTF-'),
    source: 'Manual',
    ruleId: '',
    eventId: c.token,
    announcementId: '',
    templateVersion: 0,
    status: 'Draft',
    schedule: null,
    snapshot: null,
    createdBy: actor,
    createdAt: now(),
    sentAt: '',
    archivedFrom: '',
    demo: false,
    ...d,
    updatedAt: now(),
  };
  Object.assign(n, { ...d, templateVersion: t?.version ?? 0, updatedAt: now() });
  if (!existing) {
    s.notifications.unshift(n);
    note(s, n.id, 'Notification created', n.title, '', 'Draft');
  } else note(s, n.id, 'Notification updated', n.title);
  // Placeholders are checked even for a draft, so a typo shows early.
  placeholderChecks(s, n.content, n.audience, n.templateId);
  if (c.delivery.mode === 'draft') return n.id;
  check(c.confirmed, 'Confirm the simulated dispatch first.');
  validateForSend(s, n);
  if (c.delivery.mode === 'schedule') {
    check(c.delivery.schedule, 'Choose when to send it.');
    n.schedule = makeSchedule(c.delivery.schedule);
    if (n.status !== 'Scheduled') move(s, n, 'Scheduled', 'Scheduled for ' + n.schedule.at);
    else note(s, n.id, 'Rescheduled', n.schedule.at);
    return n.id;
  }
  dispatchNow(s, n);
  return n.id;
}
function dispatchCommand(x: Context, c: Input<'dispatch'>) {
  const n = notificationOf(x.s, c.id);
  check(c.confirmed, 'Confirm the simulated dispatch first.');
  check(
    n.status === 'Draft' || n.status === 'Scheduled',
    'Only a draft or a scheduled notification can be sent.',
  );
  validateForSend(x.s, n);
  dispatchNow(x.s, n);
}
function duplicate(x: Context, id: string) {
  const o = notificationOf(x.s, id);
  const n: Notification = {
    ...o,
    id: ref(x.s, 'NTF-'),
    title: o.title + ' (copy)',
    status: 'Draft',
    source: 'Manual',
    ruleId: '',
    eventId: '',
    announcementId: '',
    schedule: null,
    snapshot: null,
    createdBy: actor,
    createdAt: now(),
    updatedAt: now(),
    sentAt: '',
    archivedFrom: '',
    demo: false,
  };
  x.s.notifications.unshift(n);
  note(x.s, n.id, 'Notification duplicated', 'Copy of ' + o.id, '', 'Draft');
  return n.id;
}
function removeDraft(x: Context, id: string) {
  const n = notificationOf(x.s, id);
  check(n.status === 'Draft', 'Only a draft can be deleted.');
  x.s.notifications = x.s.notifications.filter((r) => r !== n);
  note(x.s, id, 'Draft deleted', n.title);
}
function cancel(x: Context, id: string, reason: string) {
  const n = notificationOf(x.s, id);
  check(
    n.status === 'Scheduled' || n.status === 'Queued',
    'Only a scheduled notification can be cancelled.',
  );
  move(x.s, n, 'Cancelled', reason);
  if (n.schedule) n.schedule.paused = true;
}
function archive(x: Context, id: string) {
  const n = notificationOf(x.s, id);
  const from = n.status;
  if (from === 'Scheduled' || from === 'Queued' || from === 'Processing')
    check(false, 'Cancel it before archiving.');
  n.archivedFrom = from;
  move(x.s, n, 'Archived');
}
function reschedule(x: Context, c: Input<'schedule'>) {
  const n = notificationOf(x.s, c.id);
  check(
    n.status === 'Draft' || n.status === 'Scheduled' || n.status === 'Cancelled',
    'Only a draft, scheduled or cancelled notification can be scheduled.',
  );
  validateForSend(x.s, n);
  const was = n.status;
  n.schedule = makeSchedule(c.schedule);
  if (was === 'Cancelled') move(x.s, n, 'Draft');
  if (n.status !== 'Scheduled') move(x.s, n, 'Scheduled', 'Scheduled for ' + n.schedule.at);
  else note(x.s, n.id, 'Rescheduled', n.schedule.at);
}
function pause(x: Context, c: Input<'pauseSchedule'>) {
  const n = notificationOf(x.s, c.id);
  check(n.status === 'Scheduled' && n.schedule, 'Only a scheduled notification can be paused.');
  check(
    n.schedule.recurrence !== 'Once',
    'Only a repeating schedule can be paused. Cancel a single schedule instead.',
  );
  n.schedule.paused = c.paused;
  note(x.s, n.id, c.paused ? 'Schedule paused' : 'Schedule resumed');
}
function bulk(x: Context, c: Input<'bulk'>) {
  if (c.op === 'retry')
    return retryMany(
      x.s,
      x.s.deliveries.filter((d) => c.ids.includes(d.notificationId)),
    );
  for (const id of c.ids)
    try {
      if (c.op === 'archive') archive(x, id);
      else if (c.op === 'cancel') cancel(x, id, 'Bulk cancel');
      else if (c.op === 'delete') removeDraft(x, id);
      else dispatchCommand(x, { action: 'dispatch', id, confirmed: true });
    } catch (e) {
      throw new Error(id + ': ' + (e instanceof Error ? e.message : 'failed'), { cause: e });
    }
  return c.ids.length + ' notifications updated.';
}

// Announcements

function publishAnnouncement(s: NotificationStore, a: Announcement) {
  a.status = 'Published';
  a.updatedAt = now();
  note(s, a.id, 'Announcement published', a.title, '', 'Published');
  // The notification center shows it to people who can receive in-app messages. Once per announcement.
  if (
    !s.settings.channelEnabled['In-App'] ||
    s.notifications.some((n) => n.announcementId === a.id)
  )
    return;
  const audience: AudienceSpec = {
    mode: {
      'All users': 'All eligible users',
      Customers: 'All customers',
      Sellers: 'All sellers',
      'Delivery agents': 'All delivery agents',
      'Admin users': 'All admin users',
      'Audience segment': 'Audience segment',
    }[a.audience] as AudienceSpec['mode'],
    ids: [],
    segmentId: a.segmentId,
    recipientType: 'Customer',
    conditions: [],
  };
  const n: Notification = {
    id: ref(s, 'NTF-'),
    title: a.title,
    category: 'Platform Announcements',
    purpose:
      a.type === 'Security alert'
        ? 'Security'
        : a.type === 'Promotional announcement'
          ? 'Promotional'
          : 'Operational',
    description: 'Created when announcement ' + a.id + ' was published.',
    priority: a.priority,
    tags: ['announcement'],
    audience,
    channels: ['In-App'],
    content: {
      ...emptyContent,
      title: a.title,
      message: a.description || a.title,
      ctaLabel: a.ctaLabel,
      ctaUrl: a.ctaUrl,
    },
    templateId: '',
    templateVersion: 0,
    status: 'Draft',
    source: 'Announcement',
    ruleId: '',
    eventId: '',
    announcementId: a.id,
    schedule: null,
    snapshot: null,
    createdBy: a.createdBy,
    createdAt: now(),
    updatedAt: now(),
    sentAt: '',
    archivedFrom: '',
    demo: false,
  };
  s.notifications.unshift(n);
  note(s, n.id, 'Notification created', 'From announcement ' + a.id, '', 'Draft');
  try {
    dispatchNow(s, n);
  } catch {
    note(
      s,
      n.id,
      'No eligible recipient',
      'The announcement is published without an in-app notification.',
    );
  }
}
function announcementOp(x: Context, c: Input<'announcementOp'>) {
  const a = x.s.announcements.find((r) => r.id === c.id);
  check(a, 'Announcement not found.');
  const t = Date.parse(now());
  const ready = () => {
    check(Date.parse(a.endAt) > Date.parse(a.startAt), 'The end must be after the start.');
    check(Date.parse(a.endAt) > t, 'The end date has already passed.');
  };
  switch (c.op) {
    case 'publish':
      check(
        a.status === 'Draft' || a.status === 'Scheduled',
        'Only a draft or scheduled announcement can be published.',
      );
      ready();
      if (Date.parse(a.startAt) > t) {
        a.status = 'Scheduled';
        note(x.s, a.id, 'Announcement scheduled', a.startAt, '', 'Scheduled');
      } else publishAnnouncement(x.s, a);
      return;
    case 'schedule':
      check(a.status === 'Draft' || a.status === 'Scheduled', 'Only a draft can be scheduled.');
      ready();
      check(Date.parse(a.startAt) > t, 'Choose a start in the future to schedule it.');
      a.status = 'Scheduled';
      note(x.s, a.id, 'Announcement scheduled', a.startAt, '', 'Scheduled');
      return;
    case 'unpublish':
      check(
        a.status === 'Published' || a.status === 'Scheduled',
        'Only a published or scheduled announcement can be unpublished.',
      );
      note(x.s, a.id, 'Announcement unpublished', a.title, a.status, 'Draft');
      a.status = 'Draft';
      return;
    case 'archive':
      note(x.s, a.id, 'Announcement archived', a.title, a.status, 'Archived');
      a.status = 'Archived';
      return;
    case 'duplicate': {
      const copy: Announcement = {
        ...a,
        id: ref(x.s, 'ANN-'),
        title: a.title + ' (copy)',
        status: 'Draft',
        acknowledgedBy: [],
        createdAt: now(),
        updatedAt: now(),
        createdBy: actor,
      };
      x.s.announcements.unshift(copy);
      note(x.s, copy.id, 'Announcement duplicated', 'Copy of ' + a.id, '', 'Draft');
      return;
    }
    case 'acknowledge':
      check(a.acknowledgement, 'This announcement does not need an acknowledgement.');
      check(a.status === 'Published', 'Only a published announcement can be acknowledged.');
      check(c.by, 'Choose who acknowledges it.');
      if (!a.acknowledgedBy.includes(c.by)) a.acknowledgedBy.push(c.by);
  }
  a.updatedAt = now();
}
function saveAnnouncement(x: Context, c: Input<'announcement'>) {
  const d = c.data;
  check(Date.parse(d.endAt) > Date.parse(d.startAt), 'The end must be after the start.');
  check(
    !d.ctaUrl || /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(d.ctaUrl.trim()),
    'The action link must use http, https, mailto, tel or a path.',
  );
  check(
    d.audience !== 'Audience segment' ||
      x.s.segments.some((g) => g.id === d.segmentId && g.status === 'Active'),
    'Choose an active audience segment.',
  );
  const old = c.id ? x.s.announcements.find((a) => a.id === c.id) : undefined;
  check(!c.id || old, 'Announcement not found.');
  check(
    !old || old.status === 'Draft' || old.status === 'Scheduled',
    'Unpublish the announcement before editing it.',
  );
  if (old) {
    Object.assign(old, d, { updatedAt: now() });
    note(x.s, old.id, 'Announcement updated', old.title);
    return old.id;
  }
  const a: Announcement = {
    ...d,
    id: ref(x.s, 'ANN-'),
    status: 'Draft',
    createdBy: actor,
    createdAt: now(),
    updatedAt: now(),
    acknowledgedBy: [],
  };
  x.s.announcements.unshift(a);
  note(x.s, a.id, 'Announcement created', a.title, '', 'Draft');
  return a.id;
}

// Templates

const bodyIssues = (s: NotificationStore, d: Input<'template'>['data']) => {
  const allowed = d.event ? variablesFor(d.event) : allVariableKeys;
  const r = checkPlaceholders([d.subject, d.title, d.body, d.html], allowed);
  check(!r.forbidden, 'A template must never carry a password, token or other secret.');
  check(
    !r.unknown.length,
    'Unknown placeholders: ' + r.unknown.map((k) => '{{' + k + '}}').join(', ') + '.',
  );
  check(
    !r.outsideEvent.length,
    'These placeholders do not belong to "' +
      d.event +
      '": ' +
      r.outsideEvent.map((k) => '{{' + k + '}}').join(', ') +
      '.',
  );
  const issues = contentIssues(d.channels, {
    ...emptyContent,
    subject: d.subject,
    title: d.title,
    message: d.body,
    html: d.html,
  });
  check(!issues.length, issues[0]);
  void s;
};
function saveTemplate(x: Context, c: Input<'template'>) {
  const { s } = x;
  const d = c.data;
  bodyIssues(s, d);
  check(
    !s.templates.some((t) => t.key === d.key && t.id !== c.id),
    'A template with the key "' + d.key + '" already exists.',
  );
  const old = c.id ? s.templates.find((t) => t.id === c.id) : undefined;
  check(!c.id || old, 'Template not found.');
  const version = (v: number, note_: string) => ({
    version: v,
    at: short(now()),
    by: actor,
    note: note_,
    subject: d.subject,
    title: d.title,
    body: d.body,
    html: d.html,
  });
  if (!old) {
    const t: NotificationTemplate = {
      ...d,
      id: ref(s, 'TPL-'),
      version: 1,
      versions: [version(1, c.note || 'First version')],
      status: 'Active',
      createdBy: actor,
      createdAt: now(),
      updatedAt: now(),
    };
    s.templates.unshift(t);
    note(s, t.id, 'Template created', t.name, '', 'Active');
    return t.id;
  }
  check(old.status !== 'Archived', 'Restore an archived template before editing it.');
  const changed =
    old.subject !== d.subject ||
    old.title !== d.title ||
    old.body !== d.body ||
    old.html !== d.html;
  Object.assign(old, d, { updatedAt: now() });
  if (changed) {
    old.version++;
    old.versions.unshift(version(old.version, c.note || 'Edited'));
  }
  note(
    s,
    old.id,
    changed ? 'Template version saved' : 'Template updated',
    changed ? 'Version ' + old.version : old.name,
  );
  return old.id;
}
function templateOp(x: Context, c: Input<'templateOp'>) {
  const { s } = x;
  const t = s.templates.find((r) => r.id === c.id);
  check(t, 'Template not found.');
  const inUse = () => s.rules.filter((r) => r.templateId === t.id && r.status === 'Active');
  switch (c.op) {
    case 'activate':
      check(t.status === 'Inactive', 'Only an inactive template can be activated.');
      t.status = 'Active';
      break;
    case 'deactivate':
      check(t.status === 'Active', 'Only an active template can be deactivated.');
      check(
        !inUse().length,
        'Active rules use this template: ' +
          inUse()
            .map((r) => r.name)
            .join(', ') +
          '. Disable them first.',
      );
      t.status = 'Inactive';
      break;
    case 'archive':
      check(t.status !== 'Archived', 'The template is already archived.');
      check(
        !inUse().length,
        'Active rules use this template: ' +
          inUse()
            .map((r) => r.name)
            .join(', ') +
          '. Disable them first.',
      );
      t.status = 'Archived';
      break;
    case 'duplicate': {
      const copy: NotificationTemplate = {
        ...t,
        id: ref(s, 'TPL-'),
        key: t.key + '.copy' + s.sequence,
        name: t.name + ' (copy)',
        version: 1,
        versions: [
          {
            version: 1,
            at: now(),
            by: actor,
            note: 'Copy of ' + t.id,
            subject: t.subject,
            title: t.title,
            body: t.body,
            html: t.html,
          },
        ],
        status: 'Inactive',
        createdBy: actor,
        createdAt: now(),
        updatedAt: now(),
      };
      s.templates.unshift(copy);
      note(s, copy.id, 'Template duplicated', 'Copy of ' + t.id, '', 'Inactive');
      return;
    }
    case 'restore': {
      const v = t.versions.find((r) => r.version === c.version);
      check(v, 'Choose a version to restore.');
      check(t.status !== 'Archived', 'Restore the archived template first.');
      check(v.version !== t.version, 'This is already the current version.');
      Object.assign(t, { subject: v.subject, title: v.title, body: v.body, html: v.html });
      t.version++;
      t.versions.unshift({
        ...v,
        version: t.version,
        at: now(),
        by: actor,
        note: 'Restored from version ' + v.version,
      });
      note(
        s,
        t.id,
        'Template version restored',
        'Version ' + v.version + ' is now version ' + t.version,
      );
      t.updatedAt = now();
      return;
    }
  }
  note(s, t.id, 'Template ' + c.op + 'd', t.name, '', t.status);
  t.updatedAt = now();
}

// Rules and events

const comparable = (v: string | number) =>
  typeof v === 'number'
    ? v
    : Number.isNaN(Number(v)) || v === ''
      ? String(v).toLowerCase()
      : Number(v);
export function conditionsMatch(conditions: RuleCondition[], data: DomainEvent['data']) {
  return conditions.every(({ field, op, value }) => {
    const have = data[field];
    if (have === undefined) return false;
    const a = comparable(have);
    const b = comparable(value);
    if (op === 'contains') return String(a).includes(String(b));
    if (op === '=') return a === b;
    if (op === '!=') return a !== b;
    if (typeof a !== typeof b) return false;
    if (op === '>') return a > b;
    if (op === '>=') return a >= b;
    if (op === '<') return a < b;
    return a <= b;
  });
}
function recipientsOf(
  s: NotificationStore,
  rule: AutomatedNotificationRule,
  e: DomainEvent,
  limit: number,
): Recipient[] {
  const one = (type: RecipientType, id: string) =>
    id ? [findPerson(type, id)].filter((r): r is Recipient => !!r && active(r)) : [];
  switch (rule.resolution) {
    case 'Customer of the event':
      return one('Customer', e.customerId);
    case 'Seller of the event':
      return one('Seller', e.sellerId);
    case 'Delivery agent of the event':
      return one('Delivery Agent', e.agentId);
    case 'All admin users':
      return resolveAudience(
        s,
        { mode: 'All admin users', ids: [], segmentId: '', recipientType: 'Admin', conditions: [] },
        limit,
      ).people;
    default:
      return resolveAudience(
        s,
        {
          mode: 'Audience segment',
          ids: [],
          segmentId: rule.segmentId,
          recipientType: rule.recipientType,
          conditions: [],
        },
        limit,
      ).people;
  }
}
/** Decides what one rule does with one event. Nothing is changed unless `commit` is true. */
export function applyRule(
  s: NotificationStore,
  rule: AutomatedNotificationRule,
  e: DomainEvent,
  commit: boolean,
  limit?: number,
): RuleExecution {
  const t = Date.parse(now());
  const base = {
    id: uid('EXE'),
    ruleId: rule.id,
    eventId: e.id,
    eventType: e.type,
    at: now(),
    notificationId: '',
    recipients: 0,
    key: rule.id + '|' + e.id,
  } as RuleExecution;
  const done = (result: RuleExecution['result'], reason = ''): RuleExecution => ({
    ...base,
    result,
    reason,
  });
  const recipients = recipientsOf(s, rule, e, limit ?? s.settings.batchSize);
  if (!conditionsMatch(rule.conditions, e.data))
    return done('Skipped', 'The conditions did not match.');
  if (!recipients.length)
    return done('Skipped', 'The event has no eligible ' + rule.recipientType.toLowerCase() + '.');
  const first = recipients[0].id;
  const key =
    rule.dedupe === 'Event and rule'
      ? rule.id + '|' + e.id
      : rule.dedupe === 'Event, rule and recipient'
        ? rule.id + '|' + e.id + '|' + first
        : rule.id + '|' + first;
  base.key = key;
  const earlier = s.executions.filter(
    (x) => x.key === key && (x.result === 'Dispatched' || x.result === 'Scheduled'),
  );
  if (rule.dedupe !== 'Rule and recipient within cooldown' && earlier.length)
    return done('Duplicate', 'This event was already handled by this rule.');
  const last = earlier.at(-1);
  if (rule.cooldownMinutes > 0 && last && t - Date.parse(last.at) < rule.cooldownMinutes * 60_000)
    return done('Skipped', 'Cooldown of ' + rule.cooldownMinutes + ' minutes is still running.');
  if (
    rule.dedupe === 'Rule and recipient within cooldown' &&
    !rule.cooldownMinutes &&
    earlier.length
  )
    return done('Duplicate', 'This recipient was already notified by this rule.');
  const template = s.templates.find((x) => x.id === rule.templateId);
  if (!template || template.status !== 'Active')
    return done('Failed', 'The template is not active.');
  if (!commit)
    return {
      ...done('Test', 'Would notify ' + recipients.length + ' people.'),
      recipients: recipients.length,
    };
  const content: NotificationContent = {
    ...emptyContent,
    subject: template.subject,
    title: template.title,
    message: template.body,
    html: template.html,
    ctaLabel: eventLink(e) ? 'View details' : '',
    ctaUrl: eventLink(e),
  };
  const n: Notification = {
    id: ref(s, 'NTF-'),
    title: template.name + ' · ' + e.entityId,
    category: template.category,
    purpose: template.purpose,
    description: 'Created by rule ' + rule.id + ' for event ' + e.id + '.',
    priority: rule.priority,
    tags: ['automated', rule.event],
    audience: {
      mode: 'Specific customers',
      ids: recipients.map((r) => r.id),
      segmentId: '',
      recipientType: rule.recipientType,
      conditions: [],
    },
    channels: rule.channels,
    content,
    templateId: template.id,
    templateVersion: template.version,
    status: 'Draft',
    source: 'Automated',
    ruleId: rule.id,
    eventId: e.id,
    announcementId: '',
    schedule: null,
    snapshot: null,
    createdBy: 'Automation rule',
    createdAt: now(),
    updatedAt: now(),
    sentAt: '',
    archivedFrom: '',
    demo: false,
  };
  s.notifications.unshift(n);
  note(s, n.id, 'Notification created', 'By rule ' + rule.name, '', 'Draft');
  rule.lastTriggeredAt = now();
  if (rule.delayMinutes > 0) {
    n.schedule = {
      at: seconds(now(), rule.delayMinutes * 60),
      zone: s.settings.defaultZone,
      recurrence: 'Once',
      until: '',
      paused: false,
      lastRunKey: '',
      runs: [],
    };
    move(s, n, 'Scheduled', 'Delayed by ' + rule.delayMinutes + ' minutes');
    return {
      ...done('Scheduled', 'Delayed by ' + rule.delayMinutes + ' minutes.'),
      notificationId: n.id,
      recipients: recipients.length,
    };
  }
  try {
    dispatchNow(s, n, { event: e, recipients, limit });
  } catch (err) {
    return {
      ...done('Failed', err instanceof Error ? err.message : 'Dispatch failed.'),
      notificationId: n.id,
    };
  }
  return { ...done('Dispatched'), notificationId: n.id, recipients: recipients.length };
}
/** Runs the active rules over the events that came after the last processed time. */
export function processEvents(s: NotificationStore, limit?: number) {
  check(s.settings.automationEnabled, 'Automated rules are turned off in the settings.');
  const events = allEvents(s).filter((e) => e.at > s.eventCursor);
  const rules = s.rules.filter((r) => r.status === 'Active');
  const tally: Record<string, number> = {};
  for (const e of events)
    for (const rule of rules.filter((r) => r.event === e.type)) {
      const x = applyRule(s, rule, e, true, limit);
      // Only a decision that matters is kept: a condition that did not match leaves no record.
      if (x.reason !== 'The conditions did not match.') s.executions.push(x);
      tally[x.result] = (tally[x.result] ?? 0) + 1;
      if (x.result === 'Failed' && s.settings.failedExecution === 'Record and stop') {
        s.eventCursor = e.at;
        return 'Stopped on a failed execution. ' + JSON.stringify(tally);
      }
    }
  s.eventCursor = events.at(-1)?.at ?? s.eventCursor;
  return (
    'Looked at ' +
    events.length +
    ' events. ' +
    (Object.entries(tally)
      .map(([k, v]) => v + ' ' + k.toLowerCase())
      .join(', ') || 'No rule matched.')
  );
}
function checkRule(s: NotificationStore, d: Input<'rule'>['data']) {
  const pair: Record<string, RecipientType | ''> = {
    'Customer of the event': 'Customer',
    'Seller of the event': 'Seller',
    'Delivery agent of the event': 'Delivery Agent',
    'All admin users': 'Admin',
    'Audience segment': '',
  };
  check(
    pair[d.resolution] === '' || pair[d.resolution] === d.recipientType,
    'The recipient type does not fit "' + d.resolution + '".',
  );
  if (d.resolution === 'Audience segment') {
    const seg = s.segments.find((g) => g.id === d.segmentId);
    check(
      seg && seg.status === 'Active' && seg.recipientType === d.recipientType,
      'Choose an active segment of ' + d.recipientType.toLowerCase() + ' recipients.',
    );
  }
  const t = s.templates.find((x) => x.id === d.templateId);
  check(t && t.status === 'Active', 'Choose an active template.');
  check(!t.event || t.event === d.event, 'This template belongs to "' + t.event + '".');
  check(
    d.channels.every((c) => t.channels.includes(c)),
    'The template does not support every selected channel.',
  );
  const r = checkPlaceholders([t.subject, t.title, t.body, t.html], variablesFor(d.event));
  check(
    !r.outsideEvent.length,
    'The template uses placeholders that the event cannot fill: ' +
      r.outsideEvent.map((k) => '{{' + k + '}}').join(', ') +
      '.',
  );
  check(
    d.conditions.every((c) => (conditionFields as readonly string[]).includes(c.field)),
    'A condition uses an unknown field.',
  );
}
function saveRule(x: Context, c: Input<'rule'>) {
  const { s } = x;
  checkRule(s, c.data);
  const old = c.id ? s.rules.find((r) => r.id === c.id) : undefined;
  check(!c.id || old, 'Rule not found.');
  check(!old || old.status !== 'Archived', 'An archived rule cannot be edited.');
  check(
    !s.rules.some(
      (r) =>
        r.name.toLowerCase() === c.data.name.toLowerCase() &&
        r.id !== c.id &&
        r.status !== 'Archived',
    ),
    'A rule with this name already exists.',
  );
  if (old) {
    Object.assign(old, c.data, { updatedAt: now() });
    note(s, old.id, 'Rule updated', old.name);
    return old.id;
  }
  const r: AutomatedNotificationRule = {
    ...c.data,
    id: ref(s, 'RUL-'),
    status: 'Disabled',
    lastTriggeredAt: '',
    createdAt: now(),
    updatedAt: now(),
    createdBy: actor,
  };
  s.rules.unshift(r);
  note(s, r.id, 'Rule created', r.name, '', 'Disabled');
  return r.id;
}
function ruleOp(x: Context, c: Input<'ruleOp'>) {
  const { s } = x;
  const r = s.rules.find((g) => g.id === c.id);
  check(r, 'Rule not found.');
  if (c.op === 'duplicate') {
    const copy: AutomatedNotificationRule = {
      ...r,
      id: ref(s, 'RUL-'),
      name: r.name + ' (copy)',
      status: 'Disabled',
      lastTriggeredAt: '',
      createdAt: now(),
      updatedAt: now(),
      createdBy: actor,
    };
    s.rules.unshift(copy);
    note(s, copy.id, 'Rule duplicated', 'Copy of ' + r.id, '', 'Disabled');
    return;
  }
  check(r.status !== 'Archived', 'An archived rule cannot be changed.');
  if (c.op === 'enable') {
    check(r.status === 'Disabled', 'Only a disabled rule can be enabled.');
    checkRule(s, r);
    r.status = 'Active';
  } else if (c.op === 'disable') {
    check(r.status === 'Active', 'Only an active rule can be disabled.');
    r.status = 'Disabled';
  } else r.status = 'Archived';
  r.updatedAt = now();
  note(s, r.id, 'Rule ' + (c.op === 'archive' ? 'archived' : c.op + 'd'), r.name, '', r.status);
}
export function mockEvent(type: EventType, input: Partial<DomainEvent> = {}): DomainEvent {
  const keys = variablesFor(type);
  const sample = Object.fromEntries(
    variableDefs.filter((v) => keys.includes(v.key)).map((v) => [v.key, v.sample]),
  );
  const numeric: Record<string, number> = {
    orderTotal: 2499,
    paymentAmount: 2499,
    refundAmount: 1499,
    stockQuantity: 4,
  };
  return {
    id: 'EVT-TEST-' + Math.floor(Math.random() * 1e6),
    type,
    at: now(),
    module: 'Event simulator',
    entityType: 'Simulated',
    entityId: input.entityId ?? 'SIM-' + type.split(' ').join('-').toLowerCase().slice(0, 14),
    customerId: input.customerId ?? '',
    sellerId: input.sellerId ?? '',
    agentId: input.agentId ?? '',
    data: {
      ...sample,
      ...numeric,
      city: 'Kolkata',
      paymentMethod: 'UPI',
      priority: 'High',
      category: 'Electronics',
      ...(input.data ?? {}),
    } as DomainEvent['data'],
    simulated: true,
  };
}
export type RuleTest = {
  execution: RuleExecution;
  recipients: { name: string; type: string }[];
  previews: {
    channel: string;
    subject: string;
    title: string;
    message: string;
    missing: string[];
  }[];
  event: DomainEvent;
};
/** Dry run. It shows what the rule would do and records one Test execution. Nothing is sent. */
export function testRule(
  s: NotificationStore,
  id: string,
  input?: {
    type: EventType;
    customerId: string;
    sellerId: string;
    agentId: string;
    data: Record<string, string | number>;
  },
): RuleTest {
  const rule = s.rules.find((r) => r.id === id);
  check(rule, 'Rule not found.');
  const event = mockEvent(input?.type ?? rule.event, input);
  check(event.type === rule.event, 'The test event must be "' + rule.event + '".');
  const execution = applyRule(s, rule, event, false, 5);
  execution.result =
    execution.result === 'Test' || execution.reason === 'The conditions did not match.'
      ? 'Test'
      : execution.result;
  s.executions.push({ ...execution, reason: 'Test run. ' + execution.reason });
  const template = s.templates.find((t) => t.id === rule.templateId);
  const recipients = recipientsOf(s, rule, event, 5);
  const previews = template
    ? rule.channels.map((channel) => {
        const f = fillContent(
          {
            ...emptyContent,
            subject: template.subject,
            title: template.title,
            message: template.body,
            html: template.html,
          },
          dataFor(
            s,
            recipients[0] ?? {
              id: '',
              type: rule.recipientType,
              name: 'Sample recipient',
              email: '',
              phone: '',
              deviceRegistered: true,
              attrs: {},
            },
            event,
          ),
        );
        return {
          channel,
          subject: f.content.subject,
          title: f.content.title,
          message: f.content.message,
          missing: f.missing,
        };
      })
    : [];
  note(s, rule.id, 'Rule tested', event.type);
  return {
    execution,
    recipients: recipients.map((r) => ({ name: r.name, type: r.type })),
    previews,
    event,
  };
}
function simulate(x: Context, c: Input<'simulateEvent'>) {
  const e = mockEvent(c.event.type, {
    customerId: c.event.customerId,
    sellerId: c.event.sellerId,
    agentId: c.event.agentId,
    data: c.event.data,
  });
  x.s.simulatedEvents.push(e);
  note(x.s, e.id, 'Simulated event added', e.type);
  return e.id;
}

// Segments

function checkSegment(d: Input<'segment'>['data']) {
  const fields = segmentFields[d.recipientType].map((f) => f.key);
  check(
    d.type === 'Static' ? d.staticIds.length > 0 : d.conditions.length > 0,
    d.type === 'Static' ? 'Choose at least one recipient.' : 'Add at least one filter.',
  );
  check(
    d.conditions.every((c) => fields.includes(c.field)),
    'A filter uses a field that ' + d.recipientType.toLowerCase() + ' recipients do not have.',
  );
}
function saveSegment(x: Context, c: Input<'segment'>) {
  const { s } = x;
  checkSegment(c.data);
  check(
    !s.segments.some(
      (g) =>
        g.name.toLowerCase() === c.data.name.toLowerCase() &&
        g.id !== c.id &&
        g.status !== 'Archived',
    ),
    'A segment with this name already exists.',
  );
  const old = c.id ? s.segments.find((g) => g.id === c.id) : undefined;
  check(!c.id || old, 'Segment not found.');
  if (old) {
    Object.assign(old, c.data, { updatedAt: now() });
    note(s, old.id, 'Segment updated', old.name);
    return old.id;
  }
  const g: AudienceSegment = {
    ...c.data,
    id: ref(s, 'SEG-'),
    status: 'Active',
    createdAt: now(),
    updatedAt: now(),
    createdBy: actor,
  };
  s.segments.unshift(g);
  note(s, g.id, 'Segment created', g.name, '', 'Active');
  return g.id;
}
function segmentOp(x: Context, c: Input<'segmentOp'>) {
  const { s } = x;
  const g = s.segments.find((r) => r.id === c.id);
  check(g, 'Segment not found.');
  const users = () => [
    ...s.rules.filter((r) => r.segmentId === g.id && r.status === 'Active').map((r) => r.name),
    ...s.notifications
      .filter(
        (n) => n.audience.segmentId === g.id && (n.status === 'Scheduled' || n.status === 'Draft'),
      )
      .map((n) => n.id),
  ];
  if (c.op === 'duplicate') {
    const copy: AudienceSegment = {
      ...g,
      id: ref(s, 'SEG-'),
      name: g.name + ' (copy)',
      status: 'Inactive',
      createdAt: now(),
      updatedAt: now(),
      createdBy: actor,
    };
    s.segments.unshift(copy);
    note(s, copy.id, 'Segment duplicated', 'Copy of ' + g.id, '', 'Inactive');
    return;
  }
  if (c.op === 'activate')
    check(
      g.status !== 'Active' && g.status !== 'Archived',
      'Only an inactive segment can be activated.',
    );
  else {
    check(g.status !== 'Archived', 'The segment is already archived.');
    check(
      !users().length,
      'This segment is still used by: ' + users().slice(0, 4).join(', ') + '.',
    );
  }
  g.status = c.op === 'activate' ? 'Active' : c.op === 'deactivate' ? 'Inactive' : 'Archived';
  g.updatedAt = now();
  note(s, g.id, 'Segment ' + g.status.toLowerCase(), g.name, '', g.status);
}

// Inbox, preferences, settings

function inbox(x: Context, c: Input<'inbox'>) {
  const mine = x.s.deliveries.filter(
    (d) => d.channel === 'In-App' && d.recipientId === currentAdmin && d.status === 'Delivered',
  );
  const at = now();
  if (c.op === 'all') {
    for (const d of mine) if (!d.engagement.Read && !d.engagement.Dismissed) d.engagement.Read = at;
    return;
  }
  const d = mine.find((r) => r.id === c.id);
  check(d, 'This notification is not in your inbox.');
  if (c.op === 'read') d.engagement.Read ||= at;
  else if (c.op === 'unread') delete d.engagement.Read;
  else if (c.op === 'dismiss') {
    d.engagement.Dismissed = at;
    d.engagement.Read ||= at;
  } else if (c.op === 'open') d.engagement.Read ||= at;
  else {
    d.engagement.Read ||= at;
    d.engagement.Clicked ||= at;
  }
}
function preference(x: Context, c: Input<'preference'>) {
  const r =
    findPerson('Admin', c.userId) ??
    findPerson('Customer', c.userId) ??
    findPerson('Seller', c.userId) ??
    findPerson('Delivery Agent', c.userId);
  check(r, 'Recipient not found.');
  const cur = structuredClone(preferenceOf(x.s, r));
  if (c.data.promotional !== undefined) cur.promotional = c.data.promotional;
  if (c.data.channels)
    for (const [k, v] of Object.entries(c.data.channels))
      if (k in cur.channels) cur.channels[k as NotificationChannel] = v;
  if (c.data.quietFrom !== undefined) cur.quietFrom = c.data.quietFrom;
  if (c.data.quietTo !== undefined) cur.quietTo = c.data.quietTo;
  x.s.preferences = [...x.s.preferences.filter((p) => p.userId !== r.id), cur];
  note(x.s, r.id, 'Preferences changed', r.name);
}
function settings(x: Context, c: Input<'settings'>) {
  const next = { ...x.s.settings, ...(c.data as Partial<NotificationStore['settings']>) };
  const whole = (v: number, min: number, max: number, what: string) =>
    check(
      Number.isInteger(v) && v >= min && v <= max,
      what + ' must be a whole number from ' + min + ' to ' + max + '.',
    );
  whole(next.maxRetries, 0, 10, 'Maximum retries');
  whole(next.retryDelayMinutes, 1, 1440, 'The retry delay');
  whole(next.batchSize, 1, 1000, 'The mock batch size');
  whole(next.rateLimitPerMinute, 1, 100000, 'The rate limit');
  whole(next.retentionDays, 7, 3650, 'The retention');
  whole(next.defaultRuleDelayMinutes, 0, 10080, 'The default rule delay');
  whole(next.announcementDays, 1, 365, 'The announcement duration');
  whole(next.latency, 0, 3000, 'The latency');
  check(next.platformName.trim().length >= 2, 'Enter the platform name.');
  check(
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.senderEmail) &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.replyTo) &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.supportContact),
    'Enter valid email addresses.',
  );
  check(
    /^\d\d:\d\d$/.test(next.quietFrom) && /^\d\d:\d\d$/.test(next.quietTo),
    'Enter quiet hours as HH:MM.',
  );
  check(Object.values(next.channelEnabled).some(Boolean), 'Keep at least one channel on.');
  x.s.settings = next;
  note(x.s, '', 'Notification settings changed', Object.keys(c.data).join(', '));
}

function run(x: Context, c: Parsed): string {
  switch (c.action) {
    case 'save':
      return saveNotification(x, c);
    case 'dispatch':
      dispatchCommand(x, c);
      return c.id;
    case 'schedule':
      reschedule(x, c);
      return c.id;
    case 'cancel':
      cancel(x, c.id, c.reason);
      return c.id;
    case 'archive':
      archive(x, c.id);
      return c.id;
    case 'duplicate':
      return duplicate(x, c.id);
    case 'delete':
      removeDraft(x, c.id);
      return c.id;
    case 'bulk':
      return bulk(x, c);
    case 'retry': {
      const list =
        c.scope === 'delivery'
          ? x.s.deliveries.filter((d) => c.ids.includes(d.id))
          : x.s.deliveries.filter((d) => c.ids.includes(d.notificationId));
      check(list.length, 'Nothing to retry.');
      return retryMany(x.s, list);
    }
    case 'processDue':
      return processDue(x.s);
    case 'pauseSchedule':
      pause(x, c);
      return c.id;
    case 'announcement':
      return saveAnnouncement(x, c);
    case 'announcementOp':
      announcementOp(x, c);
      return c.id;
    case 'template':
      return saveTemplate(x, c);
    case 'templateOp':
      templateOp(x, c);
      return c.id;
    case 'rule':
      return saveRule(x, c);
    case 'ruleOp':
      ruleOp(x, c);
      return c.id;
    case 'simulateEvent':
      return simulate(x, c);
    case 'processEvents':
      return processEvents(x.s);
    case 'segment':
      return saveSegment(x, c);
    case 'segmentOp':
      segmentOp(x, c);
      return c.id;
    case 'inbox':
      inbox(x, c);
      return c.id;
    case 'preference':
      preference(x, c);
      return c.userId;
    case 'settings':
      settings(x, c);
      return 'settings';
  }
}
/** Every command passes the same checks and saves once, after all rules have passed. */
export function executeAll<T>(work: (perform: (c: Command) => string, x: Context) => T): T {
  readNotifications();
  const x: Context = { s: readNotifications() };
  const result = work((c) => run(x, commandSchema.parse(c)), x);
  saveNotifications(x.s);
  return result;
}
export const executeNotification = (command: unknown) => ({
  id: executeAll((perform) => perform(commandSchema.parse(command) as Command)),
});
export const eventTypeList = eventTypes;
export { hash };
