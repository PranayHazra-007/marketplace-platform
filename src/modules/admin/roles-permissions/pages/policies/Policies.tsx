import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { AccessPolicy } from '@/shared/access-control/types';
import { useCan } from '@/shared/access-control/hooks/store';
import { Modal, Page, Table } from '../../../customers/shared/UI';
import { Changes, Confirm } from '../../components/common';
import { useSend } from '../../hooks/use-access';
import { get, root, source } from '../../services/access';

type Preview = { changes: { userId: string; name: string; gained: string[]; lost: string[] }[] };

export default function Policies() {
  const nav = useNavigate();
  const manage = useCan('access-policies.manage');
  const send = useSend();
  const affected = useSend<Preview>();
  const [archive, setArchive] = useState<string>();

  const change = async (id: string, patch: Partial<AccessPolicy>, done: string) => {
    const policy = await get<AccessPolicy>('access-policies/' + id);
    send.mutate({ method: 'PATCH', path: 'access-policies/' + id, body: { ...policy, ...patch }, done });
  };
  const duplicate = async (id: string) => {
    const policy = await get<AccessPolicy>('access-policies/' + id);
    send.mutate({ method: 'POST', path: 'access-policies', body: { ...policy, name: policy.name + ' copy', status: 'disabled' }, done: 'Policy duplicated' });
  };
  /** Who this policy affects: compare access with it switched off and on. */
  const impact = async (id: string) => {
    const policy = await get<AccessPolicy>('access-policies/' + id);
    const other = policy.status === 'active' ? 'disabled' : 'active';
    affected.mutate({ method: 'PATCH', path: 'access-policies/' + id, body: { ...policy, status: other, preview: true } });
  };

  return (
    <Page
      title="Access policies"
      description="Deny policies override role grants. Allow policies add access for named roles or admins. Super Admin is never restricted."
      actions={
        <Button asChild>
          <Link to={root + 'policies/create'}>Create policy</Link>
        </Button>
      }
    >
      <Table
        resource="customers"
        source={source('policies', 'access-policies', 'Policy, target or permission')}
        filters={{ effect: 'options', status: 'options' }}
        stats={false}
        actions={(r) => ({
          Edit: manage && (() => nav(`${root}policies/${r.id}/edit`)),
          Enable: manage && r.context!.status === 'disabled' && (() => void change(r.id, { status: 'active' }, 'Policy enabled')),
          Disable: manage && r.context!.status === 'active' && (() => void change(r.id, { status: 'disabled' }, 'Policy disabled')),
          Duplicate: manage && (() => void duplicate(r.id)),
          'Affected admins': manage && r.context!.status !== 'archived' && (() => void impact(r.id)),
          Archive: manage && r.context!.status !== 'archived' && (() => setArchive(r.id)),
        })}
      />
      {affected.data && (
        <Modal title="Admins affected if this policy is switched" close={() => affected.reset()}>
          <p>Nothing was saved.</p>
          <Changes changes={affected.data.changes} />
        </Modal>
      )}
      {archive && (
        <Confirm
          title="Archive policy?"
          message="The policy stops applying immediately. Admins it restricted regain that access."
          action="Archive"
          destructive
          close={() => setArchive(undefined)}
          onConfirm={() =>
            send.mutate({ method: 'DELETE', path: 'access-policies/' + archive, done: 'Policy archived' }, { onSuccess: () => setArchive(undefined) })
          }
        />
      )}
    </Page>
  );
}
