import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Facts, Go } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { root } from '../../constants';
import { useDetail } from '../../hooks/use-notifications';

export default function SegmentDetails() {
  const { segmentId = '' } = useParams();
  const q = useDetail('segment', segmentId);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { segment: g } = q.data;
  const op =
    (name: 'activate' | 'deactivate' | 'duplicate' | 'archive', title: string, text: string) =>
    () =>
      ask(
        asks.confirmed(
          title + ' ' + g.id,
          text,
          { action: 'segmentOp', id: g.id, op: name },
          name === 'archive',
        ),
      );
  return (
    <Page
      title={g.id}
      description={g.name}
      actions={
        <>
          <Go to="audience">All segments</Go>
          {g.status !== 'Archived' && <Go to={'audience/' + g.id + '/edit'}>Edit</Go>}
        </>
      }
    >
      <Panel title={g.name}>
        <div className="cu-line">
          {badge(g.status)}
          {g.status === 'Inactive' && (
            <Button onClick={op('activate', 'Activate', 'It can be chosen as an audience.')}>
              Activate
            </Button>
          )}
          {g.status === 'Active' && (
            <Button
              variant="outline"
              onClick={op('deactivate', 'Deactivate', 'It cannot be chosen any more.')}
            >
              Deactivate
            </Button>
          )}
          <Button
            variant="outline"
            onClick={op('duplicate', 'Duplicate', 'An inactive copy is made.')}
          >
            Duplicate
          </Button>
          {g.status !== 'Archived' && (
            <Button
              variant="outline"
              onClick={op('archive', 'Archive', 'An archived segment cannot be used.')}
            >
              Archive
            </Button>
          )}
        </div>
        <Facts
          data={{
            Description: g.description,
            'Recipient type': g.recipientType,
            Type: g.type,
            'Matching people now': q.data.count.toLocaleString('en-IN'),
            Filters:
              g.type === 'Static'
                ? g.staticIds.length + ' chosen people'
                : g.conditions.map((c) => c.field + ' ' + c.op + ' ' + c.value).join(' and '),
            Updated: when(g.updatedAt),
          }}
        />
        <p>
          A dynamic segment is worked out again each time it is used. A scheduled notification
          stores the people it reached when it was sent.
        </p>
      </Panel>
      <Panel title="Recipient preview (first 10)">
        <Records
          empty="Nobody matches."
          columns={['Name', 'Type', 'Email']}
          rows={q.data.sample.map((p) => ({ id: p.id, cells: [p.name, p.type, p.email || '—'] }))}
        />
      </Panel>
      <Panel title="Used by">
        <Records
          empty="Not used yet."
          columns={['Kind', 'Reference', 'Name']}
          rows={q.data.usedBy.map((u) => ({
            id: u.kind + u.id,
            cells: [
              u.kind,
              <Link
                key="l"
                className="underline"
                to={root + (u.kind === 'Rule' ? 'automated-rules/' : '') + u.id}
              >
                {u.id}
              </Link>,
              u.name,
            ],
          }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
