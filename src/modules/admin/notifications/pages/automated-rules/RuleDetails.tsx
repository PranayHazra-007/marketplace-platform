import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { Channels, Facts, Go } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { root } from '../../constants';
import { useDetail } from '../../hooks/use-notifications';
import { listSource, testRule } from '../../services/notifications';
import { useQueryClient } from '@tanstack/react-query';

const names = ['Overview', 'Executions', 'Test'];
export default function RuleDetails() {
  const { ruleId = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useDetail('rule', ruleId);
  const { ask, dialog } = useAsk();
  const client = useQueryClient();
  const [result, setResult] = useState<Awaited<ReturnType<typeof testRule>>>();
  const test = useMutation({
    mutationFn: () => testRule(ruleId),
    onSuccess: (r) => {
      setResult(r);
      void client.invalidateQueries({ queryKey: ['admin', 'notifications'] });
    },
  });
  if (!q.data) return <Wait query={q} />;
  const { rule: r } = q.data;
  const tab = names.find((n) => n === params.get('tab')) ?? names[0];
  const op =
    (name: 'enable' | 'disable' | 'duplicate' | 'archive', title: string, text: string) => () =>
      ask(
        asks.confirmed(
          title + ' ' + r.id,
          text,
          { action: 'ruleOp', id: r.id, op: name },
          name === 'archive',
        ),
      );
  return (
    <Page
      title={r.id}
      description={r.name}
      actions={
        <>
          <Go to="automated-rules">All rules</Go>
          {r.status !== 'Archived' && <Go to={'automated-rules/' + r.id + '/edit'}>Edit</Go>}
        </>
      }
    >
      <Panel title={r.name}>
        <div className="cu-line">
          {badge(r.status)}
          {badge(r.priority)}
          {r.status === 'Disabled' && (
            <Button onClick={op('enable', 'Enable', 'The rule starts to react to new events.')}>
              Enable
            </Button>
          )}
          {r.status === 'Active' && (
            <Button
              variant="outline"
              onClick={op('disable', 'Disable', 'The rule stops reacting to events.')}
            >
              Disable
            </Button>
          )}
          <Button
            variant="outline"
            onClick={op('duplicate', 'Duplicate', 'A disabled copy is made.')}
          >
            Duplicate
          </Button>
          {r.status !== 'Archived' && (
            <Button
              variant="outline"
              onClick={op('archive', 'Archive', 'An archived rule cannot be enabled again.')}
            >
              Archive
            </Button>
          )}
        </div>
        <p>
          <strong>{r.event}</strong> →{' '}
          {r.conditions.length
            ? r.conditions.map((c) => c.field + ' ' + c.op + ' ' + c.value).join(' and ')
            : 'no conditions'}{' '}
          → {r.resolution} → {q.data.template?.name ?? r.templateId} → {r.channels.join(', ')} →
          mock dispatch
        </p>
      </Panel>
      <Tabs label="Rule sections" names={names} value={tab} set={(n) => set({ tab: n })} />
      {tab === 'Overview' && (
        <>
          <Panel title="Configuration">
            <Facts
              data={{
                Description: r.description,
                Event: r.event,
                Recipient: r.recipientType + ' · ' + r.resolution,
                Segment: q.data.segment,
                Template: q.data.template ? (
                  <Link className="underline" to={root + 'templates/' + q.data.template.id}>
                    {q.data.template.name} (v{q.data.template.version}, {q.data.template.status})
                  </Link>
                ) : (
                  '—'
                ),
                Channels: <Channels list={r.channels} />,
                'Delay (minutes)': r.delayMinutes,
                'Cooldown (minutes)': r.cooldownMinutes,
                'Duplicate prevention': r.dedupe,
                'Last triggered': r.lastTriggeredAt ? when(r.lastTriggeredAt) : 'Never',
                Updated: when(r.updatedAt),
              }}
            />
            <p>
              Variables that this event can fill:{' '}
              {q.data.variables.map((k) => '{{' + k + '}}').join(', ')}
            </p>
          </Panel>
          <Panel title="Notifications created by this rule">
            <Records
              empty="None yet."
              columns={['Notification', 'Title', 'Status']}
              rows={q.data.notifications.map((n) => ({
                id: n.id,
                cells: [
                  <Link key="l" className="underline" to={root + n.id}>
                    {n.id}
                  </Link>,
                  n.title,
                  badge(n.status),
                ],
              }))}
            />
          </Panel>
        </>
      )}
      {tab === 'Executions' && (
        <Panel title="Execution history">
          <Table
            key={r.id}
            resource="customers"
            source={listSource('executions', 'Search')}
            fixed={{ ruleId: r.id }}
            filters={{
              result: ['Dispatched', 'Scheduled', 'Skipped', 'Duplicate', 'Failed', 'Test'],
              from: 'date',
              to: 'date',
            }}
            search={false}
            to={(x) =>
              x.context?.notification
                ? root + x.context.notification
                : root + 'automated-rules/' + r.id
            }
          />
        </Panel>
      )}
      {tab === 'Test' && (
        <Panel title="Test with a mock event">
          <p>
            A test shows who would be notified and what they would read. Nothing is sent and no
            notification is created. The run is kept in the execution history as a test.
          </p>
          <Button onClick={() => test.mutate()} disabled={test.isPending}>
            {test.isPending ? 'Testing…' : 'Run test'}
          </Button>
          {test.error && <p role="alert">{test.error.message}</p>}
          {result && (
            <>
              <Facts
                data={{
                  Result: badge(result.execution.result),
                  Reason: result.execution.reason,
                  Event: result.event.type + ' · ' + result.event.entityId,
                  'Would notify':
                    result.recipients.map((x) => x.name + ' (' + x.type + ')').join(', ') ||
                    'Nobody',
                }}
              />
              <Records
                columns={['Channel', 'Subject', 'Title', 'Message', 'Missing variables']}
                rows={result.previews.map((p) => ({
                  id: p.channel,
                  cells: [
                    p.channel,
                    p.subject || '—',
                    p.title || '—',
                    p.message,
                    p.missing.join(', ') || 'None',
                  ],
                }))}
              />
            </>
          )}
        </Panel>
      )}
      {dialog}
    </Page>
  );
}
