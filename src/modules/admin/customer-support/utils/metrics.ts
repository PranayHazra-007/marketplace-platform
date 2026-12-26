import { doneStatuses } from '../constants';
import type { AgentStats, SupportAgent, SupportStore, SupportTicket } from '../types';
import { breached } from './sla';

export const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const elapsed = (from: string, to: string) =>
  (new Date(to).getTime() - new Date(from).getTime()) / 60_000;
/** Time until the first staff reply. Tickets without a reply are left out. */
export const responseMinutes = (tickets: SupportTicket[]) =>
  average(
    tickets.filter((t) => t.firstResponseAt).map((t) => elapsed(t.createdAt, t.firstResponseAt)),
  );
const resolved = (t: SupportTicket) => Boolean(t.resolvedAt) && t.status !== 'Cancelled';
/** Time until resolution. Open and cancelled tickets are left out. */
export const resolutionMinutes = (tickets: SupportTicket[]) =>
  average(tickets.filter(resolved).map((t) => elapsed(t.createdAt, t.resolvedAt)));
/** Share of resolved tickets that met both targets. */
export const compliance = (tickets: SupportTicket[], now: string) => {
  const measured = tickets.filter((t) => resolved(t) && t.sla.resolutionDue);
  return measured.length
    ? (100 * measured.filter((t) => !breached(t, now)).length) / measured.length
    : null;
};
export const duration = (minutes: number | null) =>
  minutes === null
    ? 'No data'
    : minutes < 60
      ? Math.round(minutes) + ' min'
      : minutes < 1440
        ? (minutes / 60).toFixed(1) + ' h'
        : (minutes / 1440).toFixed(1) + ' d';
export const percent = (value: number | null) =>
  value === null ? 'No data' : value.toFixed(1) + '%';
export const score = (value: number | null) =>
  value === null ? 'No data' : value.toFixed(2) + ' / 5';

export const activeCount = (s: SupportStore, agentId: string) =>
  s.tickets.filter((t) => t.agentId === agentId && !t.archived && !doneStatuses.includes(t.status))
    .length;
export const eligible = (s: SupportStore, a: SupportAgent) =>
  a.assignable && a.availability !== 'Offline' && activeCount(s, a.id) < a.capacity;

export function agentStats(s: SupportStore, a: SupportAgent, now: string): AgentStats {
  const mine = s.tickets.filter((t) => t.agentId === a.id);
  return {
    assigned: mine.length,
    active: activeCount(s, a.id),
    resolved: mine.filter(resolved).length,
    responseMinutes: responseMinutes(mine),
    resolutionMinutes: resolutionMinutes(mine),
    compliance: compliance(mine, now),
    satisfaction: average(s.satisfaction.filter((x) => x.agentId === a.id).map((x) => x.rating)),
    eligible: eligible(s, a),
  };
}
