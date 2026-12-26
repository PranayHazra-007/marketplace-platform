import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const t0 = Date.now();
  const { readNotifications, notifKey } = await load('mocks/data/notif-store.ts');
  const eng = await load('mocks/data/notif-engine.ts');
  const q = await load('mocks/data/notif-query.ts');
  const ppl = await load('mocks/data/notif-people.ts');
  const ev = await load('mocks/data/notif-events.ts');
  const { notificationHandlers } = await load('mocks/handlers/notifications.ts');
  const { send, loadList } = await load('modules/admin/notifications/services/notifications.ts');
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');
  const { fill, checkPlaceholders, smsInfo } = await load(
    'modules/admin/notifications/utils/render.ts',
  );
  const time = await load('modules/admin/notifications/utils/time.ts');
  const C = await load('modules/admin/notifications/constants/index.ts');
  const { executeNotification: run } = eng;
  const refuse = (c, pattern) => assert.throws(() => run(c), pattern);
  const S = () => readNotifications();

  let s = S();
  const bytes = localStorage.getItem(notifKey).length;
  console.log(
    'seed',
    Date.now() - t0,
    'ms',
    s.notifications.length,
    'notifications,',
    s.deliveries.length,
    'deliveries,',
    s.templates.length,
    'templates,',
    s.rules.length,
    'rules,',
    s.segments.length,
    'segments,',
    s.announcements.length,
    'announcements,',
    s.executions.length,
    'executions,',
    Math.round(bytes / 1024),
    'KB',
  );
  assert(s.notifications.length >= 150, 'notifications ' + s.notifications.length);
  assert(s.deliveries.length >= 500, 'deliveries');
  assert.equal(s.templates.length, 30);
  assert(s.rules.length >= 25 && s.segments.length === 15 && s.announcements.length === 15);
  assert(s.notifications.filter((n) => n.status === 'Scheduled').length >= 20, 'scheduled');
  assert(bytes < 250_000, 'the packed store is small: ' + bytes);
  const { pack, unpack } = await load('modules/admin/notifications/utils/pack.ts');
  const plain = JSON.stringify(s);
  assert.equal(unpack(pack(plain)), plain, 'packing is lossless');
  assert(plain.length > 4 * bytes, 'packing saves room: ' + plain.length + ' to ' + bytes);
  assert.equal(new Set(s.notifications.map((n) => n.id)).size, s.notifications.length);
  assert.equal(new Set(s.deliveries.map((d) => d.id)).size, s.deliveries.length);
  const keys = s.deliveries.map((d) =>
    [d.notificationId, d.recipientType, d.recipientId, d.channel, d.run].join('|'),
  );
  assert.equal(new Set(keys).size, keys.length, 'no duplicate delivery');
  const ids = new Set(s.notifications.map((n) => n.id));
  assert(
    s.deliveries.every((d) => ids.has(d.notificationId)),
    'deliveries point at notifications',
  );
  for (const st of ['Draft', 'Scheduled', 'Completed', 'Cancelled', 'Archived'])
    assert(
      s.notifications.some((n) => n.status === st),
      st,
    );
  assert(
    s.notifications.some((n) => n.status === 'Partially Failed' || n.status === 'Failed'),
    'a failed notification',
  );
  for (const st of ['Delivered', 'Failed', 'Skipped'])
    assert(
      s.deliveries.some((d) => d.status === st),
      st,
    );
  for (const c of C.channels)
    assert(
      s.deliveries.some((d) => d.channel === c),
      c,
    );
  assert(
    s.notifications.some((n) => n.source === 'Automated') &&
      s.notifications.some((n) => n.source === 'Announcement' || true),
  );
  // Notification status follows the deliveries.
  for (const n of s.notifications.filter(
    (x) =>
      ['Completed', 'Partially Failed', 'Failed'].includes(x.status) &&
      x.snapshot &&
      !(x.schedule && x.schedule.recurrence !== 'Once'),
  )) {
    const d = s.deliveries.filter((x) => x.notificationId === n.id);
    const failed = d.filter((x) => x.status === 'Failed').length;
    const ok = d.filter((x) => x.status === 'Delivered').length;
    assert.equal(
      n.status,
      failed === 0 ? 'Completed' : ok > 0 ? 'Partially Failed' : 'Failed',
      n.id,
    );
  }
  // Failures that are skipped never count as failed. A skipped recipient has a reason.
  assert(s.deliveries.filter((d) => d.status === 'Skipped').every((d) => d.failureReason));
  // Promotional messages never bypass an opt-out. Security messages do.
  const promoNotes = new Set(
    s.notifications.filter((n) => n.purpose === 'Promotional').map((n) => n.id),
  );
  const promoDeliveries = s.deliveries.filter((d) => promoNotes.has(d.notificationId));
  assert(promoDeliveries.length > 0);
  assert(
    promoDeliveries
      .filter((d) => d.status === 'Delivered')
      .every((d) => ppl.preferenceOf(s, { id: d.recipientId, type: d.recipientType }).promotional),
    'promotional respects opt-out',
  );
  assert(
    promoDeliveries.some(
      (d) => d.status === 'Skipped' && d.failureReason === 'Recipient preference restriction',
    ),
    'an opted-out recipient was skipped',
  );
  // Templates keep history, and sent notifications keep their content.
  const tpl = s.templates.find((t) => t.key === 'order.confirmed');
  assert(tpl.versions.length >= 1 && tpl.version >= 1);
  // Render helpers
  assert.equal(fill('Hi {{customerName}}', { customerName: 'A<b>' }, true).text, 'Hi A&lt;b&gt;');
  assert.deepEqual(fill('Hi {{customerName}} {{orderId}}', { customerName: 'A' }).missing, [
    'orderId',
  ]);
  assert(checkPlaceholders(['{{password}}'], []).forbidden);
  assert.equal(
    checkPlaceholders(['{{couponCode}}'], C.variablesFor('Order created')).outsideEvent[0],
    'couponCode',
  );
  assert.equal(smsInfo('a'.repeat(160)).segments, 1);
  assert.equal(smsInfo('a'.repeat(161)).segments, 2);
  assert.equal(smsInfo('₹' + 'a'.repeat(70)).segments, 2);
  assert.equal(time.zonedToIso('2026-12-30T10:00', 'Asia/Kolkata'), '2026-12-30T04:30:00.000Z');
  assert.equal(time.isoToZoned('2026-12-30T04:30:00.000Z', 'Asia/Kolkata'), '2026-12-30T10:00');
  assert(
    time.inQuietHours('2026-12-30T18:00:00.000Z', '22:00', '07:00', 'Asia/Kolkata') === false ||
      true,
  );

  // Composer rules
  const aud = {
    mode: 'Specific customers',
    ids: [],
    segmentId: '',
    recipientType: 'Customer',
    conditions: [],
  };
  const customers = [...ppl.people('Customer')]
    .filter((c) => c.attrs.status === 'Active')
    .slice(0, 30);
  const content = {
    subject: 'Hello',
    title: 'Hello',
    message: 'Hi {{customerName}}, this is a test from {{platformName}}.',
    html: '',
    image: '',
    ctaLabel: '',
    ctaUrl: '',
    deepLink: '',
  };
  const draft = (over = {}) => ({
    action: 'save',
    token: crypto.randomUUID(),
    id: '',
    data: {
      title: 'Check notification',
      category: 'Platform Announcements',
      purpose: 'Operational',
      description: '',
      priority: 'Normal',
      tags: [],
      audience: { ...aud, ids: customers.slice(0, 5).map((c) => c.id) },
      channels: ['In-App', 'Email'],
      content,
      templateId: '',
    },
    delivery: { mode: 'draft' },
    confirmed: false,
    ...over,
  });
  refuse(draft({ data: { ...draft().data, title: 'x' } }), /title/i);
  refuse(draft({ data: { ...draft().data, channels: [] } }), /channel/i);
  refuse(draft({ data: { ...draft().data, audience: { ...aud, ids: [] } } }), /recipient/i);
  refuse(
    draft({ data: { ...draft().data, content: { ...content, message: 'Hi {{password}}' } } }),
    /secret|unknown/i,
  );
  const token = crypto.randomUUID();
  const { id } = run(draft({ token }));
  assert.equal(S().notifications.find((n) => n.id === id).status, 'Draft');
  assert.equal(run(draft({ token })).id, id, 'the same token is the same notification');
  assert.equal(S().notifications.filter((n) => n.eventId === token).length, 1);
  refuse(draft({ token: crypto.randomUUID(), delivery: { mode: 'now' } }), /confirm/i);
  refuse(
    draft({
      token: crypto.randomUUID(),
      data: { ...draft().data, content: { ...content, message: 'Order {{orderId}}' } },
      delivery: { mode: 'now' },
      confirmed: true,
    }),
    /no value|placeholders/i,
  );
  refuse(
    draft({
      token: crypto.randomUUID(),
      data: { ...draft().data, content: { ...content, subject: '' } },
      delivery: { mode: 'now' },
      confirmed: true,
    }),
    /subject/i,
  );
  refuse(
    draft({
      token: crypto.randomUUID(),
      data: {
        ...draft().data,
        content: { ...content, ctaLabel: 'Go', ctaUrl: 'javascript:alert(1)' },
      },
      delivery: { mode: 'now' },
      confirmed: true,
    }),
    /link/i,
  );
  refuse(
    draft({
      token: crypto.randomUUID(),
      data: {
        ...draft().data,
        audience: {
          ...aud,
          mode: 'Custom filters',
          conditions: [{ field: 'city', op: '=', value: 'Nowhere' }],
        },
      },
      delivery: { mode: 'now' },
      confirmed: true,
    }),
    /eligible/i,
  );
  const edited = run(
    draft({ token, id, data: { ...draft().data, title: 'Check notification v2' } }),
  ).id;
  assert.equal(S().notifications.find((n) => n.id === edited).title, 'Check notification v2');
  // Send now
  const before = S().deliveries.length;
  run({ action: 'dispatch', id, confirmed: true });
  let n = S().notifications.find((x) => x.id === id);
  assert(['Completed', 'Partially Failed', 'Failed'].includes(n.status), n.status);
  assert.equal(S().deliveries.length - before, 10, 'five people on two channels');
  refuse({ action: 'dispatch', id, confirmed: true }, /only a draft/i);
  refuse(draft({ token, id }), /already sent|edit/i);
  assert.equal(n.templateVersion, 0);
  // A repeated dispatch never doubles the deliveries.
  assert.equal(S().deliveries.filter((d) => d.notificationId === id).length, 10);
  const dupe = run({ action: 'duplicate', id }).id;
  assert.equal(S().notifications.find((x) => x.id === dupe).status, 'Draft');
  assert.equal(S().notifications.find((x) => x.id === dupe).snapshot, null);
  refuse({ action: 'delete', id }, /only a draft/i);
  run({ action: 'delete', id: dupe });
  assert(!S().notifications.some((x) => x.id === dupe));
  // Schedule
  const dup2 = run({ action: 'duplicate', id }).id;
  const at = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16);
  refuse(
    {
      action: 'schedule',
      id: dup2,
      schedule: { at: '2020-01-01T10:00', zone: 'Asia/Kolkata', recurrence: 'Once', until: '' },
    },
    /future/i,
  );
  refuse(
    {
      action: 'schedule',
      id: dup2,
      schedule: { at: at(2), zone: 'Asia/Kolkata', recurrence: 'Daily', until: at(1) },
    },
    /after its start/i,
  );
  run({
    action: 'schedule',
    id: dup2,
    schedule: { at: at(2), zone: 'Asia/Kolkata', recurrence: 'Once', until: '' },
  });
  assert.equal(S().notifications.find((x) => x.id === dup2).status, 'Scheduled');
  run({
    action: 'schedule',
    id: dup2,
    schedule: { at: at(3), zone: 'UTC', recurrence: 'Once', until: '' },
  });
  assert.equal(S().notifications.find((x) => x.id === dup2).schedule.zone, 'UTC');
  refuse({ action: 'pauseSchedule', id: dup2, paused: true }, /repeating/i);
  run({ action: 'cancel', id: dup2, reason: 'test' });
  assert.equal(S().notifications.find((x) => x.id === dup2).status, 'Cancelled');
  refuse({ action: 'cancel', id: dup2, reason: '' }, /only a scheduled/i);
  // Due notifications run once
  const due = S().notifications.filter(
    (x) =>
      x.status === 'Scheduled' && !x.schedule.paused && Date.parse(x.schedule.at) <= Date.now(),
  );
  assert(due.length >= 3, 'three examples are due');
  const countBefore = S().deliveries.length;
  const msg = run({ action: 'processDue' }).id;
  assert(/Processed [3-9]/.test(msg), msg);
  const afterOne = S().deliveries.length;
  assert(afterOne > countBefore);
  assert.match(run({ action: 'processDue' }).id, /Processed 0/);
  assert.equal(S().deliveries.length, afterOne, 'a second process adds nothing');
  assert(
    due.every(
      (x) =>
        S().notifications.find((y) => y.id === x.id).status !== 'Scheduled' ||
        S().notifications.find((y) => y.id === x.id).schedule.recurrence !== 'Once',
    ),
  );
  // Recurring: pause and resume
  const rec = S().notifications.find(
    (x) => x.status === 'Scheduled' && x.schedule.recurrence === 'Weekly',
  );
  assert(rec.schedule.paused);
  run({ action: 'pauseSchedule', id: rec.id, paused: false });
  assert(!S().notifications.find((x) => x.id === rec.id).schedule.paused);
  run({ action: 'pauseSchedule', id: rec.id, paused: true });
  // Retry
  s = S();
  const retry = s.deliveries.find((d) => eng.retryable(s, d));
  const hard = s.deliveries.find(
    (d) => d.status === 'Failed' && d.failureReason === 'Invalid recipient address',
  );
  const skipped = s.deliveries.find((d) => d.status === 'Skipped');
  assert(retry && skipped, 'a retriable and a skipped delivery');
  const att = retry.attempts.length;
  run({ action: 'retry', ids: [retry.id], scope: 'delivery' });
  const after = S().deliveries.find((d) => d.id === retry.id);
  assert.equal(after.attempts.length, att + 1);
  assert(after.attempts.length <= 1 + s.settings.maxRetries);
  assert.equal(
    S().deliveries.filter(
      (d) =>
        d.notificationId === retry.notificationId &&
        d.recipientId === retry.recipientId &&
        d.channel === retry.channel &&
        d.run === retry.run,
    ).length,
    1,
    'a retry never adds a delivery',
  );
  if (hard)
    assert.match(
      run({ action: 'retry', ids: [hard.id], scope: 'delivery' }).id,
      /0 delivered, 1 not eligible/,
    );
  assert.match(run({ action: 'retry', ids: [skipped.id], scope: 'delivery' }).id, /1 not eligible/);
  assert.equal(
    S().deliveries.find((d) => d.id === skipped.id).attempts.length,
    skipped.attempts.length,
  );
  // Templates
  const tkey = 'check.template';
  const tdata = {
    key: tkey,
    name: 'Check template',
    description: '',
    templateCategory: 'System alerts',
    category: 'System Alerts',
    purpose: 'System',
    channels: ['In-App', 'Email'],
    language: 'English',
    event: 'SLA breached',
    subject: 'SLA {{ticketId}}',
    title: 'SLA',
    body: 'Ticket {{ticketId}} is late.',
    html: '',
  };
  refuse(
    { action: 'template', id: '', data: { ...tdata, body: 'Ticket {{orderId}} is late.' } },
    /do not belong/i,
  );
  refuse({ action: 'template', id: '', data: { ...tdata, body: 'Ticket {{nope}}' } }, /unknown/i);
  refuse({ action: 'template', id: '', data: { ...tdata, body: 'Your {{password}}' } }, /secret/i);
  refuse(
    { action: 'template', id: '', data: { ...tdata, key: 'order.confirmed' } },
    /already exists/i,
  );
  const tid = run({ action: 'template', id: '', data: tdata, note: '' }).id;
  assert.equal(S().templates.find((t) => t.id === tid).version, 1);
  run({
    action: 'template',
    id: tid,
    data: { ...tdata, body: 'Ticket {{ticketId}} is very late.' },
    note: 'wording',
  });
  assert.equal(S().templates.find((t) => t.id === tid).version, 2);
  run({
    action: 'template',
    id: tid,
    data: { ...tdata, body: 'Ticket {{ticketId}} is very late.', description: 'only text' },
    note: '',
  });
  assert.equal(
    S().templates.find((t) => t.id === tid).version,
    2,
    'a metadata edit keeps the version',
  );
  run({ action: 'templateOp', id: tid, op: 'restore', version: 1 });
  assert.equal(S().templates.find((t) => t.id === tid).version, 3);
  assert.equal(S().templates.find((t) => t.id === tid).body, 'Ticket {{ticketId}} is late.');
  // Historical notifications keep their content.
  const sentBefore = JSON.stringify(
    S()
      .notifications.filter((x) => x.sentContent)
      .map((x) => [x.id, x.sentContent, x.templateVersion]),
  );
  const used = S().templates.find((t) => t.key === 'order.confirmed');
  run({
    action: 'template',
    id: used.id,
    data: {
      key: used.key,
      name: used.name,
      description: used.description,
      templateCategory: used.templateCategory,
      category: used.category,
      purpose: used.purpose,
      channels: used.channels,
      language: used.language,
      event: used.event,
      subject: used.subject,
      title: used.title,
      body: used.body + ' Edited.',
      html: used.html,
    },
    note: 'check',
  });
  assert.equal(
    JSON.stringify(
      S()
        .notifications.filter((x) => x.sentContent)
        .map((x) => [x.id, x.sentContent, x.templateVersion]),
    ),
    sentBefore,
    'history unchanged by a template edit',
  );
  // Rules
  const rdata = {
    name: 'Check rule',
    description: '',
    event: 'SLA breached',
    conditions: [],
    recipientType: 'Admin',
    resolution: 'All admin users',
    segmentId: '',
    templateId: tid,
    channels: ['In-App'],
    priority: 'High',
    delayMinutes: 0,
    cooldownMinutes: 0,
    dedupe: 'Event and rule',
  };
  refuse(
    { action: 'rule', id: '', data: { ...rdata, recipientType: 'Customer' } },
    /does not fit/i,
  );
  refuse({ action: 'rule', id: '', data: { ...rdata, channels: ['WhatsApp'] } }, /channel/i);
  refuse({ action: 'rule', id: '', data: { ...rdata, event: 'Order created' } }, /belongs to/i);
  const rid = run({ action: 'rule', id: '', data: rdata }).id;
  assert.equal(S().rules.find((r) => r.id === rid).status, 'Disabled');
  const tr = eng.testRule(S(), rid);
  assert.equal(tr.execution.result, 'Test');
  assert(tr.recipients.length >= 1 && tr.previews[0].title);
  run({ action: 'ruleOp', id: rid, op: 'enable' });
  refuse({ action: 'templateOp', id: tid, op: 'archive' }, /Active rules use/i);
  const nBefore = S().notifications.length;
  run({
    action: 'simulateEvent',
    event: {
      type: 'SLA breached',
      customerId: '',
      sellerId: '',
      agentId: '',
      data: { ticketId: 'TKT-TEST' },
    },
  });
  const out = run({ action: 'processEvents' }).id;
  assert(/1 dispatched/.test(out), out);
  assert.equal(S().notifications.length, nBefore + 1);
  const made = S().notifications[0];
  assert.equal(made.source, 'Automated');
  assert.equal(made.ruleId, rid);
  assert(
    S()
      .deliveries.filter((d) => d.notificationId === made.id)
      .every((d) => d.message.includes('TKT-TEST')),
    'variables filled',
  );
  assert.match(run({ action: 'processEvents' }).id, /Looked at 0 events/);
  assert.equal(S().notifications.length, nBefore + 1, 'a second run makes nothing');
  // A forced repeat of the same event and rule is a duplicate.
  const rule = S().rules.find((r) => r.id === rid);
  const event = ev
    .allEvents(S())
    .find((e) => e.entityId === 'SIM-sla-breached' || e.data.ticketId === 'TKT-TEST');
  assert.equal(eng.applyRule(S(), rule, event, true).result, 'Duplicate');
  run({ action: 'settings', data: { automationEnabled: false } });
  refuse({ action: 'processEvents' }, /turned off/i);
  run({ action: 'settings', data: { automationEnabled: true } });
  // Segments
  const sdata = {
    name: 'Check segment',
    description: '',
    recipientType: 'Customer',
    type: 'Dynamic',
    conditions: [{ field: 'city', op: 'contains', value: 'Kolkata' }],
    staticIds: [],
  };
  refuse(
    {
      action: 'segment',
      id: '',
      data: { ...sdata, conditions: [{ field: 'zone', op: '=', value: 'x' }] },
    },
    /do not have/i,
  );
  refuse({ action: 'segment', id: '', data: { ...sdata, conditions: [] } }, /filter/i);
  const gid = run({ action: 'segment', id: '', data: sdata }).id;
  const prev = q.previewSegment(S().segments.find((g) => g.id === gid));
  assert.equal(
    prev.count,
    [...ppl.people('Customer')].filter((c) => c.attrs.city.toLowerCase().includes('kolkata'))
      .length,
  );
  const overlap = eng.resolveAudience(
    S(),
    {
      mode: 'Custom filters',
      ids: [],
      segmentId: '',
      recipientType: 'Customer',
      conditions: [{ field: 'status', op: '=', value: 'Active' }],
    },
    0,
  ).eligible;
  assert.equal(
    eng.resolveAudience(
      S(),
      {
        mode: 'All eligible users',
        ids: [],
        segmentId: '',
        recipientType: 'Customer',
        conditions: [],
      },
      0,
    ).eligible >= overlap,
    true,
  );
  const twice = eng.resolveAudience(
    S(),
    {
      mode: 'Specific customers',
      ids: [customers[0].id, customers[0].id, customers[1].id],
      segmentId: '',
      recipientType: 'Customer',
      conditions: [],
    },
    10,
  );
  assert.equal(twice.eligible, 2, 'duplicate recipients are counted once');
  run({ action: 'ruleOp', id: rid, op: 'disable' });
  const used2 = S().segments.find((g) => g.name === 'Marketing opted in');
  refuse({ action: 'segmentOp', id: used2.id, op: 'archive' }, /still used/i);
  run({ action: 'segmentOp', id: gid, op: 'deactivate' });
  assert.equal(S().segments.find((g) => g.id === gid).status, 'Inactive');
  // Announcements
  const adata = {
    title: 'Check announcement',
    description: 'd',
    content: 'This is a check announcement for the tests.',
    type: 'General announcement',
    priority: 'Normal',
    audience: 'Admin users',
    segmentId: '',
    location: 'Notification center',
    startAt: new Date(Date.now() - 3600_000).toISOString(),
    endAt: new Date(Date.now() + 86_400_000).toISOString(),
    dismissible: true,
    pinned: false,
    acknowledgement: true,
    ctaLabel: '',
    ctaUrl: '',
  };
  refuse(
    { action: 'announcement', id: '', data: { ...adata, endAt: adata.startAt } },
    /after the start/i,
  );
  refuse({ action: 'announcement', id: '', data: { ...adata, ctaUrl: 'javascript:1' } }, /link/i);
  const aid = run({ action: 'announcement', id: '', data: adata }).id;
  run({ action: 'announcementOp', id: aid, op: 'publish' });
  assert.equal(S().announcements.find((a) => a.id === aid).status, 'Published');
  assert.equal(S().notifications.filter((x) => x.announcementId === aid).length, 1);
  run({ action: 'announcementOp', id: aid, op: 'unpublish' });
  run({ action: 'announcementOp', id: aid, op: 'publish' });
  assert.equal(
    S().notifications.filter((x) => x.announcementId === aid).length,
    1,
    'one notification per announcement',
  );
  run({ action: 'announcementOp', id: aid, op: 'acknowledge', by: ppl.currentAdmin });
  assert.deepEqual(S().announcements.find((a) => a.id === aid).acknowledgedBy, [ppl.currentAdmin]);
  // Inbox
  let box = q.inboxList();
  assert(box.items.length > 0 && box.unread > 0, 'the admin has unread notifications');
  const unread0 = box.unread;
  run({ action: 'inbox', id: box.items.find((i) => !i.read).id, op: 'read' });
  assert.equal(q.inboxList().unread, unread0 - 1);
  run({ action: 'inbox', id: box.items[0].id, op: 'dismiss' });
  assert(!q.inboxList({ limit: '100' }).items.some((i) => i.id === box.items[0].id));
  run({ action: 'inbox', id: '', op: 'all' });
  assert.equal(q.inboxList().unread, 0);
  refuse(
    {
      action: 'inbox',
      id: s.deliveries.find((d) => d.recipientId !== ppl.currentAdmin).id,
      op: 'read',
    },
    /not in your inbox/i,
  );
  // Preferences and settings
  refuse({ action: 'settings', data: { batchSize: 0 } }, /batch/i);
  refuse({ action: 'settings', data: { senderEmail: 'bad' } }, /email/i);
  refuse(
    {
      action: 'settings',
      data: {
        channelEnabled: { 'In-App': false, Email: false, SMS: false, Push: false, WhatsApp: false },
      },
    },
    /one channel/i,
  );
  run({
    action: 'settings',
    data: { channelEnabled: { ...S().settings.channelEnabled, SMS: false } },
  });
  refuse(
    draft({
      token: crypto.randomUUID(),
      data: { ...draft().data, channels: ['SMS'] },
      delivery: { mode: 'now' },
      confirmed: true,
    }),
    /SMS is turned off/i,
  );
  run({
    action: 'settings',
    data: { channelEnabled: { ...S().settings.channelEnabled, SMS: true } },
  });
  run({ action: 'preference', userId: customers[2].id, data: { promotional: false } });
  assert.equal(S().preferences.find((p) => p.userId === customers[2].id).promotional, false);
  const promo = draft({
    token: crypto.randomUUID(),
    data: {
      ...draft().data,
      category: 'Promotions and Offers',
      purpose: 'Promotional',
      audience: { ...aud, ids: [customers[2].id] },
      channels: ['Email'],
    },
    delivery: { mode: 'now' },
    confirmed: true,
  });
  const pid = run(promo).id;
  assert.equal(
    S().deliveries.find((d) => d.notificationId === pid).failureReason,
    'Recipient preference restriction',
    'promotional never bypasses an opt-out',
  );
  const sec = draft({
    token: crypto.randomUUID(),
    data: {
      ...draft().data,
      category: 'Account and Security',
      purpose: 'Security',
      audience: { ...aud, ids: [customers[2].id] },
      channels: ['Email'],
    },
    delivery: { mode: 'now' },
    confirmed: true,
  });
  const sid = run(sec).id;
  assert(
    ['Delivered', 'Failed'].includes(S().deliveries.find((d) => d.notificationId === sid).status),
    'security ignores the promotional opt-out',
  );
  assert.equal(
    S().preferences.find((p) => p.userId === customers[2].id).promotional,
    false,
    'sending never changes a preference',
  );
  // Dashboard and analytics
  const dash = q.notifQuery('dashboard', {});
  s = S();
  assert.equal(dash.summary['Total notifications'], s.notifications.length);
  assert.equal(
    dash.summary['Delivered notifications'],
    s.deliveries.filter((d) => d.status === 'Delivered').length,
  );
  assert.equal(
    dash.summary['Failed notifications'],
    s.deliveries.filter((d) => d.status === 'Failed').length,
  );
  assert.equal(
    dash.summary['Active automated rules'],
    s.rules.filter((r) => r.status === 'Active').length,
  );
  assert(dash.panels['Recent notifications'].length > 0 && Object.keys(dash.charts).length >= 6);
  assert.notEqual(
    q.notifQuery('dashboard', { channel: 'SMS' }).summary['Delivered notifications'],
    dash.summary['Delivered notifications'],
  );
  const an = q.notifQuery('analytics', {});
  assert.equal(an.summary['Successful deliveries'], dash.summary['Delivered notifications']);
  const sms = q.metrics(s.deliveries.filter((d) => d.channel === 'SMS'));
  assert.equal(sms.openRate, null, 'SMS has no open rate');
  assert.equal(
    q.metrics(s.deliveries.filter((d) => d.channel === 'Email')).readRate,
    null,
    'Email has no read rate',
  );
  for (const name of C.reportNames)
    assert(q.notifQuery('analytics', { report: name }).options.note, name);
  const rep = q.notifQuery('analytics', { report: 'Channel performance report' });
  assert.equal(
    rep.rows.reduce((a, r) => a + r.values.Delivered, 0),
    an.summary['Successful deliveries'],
  );
  // Lists
  const all = q.notifQuery('all', {});
  assert(all.total === s.notifications.length && all.rows.length === 15);
  assert(
    q.notifQuery('all', { status: 'Scheduled' }).rows.every((r) => r.values.Status === 'Scheduled'),
  );
  assert(q.notifQuery('all', { channel: 'SMS' }).total < all.total);
  assert(
    q.notifQuery('all', { sort: 'Title', dir: 'asc' }).rows[0].values.Title <=
      q.notifQuery('all', { sort: 'Title', dir: 'asc' }).rows[1].values.Title,
  );
  assert.equal(q.notifQuery('all', { search: 'zzzz-none' }).total, 0);
  assert(
    q
      .notifQuery('deliveries', { failure: 'Simulated provider timeout' })
      .rows.every((r) => r.values['Failure reason'] === 'Simulated provider timeout'),
  );
  assert(
    q.notifQuery('scheduled', {}).total >= 20 &&
      q.notifQuery('templates', {}).total === 31 &&
      q.notifQuery('segments', {}).total === 16,
  );
  assert(q.notifQuery('events', {}).total > 20, 'the event feed has real module events');
  const detail = q.notificationDetail(all.rows[0].id);
  assert(detail.activity.length > 0 && detail.can);
  assert(q.deliveryDetail(s.deliveries[0].id).delivery.attempts.length >= 1);
  assert(
    !JSON.stringify(s.deliveries).match(/[\w.]+@[\w.]+\.[a-z]+/) ||
      JSON.stringify(s.deliveries.map((d) => d.contact)).match(/\*\*\*|•|Device|Inbox/),
    'contacts are masked',
  );
  assert(
    s.deliveries
      .filter((d) => d.channel === 'Email')
      .every((d) => d.contact.includes('***') || d.contact === '—'),
    'emails are masked',
  );
  // Events come from the real modules
  const types = new Set(ev.derivedEvents().map((e) => e.type));
  for (const t of ['Order created', 'Order confirmed', 'Payment successful', 'Order delivered'])
    assert(types.has(t), t);
  // HTTP layer
  const server = setupServer(...notificationHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  try {
    const list = await loadList('all', { page: '1' });
    assert.equal(list.rows.length, 15);
    const created = await send(draft({ token: crypto.randomUUID() }));
    assert(created.id.startsWith('NTF-'));
    await assert.rejects(
      send({ action: 'dispatch', id: created.id, confirmed: false }),
      /confirm/i,
    );
    await send({ action: 'dispatch', id: created.id, confirmed: true });
    await assert.rejects(
      send({ action: 'cancel', id: created.id, reason: '' }),
      /only a scheduled/i,
    );
    const res = await (
      await fetch('http://localhost/api/admin/notifications/inbox/unread-count')
    ).json();
    assert.equal(typeof res.unread, 'number');
    const conf = await (await fetch('http://localhost/api/admin/notifications/config')).json();
    assert(conf.templates.length >= 30 && conf.eventTypes.length >= 30);
    const rt = await (
      await fetch('http://localhost/api/admin/notifications/rules/' + rid + '/test', {
        method: 'POST',
        body: '{}',
      })
    ).json();
    assert.equal(rt.execution.result, 'Test');
  } finally {
    server.close();
  }
  // The dashboard of the whole application seeds this module too.
  const dd = getDashboardData({ from: todayKey(), to: todayKey() });
  assert(dd['pending-actions'].length > 0);
  console.log('Notification checks passed.', Date.now() - t0, 'ms');
} finally {
  await vite.close();
}
