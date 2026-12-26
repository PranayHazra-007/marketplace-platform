import { useState } from 'react';
import type { AdminAccountStatus } from '@/shared/access-control/types';
import { Confirm } from '../../roles-permissions/components/common';
import { useSend } from '../../roles-permissions/hooks/use-access';

export type StatusChange = { id: string; name: string; next: AdminAccountStatus };
const verbs = { ACTIVE: 'Enable', INACTIVE: 'Disable', SUSPENDED: 'Suspend' } as const;

// eslint-disable-next-line react-refresh/only-export-components
export function statusActions(current: string, choose: (next: AdminAccountStatus) => void) {
  return {
    Enable: current === 'INACTIVE' && (() => choose('ACTIVE')),
    Restore: current === 'SUSPENDED' && (() => choose('ACTIVE')),
    Disable: current === 'ACTIVE' && (() => choose('INACTIVE')),
    Suspend: current === 'ACTIVE' && (() => choose('SUSPENDED')),
  };
}

export function StatusDialog({ change, close }: { change: StatusChange; close: () => void }) {
  const [reason, setReason] = useState('');
  const save = useSend();
  return (
    <Confirm
      title={`${verbs[change.next]} ${change.name}?`}
      message={change.next === 'ACTIVE' ? 'The account regains the access of its current roles.' : 'The account is signed out and refused until it is restored.'}
      action={verbs[change.next]}
      destructive={change.next !== 'ACTIVE'}
      pending={save.isPending || reason.trim().length < 3}
      close={close}
      onConfirm={() =>
        save.mutate(
          { method: 'PATCH', path: `users/${change.id}/status`, body: { status: change.next, reason }, done: 'Account updated' },
          { onSuccess: close },
        )
      }
    >
      <label>
        Reason
        <input value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Confirm>
  );
}
