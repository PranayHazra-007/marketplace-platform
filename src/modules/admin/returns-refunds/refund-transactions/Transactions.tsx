import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { refundModes, root } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Transactions() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Refund transactions"
      description="Simulated refunds in the payment ledger. Posted transactions are never edited."
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('transactions', 'Transaction, refund, order, return or customer')}
        initial={initial}
        filters={{
          method: [...refundModes, 'Imported refund'],
          status: ['Successful', 'Pending', 'Failed', 'Cancelled'],
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + (r.context?.url ?? 'refund-transactions/' + r.id)}
        actions={(r) => {
          const x = r.context ?? {};
          return {
            'Simulate result': !!x.open && (() => ask(asks.settle(r.id))),
            'Cancel refund': !!x.open && (() => ask(asks.cancelRefund(r.id))),
            Retry: !!x.failed && root + 'refund-transactions/' + r.id,
            'View refund request': !!x.requirement && root + 'refund-requests/' + x.requirement,
            'View order': '/admin/orders/list/' + x.order,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
