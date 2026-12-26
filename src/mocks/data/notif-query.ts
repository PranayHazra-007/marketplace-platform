import type { Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import {
  engagementChannels,
  notificationFlow,
  reportNames,
  segmentFields,
  variableDefs,
  variablesFor,
} from '@/modules/admin/notifications/constants';
import type {
  AudienceSpec,
  Notification,
  NotificationDelivery,
  NotificationStore,
  RecipientType,
} from '@/modules/admin/notifications/types';
import type {
  AudiencePreview,
  DeliveryDetail,
  NotificationDetail,
  RuleDetail,
  SegmentDetail,
  TemplateDetail,
  AnnouncementDetail,
} from '@/modules/admin/notifications/types/api';
import { day, formatZoned } from '@/modules/admin/notifications/utils/time';
import { check } from '@/modules/admin/orders/shared/domain';
import { now } from './clock';
import { allEvents } from './notif-events';
import { notificationOf, resolveAudience, retryable, segmentMembers } from './notif-engine';
import { currentAdmin, searchPeople } from './notif-people';
import { readNotifications } from './notif-store';
const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const inside = (iso: string, f: Filters) => {
  const d = day(iso);
  return (!f.from || d >= f.from) && (!f.to || d <= f.to);
};
const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null);
const show = (v: number | null, unit = '%') => (v === null ? 'Unavailable' : v + unit);

export function finish(
  rows: Row[],
  summary: Result['summary'],
  f: Filters,
  options: Record<string, Set<string>>,
  fallback: string,
  down = true,
): Result {
  const key = f.sort && rows[0] && f.sort in rows[0].values ? f.sort : fallback;
  const direction = (f.dir ? f.dir === 'desc' : down) ? -1 : 1;
  rows.sort((a, b) => {
    const x = a.values[key] ?? '';
    const y = b.values[key] ?? '';
    if (typeof x !== typeof y) return typeof x === 'number' ? -1 : 1;
    return direction * (x < y ? -1 : x > y ? 1 : 0);
  });
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * 15;
  return {
    rows: f.export ? rows : rows.slice(offset, offset + 15),
    total: rows.length,
    summary,
    charts: {},
    panels: {},
    options: Object.fromEntries(Object.entries(options).map(([k, set]) => [k, [...set].sort()])),
  };
}

type Counts = {
  total: number;
  delivered: number;
  failed: number;
  skipped: number;
  queued: number;
  sent: number;
};
const countOf = (list: NotificationDelivery[]): Counts => ({
  total: list.length,
  delivered: list.filter((d) => d.status === 'Delivered').length,
  failed: list.filter((d) => d.status === 'Failed').length,
  skipped: list.filter((d) => d.status === 'Skipped').length,
  queued: list.filter((d) => d.status === 'Queued' || d.status === 'Pending').length,
  sent: list.filter((d) => d.status === 'Sent').length,
});
/** The figures of a group of deliveries. A rate whose channel cannot report is unavailable, not zero. */
export function metrics(list: NotificationDelivery[]) {
  const c = countOf(list);
  const delivered = list.filter((d) => d.status === 'Delivered');
  const supports = (e: string) =>
    delivered.filter((d) => engagementChannels[e].includes(d.channel));
  const open = supports('Opened');
  const click = supports('Clicked');
  const read = supports('Read');
  const times = delivered
    .filter((d) => d.deliveredAt && d.queuedAt)
    .map((d) => (Date.parse(d.deliveredAt) - Date.parse(d.queuedAt)) / 1000);
  return {
    ...c,
    attempts: list.reduce((n, d) => n + d.attempts.length, 0),
    successRate: pct(c.delivered, c.delivered + c.failed),
    failureRate: pct(c.failed, c.delivered + c.failed),
    openRate: open.length ? pct(open.filter((d) => d.engagement.Opened).length, open.length) : null,
    readRate: read.length ? pct(read.filter((d) => d.engagement.Read).length, read.length) : null,
    clickRate: click.length
      ? pct(click.filter((d) => d.engagement.Clicked).length, click.length)
      : null,
    avgSeconds: times.length
      ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10
      : null,
  };
}
const byNotification = (s: NotificationStore) => {
  const m = new Map<string, NotificationDelivery[]>();
  for (const d of s.deliveries)
    (m.get(d.notificationId) ?? m.set(d.notificationId, []).get(d.notificationId)!).push(d);
  return m;
};
const audienceText = (s: NotificationStore, a: AudienceSpec) => {
  if (a.mode === 'Audience segment')
    return 'Segment: ' + (s.segments.find((g) => g.id === a.segmentId)?.name ?? a.segmentId);
  if (a.mode.startsWith('Specific')) return a.mode + ' (' + a.ids.length + ')';
  if (a.mode === 'Custom filters') return 'Custom ' + a.recipientType.toLowerCase() + ' filters';
  return a.mode;
};
const recipientKind = (n: Notification, ds: NotificationDelivery[]) => {
  const t = [...new Set(ds.map((d) => d.recipientType))];
  if (t.length) return t;
  const m = n.audience.mode;
  return m.includes('customers')
    ? ['Customer']
    : m.includes('sellers')
      ? ['Seller']
      : m.includes('agents')
        ? ['Delivery Agent']
        : m.includes('admin')
          ? ['Admin']
          : [];
};
export function canDo(n: Notification) {
  const flow = notificationFlow[n.status];
  const recurring = n.schedule && n.schedule.recurrence !== 'Once';
  return {
    edit: n.status === 'Draft' || n.status === 'Scheduled',
    send: n.status === 'Draft' || n.status === 'Scheduled',
    schedule: n.status === 'Draft' || n.status === 'Cancelled',
    reschedule: n.status === 'Scheduled',
    cancel: n.status === 'Scheduled' || n.status === 'Queued',
    retry: ['Partially Failed', 'Failed', 'Completed'].includes(n.status) || !!recurring,
    archive: flow.includes('Archived') && !['Scheduled', 'Queued', 'Processing'].includes(n.status),
    delete: n.status === 'Draft',
    duplicate: true,
    pause: n.status === 'Scheduled' && !!recurring,
  };
}

// Lists

export function notifQuery(section: string, f: Filters = {}): Result {
  if (f.from && f.to) check(f.from <= f.to, 'Start date must be before the end date.');
  const s = readNotifications();
  if (section === 'dashboard') return dashboard(s, f);
  if (section === 'analytics') return analytics(s, f);
  const rows: Row[] = [];
  const options: Record<string, Set<string>> = {
    createdBy: new Set(),
    template: new Set(),
    rule: new Set(),
    failure: new Set(),
    event: new Set(),
  };
  const summary: Result['summary'] = {};
  const tally = (key: string, n = 1) => (summary[key] = Number(summary[key] ?? 0) + n);
  const picked = f.selected ? new Set(f.selected.split(',')) : null;
  const push = (id: string, values: Row['values'], context: Record<string, string> = {}) =>
    rows.push({ id, context, values });
  const grouped = byNotification(s);
  const done = (head: Result['summary'] = {}, fallback = 'Created', down = true) =>
    finish(rows, { Records: rows.length, ...head, ...summary }, f, options, fallback, down);

  if (section === 'all' || section === 'scheduled') {
    const scheduled = section === 'scheduled';
    for (const n of s.notifications) {
      options.createdBy.add(n.createdBy);
      if (
        scheduled
          ? !(n.status === 'Scheduled' || (n.schedule && ['Cancelled'].includes(n.status)))
          : false
      )
        continue;
      if (picked && !picked.has(n.id)) continue;
      const ds = grouped.get(n.id) ?? [];
      const kinds = recipientKind(n, ds);
      if (!inside(scheduled && n.schedule ? n.schedule.at : n.createdAt, f)) continue;
      if (
        (f.category && n.category !== f.category) ||
        (f.purpose && n.purpose !== f.purpose) ||
        (f.channel && !n.channels.includes(f.channel as never)) ||
        (f.recipientType && !kinds.includes(f.recipientType as never)) ||
        (f.status && n.status !== f.status) ||
        (f.delivery && !ds.some((d) => d.status === f.delivery)) ||
        (f.createdBy && n.createdBy !== f.createdBy) ||
        (f.source && n.source !== f.source) ||
        (f.ruleId && n.ruleId !== f.ruleId) ||
        (f.templateId && n.templateId !== f.templateId) ||
        !has(n.id + ' ' + n.title, f.search)
      )
        continue;
      const c = countOf(ds);
      const can = canDo(n);
      const context: Record<string, string> = {
        notification: n.id,
        status: n.status,
        ...Object.fromEntries(
          Object.entries(can)
            .filter(([, v]) => v)
            .map(([k]) => ['can-' + k, '1']),
        ),
      };
      if (
        n.status === 'Partially Failed' ||
        n.status === 'Failed' ||
        ds.some((d) => retryable(s, d))
      )
        context['can-retry'] = ds.some((d) => retryable(s, d)) ? '1' : '';
      if (scheduled) {
        const sc = n.schedule;
        const dueNow =
          n.status === 'Scheduled' && !!sc && !sc.paused && Date.parse(sc.at) <= Date.parse(now());
        push(
          n.id,
          {
            Notification: n.id,
            Title: n.title,
            Category: n.category,
            Channels: n.channels.join(', '),
            Audience: audienceText(s, n.audience),
            'Estimated recipients': resolveAudience(s, n.audience, 0).eligible,
            Date: sc ? day(sc.at, sc.zone) : '',
            Time: sc ? (formatZoned(sc.at, sc.zone).split(', ').pop() ?? '') : '',
            'Time zone': sc?.zone ?? '',
            Recurrence: sc?.recurrence ?? 'Once',
            Status:
              n.status === 'Cancelled'
                ? 'Cancelled'
                : sc?.paused
                  ? 'Paused'
                  : dueNow
                    ? 'Due now'
                    : 'Scheduled',
            'Created by': n.createdBy,
          },
          { ...context, due: dueNow ? '1' : '', paused: sc?.paused ? '1' : '' },
        );
        tally(
          n.status === 'Cancelled'
            ? 'Cancelled'
            : sc?.paused
              ? 'Paused'
              : dueNow
                ? 'Due now'
                : 'Scheduled',
        );
      } else {
        push(
          n.id,
          {
            Notification: n.id,
            Title: n.title,
            Category: n.category,
            Type: n.purpose,
            Channels: n.channels.join(', '),
            Audience: audienceText(s, n.audience),
            Recipients: n.snapshot?.processed ?? 0,
            Delivered: c.delivered,
            Failed: c.failed,
            Status: n.status,
            'Created by': n.createdBy,
            Created: day(n.createdAt),
            Scheduled: n.schedule ? day(n.schedule.at, n.schedule.zone) : '',
            Sent: n.sentAt ? day(n.sentAt) : '',
          },
          context,
        );
        tally(n.status);
      }
    }
    return done({}, scheduled ? 'Date' : 'Created', !scheduled);
  }
  if (section === 'announcements') {
    const t = Date.parse(now());
    for (const a of s.announcements) {
      const status = a.status === 'Published' && Date.parse(a.endAt) <= t ? 'Expired' : a.status;
      if (picked && !picked.has(a.id)) continue;
      if (
        (f.status && status !== f.status) ||
        (f.type && a.type !== f.type) ||
        (f.audience && a.audience !== f.audience) ||
        (f.priority && a.priority !== f.priority) ||
        !has(a.id + ' ' + a.title + ' ' + a.description, f.search) ||
        !inside(a.startAt, f)
      )
        continue;
      push(
        a.id,
        {
          Announcement: a.id,
          Title: a.title,
          Type: a.type,
          Priority: a.priority,
          Audience: a.audience,
          Location: a.location,
          Starts: day(a.startAt),
          Ends: day(a.endAt),
          Pinned: a.pinned ? 'Yes' : 'No',
          Status: status,
        },
        { status, ack: a.acknowledgement ? '1' : '' },
      );
      tally(status);
    }
    return done({}, 'Starts');
  }
  if (section === 'templates') {
    for (const x of s.templates) {
      options.event.add(x.event);
      if (picked && !picked.has(x.id)) continue;
      if (
        (f.category && x.category !== f.category) ||
        (f.purpose && x.purpose !== f.purpose) ||
        (f.channel && !x.channels.includes(f.channel as never)) ||
        (f.status && x.status !== f.status) ||
        (f.event && x.event !== f.event) ||
        (f.language && x.language !== f.language) ||
        !has(x.id + ' ' + x.name + ' ' + x.key, f.search)
      )
        continue;
      push(
        x.id,
        {
          Template: x.id,
          Name: x.name,
          Key: x.key,
          Category: x.category,
          Type: x.purpose,
          Channels: x.channels.join(', '),
          Language: x.language,
          Event: x.event || 'Any',
          Version: x.version,
          Status: x.status,
          Updated: day(x.updatedAt),
        },
        { status: x.status },
      );
      tally(x.status);
    }
    return done({}, 'Updated');
  }
  if (section === 'rules') {
    for (const r of s.rules) {
      if (picked && !picked.has(r.id)) continue;
      if (
        (f.status && r.status !== f.status) ||
        (f.event && r.event !== f.event) ||
        (f.recipientType && r.recipientType !== f.recipientType) ||
        (f.channel && !r.channels.includes(f.channel as never)) ||
        (f.templateId && r.templateId !== f.templateId) ||
        !has(r.id + ' ' + r.name + ' ' + r.event, f.search)
      )
        continue;
      const runs = s.executions.filter((e) => e.ruleId === r.id && e.result !== 'Test');
      push(
        r.id,
        {
          Rule: r.id,
          Name: r.name,
          Event: r.event,
          Recipient: r.recipientType,
          Template: s.templates.find((t) => t.id === r.templateId)?.name ?? r.templateId,
          Channels: r.channels.join(', '),
          Priority: r.priority,
          'Delay (min)': r.delayMinutes,
          Executions: runs.length,
          Status: r.status,
          'Last triggered': r.lastTriggeredAt ? day(r.lastTriggeredAt) : 'Never',
        },
        { status: r.status },
      );
      tally(r.status);
    }
    return done({}, 'Last triggered', true);
  }
  if (section === 'segments') {
    for (const g of s.segments) {
      if (picked && !picked.has(g.id)) continue;
      if (
        (f.status && g.status !== f.status) ||
        (f.recipientType && g.recipientType !== f.recipientType) ||
        (f.type && g.type !== f.type) ||
        !has(g.id + ' ' + g.name + ' ' + g.description, f.search)
      )
        continue;
      const size = [...segmentMembers(g)].length;
      push(
        g.id,
        {
          Segment: g.id,
          Name: g.name,
          'Recipient type': g.recipientType,
          Type: g.type,
          'Estimated audience': size,
          Filters:
            g.type === 'Static'
              ? g.staticIds.length + ' people'
              : g.conditions.map((c) => c.field + ' ' + c.op + ' ' + c.value).join(' and '),
          Status: g.status,
          Updated: day(g.updatedAt),
        },
        { status: g.status },
      );
      tally(g.status);
    }
    return done({}, 'Updated');
  }
  if (section === 'deliveries') {
    const nn = new Map(s.notifications.map((n) => [n.id, n]));
    for (const d of s.deliveries) {
      options.failure.add(d.failureReason);
      if (picked && !picked.has(d.id)) continue;
      if (!inside(d.queuedAt, f)) continue;
      if (
        (f.notificationId && d.notificationId !== f.notificationId) ||
        (f.recipientType && d.recipientType !== f.recipientType) ||
        (f.channel && d.channel !== f.channel) ||
        (f.status && d.status !== f.status) ||
        (f.failure && d.failureReason !== f.failure) ||
        (f.recipientId && d.recipientId !== f.recipientId) ||
        (f.notification && !has(d.notificationId, f.notification)) ||
        !has(
          d.id +
            ' ' +
            d.recipientName +
            ' ' +
            d.notificationId +
            ' ' +
            (nn.get(d.notificationId)?.title ?? ''),
          f.search,
        )
      )
        continue;
      push(
        d.id,
        {
          Delivery: d.id,
          Notification: d.notificationId,
          Recipient: d.recipientName,
          'Recipient type': d.recipientType,
          Channel: d.channel,
          'Delivery status': d.status,
          Attempts: d.attempts.length,
          Queued: day(d.queuedAt),
          Sent: d.sentAt ? day(d.sentAt) : '',
          Delivered: d.deliveredAt ? day(d.deliveredAt) : '',
          Failed: d.failedAt ? day(d.failedAt) : '',
          'Failure reason': d.failureReason || '—',
          Contact: d.contact,
        },
        { notification: d.notificationId, 'can-retry': retryable(s, d) ? '1' : '' },
      );
      tally(d.status);
    }
    options.failure.delete('');
    return done({}, 'Queued');
  }
  if (section === 'executions') {
    for (const e of s.executions) {
      if (
        (f.ruleId && e.ruleId !== f.ruleId) ||
        (f.result && e.result !== f.result) ||
        !inside(e.at, f)
      )
        continue;
      push(
        e.id,
        {
          Execution: e.id,
          Event: e.eventType,
          'Event id': e.eventId,
          Execution_: e.result,
          Reason: e.reason || '—',
          Recipients: e.recipients,
          Notification: e.notificationId || '—',
          Time: formatZoned(e.at),
        },
        { notification: e.notificationId },
      );
      tally(e.result);
    }
    for (const r of rows) {
      r.values.Result = r.values.Execution_;
      delete r.values.Execution_;
    }
    return done({}, 'Time');
  }
  if (section === 'events') {
    for (const e of allEvents(s).slice().reverse()) {
      if (
        (f.type && e.type !== f.type) ||
        !inside(e.at, f) ||
        !has(e.id + ' ' + e.type + ' ' + e.entityId, f.search)
      )
        continue;
      push(e.id, {
        Event: e.id,
        Type: e.type,
        Module: e.module,
        Entity: e.entityId,
        Time: formatZoned(e.at),
        Source: e.simulated ? 'Simulated' : 'Live module',
        Handled: e.at > s.eventCursor ? 'Waiting' : 'Processed',
      });
      tally(e.at > s.eventCursor ? 'Waiting' : 'Processed');
    }
    return done({}, 'Time');
  }
  return done();
}

// Dashboard and analytics

function scope(s: NotificationStore, f: Filters) {
  const notifications = s.notifications.filter(
    (n) =>
      inside(n.createdAt, f) &&
      (!f.channel || n.channels.includes(f.channel as never)) &&
      (!f.category || n.category === f.category),
  );
  const ids = new Set(notifications.map((n) => n.id));
  const deliveries = s.deliveries.filter(
    (d) =>
      (!f.channel || d.channel === f.channel) &&
      (ids.has(d.notificationId) || (!f.category && inside(d.queuedAt, f))),
  );
  return {
    notifications,
    deliveries: deliveries.filter((d) => !f.recipientType || d.recipientType === f.recipientType),
  };
}
function dashboard(s: NotificationStore, f: Filters): Result {
  const { notifications, deliveries } = scope(s, f);
  const m = metrics(deliveries);
  const sentStates = ['Completed', 'Partially Failed', 'Failed'];
  const mine = s.deliveries.filter(
    (d) => d.channel === 'In-App' && d.recipientId === currentAdmin && d.status === 'Delivered',
  );
  const summary: Result['summary'] = {
    'Total notifications': notifications.length,
    'Sent notifications': notifications.filter((n) => sentStates.includes(n.status)).length,
    'Scheduled notifications': notifications.filter((n) => n.status === 'Scheduled').length,
    'Delivered notifications': m.delivered,
    'Failed notifications': m.failed,
    'Pending notifications':
      notifications.filter((n) => ['Draft', 'Queued', 'Processing'].includes(n.status)).length +
      m.queued,
    'Total recipients': notifications.reduce((a, n) => a + (n.snapshot?.processed ?? 0), 0),
    'Active automated rules': s.rules.filter((r) => r.status === 'Active').length,
    'Delivery success rate': show(m.successRate),
    'Open rate': show(m.openRate),
    'Click rate': show(m.clickRate),
    'Unread in-app notifications': mine.filter((d) => !d.engagement.Read && !d.engagement.Dismissed)
      .length,
  };
  const charts: Result['charts'] = {};
  const add = (chart: string, key: string, n = 1) =>
    ((charts[chart] ??= Object.create(null) as Record<string, number>)[key] =
      ((charts[chart] ??= Object.create(null))[key] ?? 0) + n);
  for (const n of notifications) {
    if (n.sentAt || n.status === 'Scheduled')
      add('Notification volume', day(n.sentAt || n.schedule?.at || n.createdAt));
    if (n.purpose === 'Promotional') add('Transactional and promotional', 'Promotional');
    else if (n.purpose === 'Transactional') add('Transactional and promotional', 'Transactional');
    else add('Transactional and promotional', n.purpose);
    add('Automated and manual', n.source === 'Automated' ? 'Automated' : 'Manual');
  }
  for (const d of deliveries) {
    add('Notifications by channel', d.channel);
    add('Notifications by recipient type', d.recipientType);
    if (d.status === 'Delivered') add('Delivered', day(d.queuedAt));
    if (d.status === 'Failed') add('Failed', day(d.queuedAt));
  }
  for (const [name, list] of groupBy(deliveries, (d) => day(d.queuedAt))) {
    const x = metrics(list);
    if (x.openRate !== null) add('Open rate (%)', name, x.openRate);
    if (x.clickRate !== null) add('Click rate (%)', name, x.clickRate);
  }
  const panels: Result['panels'] = {};
  const recent = notifications.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const rowOf = (n: Notification, detail: string): Row => ({
    id: n.id,
    values: { Record: n.title, Detail: detail },
  });
  panels['Recent notifications'] = recent
    .slice(0, 5)
    .map((n) => rowOf(n, n.status + ' · ' + n.channels.join(', ')));
  panels['Upcoming scheduled'] = s.notifications
    .filter((n) => n.status === 'Scheduled' && n.schedule && !n.schedule.paused)
    .sort((a, b) => a.schedule!.at.localeCompare(b.schedule!.at))
    .slice(0, 5)
    .map((n) => rowOf(n, formatZoned(n.schedule!.at, n.schedule!.zone)));
  panels['Failed delivery alerts'] = [
    ...byNotification({ ...s, deliveries: deliveries.filter((d) => d.status === 'Failed') }),
  ]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 5)
    .map(([id, list]) => ({
      id,
      values: {
        Record: s.notifications.find((n) => n.id === id)?.title ?? id,
        Detail: list.length + ' failed · ' + list[0].failureReason,
      },
    }));
  panels['Active automated rules'] = s.rules
    .filter((r) => r.status === 'Active')
    .sort((a, b) => b.lastTriggeredAt.localeCompare(a.lastTriggeredAt))
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      values: {
        Record: r.name,
        Detail: r.event + (r.lastTriggeredAt ? ' · ' + day(r.lastTriggeredAt) : ''),
      },
    }));
  const byTemplate = [
    ...groupBy(
      deliveries.filter((d) => d.status === 'Delivered'),
      (d) => s.notifications.find((n) => n.id === d.notificationId)?.templateId ?? '',
    ),
  ].filter(([id]) => id);
  panels['Top-performing templates'] = byTemplate
    .map(([id, list]) => ({
      id,
      name: s.templates.find((t) => t.id === id)?.name ?? id,
      x: metrics(list),
    }))
    .filter((t) => t.x.openRate !== null || t.x.readRate !== null)
    .sort((a, b) => (b.x.openRate ?? b.x.readRate ?? 0) - (a.x.openRate ?? a.x.readRate ?? 0))
    .slice(0, 5)
    .map((t) => ({
      id: t.id,
      values: {
        Record: t.name,
        Detail: 'Open ' + show(t.x.openRate) + ' · Click ' + show(t.x.clickRate),
      },
    }));
  panels['Recent notification activity'] = s.activity
    .filter((a) => a.notificationId && inside(a.at, f))
    .slice(-5)
    .reverse()
    .map((a) => ({
      id: a.notificationId,
      values: {
        Record: a.type,
        Detail: a.notificationId + (a.description ? ' · ' + a.description : ''),
      },
    }));
  return { rows: [], total: 0, summary, charts, panels, options: {} };
}
function groupBy<T>(list: T[], key: (t: T) => string) {
  const m = new Map<string, T[]>();
  for (const x of list) (m.get(key(x)) ?? m.set(key(x), []).get(key(x))!).push(x);
  return m;
}
function analytics(s: NotificationStore, f: Filters): Result {
  const { notifications, deliveries } = scope(s, f);
  const wanted = (n?: Notification) =>
    !!n && (!f.templateId || n.templateId === f.templateId) && (!f.ruleId || n.ruleId === f.ruleId);
  const nn = new Map(s.notifications.map((n) => [n.id, n]));
  const list = deliveries.filter((d) => wanted(nn.get(d.notificationId)));
  const notes = notifications.filter(wanted);
  const m = metrics(list);
  const name =
    f.report && (reportNames as readonly string[]).includes(f.report) ? f.report : reportNames[0];
  const rows: Row[] = [];
  const row = (id: string, values: Row['values']) => rows.push({ id, values });
  const mx = (x: ReturnType<typeof metrics>) => ({
    Dispatches: x.total,
    Delivered: x.delivered,
    Failed: x.failed,
    Skipped: x.skipped,
    'Success rate': show(x.successRate),
    'Open rate': show(x.openRate),
    'Click rate': show(x.clickRate),
  });
  const reportRows = () => {
    switch (name) {
      case 'Notification volume report':
        for (const [d, g] of groupBy(notes, (n) => day(n.createdAt)))
          row(d, {
            Day: d,
            Notifications: g.length,
            Manual: g.filter((n) => n.source === 'Manual').length,
            Automated: g.filter((n) => n.source === 'Automated').length,
            Announcements: g.filter((n) => n.source === 'Announcement').length,
            Recipients: g.reduce((a, n) => a + (n.snapshot?.processed ?? 0), 0),
          });
        return;
      case 'Channel performance report':
        for (const [c, g] of groupBy(list, (d) => d.channel))
          row(c, {
            Channel: c,
            ...mx(metrics(g)),
            'Average delivery time (s)': metrics(g).avgSeconds ?? 'Unavailable',
          });
        return;
      case 'Recipient-type performance report':
        for (const [c, g] of groupBy(list, (d) => d.recipientType))
          row(c, { 'Recipient type': c, ...mx(metrics(g)) });
        return;
      case 'Delivery success and failure report':
        for (const [d, g] of groupBy(list, (x) => day(x.queuedAt))) {
          const x = metrics(g);
          row(d, {
            Day: d,
            Delivered: x.delivered,
            Failed: x.failed,
            Skipped: x.skipped,
            'Success rate': show(x.successRate),
            'Failure rate': show(x.failureRate),
          });
        }
        return;
      case 'Template performance report':
        for (const [id, g] of groupBy(list, (d) => nn.get(d.notificationId)?.templateId ?? ''))
          row(id || 'none', {
            Template: id ? (s.templates.find((t) => t.id === id)?.name ?? id) : 'Without template',
            ...mx(metrics(g)),
          });
        return;
      case 'Automation performance report':
        for (const r of s.rules) {
          const ex = s.executions.filter((e) => e.ruleId === r.id && inside(e.at, f));
          const g = list.filter((d) => nn.get(d.notificationId)?.ruleId === r.id);
          row(r.id, {
            Rule: r.name,
            Event: r.event,
            Dispatched: ex.filter((e) => e.result === 'Dispatched').length,
            Scheduled: ex.filter((e) => e.result === 'Scheduled').length,
            Skipped: ex.filter((e) => e.result === 'Skipped').length,
            Duplicates: ex.filter((e) => e.result === 'Duplicate').length,
            Failed: ex.filter((e) => e.result === 'Failed').length,
            'Delivery success': show(metrics(g).successRate),
          });
        }
        return;
      case 'Campaign engagement report':
        for (const n of notes.filter(
          (x) => x.purpose === 'Promotional' || x.source === 'Announcement',
        ))
          row(n.id, {
            Campaign: n.title,
            Type: n.source,
            ...mx(metrics(list.filter((d) => d.notificationId === n.id))),
          });
        return;
      case 'Failure reason breakdown':
        for (const [r, g] of groupBy(
          list.filter((d) => d.failureReason),
          (d) => d.failureReason,
        ))
          row(r, {
            Reason: r,
            Deliveries: g.length,
            Failed: g.filter((d) => d.status === 'Failed').length,
            Skipped: g.filter((d) => d.status === 'Skipped').length,
            'Can be retried': g.filter((d) => retryable(s, d)).length,
          });
        return;
      case 'Scheduling performance report':
        for (const n of notes.filter((x) => x.schedule))
          row(n.id, {
            Notification: n.title,
            Recurrence: n.schedule!.recurrence,
            Planned: formatZoned(n.schedule!.at, n.schedule!.zone),
            Runs: n.schedule!.runs.length,
            Status: n.status,
            'Delay after plan (min)':
              n.sentAt && n.schedule!.runs.length
                ? Math.max(
                    0,
                    Math.round(
                      (Date.parse(n.schedule!.runs[0].at) - Date.parse(n.schedule!.at)) / 60000,
                    ),
                  )
                : 'Unavailable',
          });
        return;
      default:
        for (const g of s.segments) {
          const ids = new Set(notes.filter((n) => n.audience.segmentId === g.id).map((n) => n.id));
          const x = metrics(list.filter((d) => ids.has(d.notificationId)));
          row(g.id, { Segment: g.name, Type: g.recipientType, Notifications: ids.size, ...mx(x) });
        }
    }
  };
  reportRows();
  const summary: Result['summary'] = {
    'Notifications created': notes.length,
    'Dispatch attempts': m.attempts,
    'Eligible recipients': notes.reduce((a, n) => a + (n.snapshot?.eligible ?? 0), 0),
    'Successful deliveries': m.delivered,
    'Failed deliveries': m.failed,
    'Skipped deliveries': m.skipped,
    'Delivery success rate': show(m.successRate),
    'Failure rate': show(m.failureRate),
    'Open rate': show(m.openRate),
    'Read rate': show(m.readRate),
    'Click-through rate': show(m.clickRate),
    'Average delivery time': m.avgSeconds === null ? 'Unavailable' : m.avgSeconds + ' s',
  };
  const out = finish(
    rows,
    summary,
    f,
    { template: new Set(s.templates.map((t) => t.id)), rule: new Set(s.rules.map((r) => r.id)) },
    rows[0] ? Object.keys(rows[0].values)[0] : '',
    false,
  );
  const charts: Result['charts'] = {};
  for (const [c, g] of groupBy(list, (d) => d.channel)) {
    const x = metrics(g);
    (charts['Success rate by channel (%)'] ??= {})[c] = x.successRate ?? 0;
    if (x.openRate !== null) (charts['Open rate by channel (%)'] ??= {})[c] = x.openRate;
  }
  for (const [r, g] of groupBy(
    list.filter((d) => d.failureReason),
    (d) => d.failureReason,
  ))
    (charts['Failure reasons'] ??= {})[r] = g.length;
  for (const [d, g] of groupBy(notes, (n) => day(n.createdAt)))
    (charts['Notifications created'] ??= {})[d] = g.length;
  out.charts = charts;
  out.options.reports = [...reportNames];
  out.options.note = [
    'Delivery, open, read and click figures are simulated. Open and click rates exist only for channels that can report them. Rates divide by deliveries that reached the recipient on those channels. Success rate divides delivered by delivered plus failed. Skipped recipients are not part of it.',
  ];
  return out;
}

// Details

export function notificationDetail(id: string): NotificationDetail {
  const s = readNotifications();
  const n = notificationOf(s, id);
  const ds = s.deliveries.filter((d) => d.notificationId === id);
  const m = metrics(ds);
  const t = s.templates.find((x) => x.id === n.templateId);
  const r = s.rules.find((x) => x.id === n.ruleId);
  const names = new Map(ds.map((d) => [d.recipientType + d.recipientId, d.recipientName]));
  return {
    notification: n,
    can: canDo(n),
    metrics: {
      ...m,
      eligible: n.snapshot?.eligible ?? 0,
      recipients: n.snapshot?.processed ?? 0,
      opened: ds.filter((d) => d.engagement.Opened).length,
      clicked: ds.filter((d) => d.engagement.Clicked).length,
      read: ds.filter((d) => d.engagement.Read).length,
    },
    byChannel: n.channels.map((c) => {
      const g = ds.filter((d) => d.channel === c);
      const x = metrics(g);
      return {
        channel: c,
        delivered: x.delivered,
        failed: x.failed,
        skipped: x.skipped,
        opened: engagementChannels.Opened.includes(c)
          ? g.filter((d) => d.engagement.Opened).length
          : null,
        clicked: engagementChannels.Clicked.includes(c)
          ? g.filter((d) => d.engagement.Clicked).length
          : null,
      };
    }),
    recipients: (n.snapshot?.people ?? [])
      .slice(0, 100)
      .map((p) => ({ ...p, name: names.get(p.type + p.id) ?? p.id })),
    deliveries: ds.slice(0, 200),
    activity: s.activity
      .filter((a) => a.notificationId === id)
      .slice()
      .reverse(),
    template: t ? { id: t.id, name: t.name, version: n.templateVersion, current: t.version } : null,
    rule: r ? { id: r.id, name: r.name } : null,
    settings: s.settings,
  };
}
export function deliveryDetail(id: string): DeliveryDetail {
  const s = readNotifications();
  const d = s.deliveries.find((x) => x.id === id);
  check(d, 'Delivery not found.');
  const n = s.notifications.find((x) => x.id === d.notificationId);
  return {
    delivery: d,
    retryable: retryable(s, d),
    notification: n ? { id: n.id, title: n.title, status: n.status, purpose: n.purpose } : null,
    maxRetries: s.settings.maxRetries,
  };
}
export function templateDetail(id: string): TemplateDetail {
  const s = readNotifications();
  const t = s.templates.find((x) => x.id === id);
  check(t, 'Template not found.');
  return {
    template: t,
    usedBy: s.rules
      .filter((r) => r.templateId === id)
      .map((r) => ({ id: r.id, name: r.name, status: r.status })),
    sent: s.notifications
      .filter((n) => n.templateId === id)
      .slice(0, 20)
      .map((n) => ({ id: n.id, title: n.title, version: n.templateVersion, status: n.status })),
    activity: s.activity
      .filter((a) => a.notificationId === id)
      .slice()
      .reverse(),
    variables: variableDefs.filter((v) =>
      (t.event ? variablesFor(t.event) : variableDefs.map((x) => x.key)).includes(v.key),
    ),
  };
}
export function ruleDetail(id: string): RuleDetail {
  const s = readNotifications();
  const r = s.rules.find((x) => x.id === id);
  check(r, 'Rule not found.');
  const t = s.templates.find((x) => x.id === r.templateId);
  return {
    rule: r,
    template: t ? { id: t.id, name: t.name, status: t.status, version: t.version } : null,
    segment: s.segments.find((g) => g.id === r.segmentId)?.name ?? '',
    executions: s.executions
      .filter((e) => e.ruleId === id)
      .slice(-50)
      .reverse(),
    notifications: s.notifications
      .filter((n) => n.ruleId === id)
      .slice(0, 10)
      .map((n) => ({ id: n.id, title: n.title, status: n.status })),
    activity: s.activity
      .filter((a) => a.notificationId === id)
      .slice()
      .reverse(),
    variables: variablesFor(r.event),
  };
}
export function segmentDetail(id: string): SegmentDetail {
  const s = readNotifications();
  const g = s.segments.find((x) => x.id === id);
  check(g, 'Segment not found.');
  return {
    segment: g,
    ...previewSegment(g),
    usedBy: [
      ...s.rules
        .filter((r) => r.segmentId === id)
        .map((r) => ({ kind: 'Rule', id: r.id, name: r.name })),
      ...s.notifications
        .filter((n) => n.audience.segmentId === id)
        .slice(0, 10)
        .map((n) => ({ kind: 'Notification', id: n.id, name: n.title })),
    ],
    activity: s.activity
      .filter((a) => a.notificationId === id)
      .slice()
      .reverse(),
  };
}
export function announcementDetail(id: string): AnnouncementDetail {
  const s = readNotifications();
  const a = s.announcements.find((x) => x.id === id);
  check(a, 'Announcement not found.');
  const status =
    a.status === 'Published' && Date.parse(a.endAt) <= Date.parse(now()) ? 'Expired' : a.status;
  return {
    announcement: { ...a, status },
    notification: s.notifications.find((n) => n.announcementId === id) ?? null,
    segment: s.segments.find((g) => g.id === a.segmentId)?.name ?? '',
    activity: s.activity
      .filter((x) => x.notificationId === id)
      .slice()
      .reverse(),
  };
}
export function previewSegment(g: {
  type: 'Static' | 'Dynamic';
  recipientType: RecipientType;
  staticIds: string[];
  conditions: {
    field: string;
    op: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains';
    value: string;
  }[];
}) {
  const fields = segmentFields[g.recipientType].map((f) => f.key);
  check(
    g.conditions.every((c) => fields.includes(c.field)),
    'A filter uses a field that this recipient type does not have.',
  );
  const sample: { id: string; name: string; type: string; email: string }[] = [];
  let count = 0;
  for (const r of segmentMembers(g)) {
    count++;
    if (sample.length < 10)
      sample.push({
        id: r.id,
        name: r.name,
        type: r.type,
        email: r.email.replace(/^(..).*@/, '$1***@'),
      });
  }
  return { count, sample };
}
export function previewAudience(spec: AudienceSpec): AudiencePreview {
  const s = readNotifications();
  const r = resolveAudience(s, spec, 8);
  return {
    eligible: r.eligible,
    processed: Math.min(r.eligible, s.settings.batchSize),
    batch: s.settings.batchSize,
    sample: r.people.map((p) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      email: p.email.replace(/^(..).*@/, '$1***@'),
    })),
  };
}
export const recipientSearch = (type: RecipientType, term: string) =>
  searchPeople(type, term, 20).map((r) => ({
    id: r.id,
    type: r.type,
    name: r.name,
    hint: r.email.replace(/^(..).*@/, '$1***@') || r.phone.replace(/.(?=.{2})/g, '*'),
  }));

// Inbox of the signed-in administrator

export function inboxList(f: Filters = {}) {
  const s = readNotifications();
  const mine = s.deliveries.filter(
    (d) =>
      d.channel === 'In-App' &&
      d.recipientId === currentAdmin &&
      d.status === 'Delivered' &&
      !d.engagement.Dismissed,
  );
  const nn = new Map(s.notifications.map((n) => [n.id, n]));
  const items = mine
    .filter(
      (d) =>
        (!f.category || d.category === f.category) && (f.unread !== 'Yes' || !d.engagement.Read),
    )
    .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))
    .map((d) => {
      const n = nn.get(d.notificationId);
      return {
        id: d.id,
        notificationId: d.notificationId,
        title: d.title,
        message: d.message,
        category: d.category,
        priority: d.priority,
        at: d.deliveredAt,
        read: !!d.engagement.Read,
        link: n?.content.ctaUrl || '',
        linkLabel: n?.content.ctaLabel || 'Open',
      };
    });
  const unread = mine.filter((d) => !d.engagement.Read).length;
  const size = Math.min(100, Number(f.limit) || 50);
  return {
    items: items.slice(0, size),
    total: items.length,
    unread,
    categories: [...new Set(mine.map((d) => d.category))].sort(),
  };
}
export const inboxUnread = () => ({ unread: inboxList({ limit: '1' }).unread });
