import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Panel } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { asks } from '../asks';
import { useCmsAsk } from '../hooks/use-ask';
import { useVersion } from '../services/cms-service';
import type { EntryDetail } from '../types/domain';

const flatten = (v: unknown, path = ''): Record<string, string> => {
  if (v === null || typeof v !== 'object') return { [path || 'value']: JSON.stringify(v) };
  const o = v as Record<string, unknown>;
  const keys = Array.isArray(v) ? v.map((_, i) => String(i)) : Object.keys(o);
  return keys.reduce(
    (acc, k) => Object.assign(acc, flatten(o[k], path ? path + '.' + k : k)),
    {} as Record<string, string>,
  );
};
/** Changed fields between two versions. Values are shown as stored, never resolved from the catalogue. */
function Compare({ id, a, b }: { id: string; a: number; b: number }) {
  const x = useVersion(id, a);
  const y = useVersion(id, b);
  if (!x.data || !y.data) return <p>Loading versions…</p>;
  const left = flatten(x.data.snapshot);
  const right = flatten(y.data.snapshot);
  const changed = [...new Set([...Object.keys(left), ...Object.keys(right)])].filter(
    (k) => left[k] !== right[k],
  );
  return (
    <>
      <p>
        {changed.length} field(s) differ between version {a} and version {b}.
      </p>
      <Records
        columns={['Field', 'Version ' + a, 'Version ' + b]}
        empty="The two versions have the same content."
        rows={changed.slice(0, 60).map((k) => ({
          id: k,
          cells: [
            k,
            <code key="a">{(left[k] ?? '—').slice(0, 90)}</code>,
            <code key="b">{(right[k] ?? '—').slice(0, 90)}</code>,
          ],
        }))}
      />
      {changed.length > 60 && <p>Showing the first 60 fields.</p>}
    </>
  );
}
export function Versions({
  detail,
  onPreview,
}: {
  detail: EntryDetail;
  onPreview?: (version: number) => void;
}) {
  const { ask, dialog } = useCmsAsk();
  const [picked, pick] = useState<number[]>([]);
  const e = detail.entry;
  const toggle = (n: number) =>
    pick(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked.slice(-1), n]);
  return (
    <Panel title="Version history">
      <Records
        columns={['Compare', 'Version', 'Notes', 'By', 'Saved', 'Published', 'Actions']}
        rows={detail.versions.map((v) => ({
          id: v.id,
          cells: [
            <input
              key="c"
              type="checkbox"
              aria-label={'Select version ' + v.number}
              checked={picked.includes(v.number)}
              onChange={() => toggle(v.number)}
            />,
            <span key="n" className="cu-cell">
              v{v.number} {v.number === e.publishedVersion && badge('Published')}{' '}
              {v.number === e.latest && badge('Draft')}
            </span>,
            v.notes || '—',
            v.createdBy,
            when(v.createdAt),
            v.publishedAt ? when(v.publishedAt) : '—',
            <span key="a" className="cu-line">
              {onPreview && (
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => onPreview(v.number)}
                >
                  Preview
                </Button>
              )}
              {e.status !== 'Archived' ? (
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => ask(asks.restore(e.id, v.number))}
                >
                  Restore as draft
                </Button>
              ) : null}
            </span>,
          ],
        }))}
      />
      {picked.length === 2 && <Compare id={e.id} a={Math.min(...picked)} b={Math.max(...picked)} />}
      {picked.length < 2 && <p>Select two versions to see what changed.</p>}
      <p>
        Restoring never deletes later versions. A restored draft is checked again when it is
        published.
      </p>
      {dialog}
    </Panel>
  );
}
