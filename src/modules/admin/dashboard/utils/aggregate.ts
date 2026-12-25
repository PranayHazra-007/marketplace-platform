import type { Aggregation, CustomerPoint, RevenuePoint } from '../types';
import { dayNumber, shiftDay } from './dates';

function bucketKey(date: string, mode: Aggregation) {
  if (mode === 'Monthly') return date.slice(0, 7) + '-01';
  if (mode === 'Weekly') return shiftDay(date, -(((dayNumber(date) + 3) % 7) + 7) % 7);
  return date;
}

export function aggregateRevenue(data: RevenuePoint[], mode: Aggregation): RevenuePoint[] {
  const buckets = new Map<string, RevenuePoint>();
  data.forEach((point) => {
    const date = bucketKey(point.date, mode);
    const current = buckets.get(date) ?? { date, gross: 0, revenue: 0, refunds: 0 };
    buckets.set(date, {
      date,
      gross: current.gross + point.gross,
      revenue: current.revenue + point.revenue,
      refunds: current.refunds + point.refunds,
    });
  });
  return [...buckets.values()];
}

export function aggregateCustomers(data: CustomerPoint[], mode: Aggregation): CustomerPoint[] {
  const buckets = new Map<string, CustomerPoint>();
  data.forEach((point) => {
    const date = bucketKey(point.date, mode);
    const current = buckets.get(date) ?? { date, newCustomers: 0, returningCustomers: 0 };
    buckets.set(date, {
      date,
      newCustomers: current.newCustomers + point.newCustomers,
      returningCustomers: current.returningCustomers + point.returningCustomers,
    });
  });
  return [...buckets.values()];
}
