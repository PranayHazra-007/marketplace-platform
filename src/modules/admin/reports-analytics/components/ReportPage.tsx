import { useEffect } from 'react';
import { Page } from '@/modules/admin/customers/shared/UI';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { defOf } from '../constants/reports';
import { useDebounced, useReportParams } from '../hooks/use-report-params';
import { useReport, useSavedOne } from '../hooks/use-analytics';
import { useSearchParams } from 'react-router-dom';
import { ExportMenu } from './ExportMenu';
import { FilterBar } from './FilterBar';
import { ReportView } from './ReportView';
import { SaveReportDialog } from './SaveReportDialog';
import type { ReactNode } from 'react';
import type { ReportKind } from '../constants';
import '../reports.css';

/** The frame that every standard report shares: filters in the address, the figures and the actions. */
export function ReportPage({ kind, children }: { kind: ReportKind; children?: ReactNode }) {
  const def = defOf(kind)!;
  const { params, set, reset, dirty } = useReportParams();
  const settled = useDebounced(params);
  const q = useReport(kind, settled);
  const [sp] = useSearchParams();
  const saved = useSavedOne(sp.get('saved') ?? undefined);
  useEffect(() => {
    document.title = def.title + ' · Reports';
  }, [def.title]);
  const data = q.data;
  return (
    <Page
      title={def.title}
      description={def.description}
      actions={
        <>
          <ExportMenu result={data} kind={kind} reportId={saved.data?.id} />
          {saved.data && saved.data.kind === kind && (
            <SaveReportDialog
              key={saved.data.id}
              kind={kind}
              title={def.title}
              params={params}
              id={saved.data.id}
              name={saved.data.name}
              description={saved.data.description}
            />
          )}
          <SaveReportDialog kind={kind} title={def.title} params={params} />
        </>
      }
    >
      <FilterBar
        params={params}
        set={set}
        reset={reset}
        dirty={dirty}
        refresh={() => void q.refetch()}
        busy={q.isFetching}
        available={data?.filtersAvailable ?? []}
        options={data?.options ?? {}}
      />
      {q.error && !data ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : !data ? (
        <LoadingSkeleton className="surface stat-skeleton" />
      ) : (
        <>
          {q.error && (
            <p role="alert" className="ra-error">
              {q.error.message}
            </p>
          )}
          <ReportView result={data} stale={q.isFetching || settled !== params} />
          {children}
        </>
      )}
    </Page>
  );
}
