import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import { downloadBlob } from '@/modules/admin/audit-logs/utils/export';
import { Confirm, Load, Panel, send, Table } from '../ui';

type Dataset = { id: string; label: string; present: boolean; records: number };
type Manifest = { schema: number; createdAt: string; createdBy: string; modules: string[] };
type Preview = { manifest: Manifest; items: { id: string; label: string; records: number; added: number; conflicts: number; error: string }[] };
type Result = { results: { id: string; ok: boolean; records: number; message: string }[] };

const backup = (include: string[]) => send<{ manifest: Manifest; data: unknown }>('settings/backup/export', 'POST', { include });
const save = (name: string, file: unknown) => downloadBlob(`${name}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.json`, JSON.stringify(file), 'application/json');
const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id));

export default function Backup() {
  const canRestore = useCan('settings.backup.manage');
  const client = useQueryClient();
  const [include, setInclude] = useState<string[]>(['settings']);
  const [file, setFile] = useState<unknown>(null);
  const [restoreIds, setRestoreIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const fail = (e: Error) => toast.error(e.message);
  const make = useMutation({ mutationFn: () => backup(include), onSuccess: (data) => save('mock-backup', data), onError: fail });
  const preview = useMutation({ mutationFn: (f: unknown) => send<Preview>('settings/backup/preview', 'POST', { file: f }), onError: fail });
  const restore = useMutation({
    mutationFn: async () => {
      // The recovery snapshot is downloaded before anything changes. If it fails, nothing is restored.
      save('recovery-snapshot', await backup(restoreIds));
      return send<Result>('settings/backup/restore', 'POST', { file, include: restoreIds, mode, confirm: true });
    },
    onSuccess: async () => { await client.invalidateQueries(); },
    onError: fail,
  });

  async function upload(chosen?: File) {
    setFile(null); setRestoreIds([]); preview.reset(); restore.reset();
    if (!chosen) return;
    if (!chosen.name.endsWith('.json') || chosen.size > 8 * 1024 * 1024) return void toast.error('Choose a .json backup of 8 MB or less.');
    try {
      const parsed: unknown = JSON.parse(await chosen.text());
      setFile(parsed);
      preview.mutate(parsed);
    } catch {
      toast.error('That file is not valid JSON.');
    }
  }

  return (
    <>
      <PageHeader title="Backup & Restore" description="Frontend mock data only. This is not a database backup." />
      <p className="sys-note">Admin accounts, roles, sessions, credentials and audit history are never exported or restored. Security settings are never imported.</p>
      <Load<Dataset[]> path="settings/backup/datasets">
        {(sets) => (
          <Panel title="Create backup">
            <div className="sys-checks">
              {sets.map((d) => (
                <label key={d.id}>
                  <input type="checkbox" disabled={!d.present} checked={include.includes(d.id)} onChange={(e) => setInclude(toggle(include, d.id, e.target.checked))} />
                  {d.label} ({d.records})
                </label>
              ))}
            </div>
            <div className="sys-actions">
              <Button size="sm" variant="outline" onClick={() => setInclude(sets.filter((d) => d.present).map((d) => d.id))}>Select all</Button>
              <Button size="sm" disabled={!include.length || make.isPending} onClick={() => make.mutate()}>Download backup</Button>
            </div>
          </Panel>
        )}
      </Load>
      {canRestore && (
        <Panel title="Restore">
          <input type="file" accept="application/json,.json" aria-label="Backup file" onChange={(e) => void upload(e.target.files?.[0])} />
          {preview.data && (
            <>
              <p>Schema {preview.data.manifest.schema} · created {new Date(preview.data.manifest.createdAt).toLocaleString('en-IN')} by {preview.data.manifest.createdBy}</p>
              <Table
                columns={['Restore', 'Dataset', 'Incoming records', 'New', 'Conflicts', 'Check']}
                rows={preview.data.items.map((i) => ({
                  id: i.id,
                  cells: [
                    <input type="checkbox" aria-label={'Restore ' + i.label} disabled={!!i.error} checked={restoreIds.includes(i.id)} onChange={(e) => setRestoreIds(toggle(restoreIds, i.id, e.target.checked))} />,
                    i.label, i.records, i.added, i.conflicts, i.error || 'Valid',
                  ],
                }))}
              />
              <div className="sys-actions">
                <label><input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} /> Merge: add new records, keep current ones on conflict</label>
                <label><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace the selected datasets</label>
              </div>
              <Confirm variant="destructive" label="Restore selected" disabled={!restoreIds.length || restore.isPending}
                message={`${mode === 'replace' ? 'Current data in the selected datasets is overwritten.' : 'New records are added.'} A recovery snapshot downloads first.`}
                onConfirm={() => restore.mutate()} />
            </>
          )}
          {restore.data && (
            <Table columns={['Dataset', 'Result', 'Records', 'Detail']} rows={restore.data.results.map((r) => ({ id: r.id, cells: [r.id, r.ok ? 'Restored' : 'Failed', r.records, r.message] }))} />
          )}
        </Panel>
      )}
    </>
  );
}
