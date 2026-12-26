import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import { Page, Table } from '../../../customers/shared/UI';
import { AssignDialog } from '../../components/AssignDialog';
import { Confirm } from '../../components/common';
import { useOptions, useSend } from '../../hooks/use-access';
import { root, source } from '../../services/access';

type Pending = { kind: 'disable' | 'archive' | 'delete'; id: string; name: string; users: number };

export default function RolesList() {
  const nav = useNavigate();
  const send = useSend();
  const options = useOptions();
  const canCreate = useCan('roles.create');
  const canUpdate = useCan('roles.update');
  const canDelete = useCan('roles.delete');
  const canAssign = useCan('roles.assign');
  const [assign, setAssign] = useState<string>();
  const [pending, setPending] = useState<Pending>();
  const [replacement, setReplacement] = useState('');
  const setStatus = (id: string, status: string, done: string) =>
    send.mutate({ method: 'PATCH', path: 'roles/' + id, body: { status, confirm: true }, done }, { onSuccess: () => setPending(undefined) });

  return (
    <Page
      title="All roles"
      description="System roles are protected templates. Duplicate one to customise it."
      actions={
        <Button asChild>
          <Link to={root + 'roles/create'}>Create role</Link>
        </Button>
      }
    >
      <Table
        resource="customers"
        source={source('roles', 'roles', 'Role name or key')}
        filters={{ type: 'options', status: 'options', module: 'options', minUsers: 'number', createdFrom: 'date', createdTo: 'date' }}
        to={(r) => root + 'roles/' + r.id}
        stats={false}
        columns
        actions={(r) => {
          const { type, status, isSuper } = r.context!;
          const custom = type === 'custom';
          const pend = (kind: Pending['kind']) => () =>
            setPending({ kind, id: r.id, name: String(r.values['Role name']), users: Number(r.values['Assigned users']) });
          return {
            'View permissions': () => nav(root + 'roles/' + r.id),
            Edit: canUpdate && custom && (() => nav(`${root}roles/${r.id}/edit`)),
            Duplicate:
              canCreate && !isSuper &&
              (() =>
                send.mutate(
                  { method: 'POST', path: `roles/${r.id}/duplicate`, done: 'Role duplicated' },
                  { onSuccess: ({ id }) => nav(`${root}roles/${id}/edit`) },
                )),
            'Assign users': canAssign && status === 'active' && (() => setAssign(r.id)),
            Activate: canUpdate && !isSuper && status !== 'active' && (() => setStatus(r.id, 'active', 'Role activated')),
            Deactivate: canUpdate && !isSuper && status === 'active' && pend('disable'),
            Archive: canUpdate && custom && status !== 'archived' && pend('archive'),
            Delete: canDelete && custom && pend('delete'),
          };
        }}
      />
      {assign && <AssignDialog roleIds={[assign]} close={() => setAssign(undefined)} />}
      {pending && (
        <Confirm
          title={{ disable: 'Deactivate', archive: 'Archive', delete: 'Delete' }[pending.kind] + ' ' + pending.name + '?'}
          message={
            pending.kind === 'delete'
              ? 'The role is permanently removed from this browser’s demo data.'
              : `${pending.users} assigned admin(s) are affected. Access from this role stops immediately.`
          }
          action={{ disable: 'Deactivate', archive: 'Archive', delete: 'Delete' }[pending.kind]}
          destructive
          pending={send.isPending}
          close={() => setPending(undefined)}
          onConfirm={() => {
            if (pending.kind === 'disable') setStatus(pending.id, 'disabled', 'Role deactivated');
            else if (pending.kind === 'archive') setStatus(pending.id, 'archived', 'Role archived');
            else
              send.mutate(
                { method: 'DELETE', path: `roles/${pending.id}?replacement=${replacement}`, done: 'Role deleted' },
                { onSuccess: () => setPending(undefined) },
              );
          }}
        >
          {pending.kind === 'delete' && pending.users > 0 && (
            <label>
              Move its {pending.users} assignment(s) to
              <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
                <option value="">Choose a role</option>
                {options.data?.roles
                  .filter((r) => r.id !== pending.id && r.status === 'active' && !r.isSuper)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </Confirm>
      )}
    </Page>
  );
}
