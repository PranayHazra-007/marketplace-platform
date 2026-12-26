import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import { matchRoutes } from 'react-router-dom';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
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
let server;
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const { supportHandlers } = await load('mocks/handlers/support.ts');
  const { send, get } = await load('modules/admin/customer-support/services/support.ts');
  const { readSupport, supportKey } = await load('mocks/data/support-store.ts');
  const sla = await load('modules/admin/customer-support/utils/sla.ts');
  const { publicConversation, fillTemplate } = await load(
    'modules/admin/customer-support/utils/conversation.ts',
  );
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const { supportRoutes } = await load('modules/admin/customer-support/routes.tsx');
  server = setupServer(...supportHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const rejects = (command, pattern) => assert.rejects(send(command), pattern);

  // Seed volume and integrity.
  const s = readSupport();
  assert(s.tickets.length >= 100);
  assert.equal(s.agents.length, 10);
  assert.equal(s.settings.teams.length, 5);
  assert.equal(s.escalations.length, 15);
  assert(
    s.articles.length >= 20 &&
      s.templates.length >= 15 &&
      s.policies.length > 1 &&
      s.satisfaction.length,
  );
  assert.equal(new Set(s.tickets.map((t) => t.id)).size, s.tickets.length);
  const refs = await get('references');
  for (const t of s.tickets) {
    assert(
      refs.requesters[t.requesterType].some((r) => r.id === t.requesterId),
      t.id + ' requester',
    );
    for (const [key, id] of Object.entries(t.refs))
      if (id)
        assert(
          refs[key].some((r) => r.id === id),
          t.id + ' ' + key,
        );
  }
  // Other modules are only read.
  const others = () => JSON.stringify([...storage].filter(([k]) => k !== supportKey).sort());
  const before = others();

  // Business-hour arithmetic: Friday 17:00 plus two hours ends Saturday 10:00; Sunday is skipped.
  const hours = { dayStart: '09:00', dayEnd: '18:00', workingDays: [1, 2, 3, 4, 5, 6] };
  const local = (d, h) => new Date(2026, 0, d, h).toISOString();
  assert.equal(sla.addMinutes(local(2, 17), 120, true, hours), local(3, 10));
  assert.equal(sla.addMinutes(local(3, 17), 120, true, hours), local(5, 10));
  assert.equal(sla.minutesBetween(local(3, 17), local(5, 10), true, hours), 120);
  assert.equal(sla.addMinutes(local(3, 17), 120, false, hours), local(3, 19));

  // Create, validate, duplicate.
  const customer = refs.requesters.Customer.find((c) =>
    refs.orderId.some((o) => o.customerId === c.id),
  );
  const order = refs.orderId.find((o) => o.customerId === customer.id);
  const data = {
    subject: 'Parcel has not arrived',
    requesterType: 'Customer',
    requesterId: customer.id,
    category: 'Order Issue',
    subcategory: 'Delayed order',
    refs: {
      orderId: order.id,
      paymentId: '',
      shipmentId: '',
      returnId: '',
      refundId: '',
      disputeId: '',
    },
    description: 'The order is three days late.',
    priority: 'High',
    agentId: '',
    tags: ['late'],
    attachments: [],
    note: 'Customer called twice.',
    allowDuplicate: false,
  };
  await rejects(
    { action: 'create', data: { ...data, subcategory: 'Failed payment' } },
    /subcategory/,
  );
  await rejects({ action: 'create', data: { ...data, requesterId: 'nobody' } }, /requester/);
  const other = refs.orderId.find((o) => o.customerId !== customer.id);
  await rejects(
    { action: 'create', data: { ...data, refs: { ...data.refs, orderId: other.id } } },
    /another customer/,
  );
  await rejects(
    {
      action: 'create',
      data: {
        ...data,
        attachments: [{ id: 'a', name: 'big.png', type: 'image/png', size: 9e6, ref: '' }],
      },
    },
    /over/,
  );
  const { id } = await send({ action: 'create', data });
  assert.equal(id, 'TKT-000113');
  await rejects({ action: 'create', data }, /duplicate/i);
  const detail = () => get('tickets/' + id);
  let { ticket: t } = await detail();
  assert.equal(t.status, 'Assigned');
  assert(t.sla.responseDue < t.sla.resolutionDue);

  // Edit, priority, assignment.
  await send({
    action: 'update',
    id,
    data: { ...data, subject: 'Parcel still missing', agentId: '', note: '' },
  });
  const firstDue = (await detail()).ticket.sla.resolutionDue;
  await send({ action: 'priority', id, priority: 'Critical' });
  t = (await detail()).ticket;
  assert(t.subject === 'Parcel still missing' && t.sla.resolutionDue < firstDue);
  const agents = (await get('options')).agents;
  const next = agents.find((a) => a.eligible && a.id !== t.agentId);
  await send({ action: 'assign', id, agentId: next.id });
  await send({
    action: 'agent',
    id: 'sup-08',
    data: {
      teamId: 'team-orders',
      level: 2,
      availability: 'Offline',
      assignable: true,
      capacity: 25,
    },
  });
  await rejects({ action: 'assign', id, agentId: 'sup-08' }, /cannot take/);

  // Conversation: replies, notes, templates.
  await send({ action: 'reply', id, as: 'Agent', body: 'We are checking.', attachments: [] });
  await send({ action: 'note', id, body: 'SECRET-NOTE', attachments: [] });
  t = (await detail()).ticket;
  assert(t.firstResponseAt);
  assert(!JSON.stringify(publicConversation(t.messages)).includes('SECRET-NOTE'));
  assert.equal(
    fillTemplate('{{customerName}} {{ticketId}} {{orderId}} {{agentName}}', t, 'Asha'),
    `${customer.name} ${id} ${order.id} Asha`,
  );

  // Pause and resume.
  await send({ action: 'status', id, status: 'Awaiting Customer Response', note: '' });
  assert((await detail()).slaStatus === 'Paused');
  await send({ action: 'reply', id, as: 'Requester', body: 'Here are details.', attachments: [] });
  t = (await detail()).ticket;
  assert(t.status === 'In Progress' && !t.sla.pausedAt);

  // Escalation: no duplicate active level, recorded on the timeline.
  await send({ action: 'escalate', id, level: 2, agentId: '', reason: 'Customer is waiting' });
  await rejects(
    { action: 'escalate', id, level: 2, agentId: '', reason: 'Again please' },
    /already active/,
  );
  await send({ action: 'escalate', id, level: 4, agentId: '', reason: 'Still waiting' });
  let d = await detail();
  assert.deepEqual(
    d.escalations.map((e) => e.status),
    ['Superseded', 'Active'],
  );
  assert(d.ticket.activity.filter((a) => a.type === 'Escalated').length === 2);

  // Resolve, close, reopen.
  await rejects({ action: 'close', id, note: '' }, /cannot move/);
  await rejects({ action: 'resolve', id, note: 'short' }, /10/);
  await send({ action: 'resolve', id, note: 'Parcel delivered and confirmed.' });
  d = await detail();
  assert(
    d.ticket.resolvedAt &&
      d.slaStatus === 'Completed' &&
      d.escalations.at(-1).status === 'Resolved',
  );
  await send({ action: 'close', id, note: '' });
  await rejects({ action: 'reply', id, as: 'Agent', body: 'x', attachments: [] }, /Reopen/);
  await send({ action: 'reopen', id, note: 'Item was missing' });
  assert.equal((await detail()).ticket.status, 'Reopened');

  // Merge.
  const second = (
    await send({ action: 'create', data: { ...data, subject: 'Where is my parcel' } })
  ).id;
  const stranger = readSupport().tickets.find(
    (x) => x.requesterId !== customer.id && x.status === 'Open',
  );
  await rejects({ action: 'merge', targetId: id, ids: [stranger.id] }, /same requester/);
  await send({ action: 'merge', targetId: id, ids: [second] });
  assert.equal((await get('tickets/' + second)).ticket.mergedInto, id);
  await rejects({ action: 'reopen', id: second, note: 'undo merge' }, /cannot move|merged/);

  // Bulk is all or nothing.
  const open = readSupport()
    .tickets.filter((x) => x.status === 'Open')
    .slice(0, 1)[0];
  await rejects({ action: 'bulk', ids: [open.id, id], op: 'close', value: '' }, /cannot move/);

  // Lists: search, filters, queues, pages, export.
  assert.equal((await get('tickets', { search: id })).total, 1);
  const complaints = await get('tickets', { queue: 'complaint', export: '1' });
  assert(
    complaints.total && complaints.rows.every((r) => r.values.Category === 'Customer Complaint'),
  );
  assert.equal((await get('tickets', {})).rows.length, 15);
  for (const queue of ['dispute', 'order', 'payment', 'refund'])
    assert((await get('tickets', { queue })).total, queue);
  assert(encodeCsv(complaints.rows).startsWith('"Ticket ID"'));

  // Dashboard, reports, satisfaction.
  const board = await get('dashboard', { from: '', to: '' });
  assert.equal(board.cards.totalTickets, readSupport().tickets.length);
  const { reportNames } = await load('modules/admin/customer-support/constants/index.ts');
  for (const report of reportNames) assert((await get('reports', { report })).rows.length, report);
  const first = await get('reports', { report: 'First response time' });
  assert.equal(
    first.summary.measured,
    readSupport().tickets.filter((x) => x.firstResponseAt).length,
  );
  assert((await get('satisfaction', {})).total);

  // Knowledge base and templates.
  const article = {
    title: 'Late parcel guide',
    slug: 'late-parcel-guide',
    category: 'Orders',
    content: 'Check the tracking record first.',
    tags: [],
    visibility: 'Public',
  };
  const made = await send({ action: 'article', id: '', data: article });
  await rejects({ action: 'article', id: '', data: article }, /slug/);
  await send({ action: 'articleStatus', id: made.id, status: 'Published' });
  assert.equal((await get('articles/' + made.id)).status, 'Published');
  await rejects(
    {
      action: 'template',
      id: '',
      data: {
        name: 'Bad one',
        category: '',
        subject: 'Hello',
        body: 'Dear {{password}} holder',
        visibility: 'Shared',
        active: true,
      },
    },
    /placeholder/,
  );

  // Policies, settings, rules.
  const { id: _, ...policy } = readSupport().policies[0];
  await rejects({ action: 'policy', id: '', data: policy }, /already covers/);
  const settings = await get('settings');
  await rejects({ action: 'settings', data: { ...settings, dayEnd: '08:00' } }, /end after/);
  await send({ action: 'settings', data: { ...settings, ticketPrefix: 'SUP' } });
  assert.equal(readSupport().settings.ticketPrefix, 'SUP');
  await send({ action: 'runRules' });
  await send({ action: 'runRules' });
  const active = readSupport().escalations.filter(
    (e) => e.status === 'Active' || e.status === 'Acknowledged',
  );
  assert.equal(new Set(active.map((e) => e.ticketId)).size, active.length);

  await assert.rejects(get('tickets/TKT-999999'), (e) => e.status === 404);
  assert.equal(others(), before, 'support must not change other modules');

  // Every route in the brief resolves.
  const tree = [{ path: '/admin', children: [supportRoutes] }];
  for (const path of [
    '',
    '/dashboard',
    '/tickets',
    '/tickets/create',
    '/tickets/T1',
    '/tickets/T1/edit',
    '/complaints',
    '/seller-disputes',
    '/order-issues',
    '/payment-issues',
    '/refund-issues',
    '/agents',
    '/agents/A1',
    '/escalations',
    '/knowledge-base',
    '/knowledge-base/create',
    '/knowledge-base/K1',
    '/knowledge-base/K1/edit',
    '/reports',
    '/settings',
  ])
    assert(matchRoutes(tree, '/admin/customer-support' + path), path);
  console.log('Support checks passed');
} finally {
  server?.close();
  await vite.close();
}
