import { Info, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { TooltipLabel } from '@/components/ui/tooltip';
import type { ChartSpec, MetricValue } from '../types';
import { formatChange, formatValue } from '../utils/format';
import { Sparkline } from './charts';

/** The change is coloured by whether it is good for the business, and also shown as a word and an arrow. */
function Change({ m }: { m: MetricValue }) {
  if (m.change === null)
    return (
      <small className="ra-flat">
        {m.previous === null ? 'No comparison' : 'No change figure'}
      </small>
    );
  const up = m.change > 0;
  const flat = Math.abs(m.change) < 0.05;
  const good = flat || !m.good ? null : (up && m.good === 'up') || (!up && m.good === 'down');
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <small
      className={good === null ? 'ra-flat' : good ? 'ra-good' : 'ra-bad'}
      title={'Comparison period: ' + formatValue(m.previous, m.unit, m.decimals)}
    >
      <Icon size={13} aria-hidden /> {formatChange(m.change)}
      <span className="sr-only">{good === null ? '' : good ? ' (better)' : ' (worse)'}</span>
    </small>
  );
}
export function MetricCards({
  metrics,
  charts = [],
}: {
  metrics: MetricValue[];
  charts?: ChartSpec[];
}) {
  const trend = charts.find((c) => c.dated && c.type !== 'compare');
  return (
    <div className="cu-metrics ra-metrics">
      {metrics.map((m) => {
        const spark = trend?.series.some((s) => s.key === m.id)
          ? trend.data.map((d) => (d[m.id] as number | null) ?? null)
          : null;
        return (
          <div className="surface" key={m.id}>
            <span className="ra-label">
              {m.label}
              <TooltipLabel label={m.description + ' Formula: ' + m.formula}>
                <button type="button" className="ra-info" aria-label={'About ' + m.label}>
                  <Info size={13} />
                </button>
              </TooltipLabel>
            </span>
            <strong className={m.value === null ? 'ra-na' : ''}>
              {formatValue(m.value, m.unit, m.decimals)}
            </strong>
            <Change m={m} />
            {m.note && (
              <small className="ra-note" title={m.note}>
                {m.value === null ? 'Unavailable: ' : m.coverage < 0.999 ? 'Partial: ' : ''}
                {m.note}
              </small>
            )}
            {spark && <Sparkline values={spark} />}
          </div>
        );
      })}
    </div>
  );
}
