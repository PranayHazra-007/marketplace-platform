import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { disputeStatuses, disputeTypes, root, severities } from '../shared/domain';
import { paymentSource } from '../shared/service';
import { Go } from '../shared/UI';
import { orderLinks } from '../shared/format';

export default function Disputes() {
  const [params] = useSearchParams();
  return (
    <Page
      title="Payment disputes"
      description="Creating a dispute never issues a refund. Evidence and cases are fictional."
      actions={
        <Go to="disputes/create" variant="default">
          Create dispute
        </Go>
      }
    >
      <Table
        resource="customers"
        source={paymentSource('disputes')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          type: disputeTypes,
          status: disputeStatuses,
          severity: severities,
          customer: 'text',
          min: 'number',
          max: 'number',
        }}
        to={(r) => root + 'disputes/' + r.id}
        actions={(r) => ({
          'Payment details': root + 'transactions/PAY-' + r.context?.order,
          ...orderLinks(r),
        })}
      />
    </Page>
  );
}
