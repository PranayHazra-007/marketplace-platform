import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import type { Integration } from '@/shared/configuration/store';
import { Load, send, when } from '../ui';

export default function Integrations() {
  const allowed = useCan('settings.integrations.manage');
  const client = useQueryClient();
  const [open, setOpen] = useState('');
  const change = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled?: boolean }) =>
      enabled === undefined ? send<Integration>(`settings/integrations/${id}/test`, 'POST') : send<Integration>('settings/integrations/' + id, 'PATCH', { enabled }),
    onSuccess: async (i) => {
      toast.success(i.name + ': ' + i.connection);
      await client.invalidateQueries({ queryKey: ['system'] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="Integration Settings" description="All providers are mocks. Connection tests are simulated and contact nothing." />
      <p className="sys-note">API keys, webhook secrets and passwords are never collected here.</p>
      <Load<Integration[]> path="settings/integrations/list">
        {(items) => (
          <div className="sys-cards">
            {items.map((i) => (
              <article key={i.id} className="surface sys-panel">
                <h2>{i.name}</h2>
                <p className="muted">{i.provider} · Mock environment</p>
                <p>{i.enabled ? 'Enabled' : 'Disabled'} · {i.connection}<br /><small className="muted">Last simulated test: {when(i.testedAt)}</small></p>
                <div className="sys-actions">
                  <Button size="sm" variant="outline" disabled={!allowed || change.isPending} onClick={() => change.mutate({ id: i.id, enabled: !i.enabled })}>{i.enabled ? 'Disable' : 'Enable'}</Button>
                  <Button size="sm" variant="outline" disabled={!allowed || change.isPending} onClick={() => change.mutate({ id: i.id })}>Run simulated test</Button>
                  <Button size="sm" variant="ghost" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? '' : i.id)}>Configuration</Button>
                  <Button size="sm" variant="ghost" asChild><Link to={'/admin/audit-logs/activities?target=' + encodeURIComponent(i.name)}>Activity</Link></Button>
                </div>
                {open === i.id && (
                  <p className="muted">Category: {i.category}. Readiness: contract only. A backend must hold credentials and perform the real connection.</p>
                )}
              </article>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}
