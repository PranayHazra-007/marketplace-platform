import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import { paymentMethods } from '../../dashboard/types';
import { refundStatuses } from '../../payments/shared/domain';
import { toMinor } from '../../payments/shared/format';
import { asks } from '../shared/asks';
import { refundSources, root } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function RefundRequests() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Refund requests"
      description="Every refund that is owed: returns, cancellations, packages returned to origin, disputes and corrections."
      actions={
        <Button permission="refunds.process" variant="outline" onClick={() => ask(asks.require())}>
          Request compensation
        </Button>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('refunds', 'Refund, order, return or customer')}
        initial={initial}
        filters={{
          kind: refundSources,
          status: refundStatuses,
          method: paymentMethods,
          open: ['Yes', 'No'],
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'refund-requests/' + r.id}
        actions={(r) => {
          const x = r.context ?? {};
          const minor = (name: string) => toMinor(Number(r.values[name + ' (INR)']));
          return {
            'Approve refund':
              !!x.approve &&
              (() =>
                ask(
                  asks.approveRefund({
                    id: r.id,
                    amount: minor('Maximum'),
                    approved: minor('Approved'),
                  }),
                )),
            'Process refund': !!x.pay && root + 'refund-requests/' + r.id,
            'Reject refund': !!x.reject && (() => ask(asks.rejectRefund(r.id))),
            'Add note': !!x.editable && (() => ask(asks.refundNote(r.id))),
            'View return': !!x.return && root + 'requests/' + x.return,
            'View payment': '/admin/payments/transactions/PAY-' + x.order,
            'View order': '/admin/orders/list/' + x.order,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
