import { AlertTriangle, Database } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Panel } from '@/modules/admin/customers/shared/UI';
import type { ReportResult } from '../types';
import { ChartView } from './charts';
import { DataTable } from './DataTable';
import { MetricCards } from './MetricCards';

/** The results of one report: figures, charts, tables and what the data cannot say. */
export function ReportView({ result, stale }: { result: ReportResult; stale?: boolean }) {
  const partial = result.metrics.filter((m) => m.value === null).length;
  return (
    <div className="cu ra-view" aria-busy={stale}>
      <p className="ra-source" role="status">
        <Database size={14} aria-hidden /> {result.records.toLocaleString('en-IN')} records in the
        period
        {partial > 0 && (
          <>
            {' '}
            · {partial} of {result.metrics.length} figures unavailable
          </>
        )}
        {' · '}Updated{' '}
        {new Date(result.generatedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
      </p>
      {result.metrics.length > 0 && <MetricCards metrics={result.metrics} charts={result.charts} />}
      {result.charts.length > 0 && (
        <div className="cu-pair">
          {result.charts.map((c) => (
            <Panel key={c.id} title={c.title}>
              {c.description && <p>{c.description}</p>}
              <ChartView chart={c} />
            </Panel>
          ))}
        </div>
      )}
      {result.tables.map((t) => (
        <Panel key={t.id} title={t.title}>
          {t.note && <p>{t.note}</p>}
          <DataTable columns={t.columns} rows={t.rows} shade={t.id === 'cohorts'} />
          {t.id === 'alerts' && t.rows.length === 0 && null}
        </Panel>
      ))}
      {result.notes.length > 0 && (
        <Panel title="About this data">
          <ul className="ra-notes">
            {result.notes.map((n) => (
              <li key={n}>
                <AlertTriangle size={14} aria-hidden /> <span>{n}</span>
              </li>
            ))}
            <li>
              <Database size={14} aria-hidden /> <span>{result.simulated}</span>
            </li>
          </ul>
          <Link className="cu-link" to="/admin/reports/export-history">
            Export history
          </Link>
        </Panel>
      )}
    </div>
  );
}
