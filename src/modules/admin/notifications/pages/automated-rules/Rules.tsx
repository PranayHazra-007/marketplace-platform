import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table } from '../../../customers/shared/UI';
import { SimulatorDialog } from '../../components/Simulator';
import { Go, useStart } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { channels, eventTypes, recipientTypes, root, ruleStatuses } from '../../constants';
import { useSend } from '../../hooks/use-notifications';
import { listSource } from '../../services/notifications';

export default function Rules() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  const [simulate, setSimulate] = useState(false);
  const send = useSend();
  const op =
    (
      id: string,
      name: 'enable' | 'disable' | 'duplicate' | 'archive',
      title: string,
      text: string,
      destructive = false,
    ) =>
    () =>
      ask(asks.confirmed(title + ' ' + id, text, { action: 'ruleOp', id, op: name }, destructive));
  return (
    <Page
      title="Automated rules"
      description="Event → Conditions → Recipient → Template → Channels → Mock dispatch. Rules read events from the other modules' records. Nothing changes those modules."
      actions={
        <>
          <Button
            variant="outline"
            disabled={send.isPending}
            onClick={() => send.mutate({ action: 'processEvents' })}
          >
            Process business events
          </Button>
          <Button variant="outline" onClick={() => setSimulate(true)}>
            Event simulator
          </Button>
          <Go to="automated-rules/create" variant="default">
            Create rule
          </Go>
        </>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('rules', 'Rule ID, name or event')}
        initial={initial}
        filters={{
          status: ruleStatuses,
          event: eventTypes,
          recipientType: recipientTypes,
          channel: channels,
        }}
        columns
        to={(r) => root + 'automated-rules/' + r.id}
        actions={(r) => {
          const id = r.id;
          const status = String(r.values.Status);
          return {
            'View rule': root + 'automated-rules/' + id,
            'Edit rule': status !== 'Archived' && root + 'automated-rules/' + id + '/edit',
            'Enable rule':
              status === 'Disabled' &&
              op(
                id,
                'enable',
                'Enable',
                'The rule starts to react to new events. Earlier events are not handled again.',
              ),
            'Disable rule':
              status === 'Active' &&
              op(id, 'disable', 'Disable', 'The rule stops reacting to events.'),
            'Test rule with mock event': root + 'automated-rules/' + id + '?tab=Test',
            'View execution history': root + 'automated-rules/' + id + '?tab=Executions',
            'Duplicate rule': op(id, 'duplicate', 'Duplicate', 'A disabled copy is made.'),
            'Archive rule':
              status !== 'Archived' &&
              op(id, 'archive', 'Archive', 'An archived rule cannot be enabled again.', true),
          };
        }}
      />
      <Panel title="Business event feed">
        <details>
          <summary>Events that rules can react to</summary>
          <p>
            These are read from orders, payments, shipping, returns, customers, sellers, products,
            inventory, support and coupons. Simulated events are marked.
          </p>
          <Table
            key="events"
            resource="customers"
            source={listSource('events', 'Event, type or entity')}
            filters={{ type: eventTypes, from: 'date', to: 'date' }}
            columns={false}
            to={() => root + 'automated-rules'}
          />
        </details>
      </Panel>
      {simulate && <SimulatorDialog close={() => setSimulate(false)} />}
      {dialog}
    </Page>
  );
}
