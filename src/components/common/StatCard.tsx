import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  icon: Icon,
  tone,
  value,
  previous,
  trend,
  change,
  lowerIsBetter = false,
}: {
  label: string;
  icon: LucideIcon;
  tone: string;
  value: string;
  previous: string;
  trend: number[];
  change: number | null;
  lowerIsBetter?: boolean;
}) {
  const min = Math.min(...trend);
  const max = Math.max(...trend);
  const points = trend
    .map((item, index) =>
      [
        2 + (index / Math.max(1, trend.length - 1)) * 60,
        max === min ? 14 : 24 - ((item - min) / (max - min)) * 21,
      ].join(','),
    )
    .join(' ');
  const direction =
    change === null || change === 0 ? 'neutral' : change < 0 === lowerIsBetter ? 'green' : 'rose';
  const TrendIcon =
    change === null || change === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <article className="surface stat-card">
      <div className="stat-top">
        <span className={'stat-icon tone-' + tone}>
          <Icon />
        </span>
        <h2>{label}</h2>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-comparison">
        <span
          className={cn('stat-trend', 'tone-' + direction)}
          title={'Previous period: ' + previous}
        >
          <TrendIcon />{' '}
          {change === null ? 'New' : (change > 0 ? '+' : '') + change.toFixed(1) + '%'}
        </span>
        <span title={'Previous period: ' + previous}>vs. previous period</span>
      </div>
      {trend.length > 1 && (
        <svg className={cn('sparkline', 'spark-' + tone)} viewBox="0 0 64 28" aria-hidden="true">
          <polyline
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </article>
  );
}
