import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { permissions, type PermissionKey } from '@/shared/access-control/constants/permissions';
import type { AccessDecision, ResourceType } from '@/shared/access-control/types';
import { Facts, Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { CheckList } from '../../components/common';
import { useOptions, useSend } from '../../hooks/use-access';
import { simulationSchema } from '../../schemas';

export default function Simulator() {
  const options = useOptions();
  const run = useSend<AccessDecision>();
  const [f, setF] = useState({ userId: '', module: '', permission: '', type: '', id: '', ownerId: '', at: '', roleIds: [] as string[] });
  const [error, setError] = useState('');
  const change = (patch: Partial<typeof f>) => {
    setF({ ...f, ...patch });
    setError('');
    run.reset();
  };
  if (!options.data) return <Wait query={options} />;
  const { users, roles, warehouses, sellers } = options.data;
  const resources = f.type === 'warehouse' ? warehouses : f.type === 'seller' ? sellers : null;

  function submit() {
    const parsed = simulationSchema.safeParse({
      userId: f.userId,
      permission: f.permission as PermissionKey,
      roleIds: f.roleIds.length ? f.roleIds : undefined,
      resource: f.type ? { type: f.type as ResourceType, id: f.id || undefined, ownerId: f.ownerId || undefined } : undefined,
      now: f.at ? new Date(f.at).toISOString() : undefined,
    });
    if (!parsed.success) return setError(!f.userId ? 'Choose an admin.' : 'Choose a permission.');
    run.mutate({ method: 'POST', path: 'access/simulate', body: parsed.data });
  }
  const list = (items: string[]) => items.join(', ') || 'None';
  const d = run.data;
  return (
    <Page title="Access simulator" description="Runs the same evaluator as real authorisation. It changes nothing and does not sign you in as anyone.">
      <Panel title="Request">
        <div className="cu-fields">
          <Select title="Admin user" empty="Choose an admin" value={f.userId} set={(userId) => change({ userId })} options={users} />
          <Select title="Module" value={f.module} set={(module) => change({ module, permission: '' })} options={[...new Set(permissions.map((p) => p.module))]} />
          <Select
            title="Permission"
            empty="Choose a permission"
            value={f.permission}
            set={(permission) => change({ permission })}
            options={permissions.filter((p) => !f.module || p.module === f.module).map((p) => ({ id: p.key, name: `${p.name} (${p.key})` }))}
          />
          <Select title="Resource type" empty="No specific record" value={f.type} set={(type) => change({ type, id: '' })} options={['warehouse', 'seller', 'ticket', 'record']} />
          {resources ? (
            <Select title="Resource" empty="Unknown" value={f.id} set={(id) => change({ id })} options={resources} />
          ) : (
            f.type && (
              <label>
                Resource ID
                <input value={f.id} onChange={(e) => change({ id: e.target.value })} />
              </label>
            )
          )}
          {f.type && (
            <Select title="Record owner" empty="Unknown" value={f.ownerId} set={(ownerId) => change({ ownerId })} options={users.map((u) => ({ id: u.supportAgentId ?? u.id, name: u.name }))} />
          )}
          <label>
            Evaluate at (blank means now)
            <input type="datetime-local" value={f.at} onChange={(e) => change({ at: e.target.value })} />
          </label>
        </div>
        <CheckList
          title="Simulate these roles instead of the admin’s assignments"
          options={roles.map((r) => ({ id: r.id, name: r.name, hint: r.status }))}
          value={f.roleIds}
          set={(roleIds) => change({ roleIds })}
        />
        {error && <p role="alert">{error}</p>}
        <Button disabled={run.isPending} onClick={submit}>
          Run simulation
        </Button>
      </Panel>
      {d && (
        <Panel title="Decision">
          <StatusBadge status={d.allowed ? 'Allow' : 'Denied'} />
          <p role="status">{d.reason}</p>
          <Facts
            data={{
              'Matching roles': list(d.matchedRoles),
              'Matching grants': list(d.matchedPermissions),
              'Resource scopes': list(d.applicableScopes.map((s) => s.type.replaceAll('_', ' ') + (s.ids.length ? ': ' + s.ids.join(' ') : ''))),
              'Matching policies': list(d.matchedPolicies),
              'Missing permissions': list(d.missingPermissions),
              'Expired assignments': list(d.expiredAssignments),
              'Inactive roles': list(d.inactiveRoles),
            }}
          />
        </Panel>
      )}
    </Page>
  );
}
