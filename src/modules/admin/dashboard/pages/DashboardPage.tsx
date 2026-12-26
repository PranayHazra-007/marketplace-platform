import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Download, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { env } from '@/config/env';
import { useProfile } from '@/modules/admin/profile/use-profile';
import { useAuthStore } from '@/stores/auth';
import { RevenueAndOrders, SupportingCharts } from '../components/AnalyticsCharts';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { OperationalOverview, Rankings } from '../components/OperationsPanels';
import { RecentOrders } from '../components/RecentOrders';
import { SummaryCards } from '../components/SummaryCards';
import type { DashboardRequest, DateRange } from '../types';
import { getPresetRange, type RangePreset } from '../utils/dates';
import { downloadReport } from '../utils/export-report';

export default function DashboardPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const { profile } = useProfile(user?.email);
  const [searchParams] = useSearchParams();
  const mock = env.mockApi ? searchParams.get('mock') : null;
  const [selection, setSelection] = useState({
    preset: 'last30' as RangePreset,
    range: getPresetRange('last30'),
  });
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const request: DashboardRequest = {
    ...selection.range,
    scenario: mock === 'empty' || mock === 'error' ? mock : undefined,
  };
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  async function refresh() {
    setRefreshing(true);
    try {
      await client.refetchQueries(
        {
          queryKey: ['admin', 'dashboard', request.from, request.to, request.scenario ?? 'normal'],
          type: 'active',
        },
        { throwOnError: true },
      );
      toast.success('Dashboard refreshed');
    } catch {
      toast.error('Some dashboard data could not be refreshed.');
    } finally {
      setRefreshing(false);
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await downloadReport(client, request);
      toast.success('Dashboard report downloaded');
    } catch {
      toast.error('The dashboard report could not be downloaded.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="dashboard">
      <PageHeader
        title="Dashboard"
        description={'Welcome back, ' + (profile?.name ?? user?.name ?? 'Admin') + '.'}
        meta={
          <span className="current-date">
            <CalendarDays />
            {dateLabel}
          </span>
        }
      >
        <DateRangeFilter
          preset={selection.preset}
          range={selection.range}
          onChange={(preset: RangePreset, range: DateRange) => setSelection({ preset, range })}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh dashboard"
          title="Refresh dashboard"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw className={refreshing ? 'spin' : undefined} />
        </Button>
        <Button permission="dashboard.export" disabled={exporting} onClick={() => void exportCsv()}>
          <Download />
          {exporting ? 'Exporting…' : 'Export report'}
        </Button>
      </PageHeader>
      <SummaryCards request={request} />
      <RevenueAndOrders request={request} />
      <RecentOrders request={request} />
      <SupportingCharts request={request} />
      <Rankings request={request} />
      <OperationalOverview request={request} />
    </div>
  );
}
