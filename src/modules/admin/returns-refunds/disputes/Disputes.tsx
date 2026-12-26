import { Page, Table } from '../../customers/shared/UI';
import { disputeStatuses, disputeTypes, root, severities } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';

export default function Disputes() {
  const { key, initial } = useStart();
  return (
    <Page
      title="Return disputes"
      description="Disagreements about a return. A dispute never moves money or stock by itself."
      actions={
        <Go to="disputes/create" variant="default">
          Create dispute
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('disputes', 'Dispute, return, order, customer or type')}
        initial={initial}
        filters={{
          status: disputeStatuses,
          severity: severities,
          type: disputeTypes,
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'disputes/' + r.id}
        actions={(r) => ({
          'View return': root + 'requests/' + r.context?.return,
          'View order': '/admin/orders/list/' + r.context?.order,
        })}
      />
    </Page>
  );
}
