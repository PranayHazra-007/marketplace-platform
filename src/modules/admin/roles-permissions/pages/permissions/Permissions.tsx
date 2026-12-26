import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { actionLabels, groups, permissions } from '@/shared/access-control/constants/permissions';
import type { PermissionUsage } from '@/mocks/data/access-query';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { useAccessData } from '../../hooks/use-access';
import { root } from '../../services/access';

const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

export default function Permissions() {
  const query = useAccessData<PermissionUsage[]>('permissions');
  const [f, set] = useState({ search: '', module: '', action: '', risk: '' });
  const [open, setOpen] = useState<string[]>(groups.slice(0, 2));
  const usage = new Map(query.data?.map((u) => [u.key, u]));
  const visible = permissions.filter(
    (p) =>
      (!f.search || `${p.key} ${p.name} ${p.description}`.toLowerCase().includes(f.search.toLowerCase())) &&
      (!f.module || p.module === f.module) &&
      (!f.action || p.action === f.action) &&
      (!f.risk || p.risk === f.risk),
  );
  return (
    <Page title="Permission management" description="The registry is fixed by what the application enforces. Combine permissions through roles.">
      <Panel>
        <div className="cu-fields">
          <label>
            Search
            <input type="search" value={f.search} onChange={(e) => set({ ...f, search: e.target.value })} />
          </label>
          <Select title="Module" value={f.module} set={(module) => set({ ...f, module })} options={[...new Set(permissions.map((p) => p.module))]} />
          <Select title="Action" value={f.action} set={(action) => set({ ...f, action })} options={Object.entries(actionLabels).map(([id, name]) => ({ id, name }))} />
          <Select title="Risk" value={f.risk} set={(risk) => set({ ...f, risk })} options={['low', 'medium', 'high', 'critical']} />
        </div>
        <div className="cu-line">
          <span>{visible.length} permissions</span>
          <Button variant="outline" size="sm" onClick={() => setOpen(groups)}>
            Expand all
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOpen([])}>
            Collapse all
          </Button>
        </div>
      </Panel>
      {query.error && <Wait query={query} />}
      {!visible.length && <p>No permissions match.</p>}
      {groups.map((group) => {
        const list = visible.filter((p) => p.group === group);
        if (!list.length) return null;
        const expanded = open.includes(group) || Boolean(f.search);
        return (
          <Panel key={group}>
            <h2>
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? open.filter((g) => g !== group) : [...open, group])}>
                {expanded ? '▾' : '▸'} {group} ({list.length})
              </button>
            </h2>
            {expanded &&
              list.map((p) => {
                const used = usage.get(p.key);
                return (
                  <article key={p.key}>
                    <div className="cu-line">
                      <strong>{p.name}</strong>
                      <code>{p.key}</code>
                      <StatusBadge status={cap(p.risk)} />
                    </div>
                    <p>
                      {p.description} Depends on: {p.dependencies.join(', ') || 'nothing'}. Scopes: {p.scopes.join(', ').replaceAll('_', ' ')}.
                    </p>
                    <details>
                      <summary>
                        {used?.roles.length ?? '…'} roles · {used?.users.length ?? '…'} admins
                      </summary>
                      <p>
                        Roles:{' '}
                        {used?.roles.map((r) => (
                          <Link className="cu-link" key={r.id} to={root + 'roles/' + r.id}>
                            {r.name}{' '}
                          </Link>
                        ))}
                      </p>
                      <p>
                        Admins:{' '}
                        {used?.users.map((u) => (
                          <Link className="cu-link" key={u.id} to={'/admin/admin-users/' + u.id}>
                            {u.name}{' '}
                          </Link>
                        ))}
                      </p>
                    </details>
                  </article>
                );
              })}
          </Panel>
        );
      })}
    </Page>
  );
}
