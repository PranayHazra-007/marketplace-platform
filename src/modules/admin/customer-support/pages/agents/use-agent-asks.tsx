import { availabilities } from '../../constants';
import { useOptions } from '../../hooks/use-support';
import { useTicketAsks } from '../../components/use-ticket-asks';
import type { AvailabilityStatus } from '../../types';

export function useAgentAsks() {
  const asks = useTicketAsks();
  const settings = useOptions().data?.settings;
  const teams = settings?.teams ?? [];
  return {
    dialog: asks.dialog,
    edit: (id: string) => {
      const a = asks.agents.find((x) => x.id === id);
      if (!a) return;
      asks.show({
        title: 'Update ' + a.name,
        data: {
          team: teams.find((t) => t.id === a.teamId)?.name ?? '',
          level: String(a.level),
          availability: a.availability,
          assignable: a.assignable,
          capacity: a.capacity,
        },
        choices: {
          team: teams.map((t) => t.name),
          level: ['1', '2', '3', '4'],
          availability: availabilities,
        },
        submit: (d) => ({
          action: 'agent',
          id,
          data: {
            teamId: teams.find((t) => t.name === d.team)?.id ?? '',
            level: Number(d.level),
            availability: d.availability as AvailabilityStatus,
            assignable: Boolean(d.assignable),
            capacity: Number(d.capacity),
          },
        }),
      });
    },
    transfer: (id: string) => {
      const others = asks.agents.filter((a) => a.id !== id && a.eligible);
      asks.show({
        title: 'Transfer all active tickets',
        data: { agent: others[0]?.name ?? '' },
        choices: { agent: others.map((a) => a.name) },
        submit: (d) => ({
          action: 'transfer',
          id,
          toId: others.find((a) => a.name === d.agent)?.id ?? '',
        }),
      });
    },
    give: (id: string, tickets: string[]) =>
      asks.show({
        title: 'Assign an unassigned ticket',
        data: { ticket: tickets[0] ?? '' },
        choices: { ticket: tickets },
        submit: (d) => ({ action: 'assign', id: String(d.ticket), agentId: id }),
      }),
  };
}
