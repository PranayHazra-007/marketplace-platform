import { useParams } from 'react-router-dom';
import { Page, Table, Go, Wait } from '../shared/UI';
import { useCustomer } from '../shared/service';
export default function Activity() {
  const { customerId = '' } = useParams(),
    q = useCustomer(customerId);
  if (customerId && !q.data) return <Wait query={q} />;
  return (
    <Page
      title="Customer activity"
      description={
        (q.data?.person.name ?? 'All customers') +
        ' · Demonstration events and administrator changes, newest first.'
      }
      actions={customerId && <Go to="activity">All activity</Go>}
    >
      <Table
        key={customerId}
        resource="customer-activity"
        fixed={{ customerId }}
        filters={{ event: 'options', from: 'date', to: 'date', by: 'options' }}
        actions={(r) => ({ 'Customer profile': 'list/' + r.customerId })}
      />
    </Page>
  );
}
