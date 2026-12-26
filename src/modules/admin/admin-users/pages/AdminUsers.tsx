import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import { Page, Table } from '../../customers/shared/UI';
import { AssignDialog } from '../../roles-permissions/components/AssignDialog';
import { source } from '../../roles-permissions/services/access';
import { StatusDialog, statusActions, type StatusChange } from './StatusDialog';

export default function AdminUsers() {
  const nav = useNavigate();
  const canUpdate = useCan('users.admin.update');
  const canSuspend = useCan('users.admin.suspend');
  const canAssign = useCan('roles.assign');
  const [assign, setAssign] = useState<string>();
  const [status, setStatus] = useState<StatusChange>();
  return (
    <Page
      title="Admin users"
      description="Demo accounts. No invitation or password email is sent, and a new account has no access until a role is assigned."
      actions={
        <Button asChild>
          <Link to="/admin/admin-users/create">Create admin user</Link>
        </Button>
      }
    >
      <Table
        resource="customers"
        source={source('users', 'users', 'Name, email, department or role')}
        filters={{ status: 'options', department: 'options', role: 'options' }}
        to={(r) => '/admin/admin-users/' + r.id}
        stats={false}
        columns
        actions={(r) => ({
          Edit: canUpdate && (() => nav(`/admin/admin-users/${r.id}/edit`)),
          'Assign roles': canAssign && (() => setAssign(r.id)),
          ...(canSuspend ? statusActions(r.context!.status, (next) => setStatus({ id: r.id, name: String(r.values.Name), next })) : {}),
        })}
      />
      {assign && <AssignDialog userIds={[assign]} close={() => setAssign(undefined)} />}
      {status && <StatusDialog change={status} close={() => setStatus(undefined)} />}
    </Page>
  );
}
