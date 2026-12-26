import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ResourceScope } from '@/shared/access-control/types';
import { Modal, Wait } from '../../customers/shared/UI';
import { useOptions, useSend } from '../hooks/use-access';
import { assignmentSchema } from '../schemas';
import { Changes, CheckList, ScopeFields } from './common';

type Preview = { changes: { userId: string; name: string; gained: string[]; lost: string[] }[] };

export function AssignDialog({ userIds = [], roleIds = [], close }: { userIds?: string[]; roleIds?: string[]; close: () => void }) {
  const options = useOptions();
  const save = useSend<Preview>();
  const preview = useSend<Preview>();
  const [form, setForm] = useState({
    userIds,
    roleIds,
    mode: 'add' as 'add' | 'replace',
    scope: { type: 'all', ids: [] } as ResourceScope,
    startsAt: '',
    expiresAt: '',
    reason: '',
    confirm: false,
  });
  const [error, setError] = useState('');
  const change = (patch: Partial<typeof form>) => {
    setForm({ ...form, ...patch });
    setError('');
    preview.reset();
  };
  function submit(dryRun: boolean) {
    const parsed = assignmentSchema.safeParse({ ...form, preview: dryRun });
    if (!parsed.success) return setError(parsed.error.issues.map((i) => i.message).join(' '));
    const call = { method: 'POST' as const, path: 'role-assignments', body: parsed.data };
    if (dryRun) preview.mutate(call);
    else save.mutate({ ...call, done: 'Roles assigned' }, { onSuccess: close });
  }
  const data = options.data;
  return (
    <Modal title="Assign roles" close={close}>
      {!data ? (
        <Wait query={options} />
      ) : (
        <>
          <CheckList
            title="Admin users"
            options={data.users.map((u) => ({ id: u.id, name: u.name, hint: u.status === 'ACTIVE' ? u.email : u.status.toLowerCase() }))}
            value={form.userIds}
            set={(ids) => change({ userIds: ids })}
          />
          <CheckList
            title="Roles"
            options={data.roles.filter((r) => r.status === 'active').map((r) => ({ id: r.id, name: r.name, hint: r.type }))}
            value={form.roleIds}
            set={(ids) => change({ roleIds: ids })}
          />
          <div className="cu-fields">
            <label>
              How to apply
              <select value={form.mode} onChange={(e) => change({ mode: e.target.value as 'add' | 'replace' })}>
                <option value="add">Add to current roles</option>
                <option value="replace">Replace all current roles</option>
              </select>
            </label>
            <label>
              Valid from (blank means now)
              <input type="date" value={form.startsAt} onChange={(e) => change({ startsAt: e.target.value })} />
            </label>
            <label>
              Expires (blank means never)
              <input type="date" value={form.expiresAt} onChange={(e) => change({ expiresAt: e.target.value })} />
            </label>
            <label>
              Reason
              <input value={form.reason} onChange={(e) => change({ reason: e.target.value })} />
            </label>
          </div>
          <ScopeFields value={form.scope} set={(scope) => change({ scope })} options={data} />
          {form.mode === 'replace' && (
            <label className="cu-check">
              <input type="checkbox" checked={form.confirm} onChange={(e) => change({ confirm: e.target.checked })} />
              I understand replaced roles are removed, including my own if I selected myself.
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          {preview.data && <Changes changes={preview.data.changes} />}
          <div className="dialog-actions">
            <Button variant="outline" disabled={preview.isPending} onClick={() => submit(true)}>
              Preview changes
            </Button>
            <Button disabled={save.isPending} onClick={() => submit(false)}>
              Assign
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
