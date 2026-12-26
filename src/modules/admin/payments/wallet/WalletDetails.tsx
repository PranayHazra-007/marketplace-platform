import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { useCustomer } from '../../customers/shared/service';
import { money } from '../../orders/shared/domain';
import { usePayment } from '../shared/service';
import { Go } from '../shared/UI';
import { asks } from '../shared/asks';
import { badge, when } from '../shared/format';
import { useAsk } from '../shared/use-ask';

export default function WalletDetails() {
  const { id = '' } = useParams();
  const q = usePayment(id);
  const customer = useCustomer(q.data?.order.customerId);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { transaction: t, transactions, order, payment, figures: f, editable } = q.data;
  const entry = customer.data?.entries.find((e) => e.id === t?.sourceReference);
  const reversal = transactions.find(
    (x) => x.type === 'Corrective Reversal' && x.sourceReference === t?.id,
  );
  if (!t || t.methodType !== 'Wallet')
    return (
      <Page title={id} description="This reference is not a wallet transaction.">
        <Panel>
          <Go to={'transactions/' + payment.id}>Payment details</Go>
        </Panel>
      </Page>
    );
  return (
    <Page
      title={t.reference}
      description={'Simulated wallet payment · ' + when(t.date)}
      actions={<Go to="wallet">Wallet payments</Go>}
    >
      <Panel title={order.customer}>
        <div className="cu-line">
          <strong>{money(t.amount)}</strong>
          {badge(t.status)}
          {reversal && badge('Reversed')}
        </div>
        <div className="cu-line">
          {editable && t.type === 'Wallet Debit' && !reversal && (
            <Button permission="payments.update" variant="outline" onClick={() => ask(asks.reverse(t.id))}>
              Reverse payment
            </Button>
          )}
          <Go to={'/admin/customers/wallet-rewards/' + order.customerId}>
            Customer wallet history
          </Go>
          <Go to={'/admin/orders/list/' + order.id}>Order</Go>
          <Go to={'transactions/' + t.id}>Payment details</Go>
        </div>
      </Panel>
      <div className="cu-pair">
        <Panel title="Payment">
          <Facts
            data={{
              Type: t.type,
              Order: order.id,
              'Payment status': f.status,
              'Order outstanding': money(f.outstanding),
              'Reversed by': reversal?.id ?? '',
            }}
          />
        </Panel>
        <Panel title="Linked ledger entry">
          {entry ? (
            <Facts
              data={{
                Entry: entry.id,
                Wallet: entry.walletId,
                Type: entry.type,
                Before: money(entry.before),
                Amount: money(entry.amount),
                After: money(entry.after),
                Reference: entry.reference,
              }}
            />
          ) : (
            <p>
              {t.type === 'Corrective Reversal'
                ? 'Corrects ' +
                  t.sourceReference +
                  '. The credit is in the customer wallet history.'
                : 'The imported order snapshot has no ledger entry reference.'}
            </p>
          )}
        </Panel>
      </div>
      {dialog}
    </Page>
  );
}
