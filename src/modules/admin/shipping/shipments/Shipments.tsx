import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { paymentMethods } from '../../dashboard/types';
import { recent } from '../../payments/shared/format';
import {
  assignmentStatuses,
  pickupStatuses,
  root,
  services,
  shipmentStatuses,
} from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource } from '../shared/service';
import { Go } from '../shared/UI';
import { useShipmentActions } from '../shared/use-ask';

export default function Shipments() {
  const [params] = useSearchParams();
  const { dialog, actions } = useShipmentActions();
  return (
    <Page
      title="All shipments"
      description="Shipments cannot be deleted. The last 30 days are shown first. Records from before Shipping Management are read-only."
      actions={
        <Go to="shipments/create" variant="default">
          Create shipment
        </Go>
      }
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('shipments', 'Shipment, AWB, tracking, order, customer or SKU')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          status: shipmentStatuses,
          partner: 'options',
          seller: 'options',
          warehouse: 'options',
          customer: 'text',
          zone: 'options',
          service: services,
          pickup: pickupStatuses,
          assignment: assignmentStatuses,
          method: paymentMethods,
          cod: yesNo,
          delayed: yesNo,
          source: ['Shipping', 'Order Management', 'Imported'],
        }}
        columns
        to={(r) => root + 'shipments/' + r.id}
        bulk={(ids) => (
          <>
            <Go to={'pickups/create?shipments=' + ids.join(',')}>Schedule pickup</Go>
            <Go to={'assignments/create?shipments=' + ids.join(',')}>Assign delivery</Go>
          </>
        )}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
