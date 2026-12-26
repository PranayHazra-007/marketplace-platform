import { doneStatuses } from '../constants';
import type { SLAPolicy, SLAStatus, SupportSettings, SupportTicket } from '../types';

type Hours = Pick<SupportSettings, 'dayStart' | 'dayEnd' | 'workingDays'>;
const MIN = 60_000;

/** The working window of the calendar day that holds `date`, in local time. */
function window(date: Date, h: Hours): [number, number] | null {
  if (!h.workingDays.includes(date.getDay())) return null;
  const at = (value: string) => {
    const [hours, minutes] = value.split(':').map(Number);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes).getTime();
  };
  return [at(h.dayStart), at(h.dayEnd)];
}
const nextDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

export function addMinutes(from: string, minutes: number, business: boolean, h: Hours): string {
  let t = new Date(from).getTime();
  if (!business) return new Date(t + minutes * MIN).toISOString();
  let left = minutes * MIN;
  for (;;) {
    const w = window(new Date(t), h);
    if (w && t < w[1]) {
      const start = Math.max(t, w[0]);
      if (start + left <= w[1]) return new Date(start + left).toISOString();
      left -= w[1] - start;
    }
    t = nextDay(t);
  }
}

export function minutesBetween(from: string, to: string, business: boolean, h: Hours): number {
  let t = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (end <= t) return 0;
  if (!business) return (end - t) / MIN;
  let total = 0;
  while (t < end) {
    const w = window(new Date(t), h);
    if (w) total += Math.max(0, Math.min(end, w[1]) - Math.max(t, w[0]));
    t = nextDay(t);
  }
  return total / MIN;
}

/** The most specific active policy: one for the category beats one for every category. */
export const policyFor = (policies: SLAPolicy[], priority: string, category: string) =>
  policies.find((p) => p.active && p.priority === priority && p.category === category) ??
  policies.find((p) => p.active && p.priority === priority && !p.category);

export function deadlines(policy: SLAPolicy | undefined, startedAt: string, h: Hours) {
  const due = (minutes?: number) =>
    minutes ? addMinutes(startedAt, minutes, policy!.businessHours, h) : '';
  return {
    policyId: policy?.id ?? '',
    startedAt,
    responseDue: due(policy?.responseMinutes),
    resolutionDue: due(policy?.resolutionMinutes),
    pausedAt: '',
  };
}

/** True when a target was missed, whether or not the ticket is finished. */
export function breached(t: SupportTicket, now: string): boolean {
  const { responseDue, resolutionDue, pausedAt } = t.sla;
  if (!resolutionDue) return false;
  const stop = pausedAt || now;
  return (
    (t.firstResponseAt || t.resolvedAt || stop) > responseDue ||
    (t.resolvedAt || t.closedAt || stop) > resolutionDue
  );
}

export function slaStatus(
  t: SupportTicket,
  policy: SLAPolicy | undefined,
  now: string,
  h: Hours,
): SLAStatus {
  if (doneStatuses.includes(t.status)) return 'Completed';
  if (!policy || !t.sla.resolutionDue) return 'Within SLA';
  if (t.sla.pausedAt) return 'Paused';
  if (breached(t, now)) return 'Breached';
  const due = t.firstResponseAt ? t.sla.resolutionDue : t.sla.responseDue;
  const total = minutesBetween(t.sla.startedAt, due, policy.businessHours, h);
  const left = minutesBetween(now, due, policy.businessHours, h);
  return total && ((total - left) / total) * 100 >= policy.warnPercent
    ? 'Approaching Deadline'
    : 'Within SLA';
}
