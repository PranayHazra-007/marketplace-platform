import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { useCan } from '@/shared/access-control/hooks/store';
import { Load, Panel, send, Table, when } from '../ui';

type CmsRef = { id: string; title: string; status: string; version: number; updatedAt: string; effective: string };
type Data = { pages: CmsRef[]; policies: { kind: string; audience: string; pageId: string; page: CmsRef | null }[] };

export default function Legal() {
  const allowed = useCan('settings.legal.manage');
  const client = useQueryClient();
  const link = useMutation({
    mutationFn: (input: { kind: string; pageId: string }) => send('settings/legal/policies', 'PATCH', input),
    onSuccess: async () => {
      toast.success('Policy reference saved');
      await client.invalidateQueries({ queryKey: ['system'] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="Legal & Policy Settings" description="Point each policy at a CMS page. Text, versions and publishing stay in the CMS." />
      <p className="sys-note">Nothing here is legal approval. Have each policy reviewed before relying on it.</p>
      <Load<Data> path="settings/legal/policies">
        {({ pages, policies }) => (
          <Panel title="Policy references">
            {!pages.length && <p className="muted">No CMS pages yet. <Link to="/admin/cms/pages">Create one in the CMS</Link>.</p>}
            <Table
              columns={['Policy', 'Linked CMS page', 'Version', 'Status', 'Published', 'Last updated', 'Audience', 'Actions']}
              rows={policies.map((p) => ({
                id: p.kind,
                cells: [p.kind,
                  <select aria-label={'CMS page for ' + p.kind} value={p.pageId} disabled={!allowed || link.isPending} onChange={(e) => link.mutate({ kind: p.kind, pageId: e.target.value })}>
                    <option value="">Not linked</option>
                    {pages.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>,
                  p.page?.version ?? '—', p.page?.status ?? 'Missing', when(p.page?.effective ?? ''), when(p.page?.updatedAt ?? ''), p.audience,
                  p.page ? <Link to={'/admin/cms/pages/' + p.page.id}>Preview and edit</Link> : <Link to="/admin/cms/pages">CMS pages</Link>],
              }))}
            />
          </Panel>
        )}
      </Load>
    </>
  );
}
