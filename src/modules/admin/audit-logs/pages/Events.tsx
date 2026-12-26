import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowDownUp, ArrowUp, MoreVertical } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { useCan } from '@/shared/access-control/hooks/store';
import { auditCategories, auditSeverities, type AuditCategory, type AuditEvent } from '@/shared/audit/log';
import { Load, send, when } from '@/modules/admin/settings/ui';
import { writeExport } from '../utils/export';

type Data = { items: AuditEvent[]; total: number; page: number; pageSize: number; modules: string[] };
const columns = [
  ['id', 'Event ID'], ['at', 'Timestamp'], ['actor', 'Administrator'], ['role', 'Role'], ['module', 'Module'], ['action', 'Action'],
  ['target', 'Target resource'], ['outcome', 'Outcome'], ['severity', 'Severity'], ['description', 'Description'],
] as const;
const cell = (e: AuditEvent, key: string) =>
  key === 'actor' ? e.actor.name : key === 'role' ? e.actor.role || '—' : key === 'target' ? e.target.name || '—'
  : key === 'at' ? when(e.at) : String(e[key as 'id']);

export default function Events({ category, title, description }: { category?: AuditCategory; title: string; description: string }) {
  const [params, setParams] = useSearchParams();
  const [hidden, setHidden] = useState<string[]>(['role', 'description']);
  const [selected, setSelected] = useState<string[]>([]);
  const canExport = useCan('audit-logs.export');
  const navigate = useNavigate();
  const value = (k: string) => params.get(k) ?? '';
  const set = (key: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(key, v);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSelected([]);
    setParams(next, { replace: true });
  };
  const filters = { ...Object.fromEntries(params), ...(category ? { category } : {}) };
  const exportAs = useMutation({
    mutationFn: (format: string) => send<{ events: AuditEvent[] }>('audit/exports', 'POST', { type: title, format, filters, ids: selected }),
    onSuccess: ({ events }, format) => writeExport(format, title.toLowerCase().replace(/\W+/g, '-'), events),
    onError: (e) => toast.error(e.message),
  });
  const shown = columns.filter(([k]) => !hidden.includes(k));
  const input = (key: string, label: string, type = 'text') => (
    <label>{label}<input type={type} value={value(key)} onChange={(e) => set(key, e.target.value)} /></label>
  );
  const select = (key: string, label: string, options: readonly string[]) => (
    <label>{label}<select value={value(key)} onChange={(e) => set(key, e.target.value)}><option value="">All</option>{options.map((o) => <option key={o}>{o}</option>)}</select></label>
  );

  return (
    <>
      <PageHeader title={title} description={description}>
        {canExport && ['CSV', 'Excel', 'PDF'].map((f) => (
          <Button key={f} size="sm" variant="outline" disabled={exportAs.isPending} onClick={() => exportAs.mutate(f)}>
            {selected.length ? `Export ${selected.length} as ${f}` : 'Export ' + f}
          </Button>
        ))}
      </PageHeader>
      <Load<Data> path={'audit/events?' + new URLSearchParams(filters).toString()}>
        {(data) => (
          <section className="surface sys-panel">
            <div className="sys-filters">
              {input('search', 'Event ID')}{input('actor', 'Administrator')}{input('role', 'Role')}
              {select('module', 'Module', data.modules)}
              {!category && select('category', 'Category', auditCategories)}
              {input('action', 'Action')}{select('outcome', 'Outcome', ['Success', 'Failed', 'Denied'])}{select('severity', 'Severity', auditSeverities)}
              {input('target', 'Target')}{input('from', 'From', 'date')}{input('to', 'To', 'date')}
            </div>
            <div className="sys-actions">
              <Button size="sm" variant="ghost" onClick={() => setParams({})}>Clear filters</Button>
              <Dropdown.Root>
                <Dropdown.Trigger asChild><Button size="sm" variant="outline">Columns</Button></Dropdown.Trigger>
                <MenuContent>
                  {columns.map(([k, label]) => (
                    <Dropdown.CheckboxItem key={k} className="menu-item" checked={!hidden.includes(k)} onSelect={(e) => e.preventDefault()}
                      onCheckedChange={(on) => setHidden(on ? hidden.filter((x) => x !== k) : [...hidden, k])}>
                      {hidden.includes(k) ? '☐' : '☑'} {label}
                    </Dropdown.CheckboxItem>
                  ))}
                </MenuContent>
              </Dropdown.Root>
            </div>
            {data.total ? (
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Scrollable table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col"><span className="sr-only">Select</span></th>
                      {shown.map(([k, label]) => {
                        const sorted = (value('sort') || 'at') === k ? value('direction') || 'desc' : '';
                        const Icon = sorted === 'asc' ? ArrowUp : sorted ? ArrowDown : ArrowDownUp;
                        return (
                          <th key={k} scope="col" aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}>
                            <button type="button" className="column-sort" onClick={() => {
                              const next = new URLSearchParams(params);
                              next.set('sort', k);
                              next.set('direction', sorted === 'asc' ? 'desc' : 'asc');
                              setParams(next, { replace: true });
                            }}>{label}<Icon aria-hidden="true" /></button>
                          </th>
                        );
                      })}
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((e) => (
                      <tr key={e.id} className="sys-row" onClick={(event) => {
                        if (!(event.target as HTMLElement).closest('a,button,input,[role=menuitem]')) void navigate('/admin/audit-logs/activities/' + e.id);
                      }}>
                        <td><input type="checkbox" aria-label={'Select ' + e.id} checked={selected.includes(e.id)} onChange={(x) => setSelected(x.target.checked ? [...selected, e.id] : selected.filter((i) => i !== e.id))} /></td>
                        {shown.map(([k]) => <td key={k}>{k === 'id' ? <Link to={'/admin/audit-logs/activities/' + e.id}>{e.id}</Link> : cell(e, k)}{k === 'description' && e.source === 'synthetic' ? ' (synthetic)' : ''}</td>)}
                        <td>
                          <Dropdown.Root>
                            <Dropdown.Trigger asChild><Button size="icon" variant="ghost" aria-label={'Actions for ' + e.id}><MoreVertical /></Button></Dropdown.Trigger>
                            <MenuContent>
                              <MenuItem asChild><Link to={'/admin/audit-logs/activities/' + e.id}>View details</Link></MenuItem>
                              <MenuItem onSelect={() => void navigator.clipboard.writeText(e.id)}>Copy event ID</MenuItem>
                            </MenuContent>
                          </Dropdown.Root>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="No events" description="Try different filters." />}
            <div className="table-pagination">
              <span aria-live="polite">{data.total} events · page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}</span>
              <div>
                <Button size="sm" variant="outline" disabled={data.page <= 1} onClick={() => set('page', String(data.page - 1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={data.page * data.pageSize >= data.total} onClick={() => set('page', String(data.page + 1))}>Next</Button>
              </div>
            </div>
          </section>
        )}
      </Load>
    </>
  );
}
