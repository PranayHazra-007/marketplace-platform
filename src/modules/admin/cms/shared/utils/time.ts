export { toIso, toLocal, when } from '../../../promotions/shared/format';
/** Whether `at` lies in the window. Empty ends are open. */
export const within = (at: string, from: string, to: string) =>
  (!from || from <= at) && (!to || at < to);
export const state = (at: string, from: string, to: string) =>
  from && at < from
    ? ('Not started' as const)
    : to && at >= to
      ? ('Expired' as const)
      : ('Visible' as const);
