import { useState } from 'react';
import { toast } from 'sonner';
import { Page, Select } from '@/modules/admin/customers/shared/UI';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Confirm, ServerList, type ListColumn } from '../../components/ServerList';
import { exportFormats, exportRetentionDays, exportStatuses } from '../../constants';
import { useAction, useExports } from '../../hooks/use-analytics';
import { analytics, downloadExport, type ListQuery } from '../../services/analytics-api';
import type { ReportExport } from '../../types';
import { bytes, when } from '../../utils/saved';

export default function ExportHistory() {
  const [query, setQuery] = useState<ListQuery>({ sort: 'generatedAt', direction: 'desc' });
  const [ask, setAsk] = useState<ReportExport | null>(null);
  const q = useExports(query);
  const del = useAction(
    (id: string) => analytics.exportOp(id, 'delete'),
    'Export deleted.',
    () => setAsk(null),
  );
  const retry = useAction(
    (id: string) => analytics.exportOp(id, 'retry') as Promise<ReportExport>,
    undefined,
    (e) =>
      e.status === 'Completed'
        ? toast.success('The file was made again.')
        : toast.error('The export failed: ' + (e.error || 'unknown error')),
  );
  const columns: ListColumn<ReportExport>[] = [
    {
      key: 'reportName',
      label: 'Report',
      sort: 'reportName',
      render: (e) => (
        <span>
          {e.reportName}
          <br />
          <small>
            {e.id} · {e.reportType}
          </small>
        </span>
      ),
    },
    { key: 'format', label: 'Format', render: (e) => e.format },
    { key: 'params', label: 'Period', render: (e) => e.params || '—' },
    {
      key: 'records',
      label: 'Records',
      render: (e) =>
        e.status === 'Completed' || e.status === 'Expired'
          ? e.records.toLocaleString('en-IN')
          : '—',
    },
    { key: 'size', label: 'Size', sort: 'size', render: (e) => (e.size ? bytes(e.size) : '—') },
    { key: 'by', label: 'By', render: (e) => e.generatedBy },
    {
      key: 'generatedAt',
      label: 'Generated',
      sort: 'generatedAt',
      render: (e) => when(e.generatedAt),
    },
    {
      key: 'status',
      label: 'Status',
      sort: 'status',
      render: (e) => (
        <span>
          {e.status === 'Generating' ? (
            <StatusBadge status="Processing" />
          ) : (
            <StatusBadge status={e.status} />
          )}
          {e.error && (
            <>
              <br />
              <small>{e.error}</small>
            </>
          )}
        </span>
      ),
    },
  ];
  return (
    <Page
      title="Export History"
      description={
        'Files that were made from reports. A file is kept for ' +
        exportRetentionDays +
        ' days, then it expires. Files are stored in this browser.'
      }
    >
      <ServerList
        data={q.data}
        error={q.error}
        fetching={q.isFetching}
        refetch={() => void q.refetch()}
        query={query}
        setQuery={setQuery}
        rowKey={(e) => e.id}
        columns={columns}
        placeholder="Report name or export number"
        filters={
          <>
            <Select
              title="Status"
              value={String(query.status ?? '')}
              options={exportStatuses}
              set={(v) => setQuery({ ...query, status: v, page: 1 })}
            />
            <Select
              title="Format"
              value={String(query.format ?? '')}
              options={exportFormats}
              set={(v) => setQuery({ ...query, format: v, page: 1 })}
            />
          </>
        }
        empty={{
          title: 'No exports yet',
          description: 'Use Export on any report to make a CSV, Excel, PDF or chart image file.',
        }}
        actions={(e) => ({
          ...(e.status === 'Completed'
            ? {
                'Download file': () =>
                  void downloadExport(e).catch((x: Error) => toast.error(x.message)),
              }
            : {}),
          ...(e.status === 'Failed' || e.status === 'Expired'
            ? { 'Make again': () => retry.mutate(e.id) }
            : {}),
          'Delete export': e.status === 'Generating' ? false : () => setAsk(e),
        })}
      />
      {ask && (
        <Confirm
          title="Delete export?"
          text={
            'The file of "' +
            ask.reportName +
            '" (' +
            ask.format +
            ') will be removed from this browser. This cannot be undone.'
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
