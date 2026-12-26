import { Page, Table } from '../../customers/shared/UI';
import { approvalStatuses, reasons, resolutions, root } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useReturnActions } from '../shared/use-ask';

export default function Approvals() {
  const { key, initial } = useStart();
  const { dialog, actions } = useReturnActions();
  return (
    <Page
      title="Return approvals"
      description="Review requests before a pickup. A decision here never changes stock or money."
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('approvals', 'Return, order, customer, product or SKU')}
        initial={initial}
        filters={{
          approval: approvalStatuses,
          reason: reasons,
          resolution: resolutions,
          seller: 'options',
          category: 'options',
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'approvals/' + r.id}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
