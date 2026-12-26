import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { root, rtoReasons, rtoStatuses } from '../shared/domain';
import { shippingSource } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Rto() {
  const [params] = useSearchParams();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="RTO management"
      description="Undelivered shipments on their way back to a warehouse. Customer returns are in Returns & Refunds."
      actions={<Go to="reports?report=RTO">RTO report</Go>}
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('rto', 'Shipment, order, customer or SKU')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          status: rtoStatuses,
          reason: rtoReasons,
          partner: 'options',
          seller: 'options',
        }}
        columns
        to={(r) => root + 'rto/' + r.id}
        actions={(r) => {
          const status = r.context?.rto ?? '';
          const step = (action: Parameters<typeof asks.rtoStep>[0]) => () =>
            ask(asks.rtoStep(action, r.id));
          return {
            Approve: status === 'Requested' && step('rtoApprove'),
            'Dispatch return': ['Approved', 'Initiated'].includes(status) && step('rtoDispatch'),
            'Receive units': status === 'In Transit' && root + 'rto/' + r.id,
            'Record inspection': status === 'Inspection Pending' && root + 'rto/' + r.id,
            'Restock accepted units': status === 'Inspected' && step('rtoRestock'),
            'View shipment': root + 'shipments/' + r.context?.shipment,
            'View order': '/admin/orders/list/' + r.context?.order,
            'Cancel return':
              ['Requested', 'Approved', 'Initiated'].includes(status) &&
              (() => ask(asks.rtoCancel(r.id))),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
