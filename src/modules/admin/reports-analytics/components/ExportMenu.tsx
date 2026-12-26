import { useState } from 'react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Download, FileSpreadsheet, FileText, Image, Table2, Loader2 } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { canExport, useAccessStore } from '@/shared/access-control/hooks/store';
import { exportFormats, type ExportFormat } from '../constants';
import { analytics, downloadExport } from '../services/analytics-api';
import type { CustomReportConfig, ReportParams, ReportResult } from '../types';
import { useQueryClient } from '@tanstack/react-query';

const icons: Record<ExportFormat, typeof Download> = {
  CSV: Table2,
  Excel: FileSpreadsheet,
  PDF: FileText,
  'Chart image': Image,
};
/** Makes a file of the report that is on the screen, from the same settings, and offers it for download. */
export function ExportMenu({
  result,
  kind,
  config,
  reportId = '',
}: {
  result?: ReportResult;
  kind: string;
  config?: CustomReportConfig;
  reportId?: string;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const { pathname } = useLocation();
  const allowed = useAccessStore((s) => canExport(s.me, pathname));
  const qc = useQueryClient();
  if (!allowed) return null;
  async function run(format: ExportFormat) {
    if (!result || busy) return;
    setBusy(format);
    try {
      const e = await analytics.createExport({
        reportId,
        name: result.title,
        kind,
        format,
        params: kind === 'custom' ? null : (result.params as ReportParams),
        config: kind === 'custom' ? config : null,
      });
      void qc.invalidateQueries({ queryKey: ['analytics', 'exports'] });
      if (e.status === 'Completed')
        toast.success(format + ' file is ready.', {
          action: {
            label: 'Download',
            onClick: () => void downloadExport(e).catch((x: Error) => toast.error(x.message)),
          },
        });
      else toast.error('The export failed: ' + (e.error || 'unknown error'));
      if (e.status === 'Completed') await downloadExport(e);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The export failed.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button variant="outline" disabled={!result || Boolean(busy)} aria-busy={Boolean(busy)}>
          {busy ? <Loader2 className="ra-spin" /> : <Download />}{' '}
          {busy ? 'Making ' + busy + ' file…' : 'Export'}
        </Button>
      </Dropdown.Trigger>
      <MenuContent>
        {exportFormats.map((f) => {
          const Icon = icons[f];
          return (
            <MenuItem
              key={f}
              disabled={f === 'Chart image' && !result?.charts.length}
              onSelect={() => void run(f)}
            >
              <Icon size={15} /> {f}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Dropdown.Root>
  );
}
