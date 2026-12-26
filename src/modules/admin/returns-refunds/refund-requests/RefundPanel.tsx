import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Fields, Panel } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge, rupees, toMinor, when } from '../../payments/shared/format';
import { Breakdown, Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { outcomes, root, type Outcome, type RefundDetail, type RefundMode } from '../shared/domain';
import { useQuote, useReturnsConfig, useSend } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

/** One refund requirement: decision, payment and transactions. */
export function RefundPanel({ detail: d }: { detail: RefundDetail }) {
  const { ask, dialog } = useAsk();
  const { refund: r, value: v } = d;
  const open = d.editable && !r.closed && r.remaining > 0;
  return (
    <>
      <Panel title={'Refund ' + r.id}>
        <div className="cu-line">
          {badge(r.status)}
          {d.block && <span>{d.block}</span>}
        </div>
        <Facts
          data={{
            Source: r.kind,
            Customer: r.customer,
            Seller: r.store,
            Order: r.orderId,
            'Order payment method': r.method,
            Reviewer: r.reviewer || 'Not reviewed',
            Decided: r.decidedAt && when(r.decidedAt),
            Reason: r.reason,
            Created: when(r.createdAt),
          }}
        />
        <div className="cu-line">
          {open && r.approved < r.amount && (
            <Button permission="refunds.approve" onClick={() => ask(asks.approveRefund(r))}>
              {r.approved ? 'Approve a higher total' : 'Approve refund'}
            </Button>
          )}
          {open && !r.completed && !r.processing && (
            <Button permission="refunds.reject" variant="destructive" onClick={() => ask(asks.rejectRefund(r.id))}>
              Reject refund
            </Button>
          )}
          {open && r.completed > 0 && !r.processing && (
            <Button variant="outline" onClick={() => ask(asks.closeRefund(r.id))}>
              Close remaining balance
            </Button>
          )}
          <Go to={'/admin/payments/transactions/' + r.paymentId}>Payment</Go>
          <Go to={'/admin/orders/list/' + r.orderId}>Order</Go>
          {r.returnId && <Go to={'requests/' + r.returnId}>Return</Go>}
          <Go to={'refund-requests/' + r.id}>Refund details</Go>
        </div>
      </Panel>
      {r.payable > 0 && <PayForm key={r.payable} detail={d} />}
      <div className="cu-pair">
        <Breakdown
          title="Refund amounts"
          data={{
            'Maximum refundable': money(r.amount),
            Approved: money(r.approved),
            Completed: money(r.completed),
            Processing: money(r.processing),
            Remaining: money(r.remaining),
          }}
          note="Capped at the money that was collected for the order and not refunded yet."
        />
        {v && (
          <Breakdown
            title="Returned value at order time"
            data={{
              'Product price': money(v.gross),
              Discount: '− ' + money(v.discount),
              'Included or added tax': money(v.tax),
              'Refundable shipping': money(v.shipping),
              'Eligible refund': money(v.total),
            }}
            note="Later catalog prices do not change these amounts. Included tax is not added again."
          />
        )}
      </div>
      <Panel title="Refund transactions">
        <Records
          columns={[
            'Transaction',
            'Method',
            'Paid to',
            'Attempt',
            'Amount',
            'Status',
            'Date',
            'Action',
          ]}
          rows={d.transactions.map((t) => ({
            id: t.id,
            cells: [
              <Link key="l" className="underline" to={root + 'refund-transactions/' + t.id}>
                {t.id}
              </Link>,
              t.refund!.mode,
              t.method,
              t.refund!.attempt,
              money(t.amount),
              badge(t.status),
              when(t.date),
              t.status === 'Pending' ? (
                <Button permission="refunds.process" key="b" size="sm" onClick={() => ask(asks.settle(t.id))}>
                  Simulate result
                </Button>
              ) : t.status === 'Failed' &&
                !d.transactions.some((x) => x.refund!.retryOf === t.id) &&
                r.payable >= t.amount ? (
                <Button key="b" size="sm" variant="outline" onClick={() => ask(asks.retry(t.id))}>
                  Retry
                </Button>
              ) : (
                '—'
              ),
            ],
          }))}
          empty="No refund was sent."
        />
      </Panel>
      {dialog}
    </>
  );
}
function PayForm({ detail: d }: { detail: RefundDetail }) {
  const { refund: r } = d;
  const config = useReturnsConfig();
  const preferred = config.data?.settings.defaultMode;
  const [key] = useState(() => crypto.randomUUID());
  const [form, set] = useState({
    amount: rupees(r.payable),
    method: '',
    simulatedResult: 'Success' as string,
  });
  const send = useSend();
  const mode = (form.method ||
    (preferred && r.modes.includes(preferred) ? preferred : r.modes[0])) as RefundMode | undefined;
  const amount = toMinor(form.amount);
  const valid = Number.isInteger(amount) && amount > 0 && amount <= r.payable;
  const quote = useQuote(valid && mode ? { requirementId: r.id, amount, mode } : null);
  if (!mode)
    return (
      <Panel title="Process refund">
        <p role="alert">No refund method is available for this order and policy.</p>
      </Panel>
    );
  return (
    <Panel title="Process refund">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: 'refund',
            requirementId: r.id,
            amount,
            mode,
            outcome: form.simulatedResult as Outcome,
            key,
          });
        }}
      >
        <Fields
          data={{ ...form, method: mode as string }}
          set={set}
          keys={['amount', 'method', 'simulatedResult']}
          choices={{ method: r.modes, simulatedResult: outcomes }}
        />
        {!valid && <p role="alert">Enter an amount up to {money(r.payable)}.</p>}
        {quote.data && (
          <Records
            columns={[
              'Original payment',
              'Refund to',
              'Collected',
              'Still refundable',
              'This refund',
            ]}
            rows={quote.data.parts.map((p) => ({
              id: p.source,
              cells: [p.source, p.method, money(p.captured), money(p.available), money(p.amount)],
            }))}
          />
        )}
        {quote.error && <p role="alert">{quote.error.message}</p>}
        <p>
          This is a simulation. No bank, card or UPI account is contacted. The amount is checked
          again when it is posted.
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!valid || !quote.data || send.isPending}>
            {send.isPending ? 'Posting…' : 'Refund ' + (valid ? money(amount) : '')}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
