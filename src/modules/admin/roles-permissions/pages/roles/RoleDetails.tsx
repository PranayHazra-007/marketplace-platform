import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { permissionKeys } from '@/shared/access-control/constants/permissions';
import type { RoleDetail } from '@/mocks/data/access-query';
import { Facts, Page, Panel, Wait } from '../../../customers/shared/UI';
import { AssignDialog } from '../../components/AssignDialog';
import { PermissionMatrix } from '../../components/PermissionMatrix';
import { useAccessData, useSend } from '../../hooks/use-access';
import { root } from '../../services/access';

export default function RoleDetails() {
  const { roleId = '' } = useParams();
  const query = useAccessData<RoleDetail>('roles/' + roleId);
  const send = useSend();
  const nav = useNavigate();
  const [assign, setAssign] = useState(false);
  const data = query.data;
  if (!data) return <Wait query={query} />;
  const { role } = data;
  const keys = role.isSuper ? permissionKeys : role.permissions;
  return (
    <Page
      title={role.name}
      description={role.description}
      actions={
        <>
          {role.type === 'custom' && (
            <Button asChild>
              <Link to={`${root}roles/${role.id}/edit`}>Edit</Link>
            </Button>
          )}
          {!role.isSuper && (
            <Button
              permission="roles.create"
              variant="outline"
              onClick={() =>
                send.mutate(
                  { method: 'POST', path: `roles/${role.id}/duplicate`, done: 'Role duplicated' },
                  { onSuccess: ({ id }) => nav(`${root}roles/${id}/edit`) },
                )
              }
            >
              Duplicate
            </Button>
          )}
          {role.status === 'active' && (
            <Button permission="roles.assign" variant="outline" onClick={() => setAssign(true)}>
              Assign users
            </Button>
          )}
        </>
      }
    >
      <Panel title="Overview">
        <StatusBadge status={role.status === 'active' ? 'Active' : role.status === 'disabled' ? 'Disabled' : 'Archived'} />
        {role.isSuper && <p>Protected: always holds every permission, cannot be changed, and access policies do not apply to it.</p>}
        {role.type === 'system' && !role.isSuper && <p>Protected system template. Permissions cannot be edited; duplicate it to customise.</p>}
        <Facts
          data={{
            'Role key': role.key,
            'Role type': role.type,
            Privilege: data.privilege,
            Permissions: data.permissionCount,
            'Assigned users': data.assignments.filter((a) => a.state === 'Active').length,
            'Created by': role.createdBy,
            Created: role.createdAt.slice(0, 10),
            Updated: role.updatedAt.slice(0, 10),
          }}
        />
      </Panel>
      <Panel title="Assigned admins and resource scopes">
        <div className="cu-scroll">
          <table>
            <thead>
              <tr>
                <th>Admin</th>
                <th>Status</th>
                <th>Scope</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {data.assignments.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link className="cu-link" to={'/admin/admin-users/' + a.userId}>
                      {a.userName}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={a.state} />
                  </td>
                  <td>{a.scopeLabel}</td>
                  <td>{a.expiresAt.slice(0, 10) || 'Never'}</td>
                </tr>
              ))}
              {!data.assignments.length && (
                <tr>
                  <td colSpan={4}>Nobody holds this role.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Permission matrix">
        <PermissionMatrix value={keys} />
      </Panel>
      <Panel title="Role activity and permission changes">
        <ul>
          {data.history.map((e) => (
            <li key={e.id}>
              {e.at.slice(0, 16).replace('T', ' ')} · {e.type} by {e.actor}
              {e.next && <> · now: {e.next}</>}
              {e.previous && <> · was: {e.previous}</>}
            </li>
          ))}
        </ul>
        {!data.history.length && <p>No recorded changes.</p>}
      </Panel>
      {assign && <AssignDialog roleIds={[role.id]} close={() => setAssign(false)} />}
    </Page>
  );
}
