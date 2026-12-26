import { useState } from 'react';
import { actionLabels, groups, permissions, withDependencies, type PermissionKey } from '@/shared/access-control/constants/permissions';
import type { Permission } from '@/shared/access-control/types';

/** Adding pulls in dependencies. Removing also removes whatever depended on the removed key. */
function toggle(value: PermissionKey[], keys: PermissionKey[], on: boolean): PermissionKey[] {
  if (on) return withDependencies([...value, ...keys]);
  const next = value.filter((k) => !keys.includes(k));
  return next.filter((k) => withDependencies([k]).every((needed) => next.includes(needed)));
}

function Tri({ label, state, disabled, onChange }: { label: string; state: 'on' | 'off' | 'some'; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="cu-check">
      <input
        type="checkbox"
        disabled={disabled}
        checked={state === 'on'}
        ref={(el) => {
          if (el) el.indeterminate = state === 'some';
        }}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function PermissionMatrix({
  value,
  set,
  grantable,
}: {
  value: PermissionKey[];
  /** Omit for a read-only matrix. */
  set?: (keys: PermissionKey[]) => void;
  /** Keys the current admin may grant. */
  grantable?: (key: PermissionKey) => boolean;
}) {
  const [search, setSearch] = useState('');
  const [risk, setRisk] = useState('');
  const [onlyGranted, setOnlyGranted] = useState(!set);
  const term = search.toLowerCase();
  const visible = permissions.filter(
    (p) =>
      (!term || `${p.key} ${p.name} ${p.group}`.toLowerCase().includes(term)) &&
      (!risk || p.risk === risk) &&
      (!onlyGranted || value.includes(p.key)),
  );
  const usable = (list: Permission[]) => list.map((p) => p.key).filter((k) => !grantable || grantable(k) || value.includes(k));
  const state = (keys: PermissionKey[]) => {
    const n = keys.filter((k) => value.includes(k)).length;
    return n === 0 ? 'off' : n === keys.length ? 'on' : 'some';
  };
  return (
    <div>
      <div className="cu-line">
        <label className="cu-search">
          Search permissions
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Risk
          <select value={risk} onChange={(e) => setRisk(e.target.value)}>
            <option value="">All</option>
            {['low', 'medium', 'high', 'critical'].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="cu-check">
          <input type="checkbox" checked={onlyGranted} onChange={(e) => setOnlyGranted(e.target.checked)} />
          Only selected
        </label>
      </div>
      {!visible.length && <p>No permissions match.</p>}
      {groups.map((group) => {
        const inGroup = visible.filter((p) => p.group === group);
        if (!inGroup.length) return null;
        const rows = [...new Set(inGroup.map((p) => p.submodule ?? p.module))];
        const groupKeys = usable(inGroup);
        return (
          <details key={group} open>
            <summary>
              <strong>{group}</strong> · {inGroup.filter((p) => value.includes(p.key)).length} of {inGroup.length}
            </summary>
            {set && (
              <Tri label={'All of ' + group} state={state(groupKeys)} disabled={!groupKeys.length} onChange={(on) => set(toggle(value, groupKeys, on))} />
            )}
            {rows.map((row) => {
              const list = inGroup.filter((p) => (p.submodule ?? p.module) === row);
              const keys = usable(list);
              return (
                <fieldset key={row}>
                  <legend>{row}</legend>
                  <div className="cu-line">
                    {set && <Tri label="All" state={state(keys)} disabled={!keys.length} onChange={(on) => set(toggle(value, keys, on))} />}
                    {list.map((p) => (
                      <label className="cu-check" key={p.key} title={`${p.description} (${p.key})`}>
                        <input
                          type="checkbox"
                          disabled={!set || (grantable && !grantable(p.key) && !value.includes(p.key))}
                          checked={value.includes(p.key)}
                          onChange={(e) => set?.(toggle(value, [p.key], e.target.checked))}
                        />
                        {actionLabels[p.action]}
                        {(p.risk === 'high' || p.risk === 'critical') && <small> ({p.risk} risk)</small>}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </details>
        );
      })}
    </div>
  );
}
