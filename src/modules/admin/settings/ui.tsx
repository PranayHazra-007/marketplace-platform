import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { apiRequest } from '@/services/api/client';

export const send = <T,>(path: string, method: 'POST' | 'PATCH', body: unknown = {}) =>
  apiRequest<T>('/admin/' + path, { method, body: JSON.stringify(body) });
export const useApi = <T,>(path: string) => useQuery({ queryKey: ['system', path], queryFn: () => apiRequest<T>('/admin/' + path), staleTime: 0 });

/** Loading and error states for one query. */
export function Load<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const q = useApi<T>(path);
  if (q.isPending) return <LoadingSkeleton />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  return children(q.data);
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface sys-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Table({ columns, rows, empty = 'Nothing recorded yet.' }: { columns: ReactNode[]; rows: { id: string; cells: ReactNode[] }[]; empty?: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Scrollable table">
      <table className="data-table">
        <thead>
          <tr>{columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A button that asks before it acts. */
export function Confirm({ label, message, onConfirm, disabled, variant = 'outline' }: { label: string; message: string; onConfirm: () => void; disabled?: boolean; variant?: 'outline' | 'default' | 'destructive' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size="sm" disabled={disabled} onClick={() => setOpen(true)}>{label}</Button>
      <DialogPanel open={open} onOpenChange={setOpen} title={label + '?'} description={message}>
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" onClick={() => { setOpen(false); onConfirm(); }}>{label}</Button>
        </div>
      </DialogPanel>
    </>
  );
}

export const when = (iso: string) => (iso ? new Date(iso).toLocaleString('en-IN') : '—');
export const show = (v: unknown) => (v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function Diff({ changes, previousLabel = 'Previous', nextLabel = 'New' }: { changes: { field: string; previous: unknown; next: unknown }[]; previousLabel?: string; nextLabel?: string }) {
  return (
    <Table
      empty="No field values were recorded."
      columns={['Field', 'Change', previousLabel, nextLabel]}
      rows={changes.map((c) => {
        const kind = c.previous === undefined ? (c.next === undefined ? 'Modified' : 'Added') : c.next === undefined ? 'Removed' : 'Modified';
        return { id: c.field, cells: [c.field, <span className={'diff-' + kind.toLowerCase()}>{kind}</span>, show(c.previous), show(c.next)] };
      })}
    />
  );
}
