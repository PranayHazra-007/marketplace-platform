import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Page } from '@/modules/admin/customers/shared/UI';
import { ExportMenu } from '../../components/ExportMenu';
import { ReportView } from '../../components/ReportView';
import { root } from '../../constants';
import { useCustomResult, useSavedOne } from '../../hooks/use-analytics';
import type { CustomReportConfig } from '../../types';
import '../../reports.css';

const none = {} as CustomReportConfig;
export default function CustomReportView() {
  const { reportId } = useParams();
  const saved = useSavedOne(reportId);
  const config = saved.data?.config ?? none;
  const q = useCustomResult(config, Boolean(saved.data?.config), false);
  if (saved.error)
    return <ErrorState message={saved.error.message} onRetry={() => void saved.refetch()} />;
  const r = saved.data;
  return (
    <Page
      title={r?.name ?? 'Custom report'}
      description={
        r?.description || 'A custom report. The figures are calculated again each time it opens.'
      }
      actions={
        r && (
          <>
            <ExportMenu result={q.data} kind="custom" config={config} reportId={r.id} />
            <Button variant="outline" asChild>
              <Link to={root + 'scheduled/create?report=' + r.id}>Schedule</Link>
            </Button>
            <Button asChild>
              <Link to={root + 'custom/' + r.id + '/edit'}>Edit</Link>
            </Button>
          </>
        )
      }
    >
      {q.error ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <LoadingSkeleton className="surface stat-skeleton" />
      ) : (
        <ReportView result={q.data} stale={q.isFetching} />
      )}
    </Page>
  );
}
