import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { asks } from '../shared/asks';
import { useRecord, useShippingConfig } from '../shared/service';
import { Go, Timeline } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function TrackingDetails() {
  const { shipmentId = '' } = useParams();
  const q = useRecord('shipments', shipmentId);
  const { data: config } = useShippingConfig();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { shipment: t, assignment, delayed, context: x } = q.data;
  return (
    <Page
      title={'Tracking ' + t.id}
      description={t.partner + ' · ' + t.service}
      actions={
        <>
          <Go to="tracking">Find another shipment</Go>
          <Go to={'shipments/' + t.id}>Shipment details</Go>
        </>
      }
    >
      <Panel title="Current status">
        <div className="cu-line">
          {badge(t.status)}
          {delayed && badge('Delayed')}
        </div>
        <Facts
          data={{
            AWB: t.awb || 'Not generated',
            'Tracking number': t.tracking || 'Not generated',
            'Last location': t.events.at(-1)?.location ?? 'No event',
            Destination: t.city,
            Assignee: assignment?.assignee ?? 'Not assigned',
            'Expected delivery': t.promised || 'Not recorded',
            Delivered: t.deliveredAt && when(t.deliveredAt),
          }}
        />
        {x.canTrack && config && (
          <div className="cu-line">
            {config.settings.mockTracking ? (
              <Button permission="shipping.update" onClick={() => ask(asks.track(t))}>Simulate tracking event</Button>
            ) : (
              <p>Simulated tracking events are disabled in Shipping Settings.</p>
            )}
            {x.canDeliver && (
              <Go to={'shipments/' + t.id + '?tab=Proof of Delivery'}>Confirm delivery</Go>
            )}
            {x.canDeliver && (
              <Button permission="shipping.update" variant="outline" onClick={() => ask(asks.fail(t.id))}>
                Record failed attempt
              </Button>
            )}
          </div>
        )}
      </Panel>
      <Panel title="Timeline, newest first">
        <Timeline events={t.events} />
      </Panel>
      {dialog}
    </Page>
  );
}
