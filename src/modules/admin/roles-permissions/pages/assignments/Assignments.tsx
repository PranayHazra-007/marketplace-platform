import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { UserDetail } from '@/mocks/data/access-query';
import { Page, Table } from '../../../customers/shared/UI';
import { AssignDialog } from '../../components/AssignDialog';
import { EditAssignment, RemoveAssignment } from '../../components/UserAccess';
import { useAccessData } from '../../hooks/use-access';
import { root, source } from '../../services/access';

export default function Assignments() {
  const nav = useNavigate();
  const [assign, setAssign] = useState<string[]>();
  const [edit, setEdit] = useState<{ id: string; userId: string }>();
  const [remove, setRemove] = useState<{ id: string; label: string }>();
  const detail = useAccessData<UserDetail>('users/' + edit?.userId, Boolean(edit));
  const editing = detail.data?.assignments.find((a) => a.id === edit?.id);
  return (
    <Page title="Role assignment" description="One row per role held by an admin." actions={<Button onClick={() => setAssign([])}>Assign roles</Button>}>
      <Table
        resource="customers"
        source={source('assignments', 'role-assignments', 'Admin, role or scope')}
        filters={{ state: 'options', role: 'options', account: 'options' }}
        to={(r) => root + 'assignments/' + r.context!.userId}
        stats={false}
        columns
        actions={(r) => ({
          'View effective permissions': () => nav(root + 'assignments/' + r.context!.userId),
          'Assign more roles': () => setAssign([r.context!.userId]),
          'Edit scope or expiry': r.context!.state !== 'Removed' && (() => setEdit({ id: r.id, userId: r.context!.userId })),
          'Remove role':
            r.context!.state !== 'Removed' &&
            (() => setRemove({ id: r.id, label: `${r.values.Role} from ${r.values['Admin user']}` })),
        })}
      />
      {assign && <AssignDialog userIds={assign} close={() => setAssign(undefined)} />}
      {editing && <EditAssignment assignment={editing} close={() => setEdit(undefined)} />}
      {remove && <RemoveAssignment {...remove} close={() => setRemove(undefined)} />}
    </Page>
  );
}
