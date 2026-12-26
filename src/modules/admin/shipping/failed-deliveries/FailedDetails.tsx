import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { address, money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { useRecord, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function FailedDetails() {
  const { id = '' } = useParams();
  const q = useRecord('shipments', id);
  const { data: config } = useShippingConfig();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { shipment: t, assignment, cash, context: x } = q.data;
  const attempt = t.attempts.find((a) => a.id === id) ?? t.attempts.at(-1);
  return (
    <Page
      title={'Failed delivery ' + (attempt?.id ?? '')}
      description={t.id + ' · ' + t.customer}
      actions={<Go to="failed-deliveries">All failed deliveries</Go>}
    >
      <Panel title="Attempt">
        <div className="cu-line">
          {attempt && badge(attempt.status)}
          {badge(t.status)}
        </div>
        {attempt && (
          <Facts
            data={{
              Attempt: attempt.number + ' of ' + (config?.settings.maximumAttempts ?? '…'),
              Date: when(attempt.date),
              Agent: attempt.by,
              Reason: attempt.reason,
              Notes: attempt.notes,
              'Mock evidence reference': attempt.evidence,
              'Next step': attempt.next,
              ...(cash
                ? { 'Cash not collected': money(Math.max(0, cash.expected - cash.collected)) }
                : {}),
            }}
          />
        )}
        <div className="cu-line">
          {x.canReschedule && (
            <Button permission="shipping.update" onClick={() => ask(asks.reschedule(t.id))}>Reschedule delivery</Button>
          )}
          {x.assignment && config && (
            <Button permission="shipping.assign" variant="outline" onClick={() => ask(asks.reassign(x.assignment, config))}>
              Reassign
            </Button>
          )}
          {x.canAssign && config && (
            <Button permission="shipping.assign" variant="outline" onClick={() => ask(asks.assign(t.id, config))}>
              Assign delivery
            </Button>
          )}
          {x.managed && (
            <Button permission="shipping.update" variant="outline" onClick={() => ask(asks.exception(t.id))}>
              Report exception
            </Button>
          )}
          {x.canReturn && config && (
            <Button permission="shipping.update" variant="destructive" onClick={() => ask(asks.rto(t.id, config))}>
              Return to origin
            </Button>
          )}
          <Go to={'shipments/' + t.id}>Shipment</Go>
          <Go to={'/admin/orders/list/' + t.orderId}>Order</Go>
        </div>
      </Panel>
      <div className="cu-pair">
        <Panel title="Address review">
          <Facts data={{ 'Order snapshot': t.address ? address(t.address) : t.city }} />
          <p>
            The order address is a snapshot and cannot be edited here. Report an Invalid Address
            exception so that the order team can contact the customer.
          </p>
          <Go to={'/admin/customers/list/' + t.customerId}>Customer addresses</Go>
        </Panel>
        <Panel title="Assignment">
          <Facts
            data={{
              Assignee: assignment?.assignee ?? 'Not assigned',
              Status: assignment?.status ?? 'Unassigned',
              'Expected delivery': t.promised,
            }}
          />
        </Panel>
      </div>
      <Panel title="Attempt history">
        <Records
          columns={['Attempt', 'Date', 'Result', 'Reason', 'Notes', 'Next step', 'Agent']}
          rows={t.attempts.map((a) => ({
            id: a.id,
            cells: [
              a.number,
              when(a.date),
              badge(a.status),
              a.reason || '—',
              a.notes || '—',
              a.next || '—',
              a.by,
            ],
          }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
