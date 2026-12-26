import { useState } from 'react';
import { ActionDialog } from '../../payments/shared/ActionDialog';
import type { Ask } from '../../payments/shared/asks';
import { escalationLevels, priorities, transitions } from '../constants';
import { useOptions, useSend } from '../hooks/use-support';
import type { Command } from '../schemas';
import type { SupportTicketPriority, SupportTicketStatus } from '../types';

type Row = { id: string; status: SupportTicketStatus; priority: SupportTicketPriority };

/** One confirmation dialog for every small ticket command. */
export function useTicketAsks() {
  const [ask, open] = useState<Ask<Command>>();
  const send = useSend();
  const agents = useOptions().data?.agents ?? [];
  const eligible = agents.filter((a) => a.eligible).map((a) => a.name);
  const idOf = (name: unknown) => agents.find((a) => a.name === name)?.id ?? '';
  const show = (next: Ask<Command>) => {
    send.reset();
    open(next);
  };
  return {
    agents,
    show,
    dialog: ask && (
      <ActionDialog key={ask.title} ask={ask} send={send} close={() => open(undefined)} />
    ),
    assign: (ids: string[]) =>
      show({
        title: 'Assign ' + (ids.length === 1 ? ids[0] : ids.length + ' tickets'),
        description: 'Only agents who are online, enabled and below capacity are listed.',
        data: { agent: eligible[0] ?? '' },
        choices: { agent: eligible },
        submit: (d) =>
          ids.length === 1
            ? { action: 'assign', id: ids[0], agentId: idOf(d.agent) }
            : { action: 'bulk', ids, op: 'assign', value: idOf(d.agent) },
      }),
    priority: (ids: string[], current: string = 'Medium') =>
      show({
        title: 'Change priority',
        description: 'SLA deadlines are recalculated from the new policy.',
        data: { priority: current },
        choices: { priority: priorities },
        submit: (d) => {
          const priority = d.priority as SupportTicketPriority;
          return ids.length === 1
            ? { action: 'priority', id: ids[0], priority }
            : { action: 'bulk', ids, op: 'priority', value: priority };
        },
      }),
    status: (t: Row) =>
      show({
        title: 'Change status of ' + t.id,
        description: 'Resolving needs notes. Cancelling needs a reason.',
        data: { status: transitions[t.status][0] ?? t.status, note: '' },
        choices: { status: transitions[t.status] },
        submit: (d) => ({
          action: 'status',
          id: t.id,
          status: d.status as SupportTicketStatus,
          note: String(d.note),
        }),
      }),
    resolve: (id: string) =>
      show({
        title: 'Resolve ' + id,
        description: 'This does not change any order, payment, shipment or refund.',
        data: { note: '' },
        submit: (d) => ({ action: 'resolve', id, note: String(d.note) }),
      }),
    reopen: (id: string) =>
      show({
        title: 'Reopen ' + id,
        data: { note: '' },
        submit: (d) => ({ action: 'reopen', id, note: String(d.note) }),
      }),
    close: (ids: string[]) =>
      show({
        title: 'Close ' + (ids.length === 1 ? ids[0] : ids.length + ' tickets'),
        description: 'Only resolved tickets can be closed.',
        data: ids.length === 1 ? { note: '' } : {},
        submit: (d) =>
          ids.length === 1
            ? { action: 'close', id: ids[0], note: String(d.note) }
            : { action: 'bulk', ids, op: 'close', value: '' },
      }),
    archive: (ids: string[]) =>
      show({
        title: 'Archive ' + (ids.length === 1 ? ids[0] : ids.length + ' tickets'),
        description: 'Archived tickets leave the lists. Find them with the Archived filter.',
        destructive: true,
        submit: () =>
          ids.length === 1
            ? { action: 'archive', id: ids[0] }
            : { action: 'bulk', ids, op: 'archive', value: '' },
      }),
    escalate: (id: string) =>
      show({
        title: 'Escalate ' + id,
        data: { level: escalationLevels[1], agent: 'Automatic', reason: '' },
        choices: {
          level: escalationLevels,
          agent: ['Automatic', ...agents.filter((a) => a.level > 1).map((a) => a.name)],
        },
        submit: (d) => ({
          action: 'escalate',
          id,
          level: escalationLevels.indexOf(d.level as never) + 1,
          agentId: idOf(d.agent),
          reason: String(d.reason),
        }),
      }),
    merge: (id: string) =>
      show({
        title: 'Merge ' + id + ' into another ticket',
        description: `${id} is cancelled and its conversation moves to the ticket you keep. Both need the same requester.`,
        destructive: true,
        data: { keepTicket: '' },
        submit: (d) => ({ action: 'merge', targetId: String(d.keepTicket).trim(), ids: [id] }),
      }),
    mergeSelected: (ids: string[]) =>
      show({
        title: 'Merge ' + ids.length + ' tickets',
        description:
          'The other tickets are cancelled and their conversations move to the one you keep.',
        destructive: true,
        data: { keepTicket: ids[0] },
        choices: { keepTicket: ids },
        submit: (d) => ({
          action: 'merge',
          targetId: String(d.keepTicket),
          ids: ids.filter((x) => x !== d.keepTicket),
        }),
      }),
  };
}
