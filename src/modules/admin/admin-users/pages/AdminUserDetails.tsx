import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Avatar } from '@/components/common/Avatar';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import type { UserDetail } from '@/mocks/data/access-query';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { UserAccess } from '../../roles-permissions/components/UserAccess';
import { useAccessData } from '../../roles-permissions/hooks/use-access';
import { StatusDialog, statusActions, type StatusChange } from './StatusDialog';

export default function AdminUserDetails() {
  const { userId = '' } = useParams();
  const query = useAccessData<UserDetail>('users/' + userId);
  const canSuspend = useCan('users.admin.suspend');
  const [status, setStatus] = useState<StatusChange>();
  if (!query.data) return <Wait query={query} />;
  const { user, assignments } = query.data;
  return (
    <Page
      title={user.name}
      description={user.designation}
      actions={
        <>
          <Button asChild>
            <Link to={`/admin/admin-users/${user.id}/edit`}>Edit profile</Link>
          </Button>
          {canSuspend &&
            Object.entries(statusActions(user.status, (next) => setStatus({ id: user.id, name: user.name, next }))).map(
              ([label, run]) =>
                run && (
                  <Button key={label} variant="outline" onClick={run}>
                    {label}
                  </Button>
                ),
            )}
        </>
      }
    >
      <Panel title="Profile">
        <Avatar name={user.name} src={user.avatar} />
        <Facts
          data={{
            'Admin ID': user.id,
            Email: user.email,
            Phone: user.phone,
            Department: user.department,
            Designation: user.designation,
            Roles: assignments.filter((a) => a.state === 'Active').map((a) => a.roleName).join(', ') || 'No role',
            Status: user.status,
            'Last login': user.lastLoginAt.slice(0, 16).replace('T', ' ') || 'Never',
            Created: user.createdAt.slice(0, 10),
          }}
        />
      </Panel>
      <UserAccess userId={user.id} />
      {status && <StatusDialog change={status} close={() => setStatus(undefined)} />}
    </Page>
  );
}
