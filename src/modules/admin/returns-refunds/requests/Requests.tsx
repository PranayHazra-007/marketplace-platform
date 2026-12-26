import { Page, Table } from '../../customers/shared/UI';
import { refundStatuses } from '../../payments/shared/domain';
import {
  approvalStatuses,
  inspectionStatuses,
  reasons,
  resolutions,
  returnStatuses,
  root,
} from '../shared/domain';
import { returnsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useReturnActions } from '../shared/use-ask';

export default function Requests() {
  const { key, initial } = useStart();
  const { dialog, actions } = useReturnActions();
  return (
    <Page
      title="Return requests"
      description="Requests for delivered products. Returns of the imported order history are read-only."
      actions={
        <Go to="requests/create" variant="default">
          Create mock return
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('requests', 'Return, order, customer, product or SKU')}
        initial={initial}
        filters={{
          customer: 'text',
          seller: 'options',
          category: 'options',
          reason: reasons,
          resolution: resolutions,
          status: returnStatuses,
          approval: approvalStatuses,
          inspection: inspectionStatuses,
          refund: refundStatuses,
          from: 'date',
          to: 'date',
        }}
        columns
        bulk={() => null}
        to={(r) => root + 'requests/' + r.id}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
