import { Check, AlertTriangle, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Panel } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { asks } from '../asks';
import { useCmsAsk } from '../hooks/use-ask';
import {
  kindNames,
  kindPaths,
  root,
  type EntryDetail,
  type Kind,
  type Validation,
} from '../types/domain';
import { Menu } from '../../../customers/shared/UI';

export function Issues({ v }: { v: Validation | undefined }) {
  if (!v) return null;
  return (
    <Panel title="Checks before publishing">
      {v.ok && !v.warnings.length && (
        <p className="cu-cell">
          <Check size={16} /> No problem found.
        </p>
      )}
      {v.errors.length > 0 && (
        <p>
          <strong>{v.errors.length} blocking error(s).</strong> Publishing is refused until they are
          fixed.
        </p>
      )}
      <ul className="grid gap-1">
        {v.errors.map((i, n) => (
          <li key={'e' + n} className="cu-cell" role="alert">
            <XCircle size={15} style={{ color: 'var(--destructive)' }} />{' '}
            <strong>{i.path || 'Content'}</strong> {i.message}
          </li>
        ))}
        {v.warnings.map((i, n) => (
          <li key={'w' + n} className="cu-cell">
            <AlertTriangle size={15} /> <strong>{i.path || 'Content'}</strong> {i.message}
          </li>
        ))}
      </ul>
      {v.warnings.length > 0 && <p>Warnings do not block publishing.</p>}
    </Panel>
  );
}
/** Status, version and the actions that the workflow allows. Shown on every record page. */
export function Workflow({ detail, kind }: { detail: EntryDetail; kind: Kind }) {
  const { entry: e, effective, schedule: s } = detail;
  const { ask, schedule, dialog } = useCmsAsk();
  const live = e.publishedVersion;
  const archived = e.status === 'Archived';
  return (
    <>
      <Panel title="Publishing">
        <div className="cu-line">
          {badge(e.status)}
          {badge(effective === 'Visible' ? 'Active' : effective)}
          <span>
            Draft v{e.latest}
            {live !== null ? ' · live v' + live : ' · not live'}
            {live !== null && live < e.latest ? ' · unpublished changes' : ''}
          </span>
        </div>
        <Facts
          data={{
            'Last edited': when(e.updatedAt) + ' by ' + e.updatedBy,
            Published: e.publishedAt ? when(e.publishedAt) : '—',
            Unpublished: e.unpublishedAt ? when(e.unpublishedAt) : '—',
            'Scheduled release': s
              ? when(s.publishAt) + (s.unpublishAt ? ' to ' + when(s.unpublishAt) : '')
              : '—',
          }}
        />
        <div className="cu-line">
          {!archived && ['Draft', 'Unpublished'].includes(e.status) && (
            <Button type="button" variant="outline" onClick={() => ask(asks.review(e.id))}>
              Submit for review
            </Button>
          )}
          {e.status === 'Pending Review' && (
            <Button type="button" variant="outline" onClick={() => ask(asks.approve(e.id))}>
              Approve
            </Button>
          )}
          {!archived && e.status !== 'Pending Review' && (
            <Button
              type="button"
              onClick={() => ask(asks.publish(e.id, kind))}
              disabled={live === e.latest && e.status === 'Published'}
            >
              Publish
            </Button>
          )}
          {!archived && !s && (
            <Button
              type="button"
              variant="outline"
              onClick={() => schedule({ id: e.id, title: e.title })}
            >
              Schedule
            </Button>
          )}
          {s && (
            <Button
              type="button"
              variant="outline"
              onClick={() => schedule({ id: e.id, title: e.title, schedule: s })}
            >
              Edit schedule
            </Button>
          )}
          {s && (
            <Button type="button" variant="outline" onClick={() => ask(asks.scheduleCancel(s.id))}>
              Cancel schedule
            </Button>
          )}
          {live !== null && (
            <Button type="button" variant="outline" onClick={() => ask(asks.unpublish(e.id, kind))}>
              Unpublish
            </Button>
          )}
          {!archived && kind !== 'homepage' && kind !== 'footer' && (
            <Button type="button" variant="outline" onClick={() => ask(asks.archive(e.id, kind))}>
              Archive
            </Button>
          )}
        </div>
        {archived && (
          <p>
            Archived content is read-only. Restore an earlier version from the history to continue
            in a new draft.
          </p>
        )}
      </Panel>
      {dialog}
    </>
  );
}
export function UsedBy({ detail }: { detail: EntryDetail }) {
  return (
    <Panel title="Used by">
      <Records
        columns={['Content', 'Type']}
        empty="No other content uses this record."
        rows={detail.usedBy.map((u) => ({
          id: u.id,
          cells: [
            <Link
              key="l"
              className="underline"
              to={
                root +
                kindPaths[u.kind] +
                (u.kind === 'homepage' || u.kind === 'footer' ? '' : '/' + u.id)
              }
            >
              {u.title}
            </Link>,
            kindNames[u.kind],
          ],
        }))}
      />
    </Panel>
  );
}
export const detailMenu = Menu;
