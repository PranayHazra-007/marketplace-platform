import {
  availabilities,
  doneStatuses,
  escalationLevels,
  priorities,
  requesterTypes,
  slaStates,
  statuses,
} from '@/modules/admin/customer-support/constants';
import type {
  SupportStore,
  SupportTicket,
  TicketDetail,
} from '@/modules/admin/customer-support/types';
import * as m from '@/modules/admin/customer-support/utils/metrics';
import { breached, slaStatus } from '@/modules/admin/customer-support/utils/sla';
import type { Cell, Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { getSeller } from '@/modules/admin/sellers/shared/services/repository';
import { references } from './support-refs';
import { readSupport } from './support-store';

export type ListRow = Row & { sort?: Record<string, number> };
const PAGE = 15;
const pad = (n: number) => String(n).padStart(2, '0');
/** Local time in a form that sorts correctly as text. */
export const stamp = (iso: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const day = (iso: string) => stamp(iso).slice(0, 10);
const within = (iso: string, from = '', to = '') =>
  (!from || day(iso) >= from) && (!to || day(iso) <= to);
const has = (text: string, search = '') => text.toLowerCase().includes(search.trim().toLowerCase());
const count = <T>(rows: T[], key: (row: T) => string) =>
  rows.reduce<Record<string, number>>((out, row) => {
    out[key(row)] = (out[key(row)] ?? 0) + 1;
    return out;
  }, {});

/** Applies sorting, selection and pages in the same way for every list. */
function page(
  rows: ListRow[],
  f: Filters,
  options: Result['options'] = {},
  summary: Record<string, Cell> = {},
): Result {
  const key = f.sort;
  if (key) {
    const sign = f.dir === 'asc' ? 1 : -1;
    const value = (r: ListRow) => r.sort?.[key] ?? r.values[key] ?? '';
    rows.sort(
      (a, b) => sign * String(value(a)).localeCompare(String(value(b)), 'en', { numeric: true }),
    );
  }
  const picked = f.selected ? new Set(f.selected.split(',')) : null;
  const all = picked ? rows.filter((r) => picked.has(r.id)) : rows;
  const number = Number(f.page || 1);
  return {
    rows: f.export || picked ? all : all.slice((number - 1) * PAGE, number * PAGE),
    total: all.length,
    summary,
    options,
    charts: {},
    panels: {},
  };
}

const queueOf = (s: SupportStore, t: SupportTicket) =>
  s.settings.categories.find((c) => c.name === t.category)?.queue ?? 'general';
const agentName = (s: SupportStore, id: string) =>
  s.agents.find((a) => a.id === id)?.name ?? 'Unassigned';
const slaOf = (s: SupportStore, t: SupportTicket, now: string) =>
  slaStatus(
    t,
    s.policies.find((p) => p.id === t.sla.policyId),
    now,
    s.settings,
  );

export function ticketRows(f: Filters, visible?: (t: SupportTicket) => boolean): Result {
  const s = readSupport();
  if (visible) s.tickets = s.tickets.filter(visible);
  const now = new Date().toISOString();
  const refs = f.queue && f.queue !== 'general' ? references() : null;
  const orders = new Map(refs?.orderId.map((o) => [o.id, o]));
  const sellers = new Map(refs?.requesters.Seller.map((x) => [x.id, x.name]));
  const rows: ListRow[] = [];
  const matched: SupportTicket[] = [];
  for (const t of s.tickets) {
    const sla = slaOf(s, t, now);
    const agent = agentName(s, t.agentId);
    if (
      (f.queue && queueOf(s, t) !== f.queue) ||
      t.archived !== (f.archived === 'Yes') ||
      (f.status && t.status !== f.status) ||
      (f.priority && t.priority !== f.priority) ||
      (f.category && t.category !== f.category) ||
      (f.issue && t.subcategory !== f.issue) ||
      (f.requesterType && t.requesterType !== f.requesterType) ||
      (f.agent && agent !== f.agent) ||
      (f.sla && sla !== f.sla) ||
      !within(t.createdAt, f.createdFrom, f.createdTo) ||
      !within(t.updatedAt, f.updatedFrom, f.updatedTo) ||
      !has(t.id + ' ' + t.subject + ' ' + t.requesterName, f.search)
    )
      continue;
    matched.push(t);
    const order = orders.get(t.refs.orderId);
    const extra: Record<string, Cell> = !refs
      ? {}
      : {
          Issue: t.subcategory,
          Order: t.refs.orderId || '—',
          ...(f.queue === 'order' || f.queue === 'dispute'
            ? {
                Seller:
                  sellers.get(
                    order?.sellerId ?? (t.requesterType === 'Seller' ? t.requesterId : ''),
                  ) ?? '—',
              }
            : {}),
          ...(f.queue === 'order' ? { Shipment: t.refs.shipmentId || '—' } : {}),
          ...(f.queue === 'payment' ? { Payment: t.refs.paymentId || '—' } : {}),
          ...(f.queue === 'refund'
            ? { Return: t.refs.returnId || '—', Refund: t.refs.refundId || '—' }
            : {}),
        };
    const reference = Object.values(t.refs).find(Boolean) ?? '—';
    rows.push({
      id: t.id,
      context: {
        status: t.status,
        priority: t.priority,
        archived: t.archived ? 'Yes' : '',
        requester: t.requesterType + ':' + t.requesterId,
      },
      sort: { Priority: priorities.indexOf(t.priority) },
      values: {
        'Ticket ID': t.id,
        Subject: t.subject,
        Requester: t.requesterName,
        'Requester type': t.requesterType,
        Category: t.category,
        ...(refs ? extra : { Reference: reference }),
        Agent: agent,
        Priority: t.priority,
        Status: t.status,
        SLA: sla,
        'SLA deadline': stamp(t.firstResponseAt ? t.sla.resolutionDue : t.sla.responseDue),
        Created: stamp(t.createdAt),
        Updated: stamp(t.updatedAt),
      },
    });
  }
  const active = matched.filter((t) => !doneStatuses.includes(t.status));
  return page(
    rows,
    { sort: 'Created', dir: 'desc', ...f },
    {
      status: [...statuses],
      priority: [...priorities],
      category: s.settings.categories.map((c) => c.name),
      issue: s.settings.categories
        .filter((c) => c.queue === f.queue)
        .flatMap((c) => c.subcategories),
      requesterType: [...requesterTypes],
      agent: ['Unassigned', ...s.agents.map((a) => a.name)],
      sla: [...slaStates],
      archived: ['No', 'Yes'],
    },
    {
      tickets: matched.length,
      active: active.length,
      unassigned: active.filter((t) => !t.agentId).length,
      breached: active.filter((t) => breached(t, now)).length,
    },
  );
}

export function ticketDetail(id: string): TicketDetail {
  const s = readSupport();
  const t = s.tickets.find((x) => x.id === id);
  if (!t) throw new Error('Ticket not found.');
  const refs = references();
  let requester = refs.requesters[t.requesterType].find((r) => r.id === t.requesterId) ?? {
    id: t.requesterId,
    name: t.requesterName,
    type: t.requesterType,
    email: '',
    phone: '',
    status: 'Record unavailable',
  };
  if (t.requesterType === 'Seller' && requester.status !== 'Record unavailable') {
    const seller = getSeller(t.requesterId);
    requester = {
      ...requester,
      email: seller.email,
      phone: seller.phone,
      status: seller.accountStatus,
    };
  }
  const profile = {
    Customer: '/admin/customers/list/',
    Seller: '/admin/sellers/list/',
    'Delivery Agent': '',
  }[t.requesterType];
  const labels = {
    orderId: 'Order',
    paymentId: 'Payment',
    shipmentId: 'Shipment',
    returnId: 'Return',
    refundId: 'Refund',
    disputeId: 'Dispute',
  } as const;
  return {
    ticket: t,
    requester,
    history: s.tickets
      .filter(
        (x) =>
          x.id !== id && x.requesterType === t.requesterType && x.requesterId === t.requesterId,
      )
      .map((x) => ({ id: x.id, subject: x.subject, status: x.status, createdAt: x.createdAt }))
      .reverse(),
    slaStatus: slaOf(s, t, new Date().toISOString()),
    policy: s.policies.find((p) => p.id === t.sla.policyId) ?? null,
    related: [
      ...(profile && requester.status !== 'Record unavailable'
        ? [
            {
              label: t.requesterType + ' profile',
              id: t.requesterId,
              path: profile + t.requesterId,
            },
          ]
        : []),
      ...(Object.keys(labels) as (keyof typeof labels)[]).flatMap((key) => {
        const ref = refs[key].find((r) => r.id === t.refs[key]);
        return ref ? [{ label: labels[key], id: ref.id, path: ref.path }] : [];
      }),
    ],
    escalations: s.escalations.filter((e) => e.ticketId === id),
    satisfaction: s.satisfaction.find((x) => x.ticketId === id) ?? null,
  };
}

export function options() {
  const s = readSupport();
  return {
    settings: s.settings,
    agents: s.agents.map((a) => ({
      ...a,
      active: m.activeCount(s, a.id),
      eligible: m.eligible(s, a),
    })),
  };
}

function agentRow(s: SupportStore, a: SupportStore['agents'][number], now: string): ListRow {
  const x = m.agentStats(s, a, now);
  return {
    id: a.id,
    sort: {
      'Avg response': x.responseMinutes ?? -1,
      'Avg resolution': x.resolutionMinutes ?? -1,
    },
    values: {
      'Agent ID': a.id,
      Name: a.name,
      Email: a.email,
      Team: s.settings.teams.find((t) => t.id === a.teamId)?.name ?? '—',
      Level: a.level,
      Availability: a.availability,
      Assignment: x.eligible ? 'Eligible' : a.assignable ? 'Unavailable' : 'Disabled',
      Assigned: x.assigned,
      Active: x.active + ' / ' + a.capacity,
      Resolved: x.resolved,
      'Avg response': m.duration(x.responseMinutes),
      'Avg resolution': m.duration(x.resolutionMinutes),
      'SLA compliance': m.percent(x.compliance),
      CSAT: m.score(x.satisfaction),
    },
  };
}

export function agentRows(f: Filters): Result {
  const s = readSupport();
  const now = new Date().toISOString();
  return page(
    s.agents
      .map((a) => agentRow(s, a, now))
      .filter(
        (r) =>
          (!f.team || r.values.Team === f.team) &&
          (!f.availability || r.values.Availability === f.availability) &&
          has(r.values.Name + ' ' + r.values.Email + ' ' + r.id, f.search),
      ),
    f,
    { team: s.settings.teams.map((t) => t.name), availability: [...availabilities] },
  );
}

export function agentDetail(id: string) {
  const s = readSupport();
  const agent = s.agents.find((a) => a.id === id);
  if (!agent) throw new Error('Agent not found.');
  return {
    agent,
    stats: m.agentStats(s, agent, new Date().toISOString()),
    team: s.settings.teams.find((t) => t.id === agent.teamId)?.name ?? '—',
    tickets: s.tickets.filter((t) => t.agentId === id && !t.archived).reverse(),
    unassigned: s.tickets.filter((t) => !t.agentId && !doneStatuses.includes(t.status)),
  };
}

export function escalationRows(f: Filters): Result {
  const s = readSupport();
  const rows = s.escalations
    .filter(
      (e) =>
        (!f.status || e.status === f.status) &&
        (!f.level || escalationLevels[e.level - 1] === f.level) &&
        has(e.id + ' ' + e.ticketId + ' ' + e.reason, f.search),
    )
    .map((e): ListRow => ({
      id: e.id,
      context: { ticket: e.ticketId, status: e.status },
      values: {
        'Escalation ID': e.id,
        Ticket: e.ticketId,
        Reason: e.reason,
        Level: escalationLevels[e.level - 1],
        'Previous assignee': agentName(s, e.previousAgentId),
        'Escalated to': agentName(s, e.agentId),
        Due: stamp(e.dueAt),
        Status: e.status,
        Resolution: e.resolution || '—',
        History: e.history.map((h) => `${stamp(h.at)} ${h.event} (${h.by}): ${h.note}`).join(' | '),
      },
    }))
    .reverse();
  return page(rows, f, {
    status: ['Active', 'Acknowledged', 'Resolved', 'Cancelled', 'Superseded'],
    level: [...escalationLevels],
  });
}

export function articleRows(f: Filters): Result {
  const s = readSupport();
  const rows = s.articles
    .filter(
      (a) =>
        (!f.category || a.category === f.category) &&
        (!f.status || a.status === f.status) &&
        (!f.visibility || a.visibility === f.visibility) &&
        has([a.title, a.slug, a.content, a.tags.join(' ')].join(' '), f.search),
    )
    .map((a): ListRow => ({
      id: a.id,
      context: { status: a.status },
      values: {
        Title: a.title,
        Slug: a.slug,
        Category: a.category,
        Tags: a.tags.join(', '),
        Author: a.author,
        Visibility: a.visibility,
        Status: a.status,
        Created: stamp(a.createdAt),
        Updated: stamp(a.updatedAt),
      },
    }));
  return page(
    rows,
    { sort: 'Updated', dir: 'desc', ...f },
    {
      category: [...new Set(s.articles.map((a) => a.category))],
      status: ['Draft', 'Published', 'Archived'],
      visibility: ['Public', 'Internal'],
    },
  );
}
export function article(id: string) {
  const row = readSupport().articles.find((a) => a.id === id);
  if (!row) throw new Error('Article not found.');
  return row;
}
export const templates = () => readSupport().templates;
export const policies = () => readSupport().policies;
export const settings = () => readSupport().settings;

function satisfactionRow(s: SupportStore, x: SupportStore['satisfaction'][number]): ListRow {
  const t = s.tickets.find((t) => t.id === x.ticketId);
  return {
    id: x.id,
    context: { ticket: x.ticketId },
    values: {
      Feedback: x.id,
      Ticket: x.ticketId,
      Customer: t?.requesterName ?? x.customerId,
      Rating: x.rating,
      Comment: x.comment || '—',
      Submitted: stamp(x.submittedAt),
      Agent: agentName(s, x.agentId),
    },
  };
}
export function satisfactionRows(f: Filters): Result {
  const s = readSupport();
  const rows = s.satisfaction
    .map((x) => satisfactionRow(s, x))
    .filter(
      (r) =>
        (!f.rating || String(r.values.Rating) === f.rating) &&
        (!f.agent || r.values.Agent === f.agent) &&
        has(r.values.Ticket + ' ' + r.values.Customer + ' ' + r.values.Comment, f.search),
    );
  return page(
    rows,
    { sort: 'Submitted', dir: 'desc', ...f },
    {
      rating: ['1', '2', '3', '4', '5'],
      agent: s.agents.map((a) => a.name),
    },
  );
}

/** Days for short ranges, months for long ones, so charts stay readable. */
const bucket = (from: string, to: string) => {
  const long = !from || !to || (Date.parse(to) - Date.parse(from)) / 86_400_000 > 45;
  return (iso: string) => day(iso).slice(0, long ? 7 : 10);
};
const averages = <T>(rows: T[], key: (r: T) => string, value: (r: T) => number) => {
  const groups: Record<string, number[]> = {};
  for (const r of rows) (groups[key(r)] ??= []).push(value(r));
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, m.average(v)!]));
};

export function dashboard(f: Filters) {
  const s = readSupport();
  const now = new Date().toISOString();
  const key = bucket(f.from, f.to);
  const tickets = s.tickets.filter((t) => !t.archived && within(t.createdAt, f.from, f.to));
  const feedback = s.satisfaction.filter((x) => within(x.submittedAt, f.from, f.to));
  const active = tickets.filter((t) => !doneStatuses.includes(t.status));
  const escalated = new Set(
    s.escalations
      .filter((e) => e.status === 'Active' || e.status === 'Acknowledged')
      .map((e) => e.ticketId),
  );
  const status = (name: string) => tickets.filter((t) => t.status === name).length;
  const brief = (list: SupportTicket[]) =>
    list.slice(0, 8).map((t) => ({
      id: t.id,
      subject: t.subject,
      priority: t.priority,
      status: t.status,
      agent: agentName(s, t.agentId),
      sla: slaOf(s, t, now),
      createdAt: t.createdAt,
    }));
  const newest = [...tickets].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    cards: {
      totalTickets: tickets.length,
      openTickets: status('Open'),
      unassignedTickets: active.filter((t) => !t.agentId).length,
      inProgressTickets: status('In Progress'),
      resolvedTickets: status('Resolved'),
      closedTickets: status('Closed'),
      escalatedTickets: tickets.filter((t) => escalated.has(t.id)).length,
      overdueTickets: active.filter((t) => !t.sla.pausedAt && breached(t, now)).length,
      averageFirstResponse: m.duration(m.responseMinutes(tickets)),
      averageResolution: m.duration(m.resolutionMinutes(tickets)),
      satisfactionScore: s.settings.satisfactionEnabled
        ? m.score(m.average(feedback.map((x) => x.rating)))
        : 'Turned off',
      'SLA compliance': m.percent(m.compliance(tickets, now)),
    } as Record<string, Cell>,
    charts: {
      'Ticket volume': count(tickets, (t) => key(t.createdAt)),
      'Tickets by category': count(tickets, (t) => t.category),
      'Tickets by status': count(tickets, (t) => t.status),
      'Tickets by priority': count(tickets, (t) => t.priority),
      'Resolution trend': count(
        tickets.filter((t) => t.resolvedAt),
        (t) => key(t.resolvedAt),
      ),
      'Resolved by agent': count(
        tickets.filter((t) => t.resolvedAt && t.agentId),
        (t) => agentName(s, t.agentId),
      ),
      'Satisfaction trend': averages(
        feedback,
        (x) => key(x.submittedAt),
        (x) => x.rating,
      ),
    },
    recent: brief(newest),
    urgent: brief(
      newest.filter(
        (t) => !doneStatuses.includes(t.status) && ['Urgent', 'Critical'].includes(t.priority),
      ),
    ),
    breaches: brief(active.filter((t) => !t.sla.pausedAt && breached(t, now))),
    unassigned: brief(active.filter((t) => !t.agentId)),
    workload: s.agents.map((a) => ({
      id: a.id,
      name: a.name,
      availability: a.availability,
      active: m.activeCount(s, a.id),
      capacity: a.capacity,
    })),
    activity: s.tickets
      .flatMap((t) => t.activity.map((a) => ({ ...a, ticketId: t.id })))
      .filter((a) => within(a.at, f.from, f.to))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 10),
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export type AgentDetail = ReturnType<typeof agentDetail>;
export type Options = ReturnType<typeof options>;

export function report(f: Filters) {
  const s = readSupport();
  const now = new Date().toISOString();
  const name = f.report || 'Ticket volume';
  const key = bucket(f.from, f.to);
  const agentId = s.agents.find((a) => a.name === f.agent)?.id;
  const tickets = s.tickets.filter(
    (t) =>
      within(t.createdAt, f.from, f.to) &&
      (!f.agent || t.agentId === agentId) &&
      (!f.category || t.category === f.category) &&
      (!f.priority || t.priority === f.priority),
  );
  const ids = new Set(tickets.map((t) => t.id));
  const base = (t: SupportTicket) => ({
    Ticket: t.id,
    Category: t.category,
    Priority: t.priority,
    Status: t.status,
    Agent: agentName(s, t.agentId),
    Created: stamp(t.createdAt),
  });
  const minutes = (from: string, to: string) =>
    Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  let summary: Record<string, Cell>;
  let charts: Record<string, Record<string, number>>;
  let rows: Record<string, Cell>[];

  if (name === 'Ticket volume') {
    summary = {
      tickets: tickets.length,
      open: tickets.filter((t) => !doneStatuses.includes(t.status)).length,
    };
    charts = {
      'Ticket volume': count(tickets, (t) => key(t.createdAt)),
      'By category': count(tickets, (t) => t.category),
    };
    rows = tickets.map((t) => ({ ...base(t), Subject: t.subject }));
  } else if (name === 'Ticket resolution') {
    const done = tickets.filter((t) => t.resolvedAt);
    summary = {
      resolved: done.length,
      resolutionRate: m.percent(tickets.length ? (100 * done.length) / tickets.length : null),
    };
    charts = { 'Resolved over time': count(done, (t) => key(t.resolvedAt)) };
    rows = done.map((t) => ({
      ...base(t),
      Resolved: stamp(t.resolvedAt),
      Resolution: t.resolution,
    }));
  } else if (name === 'First response time') {
    const measured = tickets.filter((t) => t.firstResponseAt);
    summary = {
      measured: measured.length,
      averageFirstResponse: m.duration(m.responseMinutes(tickets)),
    };
    charts = {
      'Average minutes to first reply': averages(
        measured,
        (t) => key(t.createdAt),
        (t) => minutes(t.createdAt, t.firstResponseAt),
      ),
    };
    rows = measured.map((t) => ({
      ...base(t),
      'First reply': stamp(t.firstResponseAt),
      'Response minutes': minutes(t.createdAt, t.firstResponseAt),
    }));
  } else if (name === 'Resolution time') {
    const measured = tickets.filter((t) => t.resolvedAt);
    summary = {
      measured: measured.length,
      averageResolution: m.duration(m.resolutionMinutes(tickets)),
    };
    charts = {
      'Average hours to resolve': averages(
        measured,
        (t) => key(t.createdAt),
        (t) => minutes(t.createdAt, t.resolvedAt) / 60,
      ),
    };
    rows = measured.map((t) => ({
      ...base(t),
      Resolved: stamp(t.resolvedAt),
      'Resolution minutes': minutes(t.createdAt, t.resolvedAt),
    }));
  } else if (name === 'SLA compliance') {
    const measured = tickets.filter((t) => t.status !== 'Cancelled' && t.sla.resolutionDue);
    const result = (t: SupportTicket) =>
      breached(t, now) ? 'Breached' : t.resolvedAt ? 'Met' : 'In progress';
    summary = {
      compliance: m.percent(m.compliance(tickets, now)),
      breached: measured.filter((t) => breached(t, now)).length,
    };
    charts = { 'SLA result': count(measured, result) };
    rows = measured.map((t) => ({
      ...base(t),
      'Response due': stamp(t.sla.responseDue),
      'Resolution due': stamp(t.sla.resolutionDue),
      Result: result(t),
    }));
  } else if (name === 'Agent performance') {
    const scoped = {
      ...s,
      tickets,
      satisfaction: s.satisfaction.filter((x) => ids.has(x.ticketId)),
    };
    const agents = s.agents.filter((a) => !f.agent || a.id === agentId);
    summary = { agents: agents.length };
    charts = {
      'Resolved by agent': Object.fromEntries(
        agents.map((a) => [a.name, m.agentStats(scoped, a, now).resolved]),
      ),
    };
    rows = agents.map((a) => agentRow(scoped, a, now).values);
  } else if (name === 'Escalations') {
    const list = s.escalations.filter((e) => ids.has(e.ticketId));
    summary = {
      escalations: list.length,
      active: list.filter((e) => e.status === 'Active').length,
    };
    charts = {
      'By level': count(list, (e) => 'Level ' + e.level),
      'By status': count(list, (e) => e.status),
    };
    rows = list.map((e) => ({
      Escalation: e.id,
      Ticket: e.ticketId,
      Level: e.level,
      To: agentName(s, e.agentId),
      Status: e.status,
      Created: stamp(e.createdAt),
      Reason: e.reason,
    }));
  } else if (name === 'Complaint categories' || name === 'Seller disputes') {
    const queue = name === 'Seller disputes' ? 'dispute' : 'complaint';
    const list = tickets.filter((t) => queueOf(s, t) === queue);
    summary = { tickets: list.length, resolved: list.filter((t) => t.resolvedAt).length };
    charts = {
      'By issue': count(list, (t) => t.subcategory),
      'By status': count(list, (t) => t.status),
    };
    rows = list.map((t) => ({ ...base(t), Issue: t.subcategory, Requester: t.requesterName }));
  } else {
    const list = s.satisfaction.filter((x) => ids.has(x.ticketId));
    summary = {
      responses: list.length,
      averageRating: m.score(m.average(list.map((x) => x.rating))),
    };
    charts = {
      'Rating distribution': count(list, (x) => x.rating + ' star'),
      'Satisfaction trend': averages(
        list,
        (x) => key(x.submittedAt),
        (x) => x.rating,
      ),
    };
    rows = list.map((x) => satisfactionRow(s, x).values);
  }
  return {
    summary,
    charts,
    rows: rows.map((values, i): Row => ({ id: String(i), values })),
    options: {
      agents: s.agents.map((a) => a.name),
      categories: s.settings.categories.map((c) => c.name),
    },
  };
}
export type Report = ReturnType<typeof report>;
