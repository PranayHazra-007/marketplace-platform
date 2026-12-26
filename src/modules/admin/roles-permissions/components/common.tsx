import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import type { ResourceScope, ScopeType } from '@/shared/access-control/types';
import type { AccessOptions } from '@/mocks/data/access-query';

export function Confirm({
  title,
  message,
  action,
  destructive,
  pending,
  onConfirm,
  close,
  children,
}: {
  title: string;
  message: string;
  action: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  close: () => void;
  children?: ReactNode;
}) {
  return (
    <DialogPanel open title={title} description={message} onOpenChange={(open) => !open && close()}>
      <div className="cu">
        {children}
        <div className="dialog-actions">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={pending} onClick={onConfirm}>
            {action}
          </Button>
        </div>
      </div>
    </DialogPanel>
  );
}

/** A searchable multi-select made of native checkboxes. */
export function CheckList({
  title,
  options,
  value,
  set,
  error,
}: {
  title: string;
  options: { id: string; name: string; hint?: string; disabled?: boolean }[];
  value: string[];
  set: (ids: string[]) => void;
  error?: string;
}) {
  const [search, setSearch] = useState('');
  const shown = options.filter((o) => (o.name + ' ' + o.id + ' ' + (o.hint ?? '')).toLowerCase().includes(search.toLowerCase()));
  return (
    <fieldset>
      <legend>
        {title} ({value.length} selected)
      </legend>
      <label>
        <span className="sr-only">Search {title}</span>
        <input type="search" placeholder={'Search ' + title.toLowerCase()} value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <div style={{ maxHeight: '12rem', overflowY: 'auto' }}>
        {shown.map((o) => (
          <label className="cu-check" key={o.id}>
            <input
              type="checkbox"
              disabled={o.disabled}
              checked={value.includes(o.id)}
              onChange={(e) => set(e.target.checked ? [...value, o.id] : value.filter((v) => v !== o.id))}
            />
            {o.name}
            {o.hint && <small> · {o.hint}</small>}
          </label>
        ))}
        {!shown.length && <p>No matches.</p>}
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}

const scopeNames: [ScopeType, string][] = [
  ['all', 'All resources'],
  ['assigned_warehouses', 'Assigned warehouses'],
  ['assigned_sellers', 'Assigned sellers'],
  ['assigned_tickets', 'Assigned support tickets'],
  ['own', 'Own records'],
  ['selected', 'Selected resources'],
];

export function ScopeFields({
  value,
  set,
  options,
}: {
  value: ResourceScope;
  set: (scope: ResourceScope) => void;
  options: AccessOptions;
}) {
  const resources =
    value.type === 'assigned_warehouses' ? options.warehouses
    : value.type === 'assigned_sellers' ? options.sellers
    : value.type === 'selected' ? [...options.warehouses, ...options.sellers]
    : null;
  return (
    <>
      <label>
        Resource scope
        <select value={value.type} onChange={(e) => set({ type: e.target.value as ScopeType, ids: [] })}>
          {scopeNames.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {value.type !== 'all' && (
        <p>
          A scoped role grants only the permissions that support this scope: warehouses, sellers or support tickets.
          Everything else is denied.
        </p>
      )}
      {resources && <CheckList title="Resources" options={resources} value={value.ids} set={(ids) => set({ ...value, ids })} />}
    </>
  );
}

export function Changes({ changes }: { changes: { userId: string; name: string; gained: string[]; lost: string[] }[] }) {
  if (!changes.length) return <p>No admin’s access changes.</p>;
  return (
    <ul>
      {changes.map((c) => (
        <li key={c.userId}>
          <strong>{c.name}</strong>: gains {c.gained.length}, loses {c.lost.length}
          {c.lost.length > 0 && <p role="alert">Will lose: {c.lost.join(', ')}</p>}
          {c.gained.length > 0 && <p>Will gain: {c.gained.join(', ')}</p>}
        </li>
      ))}
    </ul>
  );
}
