import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { asks } from '../shared/asks';
import { useRecord } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function TransactionDetails() {
  const { id = '' } = useParams();
  const q = useRecord('refund-transactions', id);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { refund: r, transactions } = q.data;
  const t = transactions.find((x) => x.id === id);
  if (!t) return <Panel title="Transaction not found">Open it from the list again.</Panel>;
  const info = t.refund!;
  const retried = transactions.find((x) => x.refund!.retryOf === t.id);
  return (
    <Page
      title={t.id}
      description={info.mode + ' · attempt ' + info.attempt}
      actions={<Go to="refund-transactions">All refund transactions</Go>}
    >
      <Panel title="Refund transaction">
        <div className="cu-line">{badge(t.status)}</div>
        <Facts
          data={{
            Amount: money(t.amount),
            'Refund method': info.mode,
            'Paid to': t.method,
            'Original payment': info.source,
            Provider: t.provider + ' (simulated)',
            'Refund request': r.id,
            Source: r.kind,
            Order: t.orderId,
            Customer: r.customer,
            'Wallet entry': info.walletEntryId || 'None',
            'Retry of': info.retryOf || 'First attempt',
            Failure: t.failureReason || 'None',
            Created: when(t.createdAt),
            Updated: when(t.date),
            By: t.by,
          }}
        />
        <div className="cu-line">
          {t.status === 'Pending' && (
            <>
              <Button permission="refunds.process" onClick={() => ask(asks.settle(t.id))}>Simulate result</Button>
              <Button variant="destructive" onClick={() => ask(asks.cancelRefund(t.id))}>
                Cancel refund
              </Button>
            </>
          )}
          {t.status === 'Failed' && !retried && r.payable >= t.amount && (
            <Button onClick={() => ask(asks.retry(t.id))}>Retry</Button>
          )}
          {retried && <Go to={'refund-transactions/' + retried.id}>Retry {retried.id}</Go>}
          <Go to={'refund-requests/' + r.id}>Refund request</Go>
          <Go to={'/admin/payments/transactions/' + r.paymentId}>Payment</Go>
          {info.walletEntryId && (
            <Go to={'/admin/customers/list/' + r.customerId}>Customer wallet</Go>
          )}
        </div>
      </Panel>
      {dialog}
    </Page>
  );
}
