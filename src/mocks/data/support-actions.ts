import { doneStatuses, priorities, transitions } from '@/modules/admin/customer-support/constants';
import { commandSchema, unknownPlaceholders } from '@/modules/admin/customer-support/schemas';
import type {
  SupportStore,
  SupportTicket,
  SupportTicketStatus,
  TicketAttachment,
  TicketInput,
} from '@/modules/admin/customer-support/types';
import { activeCount, eligible } from '@/modules/admin/customer-support/utils/metrics';
import {
  addMinutes,
  breached,
  deadlines,
  minutesBetween,
  policyFor,
} from '@/modules/admin/customer-support/utils/sla';
import { useAuthStore } from '@/stores/auth';
import { references } from './support-refs';
import { readSupport, saveSupport } from './support-store';

const actor = () => useAuthStore.getState().user?.name ?? 'Super Admin';
const now = () => new Date().toISOString();
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
const find = <T extends { id: string }>(list: T[], id: string, what: string) => {
  const row = list.find((x) => x.id === id);
  check(row, what + ' not found.');
  return row;
};
const nextId = (list: { id: string }[], prefix: string) =>
  prefix +
  String(Math.max(0, ...list.map((x) => Number(x.id.split('-')[1]) || 0)) + 1).padStart(4, '0');
const nameOf = (s: SupportStore, id: string) =>
  s.agents.find((a) => a.id === id)?.name ?? 'Unassigned';

function log(t: SupportTicket, type: string, previous = '', next = '', note = '') {
  t.updatedAt = now();
  t.activity.push({
    id: crypto.randomUUID(),
    at: t.updatedAt,
    by: actor(),
    type,
    previous,
    next,
    note,
  });
}

const policyOf = (s: SupportStore, t: SupportTicket) =>
  s.policies.find((p) => p.id === t.sla.policyId);

/** Pauses or resumes the SLA clock. Resuming moves both deadlines by the time spent waiting. */
function clock(s: SupportStore, t: SupportTicket, status: SupportTicketStatus) {
  const policy = policyOf(s, t);
  if (!policy) return;
  const wait = policy.pauseOn.includes(status);
  if (wait && !t.sla.pausedAt) t.sla.pausedAt = now();
  else if (!wait && t.sla.pausedAt) {
    const paused = minutesBetween(t.sla.pausedAt, now(), policy.businessHours, s.settings);
    const move = (due: string) => addMinutes(due, paused, policy.businessHours, s.settings);
    if (!t.firstResponseAt) t.sla.responseDue = move(t.sla.responseDue);
    t.sla.resolutionDue = move(t.sla.resolutionDue);
    t.sla.pausedAt = '';
  }
}

function retarget(s: SupportStore, t: SupportTicket) {
  const pausedAt = t.sla.pausedAt;
  t.sla = {
    ...deadlines(policyFor(s.policies, t.priority, t.category), t.sla.startedAt, s.settings),
    pausedAt,
  };
}

function endEscalations(
  s: SupportStore,
  t: SupportTicket,
  status: 'Resolved' | 'Cancelled',
  note: string,
) {
  for (const e of s.escalations)
    if (e.ticketId === t.id && (e.status === 'Active' || e.status === 'Acknowledged')) {
      e.status = status;
      e.resolution = note;
      e.history.push({ at: now(), by: actor(), event: status, note });
    }
}

function setStatus(s: SupportStore, t: SupportTicket, status: SupportTicketStatus, note = '') {
  const previous = t.status;
  check(transitions[previous].includes(status), `A ${previous} ticket cannot move to ${status}.`);
  if (status === 'Assigned') check(t.agentId, 'Assign an agent first.');
  if (status === 'Resolved') {
    check(note.trim().length >= 10, 'Resolution notes need at least 10 characters.');
    check(t.agentId || !s.settings.requireAssigneeToResolve, 'Assign an agent before resolving.');
  }
  if (status === 'Cancelled') check(note.trim().length >= 5, 'Give a cancellation reason.');
  if (status === 'Reopened') {
    check(s.settings.allowReopen, 'Reopening is turned off in Support Settings.');
    check(!t.mergedInto, 'A merged ticket cannot be reopened.');
    const ended = t.closedAt || t.resolvedAt;
    check(
      !ended || Date.now() - new Date(ended).getTime() <= s.settings.reopenDays * 86_400_000,
      `Tickets can be reopened for ${s.settings.reopenDays} days.`,
    );
    check(note.trim().length >= 5, 'Give a reason for reopening.');
    // A reopened ticket gets a new resolution target.
    retarget(s, t);
    const policy = policyOf(s, t);
    if (policy)
      t.sla.resolutionDue = addMinutes(
        now(),
        policy.resolutionMinutes,
        policy.businessHours,
        s.settings,
      );
    t.resolvedAt = t.closedAt = t.resolution = '';
  } else clock(s, t, status);
  t.status = status;
  if (status === 'Resolved') {
    t.resolvedAt = now();
    t.resolution = note.trim();
    endEscalations(s, t, 'Resolved', note.trim());
  }
  if (status === 'Cancelled') {
    t.resolution = note.trim();
    endEscalations(s, t, 'Cancelled', note.trim());
  }
  if (status === 'Closed') t.closedAt = now();
  log(t, 'Status', previous, status, note.trim());
}

function assign(s: SupportStore, t: SupportTicket, agentId: string, override = false) {
  check(!doneStatuses.includes(t.status), 'Reopen the ticket before assigning it.');
  const agent = find(s.agents, agentId, 'Agent');
  check(t.agentId !== agentId, agent.name + ' already has this ticket.');
  check(
    override || eligible(s, agent),
    agent.name + ' cannot take tickets (offline, disabled or at capacity).',
  );
  log(t, t.agentId ? 'Reassigned' : 'Assigned', nameOf(s, t.agentId), agent.name);
  t.agentId = agentId;
  if (t.status === 'Open') setStatus(s, t, 'Assigned');
}

function setPriority(s: SupportStore, t: SupportTicket, priority: SupportTicket['priority']) {
  check(!doneStatuses.includes(t.status), 'Reopen the ticket before changing its priority.');
  if (t.priority === priority) return;
  log(t, 'Priority', t.priority, priority);
  t.priority = priority;
  retarget(s, t);
}

export function checkAttachments(s: SupportStore, files: TicketAttachment[]) {
  const { maxAttachments, maxAttachmentMb, allowedTypes } = s.settings;
  check(files.length <= maxAttachments, `Attach at most ${maxAttachments} files.`);
  for (const f of files) {
    check(allowedTypes.includes(f.type as never), f.name + ': this file type is not allowed.');
    check(f.size <= maxAttachmentMb * 1024 * 1024, `${f.name} is over ${maxAttachmentMb} MB.`);
  }
}

function checkTicket(s: SupportStore, d: TicketInput, current?: SupportTicket) {
  const category = s.settings.categories.find((c) => c.name === d.category);
  check(
    category && (category.active || current?.category === d.category),
    'Choose an active category.',
  );
  check(
    category.subcategories.includes(d.subcategory) || current?.subcategory === d.subcategory,
    'The subcategory does not belong to this category.',
  );
  const refs = references();
  const requester = refs.requesters[d.requesterType].find((r) => r.id === d.requesterId);
  check(requester, 'The requester does not exist.');
  for (const [key, id] of Object.entries(d.refs) as [keyof TicketInput['refs'], string][]) {
    if (!id) continue;
    const ref = refs[key].find((r) => r.id === id);
    const label = key.replace('Id', '');
    check(ref, `The linked ${label} ${id} does not exist.`);
    if (d.requesterType === 'Customer' && ref.customerId)
      check(ref.customerId === d.requesterId, `The linked ${label} belongs to another customer.`);
    if (d.requesterType === 'Seller' && ref.sellerId)
      check(ref.sellerId === d.requesterId, `The linked ${label} belongs to another seller.`);
  }
  checkAttachments(s, d.attachments);
  return { category, requester };
}

function escalate(
  s: SupportStore,
  t: SupportTicket,
  level: number,
  agentId: string,
  reason: string,
) {
  check(!doneStatuses.includes(t.status), 'A finished ticket cannot be escalated.');
  const open = s.escalations.find(
    (e) => e.ticketId === t.id && (e.status === 'Active' || e.status === 'Acknowledged'),
  );
  check(
    !open || level > open.level,
    `${open?.id} is already active at level ${open?.level}. Choose a higher level.`,
  );
  const target = agentId
    ? find(s.agents, agentId, 'Agent')
    : s.agents
        .filter(
          (a) =>
            a.level >= level && a.assignable && a.availability !== 'Offline' && a.id !== t.agentId,
        )
        .sort((a, b) => a.level - b.level || activeCount(s, a.id) - activeCount(s, b.id))[0];
  check(target, 'No available agent at this level.');
  check(target.level >= level, `${target.name} is below level ${level}.`);
  check(target.assignable && target.availability !== 'Offline', target.name + ' is not available.');
  if (open) {
    open.status = 'Superseded';
    open.history.push({ at: now(), by: actor(), event: 'Superseded', note: reason });
  }
  const id = nextId(s.escalations, 'ESC-');
  s.escalations.push({
    id,
    ticketId: t.id,
    reason,
    level,
    previousAgentId: t.agentId,
    agentId: target.id,
    dueAt: new Date(Date.now() + s.settings.escalationDueHours * 3_600_000).toISOString(),
    status: 'Active',
    resolution: '',
    createdAt: now(),
    history: [{ at: now(), by: actor(), event: 'Escalated', note: reason }],
  });
  log(t, 'Escalated', nameOf(s, t.agentId), `${id} level ${level} to ${target.name}`, reason);
  if (t.agentId !== target.id) assign(s, t, target.id, true);
  return id;
}

function message(
  s: SupportStore,
  t: SupportTicket,
  kind: 'public' | 'internal',
  as: 'Agent' | 'Admin' | 'Requester' | 'Seller',
  body: string,
  attachments: TicketAttachment[],
) {
  checkAttachments(s, attachments);
  const staff = as === 'Agent' || as === 'Admin';
  if (kind === 'public')
    check(!['Closed', 'Cancelled'].includes(t.status), 'Reopen the ticket before replying.');
  const author =
    as === 'Requester'
      ? t.requesterName
      : as === 'Seller'
        ? 'Seller (simulated)'
        : as === 'Agent' && t.agentId
          ? nameOf(s, t.agentId)
          : actor();
  t.messages.push({
    id: crypto.randomUUID(),
    kind,
    body,
    author,
    authorType: as === 'Requester' ? t.requesterType : as,
    at: now(),
    attachments,
  });
  if (kind === 'public' && staff && !t.firstResponseAt) t.firstResponseAt = now();
  log(t, kind === 'internal' ? 'Internal note' : 'Reply', '', author);
  if (kind === 'public' && !staff && t.status.startsWith('Awaiting'))
    setStatus(s, t, 'In Progress');
}

export function executeSupport(input: unknown): { id: string } {
  const c = commandSchema.parse(input);
  const s = readSupport();
  const ticket = (id: string) => find(s.tickets, id, 'Ticket');
  let id = 'id' in c ? c.id : '';

  if (c.action === 'create') {
    const d = c.data;
    const { category, requester } = checkTicket(s, d);
    const duplicate = s.tickets.find(
      (t) =>
        !doneStatuses.includes(t.status) &&
        t.requesterId === d.requesterId &&
        t.category === d.category &&
        t.subject.toLowerCase() === d.subject.toLowerCase(),
    );
    check(
      !duplicate || d.allowDuplicate,
      `Possible duplicate of ${duplicate?.id}. Tick "Create anyway" to continue.`,
    );
    const { ticketPrefix, ticketDigits } = s.settings;
    do id = ticketPrefix + '-' + String(++s.sequence).padStart(ticketDigits, '0');
    while (s.tickets.some((t) => t.id === id));
    const at = now();
    const t: SupportTicket = {
      id,
      subject: d.subject,
      description: d.description,
      requesterType: d.requesterType,
      requesterId: d.requesterId,
      requesterName: requester.name,
      category: d.category,
      subcategory: d.subcategory,
      priority: d.priority,
      status: 'Open',
      agentId: '',
      tags: d.tags,
      refs: d.refs,
      attachments: d.attachments,
      messages: [],
      activity: [],
      createdAt: at,
      updatedAt: at,
      firstResponseAt: '',
      resolvedAt: '',
      closedAt: '',
      resolution: '',
      archived: false,
      mergedInto: '',
      sla: deadlines(policyFor(s.policies, d.priority, d.category), at, s.settings),
    };
    s.tickets.push(t);
    log(t, 'Created', '', 'Open');
    if (d.note.trim()) message(s, t, 'internal', 'Admin', d.note.trim(), []);
    let agentId = d.agentId;
    if (!agentId && s.settings.autoAssign)
      agentId =
        s.agents
          .filter((a) => a.teamId === category.teamId && eligible(s, a))
          .sort((a, b) => activeCount(s, a.id) - activeCount(s, b.id))[0]?.id ?? '';
    if (agentId) assign(s, t, agentId);
  } else if (c.action === 'update') {
    const t = ticket(c.id);
    const d = c.data;
    check(!['Closed', 'Cancelled'].includes(t.status), 'Reopen the ticket before editing it.');
    const { requester } = checkTicket(s, d, t);
    const changed = (
      ['subject', 'description', 'category', 'subcategory', 'requesterId'] as const
    ).filter((k) => t[k] !== d[k]);
    const priority = d.priority;
    const categoryChanged = t.category !== d.category;
    log(
      t,
      'Edited',
      changed.map((k) => k + ': ' + t[k]).join('; '),
      changed.map((k) => k + ': ' + d[k]).join('; '),
    );
    Object.assign(t, {
      subject: d.subject,
      description: d.description,
      requesterType: d.requesterType,
      requesterId: d.requesterId,
      requesterName: requester.name,
      category: d.category,
      subcategory: d.subcategory,
      tags: d.tags,
      refs: d.refs,
      attachments: d.attachments,
    });
    if (priority !== t.priority) setPriority(s, t, priority);
    else if (categoryChanged) retarget(s, t);
    if (d.agentId && d.agentId !== t.agentId) assign(s, t, d.agentId);
    if (d.note.trim()) message(s, t, 'internal', 'Admin', d.note.trim(), []);
  } else if (c.action === 'assign') assign(s, ticket(c.id), c.agentId);
  else if (c.action === 'priority') setPriority(s, ticket(c.id), c.priority);
  else if (c.action === 'status') setStatus(s, ticket(c.id), c.status, c.note);
  else if (c.action === 'resolve') setStatus(s, ticket(c.id), 'Resolved', c.note);
  else if (c.action === 'reopen') setStatus(s, ticket(c.id), 'Reopened', c.note);
  else if (c.action === 'close') setStatus(s, ticket(c.id), 'Closed', c.note);
  else if (c.action === 'archive') {
    const t = ticket(c.id);
    check(
      doneStatuses.includes(t.status),
      'Only resolved, closed or cancelled tickets can be archived.',
    );
    check(!t.archived, 'This ticket is already archived.');
    t.archived = true;
    log(t, 'Archived');
  } else if (c.action === 'reply') message(s, ticket(c.id), 'public', c.as, c.body, c.attachments);
  else if (c.action === 'note')
    message(s, ticket(c.id), 'internal', 'Admin', c.body, c.attachments);
  else if (c.action === 'decision') {
    const t = ticket(c.id);
    check(
      s.settings.categories.find((x) => x.name === t.category)?.queue === 'dispute',
      'Decisions belong to disputes.',
    );
    log(t, 'Decision', '', '', c.note);
  } else if (c.action === 'escalate') escalate(s, ticket(c.id), c.level, c.agentId, c.reason);
  else if (c.action === 'merge') {
    const target = ticket(c.targetId);
    id = target.id;
    check(
      !target.mergedInto && target.status !== 'Cancelled',
      'The ticket to keep must not be cancelled.',
    );
    for (const sourceId of c.ids) {
      const source = ticket(sourceId);
      check(source.id !== target.id, 'A ticket cannot be merged into itself.');
      check(
        source.requesterType === target.requesterType && source.requesterId === target.requesterId,
        'Only tickets from the same requester can be merged.',
      );
      check(
        !source.mergedInto && !doneStatuses.includes(source.status),
        source.id + ' is finished or already merged.',
      );
      target.messages.push(...source.messages.map((m) => ({ ...m, id: source.id + '-' + m.id })));
      target.attachments.push(...source.attachments);
      setStatus(s, source, 'Cancelled', 'Merged into ' + target.id);
      source.mergedInto = target.id;
      log(target, 'Merged', source.id, target.id);
    }
    target.messages.sort((a, b) => a.at.localeCompare(b.at));
  } else if (c.action === 'bulk') {
    for (const ticketId of c.ids) {
      const t = ticket(ticketId);
      try {
        if (c.op === 'assign') assign(s, t, c.value);
        else if (c.op === 'priority') {
          check((priorities as readonly string[]).includes(c.value), 'Choose a priority.');
          setPriority(s, t, c.value as SupportTicket['priority']);
        } else if (c.op === 'close') setStatus(s, t, 'Closed');
        else {
          check(doneStatuses.includes(t.status), 'Only finished tickets can be archived.');
          t.archived = true;
          log(t, 'Archived');
        }
      } catch (e) {
        // One invalid ticket rejects the whole batch, so nothing is half applied.
        throw new Error(t.id + ': ' + (e instanceof Error ? e.message : 'failed'), {
          cause: e,
        });
      }
    }
  } else if (c.action === 'escalation') {
    const e = find(s.escalations, c.id, 'Escalation');
    check(
      e.status === 'Active' || e.status === 'Acknowledged',
      'This escalation is already finished.',
    );
    check(e.status !== c.status, 'The escalation is already ' + c.status + '.');
    e.status = c.status;
    if (c.status !== 'Acknowledged') e.resolution = c.note;
    e.history.push({ at: now(), by: actor(), event: c.status, note: c.note });
    log(ticket(e.ticketId), 'Escalation ' + c.status.toLowerCase(), '', e.id, c.note);
  } else if (c.action === 'runRules') {
    let escalated = 0;
    let closed = 0;
    for (const t of s.tickets) {
      const policy = policyOf(s, t);
      if (
        t.status === 'Resolved' &&
        Date.now() - new Date(t.resolvedAt).getTime() > s.settings.autoCloseDays * 86_400_000
      ) {
        setStatus(s, t, 'Closed', 'Closed by the automatic closure rule.');
        closed++;
      } else if (
        policy?.autoEscalate &&
        !t.archived &&
        !doneStatuses.includes(t.status) &&
        !t.sla.pausedAt &&
        breached(t, now()) &&
        !s.escalations.some(
          (e) => e.ticketId === t.id && (e.status === 'Active' || e.status === 'Acknowledged'),
        )
      )
        try {
          escalate(s, t, policy.escalateLevel, '', 'SLA breached (simulated rule).');
          escalated++;
        } catch {
          // No agent at that level is available; the ticket stays in the breach list.
        }
    }
    id = `${escalated} escalated, ${closed} closed`;
  } else if (c.action === 'agent') {
    const a = find(s.agents, c.id, 'Agent');
    check(
      s.settings.teams.some((t) => t.id === c.data.teamId),
      'Choose an existing team.',
    );
    Object.assign(a, c.data);
  } else if (c.action === 'transfer') {
    find(s.agents, c.id, 'Agent');
    check(c.id !== c.toId, 'Choose a different agent.');
    const moving = s.tickets.filter(
      (t) => t.agentId === c.id && !t.archived && !doneStatuses.includes(t.status),
    );
    check(moving.length, 'This agent has no active tickets.');
    for (const t of moving) assign(s, t, c.toId);
  } else if (c.action === 'policy') {
    check(
      !c.data.category || s.settings.categories.some((x) => x.name === c.data.category),
      'Unknown category.',
    );
    check(
      !c.data.active ||
        !s.policies.some(
          (p) =>
            p.id !== c.id &&
            p.active &&
            p.priority === c.data.priority &&
            p.category === c.data.category,
        ),
      'An active policy already covers this priority and category.',
    );
    if (c.id) Object.assign(find(s.policies, c.id, 'Policy'), c.data);
    else s.policies.push({ ...c.data, id: (id = 'sla-' + crypto.randomUUID()) });
  } else if (c.action === 'article') {
    check(
      !s.articles.some((a) => a.id !== c.id && a.slug === c.data.slug),
      'This slug is already in use.',
    );
    if (c.id) Object.assign(find(s.articles, c.id, 'Article'), c.data, { updatedAt: now() });
    else
      s.articles.push({
        ...c.data,
        id: (id = nextId(s.articles, 'KB-')),
        status: 'Draft',
        author: actor(),
        createdAt: now(),
        updatedAt: now(),
      });
  } else if (c.action === 'articleStatus') {
    const a = find(s.articles, c.id, 'Article');
    check(a.status !== c.status, 'The article is already ' + c.status + '.');
    check(
      a.status !== 'Archived' || c.status === 'Draft',
      'Restore an archived article to Draft first.',
    );
    a.status = c.status;
    a.updatedAt = now();
  } else if (c.action === 'template') {
    const unknown = unknownPlaceholders(c.data.subject + c.data.body);
    check(!unknown.length, 'Unsupported placeholder: ' + unknown.join(', '));
    check(
      !s.templates.some((t) => t.id !== c.id && t.name.toLowerCase() === c.data.name.toLowerCase()),
      'A template with this name exists.',
    );
    if (c.id) Object.assign(find(s.templates, c.id, 'Template'), c.data, { updatedAt: now() });
    else s.templates.push({ ...c.data, id: (id = 'tpl-' + crypto.randomUUID()), updatedAt: now() });
  } else if (c.action === 'settings') {
    const d = c.data;
    for (const t of s.tickets)
      check(
        d.categories.some((x) => x.name === t.category),
        `Category "${t.category}" is used by tickets. Deactivate it instead.`,
      );
    for (const x of [...s.agents.map((a) => a.teamId), ...d.categories.map((x) => x.teamId)])
      check(
        d.teams.some((t) => t.id === x),
        'A team that is in use cannot be removed.',
      );
    s.settings = d;
  }
  saveSupport(s);
  return { id };
}
