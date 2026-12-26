import { useQueryClient } from '@tanstack/react-query';
import { useState, version as reactVersion } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { env } from '@/config/env';
import { apiRequest } from '@/services/api/client';
import { downloadBlob } from '@/modules/admin/audit-logs/utils/export';
import { Load, Panel, Table } from '../ui';

type Info = { groups: number; storageBytes: number; datasets: { id: string; label: string; present: boolean; records: number }[] };
const checks = ['settings', 'audit/overview', 'dashboard/summary', 'products', 'auth/me/permissions'];

export default function System() {
  const client = useQueryClient();
  const [health, setHealth] = useState<{ id: string; cells: string[] }[]>([]);
  async function check() {
    setHealth(await Promise.all(checks.map(async (path) => {
      const start = performance.now();
      const result = await apiRequest('/admin/' + path).then(() => 'Responded', (e: Error) => 'Failed: ' + e.message);
      return { id: path, cells: ['/admin/' + path, result, Math.round(performance.now() - start) + ' ms'] };
    })));
  }
  return (
    <>
      <PageHeader title="System Information" description="Only what this browser can actually measure. No server metrics exist." />
      <Load<Info> path="settings/system-information">
        {(info) => {
          const facts: [string, string][] = [
            ['Application', env.appName],
            ['Build mode', import.meta.env.MODE],
            ['Environment', env.workspaceLabel],
            ['React', reactVersion],
            ['Mock service', env.mockApi ? (navigator.serviceWorker?.controller ? 'Running' : 'Enabled, worker not controlling this tab') : 'Off'],
            ['Local persistence', navigator.cookieEnabled ? 'Available (localStorage)' : 'Blocked'],
            ['Storage used (estimate)', (info.storageBytes / 1024).toFixed(0) + ' KB of about 5 MB'],
            ['Configuration groups', String(info.groups)],
            ['Datasets present', String(info.datasets.filter((d) => d.present).length)],
            ['Language', navigator.language],
            ['Browser', navigator.userAgent],
            ['Service workers', 'serviceWorker' in navigator ? 'Supported' : 'Not supported'],
          ];
          return (
            <>
              <div className="sys-actions">
                <Button size="sm" variant="outline" onClick={() => void client.invalidateQueries({ queryKey: ['system'] })}>Refresh</Button>
                <Button size="sm" variant="outline" onClick={() => downloadBlob('diagnostics.json', JSON.stringify({ at: new Date().toISOString(), facts: Object.fromEntries(facts), datasets: info.datasets }, null, 2), 'application/json')}>Export diagnostics</Button>
                <Button size="sm" variant="outline" onClick={() => { client.removeQueries({ type: 'inactive' }); toast.success('Inactive query cache cleared'); }}>Clear query cache</Button>
                <Button size="sm" variant="outline" onClick={() => void check()}>Run mock health checks</Button>
              </div>
              <Panel title="Application"><Table columns={['Item', 'Value']} rows={facts.map(([k, v]) => ({ id: k, cells: [k, v] }))} /></Panel>
              {!!health.length && <Panel title="Mock service health"><Table columns={['Endpoint', 'Result', 'Time']} rows={health} /></Panel>}
              <Panel title="Mock datasets"><Table columns={['Dataset', 'Present', 'Records']} rows={info.datasets.map((d) => ({ id: d.id, cells: [d.label, d.present ? 'Yes' : 'Not created yet', d.records] }))} /></Panel>
            </>
          );
        }}
      </Load>
    </>
  );
}
