import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Page, Panel, Select } from '@/modules/admin/customers/shared/UI';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { ExportMenu } from '../../components/ExportMenu';
import { ReportView } from '../../components/ReportView';
import {
  groupings,
  presets,
  root,
  visualizations,
  type Grouping,
  type Preset,
} from '../../constants';
import { datasets } from '../../constants/registry';
import { useAction, useCustomResult, useSavedOne } from '../../hooks/use-analytics';
import { useDebounced } from '../../hooks/use-report-params';
import { analytics } from '../../services/analytics-api';
import { savedInput } from '../../schemas';
import type { CustomCondition, CustomReportConfig } from '../../types';
import {
  emptyConfig,
  maxDimensions,
  maxMetrics,
  operatorLabels,
  operatorsFor,
  validateConfig,
} from '../../utils/custom';
import '../../reports.css';

const steps = [
  'Data source',
  'Dimensions',
  'Metrics',
  'Filters',
  'Visualization',
  'Configuration',
  'Preview and save',
];
const vizNote: Record<string, string> = {
  table: 'Rows and columns. Works with anything.',
  line: 'A trend. Needs a date as the first dimension.',
  area: 'A trend with the area filled. Needs a date as the first dimension.',
  bar: 'Compares groups. Needs at least one dimension.',
  pie: 'Parts of a whole. One dimension and one metric.',
  donut: 'Parts of a whole. One dimension and one metric.',
  cards: 'Totals only. No dimensions.',
};
export default function CustomReportBuilder() {
  const { reportId } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const source = useSavedOne(reportId ?? sp.get('from') ?? undefined);
  const [config, setConfig] = useState<CustomReportConfig>(emptyConfig);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const done = useRef(false);
  useEffect(() => {
    const r = source.data;
    if (r?.config) {
      setConfig(r.config);
      if (reportId) {
        setName(r.name);
        setDescription(r.description);
      }
    }
  }, [source.data, reportId]);
  const ds = datasets.find((d) => d.id === config.dataset)!;
  const errors = useMemo(() => validateConfig(config, todayKey()), [config]);
  const settled = useDebounced(config, 400);
  const preview = useCustomResult(settled, step === 6 && errors.length === 0);
  const save = useAction(
    () => {
      const body = savedInput.parse({
        id: reportId ?? '',
        name,
        description,
        kind: 'custom',
        params: null,
        config,
      });
      return reportId ? analytics.update(reportId, body) : analytics.save(body);
    },
    reportId ? 'Custom report updated.' : 'Custom report saved.',
    (r) => {
      done.current = true;
      nav(root + 'custom/' + r.id);
    },
  );
  if (reportId && source.error)
    return <ErrorState message={source.error.message} onRetry={() => void source.refetch()} />;
  if (reportId && !source.data) return <LoadingSkeleton className="surface stat-skeleton" />;
  const change = (patch: Partial<CustomReportConfig>) => {
    setConfig({ ...config, ...patch });
    setDirty(true);
  };
  const toggle = (list: string[], id: string, max: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : list.length < max ? [...list, id] : list;
  const setSource = (id: string) => {
    setConfig({
      ...emptyConfig(),
      dataset: id as CustomReportConfig['dataset'],
      preset: config.preset,
      from: config.from,
      to: config.to,
    });
    setDirty(true);
  };
  const allowed = (v: string) =>
    v === 'table' ||
    (v === 'line' || v === 'area'
      ? ds.dimensions.find((d) => d.id === config.dimensions[0])?.kind === 'date'
      : v === 'bar'
        ? config.dimensions.length >= 1
        : v === 'cards'
          ? config.dimensions.length === 0
          : config.dimensions.length === 1 && config.metrics.length === 1);
  const keys = [...config.dimensions, ...config.metrics].map((k) => ({
    id: k,
    name:
      ds.dimensions.find((d) => d.id === k)?.label ??
      ds.metrics.find((m) => m.id === k)?.label ??
      k,
  }));
  const canNext = step === 2 ? config.metrics.length > 0 : true;
  function submit() {
    setError('');
    if (!name.trim()) return setError('Enter a name for the report.');
    save.mutate(undefined, { onError: (e) => setError(e.message) });
  }
  const setCond = (i: number, patch: Partial<CustomCondition>) =>
    change({ filters: config.filters.map((c, x) => (x === i ? { ...c, ...patch } : c)) });
  return (
    <Page
      title={reportId ? 'Edit custom report' : 'Create custom report'}
      description="Seven steps. Each step only offers what the chosen data source can answer."
    >
      <UnsavedWarning dirty={dirty} pending={save.isPending} committed={done} />
      <ol className="ra-steps" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <Panel title={steps[step]}>
        {step === 0 && (
          <div className="ra-choice">
            {datasets.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={config.dataset === d.id}
                onClick={() => setSource(d.id)}
              >
                <strong>{d.label}</strong>
                <small>
                  {d.description}
                  {d.snapshot ? ' Shows the current state.' : ''}
                </small>
              </button>
            ))}
          </div>
        )}
        {step === 1 && (
          <>
            <p>
              Group the figures by up to {maxDimensions} dimensions. Choose none for totals only.
            </p>
            <div className="ra-choice">
              {ds.dimensions.map((d) => (
                <label key={d.id} className="ra-card cu-check">
                  <input
                    type="checkbox"
                    checked={config.dimensions.includes(d.id)}
                    disabled={
                      !config.dimensions.includes(d.id) && config.dimensions.length >= maxDimensions
                    }
                    onChange={() =>
                      change({ dimensions: toggle(config.dimensions, d.id, maxDimensions) })
                    }
                  />
                  <span>
                    {d.label}
                    <small> {d.kind === 'date' ? ' (date)' : ''}</small>
                  </span>
                </label>
              ))}
            </div>
            {config.dimensions.some(
              (d) => ds.dimensions.find((x) => x.id === d)?.kind === 'date',
            ) && (
              <Select
                title="Group dates by"
                empty=""
                value={config.grouping}
                set={(v) => change({ grouping: v as Grouping })}
                options={groupings.map(([id, name]) => ({ id, name }))}
              />
            )}
          </>
        )}
        {step === 2 && (
          <>
            <p>Choose up to {maxMetrics} metrics. Each one is worked out with the formula shown.</p>
            <div className="ra-choice">
              {ds.metrics.map((m) => (
                <label key={m.id} className="ra-card cu-check">
                  <input
                    type="checkbox"
                    checked={config.metrics.includes(m.id)}
                    disabled={!config.metrics.includes(m.id) && config.metrics.length >= maxMetrics}
                    onChange={() => change({ metrics: toggle(config.metrics, m.id, maxMetrics) })}
                  />
                  <span>
                    {m.label}
                    <small> {m.formula}</small>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <p>
              Keep only the records that match every condition. Conditions use the dimensions of the
              data source.
            </p>
            {config.filters.map((c, i) => {
              const dim = ds.dimensions.find((d) => d.id === c.field) ?? ds.dimensions[0];
              const ops = operatorsFor(dim.kind);
              return (
                <div className="cu-line" key={i}>
                  <Select
                    title="Field"
                    empty=""
                    value={dim.id}
                    set={(v) => {
                      const k = ds.dimensions.find((d) => d.id === v)!.kind;
                      setCond(i, {
                        field: v,
                        op: operatorsFor(k)[0],
                        value: '',
                        value2: undefined,
                      });
                    }}
                    options={ds.dimensions.map((d) => ({ id: d.id, name: d.label }))}
                  />
                  <Select
                    title="Condition"
                    empty=""
                    value={ops.includes(c.op) ? c.op : ops[0]}
                    set={(v) => setCond(i, { op: v as CustomCondition['op'] })}
                    options={ops.map((o) => ({ id: o, name: operatorLabels[o] }))}
                  />
                  <label>
                    Value{c.op === 'in' ? ' (comma separated)' : ''}
                    <input
                      type={
                        dim.kind === 'date' && c.op !== 'in'
                          ? 'date'
                          : dim.kind === 'number' && c.op !== 'in'
                            ? 'number'
                            : 'text'
                      }
                      value={c.value}
                      onChange={(e) => setCond(i, { value: e.target.value })}
                    />
                  </label>
                  {c.op === 'between' && (
                    <label>
                      And
                      <input
                        type={
                          dim.kind === 'date' ? 'date' : dim.kind === 'number' ? 'number' : 'text'
                        }
                        value={c.value2 ?? ''}
                        onChange={(e) => setCond(i, { value2: e.target.value })}
                      />
                    </label>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => change({ filters: config.filters.filter((_, x) => x !== i) })}
                  >
                    Remove
                  </Button>
                </div>
              );
            })}
            <div>
              <Button
                variant="outline"
                disabled={config.filters.length >= 10}
                onClick={() =>
                  change({
                    filters: [
                      ...config.filters,
                      {
                        field: ds.dimensions[0].id,
                        op: operatorsFor(ds.dimensions[0].kind)[0],
                        value: '',
                      },
                    ],
                  })
                }
              >
                Add condition
              </Button>
            </div>
          </>
        )}
        {step === 4 && (
          <div className="ra-choice">
            {visualizations.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={config.visualization === v}
                disabled={!allowed(v)}
                onClick={() => change({ visualization: v })}
              >
                <strong style={{ textTransform: 'capitalize' }}>{v}</strong>
                <small>
                  {vizNote[v]}
                  {!allowed(v) ? ' Not available for your choices.' : ''}
                </small>
              </button>
            ))}
          </div>
        )}
        {step === 5 && (
          <div className="cu-fields">
            {!ds.snapshot && (
              <Select
                title="Date range"
                empty=""
                value={config.preset}
                set={(v) => change({ preset: v as Preset })}
                options={presets.map(([id, n]) => ({ id, name: n }))}
              />
            )}
            {!ds.snapshot && config.preset === 'custom' && (
              <>
                <label>
                  From
                  <input
                    type="date"
                    value={config.from}
                    onChange={(e) => change({ from: e.target.value })}
                  />
                </label>
                <label>
                  To
                  <input
                    type="date"
                    value={config.to}
                    onChange={(e) => change({ to: e.target.value })}
                  />
                </label>
              </>
            )}
            {ds.snapshot && (
              <p>This data source shows the current state, so there is no date range.</p>
            )}
            <Select
              title="Sort by"
              value={config.sort.key}
              set={(v) => change({ sort: { ...config.sort, key: v } })}
              options={keys}
              empty="Default"
            />
            <Select
              title="Order"
              empty=""
              value={config.sort.dir}
              set={(v) => change({ sort: { ...config.sort, dir: v as 'asc' | 'desc' } })}
              options={[
                { id: 'desc', name: 'Highest first' },
                { id: 'asc', name: 'Lowest first' },
              ]}
            />
            <label>
              Rows to show (1 to 500)
              <input
                type="number"
                min={1}
                max={500}
                value={config.limit}
                onChange={(e) => change({ limit: Math.round(e.target.valueAsNumber) || 0 })}
              />
            </label>
          </div>
        )}
        {step === 6 && (
          <>
            <div className="cu-fields">
              <label>
                Report name
                <input
                  value={name}
                  maxLength={80}
                  onChange={(e) => {
                    setName(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              <label>
                Description (optional)
                <input
                  value={description}
                  maxLength={300}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
            </div>
            {errors.length > 0 && (
              <ul role="alert" className="ra-error">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            {error && (
              <p role="alert" className="ra-error">
                {error}
              </p>
            )}
            {errors.length === 0 &&
              (preview.error ? (
                <ErrorState
                  message={preview.error.message}
                  onRetry={() => void preview.refetch()}
                />
              ) : !preview.data ? (
                <LoadingSkeleton className="surface stat-skeleton" />
              ) : (
                <>
                  <p>Preview shows the first 25 rows.</p>
                  <ReportView result={preview.data} stale={preview.isFetching} />
                </>
              ))}
          </>
        )}
        <div className="cu-line">
          <Button
            variant="outline"
            onClick={() => (step === 0 ? nav(root + 'custom') : setStep(step - 1))}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>
          {step < 6 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
              Next
            </Button>
          ) : (
            <>
              <ExportMenu result={preview.data} kind="custom" config={config} />
              <Button disabled={save.isPending || errors.length > 0} onClick={submit}>
                {save.isPending ? 'Saving…' : reportId ? 'Save changes' : 'Save report'}
              </Button>
            </>
          )}
          {step === 2 && !canNext && <span>Choose at least one metric.</span>}
        </div>
      </Panel>
    </Page>
  );
}
