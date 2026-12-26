import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';
import { useCan } from '@/shared/access-control/hooks/store';
import type { PermissionKey } from '@/shared/access-control/constants/permissions';
import { groupOf, schemaOf, type Field, type GroupId, type Values } from '@/shared/configuration/groups';
import type { ConfigurationVersion } from '@/shared/configuration/store';
import { diff } from '@/shared/audit/log';
import { Confirm, Diff, Load, Panel, send, Table, when } from '../ui';
import TaxRules from './TaxRules';
import Previews from './Previews';

export type GroupData = {
  values: Values; defaults: Values; version: number; updatedAt: string; updatedBy: string;
  summary: { title: string; columns: string[]; rows: string[][]; links: [string, string][] }[];
};

export default function GroupPage({ id }: { id: GroupId }) {
  const group = groupOf(id)!;
  return (
    <>
      <PageHeader title={group.title} description={group.description} />
      {group.note && <p className="sys-note">{group.note}</p>}
      <Load<GroupData> path={'settings/' + id}>
        {(data) => (
          <>
            {!!group.fields.length && <SettingsForm key={id + data.version} id={id} data={data} />}
            {data.summary.map((s) => (
              <Panel key={s.title} title={s.title}>
                <div className="sys-actions">{s.links.map(([label, to]) => <Button key={to} variant="outline" size="sm" asChild><Link to={to}>{label}</Link></Button>)}</div>
                <Table columns={s.columns} rows={s.rows.map((r, i) => ({ id: String(i), cells: r }))} />
              </Panel>
            ))}
            {id === 'tax' && <TaxRules group={data} />}
            {!!group.fields.length && <History id={id} />}
          </>
        )}
      </Load>
    </>
  );
}

function SettingsForm({ id, data }: { id: GroupId; data: GroupData }) {
  const group = groupOf(id)!;
  const allowed = useCan(group.permission as PermissionKey);
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const form = useForm<Values>({ defaultValues: data.values, resolver: zodResolver(schemaOf(id) as never) });
  const { isDirty, errors } = form.formState;
  const values = form.watch();
  const save = useMutation({
    mutationFn: (reset: boolean) =>
      send<GroupData>(`settings/${id}${reset ? '/reset' : ''}`, reset ? 'POST' : 'PATCH', { values: form.getValues(), version: data.version, reason }),
    onSuccess: async (next) => {
      form.reset(next.values);
      toast.success('Settings saved');
      await client.invalidateQueries({ queryKey: ['system'] });
    },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  async function pickImage(key: string, file?: File) {
    if (!file) return;
    try {
      form.setValue(key, await prepareImageUpload(file, key === 'favicon' ? 64 : 320), { shouldDirty: true, shouldValidate: true });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function control(f: Field) {
    const props = { id: f.key, disabled: !allowed, 'aria-invalid': Boolean(errors[f.key]) };
    if (f.type === 'boolean') return <input type="checkbox" role="switch" {...props} {...form.register(f.key)} />;
    if (f.type === 'number') return <input type="number" min={f.min} max={f.max} {...props} {...form.register(f.key, { valueAsNumber: true })} />;
    if (f.type === 'textarea') return <textarea rows={3} {...props} {...form.register(f.key)} />;
    if (f.type === 'select') return <select {...props} {...form.register(f.key)}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>;
    if (f.type === 'multi')
      return (
        <span className="sys-checks" role="group" aria-label={f.label}>
          {f.options!.map((o) => <label key={o}><input type="checkbox" value={o} disabled={!allowed} {...form.register(f.key)} />{o}</label>)}
        </span>
      );
    if (f.type === 'image')
      return (
        <span className="sys-image">
          {values[f.key] ? <img src={String(values[f.key])} alt={f.label + ' preview'} /> : <span className="muted">No image</span>}
          <input {...props} type="file" accept={imageUploadTypes.join(',')} onChange={(e) => void pickImage(f.key, e.target.files?.[0])} />
          {!!values[f.key] && <Button type="button" variant="ghost" size="sm" disabled={!allowed} onClick={() => form.setValue(f.key, '', { shouldDirty: true })}>Remove</Button>}
        </span>
      );
    return <input type={f.type === 'datetime' ? 'datetime-local' : f.type} {...props} {...form.register(f.key)} />;
  }

  return (
    <form onSubmit={(e) => void form.handleSubmit(() => save.mutate(false))(e)} noValidate>
      <Panel title="Configuration">
        <p className="muted">
          {data.version ? `Version ${data.version}, saved ${when(data.updatedAt)} by ${data.updatedBy}.` : 'Never saved here. Showing current values.'}
          {!allowed && ' You have read-only access.'}
        </p>
        <div className="sys-grid">
          {group.fields.map((f) => (
            <div key={f.key} className={'sys-field' + (f.type === 'textarea' || f.type === 'multi' ? ' sys-wide' : '')}>
              <label htmlFor={f.key}>{f.label}</label>
              {control(f)}
              <small className="muted">{f.help}{f.enforced ? '' : ' Stored preference, not enforced yet.'}</small>
              {errors[f.key] && <small className="form-error" role="alert">{String(errors[f.key]?.message)}</small>}
            </div>
          ))}
        </div>
      </Panel>
      <Previews id={id} values={values} />
      <div className="sys-save surface">
        <span role="status">{isDirty ? 'Unsaved changes' : 'No unsaved changes'}</span>
        <input aria-label="Change reason" placeholder="Reason for change (optional)" value={reason} onChange={(e) => setReason(e.target.value)} disabled={!allowed} />
        <Button type="button" variant="outline" size="sm" disabled={!isDirty} onClick={() => form.reset()}>Discard changes</Button>
        <Confirm label="Restore factory defaults" message="Saved values are replaced with the factory defaults. This is recorded in the history." disabled={!allowed || save.isPending} onConfirm={() => save.mutate(true)} />
        <Button type="submit" size="sm" disabled={!allowed || !isDirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  );
}

function History({ id }: { id: GroupId }) {
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  return (
    <Load<ConfigurationVersion[]> path={`settings/${id}/history`}>
      {(rows) => {
        const at = (v: number) => rows.find((r) => r.version === v);
        const a = at(from), b = at(to);
        return (
          <Panel title="Change history">
            <Table
              columns={['Version', 'When', 'By', 'Changed fields', 'Reason']}
              rows={rows.map((r) => ({ id: r.id, cells: [r.version, when(r.at), r.by, r.changes.map((c) => c.field).join(', '), r.reason || '—'] }))}
            />
            {rows.length > 1 && (
              <>
                <div className="sys-actions">
                  {([['Compare version', from, setFrom], ['with version', to, setTo]] as const).map(([label, value, set]) => (
                    <label key={label}>{label}{' '}
                      <select value={value} onChange={(e) => set(Number(e.target.value))}>
                        <option value={0}>Choose</option>
                        {rows.map((r) => <option key={r.id} value={r.version}>{r.version}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                {a && b && <Diff changes={diff(a.values, b.values)} previousLabel={'Version ' + from} nextLabel={'Version ' + to} />}
              </>
            )}
          </Panel>
        );
      }}
    </Load>
  );
}
