import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { recent } from '../../payments/shared/format';
import { root, shipmentStatuses } from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource } from '../shared/service';
import { Go } from '../shared/UI';
import { useShipmentActions } from '../shared/use-ask';

export default function Tracking() {
  const [params] = useSearchParams();
  const { dialog, actions } = useShipmentActions();
  return (
    <Page
      title="Shipment tracking"
      description="Search by shipment, AWB, tracking number, order or customer. Locations are simulated labels, not GPS positions."
      actions={<Go to="reports?report=Delivery timeline">Timeline report</Go>}
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('tracking', 'Shipment, AWB, tracking, order or customer')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          status: shipmentStatuses,
          partner: 'options',
          delayed: yesNo,
        }}
        columns
        to={(r) => root + 'tracking/' + r.id}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
