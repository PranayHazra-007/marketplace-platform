import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { permissionMap } from '@/shared/access-control/constants/permissions';
import type { EffectivePermission } from '@/shared/access-control/types';
import type { UserDetail } from '@/mocks/data/access-query';
import { Modal, Panel, Wait } from '../../customers/shared/UI';
import { useAccessData, useOptions, useSend } from '../hooks/use-access';
import { root } from '../services/access';
import { AssignDialog } from './AssignDialog';
import { Confirm, ScopeFields } from './common';

type Assignment = UserDetail['assignments'][number];

export function EditAssignment({ assignment, close }: { assignment: Assignment; close: () => void }) {
  const options = useOptions();
  const save = useSend();
  const [scope, setScope] = useState(assignment.scope);
  const [expiresAt, setExpires] = useState(assignment.expiresAt.slice(0, 10));
  return (
    <Modal title={'Edit ' + assignment.roleName + ' assignment'} close={close}>
      {!options.data ? (
        <Wait query={options} />
      ) : (
        <>
          <label>
            Expires (blank means never)
            <input type="date" value={expiresAt} onChange={(e) => setExpires(e.target.value)} />
          </label>
          <ScopeFields value={scope} set={setScope} options={options.data} />
          <div className="dialog-actions">
            <Button
              disabled={save.isPending}
              onClick={() =>
                save.mutate(
                  { method: 'PATCH', path: 'role-assignments/' + assignment.id, body: { scope, expiresAt }, done: 'Assignment updated' },
                  { onSuccess: close },
                )
              }
            >
              Save
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function RemoveAssignment({ id, label, close }: { id: string; label: string; close: () => void }) {
  const remove = useSend();
  return (
    <Confirm
      title="Remove role?"
      message={`Remove ${label}. The admin loses every permission that only this role grants, immediately. If this is your own role you may lock yourself out.`}
      action="Remove role"
      destructive
      pending={remove.isPending}
      close={close}
      onConfirm={() =>
        remove.mutate({ method: 'DELETE', path: `role-assignments/${id}?confirm=1`, done: 'Role removed' }, { onSuccess: close })
      }
    />
  );
}

/** Roles, effective permissions and history of one admin. */
export function UserAccess({ userId }: { userId: string }) {
  const query = useAccessData<UserDetail>('users/' + userId);
  const effective = useAccessData<EffectivePermission[]>(`users/${userId}/effective-permissions`);
  const [assign, setAssign] = useState(false);
  const [edit, setEdit] = useState<Assignment>();
  const [remove, setRemove] = useState<Assignment>();
  const data = query.data;
  if (!data) return <Wait query={query} />;
  const modules = new Map<string, EffectivePermission[]>();
  for (const e of effective.data ?? []) {
    const module = permissionMap.get(e.key)!.module;
    modules.set(module, [...(modules.get(module) ?? []), e]);
  }
  return (
    <>
      <Panel title="Role assignments">
        <Button permission="roles.assign" onClick={() => setAssign(true)}>
          Assign roles
        </Button>
        <div className="cu-scroll">
          <table>
            <thead>
              <tr>
                {['Role', 'Status', 'Scope', 'From', 'Expires', 'Assigned by', 'Actions'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.assignments.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link className="cu-link" to={root + 'roles/' + a.roleId}>
                      {a.roleName}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={a.state} />
                  </td>
                  <td>{a.scopeLabel}</td>
                  <td>{a.startsAt.slice(0, 10)}</td>
                  <td>{a.expiresAt.slice(0, 10) || 'Never'}</td>
                  <td>{a.assignedBy}</td>
                  <td>
                    {a.state !== 'Removed' && (
                      <>
                        <Button permission="roles.assign" variant="outline" size="sm" onClick={() => setEdit(a)}>
                          Edit
                        </Button>{' '}
                        <Button permission="roles.assign" variant="ghost" size="sm" onClick={() => setRemove(a)}>
                          Remove
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!data.assignments.length && (
                <tr>
                  <td colSpan={7}>No roles assigned. This account has no access.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title={`Effective permissions (${effective.data?.length ?? '…'})`}>
        {data.user.status !== 'ACTIVE' && <p role="alert">The account is {data.user.status.toLowerCase()}, so every permission is denied.</p>}
        {[...modules].map(([module, list]) => (
          <details key={module}>
            <summary>
              {module} ({list.length})
            </summary>
            <ul>
              {list.map((e) => (
                <li key={e.key}>
                  <code>{e.key}</code> · from {e.roles.join(', ') || 'policy'} ·{' '}
                  {e.scopes.some((s) => s.type === 'all') ? 'all resources' : e.scopes.map((s) => s.type.replaceAll('_', ' ')).join(', ')}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </Panel>
      <Panel title="Access history">
        <ul>
          {data.history.map((e) => (
            <li key={e.id}>
              {e.at.slice(0, 16).replace('T', ' ')} · {e.type} by {e.actor} {e.next || e.previous}
            </li>
          ))}
        </ul>
        {!data.history.length && <p>No recorded changes.</p>}
      </Panel>
      {assign && <AssignDialog userIds={[userId]} close={() => setAssign(false)} />}
      {edit && <EditAssignment assignment={edit} close={() => setEdit(undefined)} />}
      {remove && <RemoveAssignment id={remove.id} label={`${remove.roleName} from ${data.user.name}`} close={() => setRemove(undefined)} />}
    </>
  );
}
