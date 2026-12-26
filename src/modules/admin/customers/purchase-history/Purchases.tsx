import { useParams } from 'react-router-dom';
import { orderStatuses } from '@/modules/admin/dashboard/types';
import { Page, Table, Go, Wait } from '../shared/UI';
import { useCustomer } from '../shared/service';
export default function Purchases() {
  const { customerId = '' } = useParams(),
    q = useCustomer(customerId);
  if (customerId && !q.data) return <Wait query={q} />;
  return (
    <Page
      title="Purchase history"
      description={
        (q.data?.person.name ?? 'All customers') +
        ' · Read-only demo orders. Spending includes delivered orders only.'
      }
      actions={customerId && <Go to="purchase-history">All purchases</Go>}
    >
      <Table
        key={customerId}
        resource="customers/purchase-history"
        fixed={{ customerId }}
        filters={{
          ...(!customerId ? { customer: 'search' } : {}),
          from: 'date',
          to: 'date',
          order: orderStatuses,
          payment: ['Paid', 'Awaiting payment', 'Refunded'],
          product: 'options',
          seller: 'options',
        }}
        actions={(r) => ({ 'Order details':'/admin/orders/list/'+r.values.Order,'Payment details':'/admin/payments/transactions/PAY-'+r.values.Order,'Returns and refunds':'/admin/returns-refunds/requests?order='+r.values.Order,'Customer profile': 'list/' + r.customerId })}
      />
    </Page>
  );
}
