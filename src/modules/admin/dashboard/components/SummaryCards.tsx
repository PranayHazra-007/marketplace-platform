import { StatCard } from '@/components/common/StatCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { formatCurrency, formatNumber } from '@/utils/format';
import { metrics } from '../constants';
import { useDashboardSection } from '../hooks/use-dashboard';
import type { DashboardRequest } from '../types';

export function SummaryCards({ request }: { request: DashboardRequest }) {
  const summary = useDashboardSection('summary', request);
  if (summary.isPending)
    return (
      <section className="stat-grid" aria-label="Key performance indicators">
        {metrics.map(({ key, label }) => (
          <LoadingSkeleton key={key} className="stat-skeleton surface" label={'Loading ' + label} />
        ))}
      </section>
    );
  if (summary.isError)
    return (
      <div className="surface">
        <ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} />
      </div>
    );
  const data = summary.data.data;
  if (!data)
    return (
      <div className="surface">
        <EmptyState />
      </div>
    );

  return (
    <section className="stat-grid" aria-label="Key performance indicators">
      {metrics.map(({ key, label, icon, tone, currency }) => {
        const metric = data[key];
        const format = currency ? formatCurrency : formatNumber;
        const change = metric.previous
          ? ((metric.value - metric.previous) / metric.previous) * 100
          : metric.value
            ? null
            : 0;
        return (
          <StatCard
            key={key}
            label={
              metric.estimated!==undefined?label+' · '+formatCurrency(metric.estimated)+' estimated commission':metric.active === undefined
                ? label
                : label + ' ? ' + formatNumber(metric.active) + ' active'
            }
            icon={icon}
            tone={tone}
            value={format(metric.value)}
            previous={format(metric.previous)}
            change={change}
            trend={metric.trend}
            lowerIsBetter={key === 'pendingOrders' || key === 'refunds'}
          />
        );
      })}
    </section>
  );
}
