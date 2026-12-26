import { useParams, useSearchParams } from 'react-router-dom';
import { Facts, Menu, Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { useEntryActions } from '../hooks/use-ask';
import { useEntry } from '../services/cms-service';
import { kindNames, kindPaths, root, type EntryDetail, type Kind } from '../types/domain';
import { Tabs } from '../../../shipping/shared/UI';
import { Go } from './Go';
import { PreviewPanel } from './PreviewPanel';
import { Issues, UsedBy, Workflow } from './Workflow';
import { Versions } from './Versions';
import { useState } from 'react';

/** The record page. Tabs belong to the record: overview, preview, versions and activity. */
export function EntryDetails({
  kind,
  facts,
  aside,
}: {
  kind: Kind;
  facts: (d: EntryDetail) => Record<string, string | number | boolean | null>;
  aside?: (d: EntryDetail) => React.ReactNode;
}) {
  const { id = '' } = useParams();
  const q = useEntry(kind, id);
  const [params, set] = useSearchParams();
  const { actions, dialog } = useEntryActions();
  const [version, pick] = useState<number>();
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  const tabs = ['Overview', 'Preview', 'Versions', 'Activity'];
  const tab = tabs.find((t) => t === params.get('tab')) ?? tabs[0];
  const e = d.entry;
  const context = {
    kind,
    path: kindPaths[kind],
    status: e.status,
    title: e.title,
    canDelete:
      e.status === 'Draft' && e.publishedVersion === null && !d.versions.some((v) => v.publishedAt)
        ? '1'
        : '',
    published: e.publishedVersion !== null ? '1' : '',
    schedule: d.schedule?.id ?? '',
  };
  return (
    <Page
      title={e.title}
      description={kindNames[kind] + ' · ' + e.id + (e.key ? ' · ' + e.key : '')}
      actions={
        <>
          {e.status !== 'Archived' && <Go to={kindPaths[kind] + '/' + e.id + '/edit'}>Edit</Go>}
          <Menu actions={actions({ id: e.id, context })} />
        </>
      }
    >
      <div className="cu-line">
        {badge(e.status)}
        {badge(d.effective === 'Visible' ? 'Active' : d.effective)}
      </div>
      <Tabs
        label="Record"
        names={tabs}
        value={tab}
        set={(t) => set({ tab: t }, { replace: true })}
      />
      {tab === 'Overview' && (
        <>
          <Panel title="Details">
            <Facts
              data={{
                ...facts(d),
                Created: when(e.createdAt) + ' by ' + e.createdBy,
                'Last edited': when(e.updatedAt) + ' by ' + e.updatedBy,
              }}
            />
          </Panel>
          {aside?.(d)}
          <Workflow detail={d} kind={kind} />
          <Issues v={d.validation} />
          <UsedBy detail={d} />
        </>
      )}
      {tab === 'Preview' && <PreviewPanel id={e.id} />}
      {tab === 'Versions' && (
        <>
          <Versions detail={d} onPreview={pick} />
          {version && <PreviewPanel id={e.id} version={version} />}
        </>
      )}
      {tab === 'Activity' && (
        <Panel title="Activity history">
          <Records
            columns={['Event', 'Details', 'Before', 'After', 'By', 'Date']}
            empty="No activity recorded."
            rows={d.activity.map((a) => ({
              id: a.id,
              cells: [
                a.type,
                a.description || '—',
                a.previous || '—',
                a.next || '—',
                a.by,
                when(a.date),
              ],
            }))}
          />
          <p>The history is a browser record for demonstration. It is not tamper-proof auditing.</p>
          <Go to={'activity?entityId=' + e.id}>Open in the activity log</Go>
        </Panel>
      )}
      {dialog}
      <span hidden>{root}</span>
    </Page>
  );
}
