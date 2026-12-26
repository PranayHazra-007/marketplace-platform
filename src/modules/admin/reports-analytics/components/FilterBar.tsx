import { RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Panel, Select } from '@/modules/admin/customers/shared/UI';
import {
  comparisons,
  filterLabels,
  groupings,
  presets,
  type FilterKey,
  type Grouping,
  type Preset,
  type CompareMode,
} from '../constants';
import type { ReportParams } from '../types';
import { validRange } from '../utils/dates';

type Props = {
  params: ReportParams;
  set: (p: Partial<ReportParams>) => void;
  reset: () => void;
  refresh: () => void;
  busy: boolean;
  available: FilterKey[];
  options: Partial<Record<FilterKey, string[]>>;
  dirty: boolean;
  /** A report with no time series has no grouping. */
  grouping?: boolean;
};
export function FilterBar({
  params,
  set,
  reset,
  refresh,
  busy,
  available,
  options,
  dirty,
  grouping = true,
}: Props) {
  const bad = params.preset === 'custom' && !validRange(params.range);
  const applied = Object.values(params.filters).filter(Boolean).length;
  const setFilter = (k: FilterKey, v: string) =>
    set({
      filters: { ...params.filters, ...(v ? { [k]: v } : {}), ...(v ? {} : { [k]: undefined }) },
    });
  return (
    <Panel>
      <div className="cu-line ra-filters">
        <Select
          title="Date range"
          empty=""
          value={params.preset}
          set={(v) => set({ preset: v as Preset })}
          options={presets.map(([id, name]) => ({ id, name }))}
        />
        {params.preset === 'custom' && (
          <>
            <label>
              From
              <input
                type="date"
                value={params.range.from}
                max={params.range.to}
                onChange={(e) =>
                  set({ range: { ...params.range, from: e.target.value }, preset: 'custom' })
                }
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={params.range.to}
                min={params.range.from}
                onChange={(e) =>
                  set({ range: { ...params.range, to: e.target.value }, preset: 'custom' })
                }
              />
            </label>
          </>
        )}
        <Select
          title="Compare with"
          empty=""
          value={params.compare.mode}
          set={(v) => set({ compare: { mode: v as CompareMode } })}
          options={comparisons.map(([id, name]) => ({ id, name }))}
        />
        {params.compare.mode === 'custom' && (
          <>
            <label>
              Comparison from
              <input
                type="date"
                value={params.compare.from ?? ''}
                onChange={(e) => set({ compare: { ...params.compare, from: e.target.value } })}
              />
            </label>
            <label>
              Comparison to
              <input
                type="date"
                value={params.compare.to ?? ''}
                onChange={(e) => set({ compare: { ...params.compare, to: e.target.value } })}
              />
            </label>
          </>
        )}
        {grouping && (
          <Select
            title="Group by"
            empty=""
            value={params.grouping}
            set={(v) => set({ grouping: v as Grouping })}
            options={groupings.map(([id, name]) => ({ id, name }))}
          />
        )}
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh"
          onClick={refresh}
          disabled={busy}
        >
          <RefreshCw className={busy ? 'ra-spin' : undefined} />
        </Button>
        <Button variant="ghost" onClick={reset} disabled={!dirty}>
          <RotateCcw /> Reset
        </Button>
      </div>
      {bad && (
        <p role="alert" className="ra-error">
          The start date must not be after the end date.
        </p>
      )}
      {available.length > 0 && (
        <details>
          <summary>Filters · {applied} applied</summary>
          <div className="cu-fields">
            {available.map((k) => (
              <Select
                key={k}
                title={filterLabels[k]}
                value={params.filters[k]}
                options={options[k] ?? []}
                set={(v) => setFilter(k, v)}
              />
            ))}
          </div>
        </details>
      )}
    </Panel>
  );
}
