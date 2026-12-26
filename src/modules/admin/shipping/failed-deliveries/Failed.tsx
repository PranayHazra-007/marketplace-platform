import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { failureReasons, root, shipmentStatuses } from '../shared/domain';
import { shippingSource } from '../shared/service';
import { Go } from '../shared/UI';
import { useShipmentActions } from '../shared/use-ask';

export default function Failed() {
  const [params] = useSearchParams();
  const { ask, dialog, actions, config } = useShipmentActions();
  return (
    <Page
      title="Failed deliveries"
      description="A failed attempt does not restore stock or create a refund. Earlier attempts stay in the list as Superseded."
      actions={<Go to="reports?report=Delivery attempts">Attempt report</Go>}
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('failed', 'Shipment, order, customer or SKU')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          status: ['Superseded', ...shipmentStatuses.slice(8)],
          reason: failureReasons,
          partner: 'options',
          seller: 'options',
          warehouse: 'options',
        }}
        to={(r) => root + 'failed-deliveries/' + r.id}
        actions={(r) => {
          const x = r.context ?? {};
          const link = { 'View shipment': root + 'shipments/' + x.shipment };
          if (!x.latest) return link;
          return {
            ...actions(r),
            Reassign:
              !!x.assignment && !!config && (() => ask(asks.reassign(x.assignment, config))),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
