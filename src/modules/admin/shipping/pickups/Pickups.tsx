import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { pickupStatuses, root } from '../shared/domain';
import { shippingSource, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Pickups() {
  const [params] = useSearchParams();
  const { data } = useShippingConfig();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Pickup management"
      description="A confirmed pickup records the warehouse dispatch once. Collectors are mock names."
      actions={
        <Go to="pickups/create" variant="default">
          Create pickup
        </Go>
      }
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('pickups', 'Pickup, shipment, warehouse, partner or collector')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          status: pickupStatuses.slice(1),
          warehouse: 'options',
          partner: 'options',
        }}
        to={(r) => root + 'pickups/' + r.id}
        actions={(r) => {
          const x = r.context ?? {};
          return {
            'Assign collector': !!x.ready && (() => ask(asks.collector(r.id, x.collector))),
            'Confirm pickup':
              !!x.ready &&
              !!data &&
              (() => ask(asks.picked(r.id, Number(x.packages), data.settings.confirmPickup))),
            Reschedule: !!x.open && !!data && (() => ask(asks.pickupLater(r.id, data.settings))),
            'Record failure': !!x.ready && (() => ask(asks.pickupFailed(r.id))),
            'Preview manifest': root + 'pickups/' + r.id + '?document=manifest',
            'Cancel pickup': !!x.open && (() => ask(asks.pickupCancel(r.id))),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
