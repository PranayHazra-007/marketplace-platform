import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { encodeCsv } from '../../customers/shared/csv';
import { aggregate, groups, money, sum } from '../../orders/shared/domain';
import { openAttempt, root, type PaymentDetail } from '../shared/domain';
import { PaymentForm } from '../shared/PaymentForm';
import { usePayment } from '../shared/service';
import { Breakdown, Go, MethodLabel, Records } from '../shared/UI';
import { asks } from '../shared/asks';
import { badge, when } from '../shared/format';
import { useAsk } from '../shared/use-ask';

const tabs = [
  'Overview',
  'Transaction breakdown',
  'Payment attempts',
  'Seller allocations',
  'Refund references',
  'Reconciliation',
  'Disputes',
  'Activity timeline',
];
function exportDetails(d: PaymentDetail) {
  const csv = encodeCsv(
    d.transactions.map((t) => ({
      id: t.id,
      values: {
        Transaction: t.reference,
        Payment: d.payment.reference,
        Order: t.orderId,
        Type: t.type,
        Method: t.method,
        'Amount (INR)': t.amount / 100,
        'Fee (INR)': t.fee / 100,
        Status: t.status,
        Reconciliation: t.reconciliation,
        Date: t.date,
      },
    })),
  );
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = d.payment.id + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export default function Details() {
  const { id = '' } = useParams();
  const [params, set] = useSearchParams();
  const [paying, pay] = useState(false);
  const { ask, dialog } = useAsk();
  const q = usePayment(id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  const { payment, order, figures: f, transaction: t, collection } = d;
  const tab = params.get('tab') ?? 'Overview';
  const open = d.attempts.find(openAttempt);
  return (
    <Page
      title={t?.reference ?? payment.reference}
      description={
        'Simulated payment · ' +
        when(t?.date ?? payment.createdAt) +
        (d.editable ? '' : ' · Read-only')
      }
      actions={
        <>
          <Go to="transactions">All transactions</Go>
          <Button permission="payments.export"
            variant="outline"
            disabled={!d.transactions.length}
            onClick={() => exportDetails(d)}
          >
            Export details
          </Button>
          <Go to={'disputes/create?reference=' + (t?.id ?? payment.id)}>Create dispute</Go>
        </>
      }
    >
      <Panel title={payment.reference}>
        <div className="cu-line">
          <MethodLabel name={t?.method ?? payment.method} />
          <strong>{money(t?.amount ?? f.obligation)}</strong>
          <span>Payment</span>
          {badge(f.status)}
          {t && (
            <>
              <span>Transaction</span>
              {badge(t.status)}
            </>
          )}
        </div>
        {d.editable && (
          <div className="cu-line">
            {!open && f.outstanding > 0 && !collection && (
              <Button permission="payments.update" onClick={() => pay(true)}>
                {d.attempts.length ? 'Retry or pay balance' : 'Simulate payment'}
              </Button>
            )}
            {open && open.status !== 'Authorized' && (
              <Button permission="payments.update" onClick={() => ask(asks.simulate(open.id))}>
                Simulate provider response
              </Button>
            )}
            {open?.status === 'Authorized' && (
              <Button permission="payments.update" onClick={() => ask(asks.capture(open.id, f.authorized))}>
                Capture payment
              </Button>
            )}
            {open && (
              <Button permission="payments.update"
                variant="outline"
                onClick={() => ask(asks.close(open.id, open.status === 'Authorized'))}
              >
                {open.status === 'Authorized' ? 'Void authorization' : 'Cancel attempt'}
              </Button>
            )}
            {collection && <Go to={'cod/' + collection.id}>COD collection</Go>}
          </div>
        )}
      </Panel>
      <div className="cu-line" role="tablist" aria-label="Payment details">
        {tabs.map((name) => (
          <Button
            key={name}
            role="tab"
            aria-selected={tab === name}
            size="sm"
            variant={tab === name ? 'default' : 'outline'}
            onClick={() => set({ tab: name }, { replace: true })}
          >
            {name}
          </Button>
        ))}
      </div>
      {tab === 'Overview' && <Overview d={d} />}
      {tab === 'Transaction breakdown' && (
        <Panel title="Transactions">
          <Records
            columns={[
              'Transaction',
              'Type',
              'Method',
              'Amount',
              'Fee',
              'Status',
              'Provider reference',
              'Source',
              'Performed by',
              'Date',
            ]}
            rows={d.transactions.map((x) => ({
              id: x.id,
              cells: [
                <Link key="link" className="cu-link" to={root + 'transactions/' + x.id}>
                  {x.reference}
                </Link>,
                x.type,
                x.method,
                money(x.amount),
                money(x.fee),
                badge(x.status),
                x.providerReference || '—',
                x.sourceReference || '—',
                x.by,
                when(x.date),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Payment attempts' && (
        <Panel title="Payment attempts">
          <Records
            empty="This payment method has no online attempts."
            columns={[
              'Attempt',
              'Method',
              'Requested',
              'Status',
              'Failure reason',
              'Started',
              'Completed',
              'Session expires',
            ]}
            rows={d.attempts.map((a) => ({
              id: a.id,
              cells: [
                a.number,
                a.method,
                money(a.requested),
                badge(a.status),
                a.failureReason || '—',
                when(a.initiatedAt),
                a.completedAt ? when(a.completedAt) : '—',
                a.expiresAt ? when(a.expiresAt) : '—',
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Seller allocations' && (
        <Panel title="Seller allocations">
          <p>
            Gross customer money attributed to each seller order. It is not seller net earnings and
            does not make a settlement payable.
          </p>
          <Records
            columns={['Seller order', 'Seller', 'Transaction', 'Type', 'Allocated', 'Date']}
            rows={d.allocations.map((a) => ({
              id: a.id,
              cells: [
                a.sellerOrderId,
                a.sellerId ? (
                  <Link key="s" className="cu-link" to={'/admin/sellers/list/' + a.sellerId}>
                    {a.store}
                  </Link>
                ) : (
                  a.store
                ),
                a.transactionReference,
                a.type,
                money(a.amount),
                when(a.createdAt),
              ],
            }))}
          />
          <Records
            columns={['Seller order', 'Current value', 'Net allocated', 'Commission snapshot']}
            rows={groups(order).map((g) => ({
              id: g.id,
              cells: [
                <Link key="g" className="cu-link" to={'/admin/orders/seller-orders/' + g.id}>
                  {g.id}
                </Link>,
                money(g.total - g.adjustment),
                money(
                  sum(
                    d.allocations.filter((a) => a.sellerOrderId === g.id),
                    (a) => a.amount,
                  ),
                ),
                money(g.commission),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Refund references' && (
        <Panel title="Refund requirements">
          <p>
            A requirement is a commitment and moves no money. Returns &amp; Refunds approves it and
            posts the simulated refund.
          </p>
          <Records
            columns={[
              'Requirement',
              'Source',
              'Source reference',
              'Amount',
              'Refunded',
              'Status',
              'Created',
            ]}
            rows={d.requirements.map((r) => ({
              id: r.id,
              cells: [
                <Go key="l" to={'/admin/returns-refunds/refund-requests/' + r.id}>
                  {r.id}
                </Go>,
                r.source,
                r.sourceId,
                money(r.amount),
                money(r.completed),
                badge(r.status),
                when(r.createdAt),
              ],
            }))}
          />
          <Records
            empty="No refund transactions."
            columns={['Refund transaction', 'Amount', 'Status', 'Date']}
            rows={d.transactions
              .filter((x) => x.type === 'Refund Reference')
              .map((x) => ({
                id: x.id,
                cells: [
                  <Go key="l" to={'/admin/returns-refunds/refund-transactions/' + x.id}>
                    {x.reference}
                  </Go>,
                  money(x.amount),
                  badge(x.status),
                  when(x.date),
                ],
              }))}
          />
        </Panel>
      )}
      {tab === 'Reconciliation' && (
        <Panel title="Reconciliation">
          <p>Reconciliation never changes a payment or its amount.</p>
          <Records
            columns={['Transaction', 'Amount', 'Reconciliation']}
            rows={d.transactions.map((x) => ({
              id: x.id,
              cells: [x.reference, money(x.amount), badge(x.reconciliation)],
            }))}
          />
          <Records
            empty="No statement items reference this payment."
            columns={[
              'Batch',
              'Statement',
              'Expected',
              'Statement amount',
              'Match',
              'Discrepancy',
              'Notes',
            ]}
            rows={d.items.map((i) => ({
              id: i.id,
              cells: [
                <Link key="b" className="cu-link" to={root + 'reconciliation/' + i.batchId}>
                  {i.batchId}
                </Link>,
                i.statement || '—',
                money(i.expected),
                money(i.amount),
                badge(i.match),
                i.type || '—',
                i.notes || '—',
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Disputes' && (
        <Panel title="Disputes">
          <Records
            columns={['Dispute', 'Type', 'Amount', 'Status', 'Created']}
            rows={d.disputes.map((x) => ({
              id: x.id,
              cells: [
                <Link key="d" className="cu-link" to={root + 'disputes/' + x.id}>
                  {x.id}
                </Link>,
                x.type,
                money(x.amount),
                badge(x.status),
                when(x.createdAt),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Activity timeline' && <Timeline d={d} />}
      {paying && <PaymentForm orderId={order.id} close={() => pay(false)} />}
      {dialog}
    </Page>
  );
}
function Overview({ d }: { d: PaymentDetail }) {
  const { order, payment, figures: f, transaction: t } = d;
  const a = aggregate(order);
  return (
    <>
      <div className="cu-pair">
        <Panel title="Order">
          <Facts
            data={{
              Order: order.id,
              Customer: order.customer,
              'Customer code': order.code,
              'Order status': a.status,
              Fulfillment: a.stage,
              'Seller orders': groups(order)
                .map((g) => g.id)
                .join(', '),
            }}
          />
          <div className="cu-line">
            <Go to={'/admin/orders/list/' + order.id}>Order</Go>
            <Go to={'/admin/customers/list/' + order.customerId}>Customer</Go>
            {groups(order)
              .filter((g) => g.items[0].sellerId)
              .map((g) => (
                <Go key={g.id} to={'/admin/sellers/list/' + g.items[0].sellerId}>
                  {g.items[0].store}
                </Go>
              ))}
          </div>
        </Panel>
        <Panel title="Payment">
          <Facts
            data={{
              Method: t?.method ?? payment.method,
              'Mock provider': t?.provider ?? payment.provider,
              'Provider reference': t?.providerReference ?? '',
              'Transaction type': t?.type ?? '',
              'Processing fee': money(t?.fee ?? f.fees),
              Currency: payment.currency,
              'Failure reason': t?.failureReason ?? '',
              'Paid at': payment.paidAt && when(payment.paidAt),
            }}
          />
        </Panel>
      </div>
      <div className="cu-pair">
        <Breakdown
          title="Financial breakdown"
          data={{
            'Original order total': money(a.total),
            'Approved cancellations': money(-a.adjustment),
            'Current order obligation': money(f.obligation),
            Captured: money(f.captured),
            'Corrective reversals': money(-f.reversed),
            'Completed refunds': money(-f.refunded),
            'Net customer payment': money(f.net),
            'Outstanding payment': money(f.outstanding),
          }}
        />
        <Breakdown
          title="Holds and commitments"
          data={{
            'Authorized, not captured': money(f.authorized),
            'Pending refund requirements': money(f.committed),
            'Still refundable': money(f.refundable),
            'Processing fees': money(f.fees),
          }}
          note="Authorizations, pending attempts and failed attempts are never counted as paid."
        />
      </div>
    </>
  );
}
function Timeline({ d }: { d: PaymentDetail }) {
  return (
    <Panel title="Activity timeline">
      {!d.events.length && <p>No activity recorded.</p>}
      {d.events.map((e) => (
        <article key={e.id} className="border-l-2 py-2 pl-4 break-words">
          <strong>{e.type}</strong>
          <p>
            {e.description}
            {e.next && ' · ' + (e.previous ? e.previous + ' → ' : '') + e.next}
          </p>
          <small>
            {when(e.date)} · {e.by} · {e.reference}
          </small>
        </article>
      ))}
      <p>History is kept in this browser and is not tamper-proof.</p>
    </Panel>
  );
}
