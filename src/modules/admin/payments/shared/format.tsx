import { StatusBadge } from '@/components/common/StatusBadge';
import { getPresetRange } from '../../dashboard/utils/dates';
import type { Row } from '../../customers/shared/contracts';

/** Rupees typed by an administrator. Returns NaN for more than two decimals, which validation rejects. */
export const toMinor = (rupees: number) => {
  const minor = Math.round(rupees * 100);
  return Math.abs(minor - rupees * 100) < 1e-6 ? minor : NaN;
};
export const rupees = (minor: number) => minor / 100;
export const recent = () => getPresetRange('last30');
export const orderLinks = (r: Row) => ({
  'View order': '/admin/orders/list/' + r.context?.order,
  'View customer': !!r.customerId && '/admin/customers/list/' + r.customerId,
});
export const when = (date: string) =>
  date.length > 10
    ? new Date(date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : date;

export const badge = (status: string) => <StatusBadge status={status} />;
