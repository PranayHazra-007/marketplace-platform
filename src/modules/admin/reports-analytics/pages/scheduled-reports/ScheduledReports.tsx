import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Page, Select } from '@/modules/admin/customers/shared/UI';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Confirm, ServerList, type ListColumn } from '../../components/ServerList';
import { root } from '../../constants';
import { useAction, useSchedules } from '../../hooks/use-analytics';
import { analytics, type ListQuery } from '../../services/analytics-api';
import type { ReportSchedule } from '../../types';
import { when } from '../../utils/saved';

export default function ScheduledReports() {
  const [query, setQuery] = useState<ListQuery>({ sort: 'nextRunAt', direction: 'asc' });
  const [ask, setAsk] = useState<ReportSchedule | null>(null);
  const [runs, setRuns] = useState<ReportSchedule | null>(null);
  const q = useSchedules(query);
  const op = useAction(
    ({ id, op }: { id: string; op: string }) => analytics.scheduleOp(id, op),
    'Schedule updated.',
  );
  const run = useAction(
    (id: string) => analytics.runSchedule(id),
    undefined,
    (r) =>
      r.run.status === 'Completed'
        ? toast.success('The report ran. The file is in Export History.')
        : toast.error('The run failed: ' + r.run.note),
  );
  const due = useAction(
    () => analytics.processDue(),
    undefined,
    (r) =>
      toast[r.ran ? 'success' : 'info'](
        r.ran ? r.ran + ' due schedule(s) ran.' : 'No schedule is due.',
      ),
  );
  const del = useAction(
    (id: string) => analytics.scheduleDelete(id),
    'Schedule deleted.',
    () => setAsk(null),
  );
  const names = q.data?.reportNames ?? {};
  const columns: ListColumn<ReportSchedule>[] = [
    {
      key: 'name',
      label: 'Schedule',
      sort: 'name',
      render: (s) => (
        <Link className="cu-link" to={root + 'scheduled/' + s.id + '/edit'}>
          {s.name}
        </Link>
      ),
    },
    { key: 'report', label: 'Report', render: (s) => names[s.reportId] ?? 'Deleted report' },
    {
      key: 'frequency',
      label: 'Frequency',
      sort: 'frequency',
      render: (s) => s.frequency + ' at ' + s.time,
    },
    { key: 'format', label: 'Format', render: (s) => s.format },
    {
      key: 'nextRunAt',
      label: 'Next run',
      sort: 'nextRunAt',
      render: (s) => (s.active ? when(s.nextRunAt) : '—'),
    },
    {
      key: 'last',
      label: 'Last run',
      render: (s) =>
        s.runs[0] ? (
          <span>
            {when(s.runs[0].at)} <StatusBadge status={s.runs[0].status} />
          </span>
        ) : (
          'Never'
        ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (s) => (
        <StatusBadge
          status={
            s.active
              ? 'Active'
              : s.frequency === 'One-time' && s.runs.length
                ? 'Completed'
                : 'Disabled'
          }
        />
      ),
    },
  ];
  return (
    <Page
      title="Scheduled Reports"
      description="Reports that are made again at a set time. This is a mock scheduler: a schedule runs only while the application is open, when you select Run due schedules or Run now. Nothing runs when the browser is closed, and no email is sent."
      actions={
        <>
          <Button variant="outline" disabled={due.isPending} onClick={() => due.mutate()}>
            {due.isPending
              ? 'Running…'
              : 'Run due schedules' + (q.data?.due ? ' (' + q.data.due + ')' : '')}
          </Button>
          <Button asChild>
            <Link to={root + 'scheduled/create'}>Schedule a report</Link>
          </Button>
        </>
      }
    >
      <ServerList
        data={q.data}
        error={q.error}
        fetching={q.isFetching}
        refetch={() => void q.refetch()}
        query={query}
        setQuery={setQuery}
        rowKey={(s) => s.id}
        columns={columns}
        placeholder="Schedule or report name"
        filters={
          <Select
            title="State"
            value={String(query.state ?? '')}
            options={[
              { id: 'active', name: 'Active' },
              { id: 'inactive', name: 'Disabled or finished' },
            ]}
            set={(v) => setQuery({ ...query, state: v, page: 1 })}
          />
        }
        empty={{
          title: 'No scheduled reports',
          description: 'Save a report, then schedule it to be exported at a set time.',
        }}
        actions={(s) => ({
          'Edit schedule': root + 'scheduled/' + s.id + '/edit',
          'Run now': () => run.mutate(s.id),
          'View run history': () => setRuns(s),
          ...(s.active
            ? {
                'Disable schedule': () => op.mutate({ id: s.id, op: 'disable' }),
                'Cancel schedule': () => op.mutate({ id: s.id, op: 'cancel' }),
              }
            : { 'Enable schedule': () => op.mutate({ id: s.id, op: 'enable' }) }),
          'Delete schedule': () => setAsk(s),
        })}
      />
      {runs && (
        <Confirm
          title={'Run history: ' + runs.name}
          text={
            runs.runs.length
              ? runs.runs
                  .slice(0, 10)
                  .map(
                    (r) =>
                      when(r.at) +
                      ' · ' +
                      r.status +
                      (r.manual ? ' (run now)' : '') +
                      ' · ' +
                      r.note,
                  )
                  .join('\n')
              : 'This schedule has not run yet.'
          }
          label="Close"
          close={() => setRuns(null)}
          onConfirm={() => setRuns(null)}
        />
      )}
      {ask && (
        <Confirm
          title="Delete schedule?"
          text={
            '"' +
            ask.name +
            '" and its run history will be deleted. Files already made stay in Export History.'
          }
          label="Delete"
          pending={del.isPending}
          close={() => setAsk(null)}
          onConfirm={() => del.mutate(ask.id)}
        />
      )}
    </Page>
  );
}
