import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { disputeTransitions, remedies, type Dispute, type PaymentDetail } from '../shared/domain';
import { useDispute, usePayment, useSend } from '../shared/service';
import { Go, Records } from '../shared/UI';
import { badge, rupees, toMinor, when } from '../shared/format';

export default function DisputeDetails() {
  const { id = '' } = useParams();
  const q = useDispute(id);
  const payment = usePayment(q.data?.orderId ?? '');
  if (!q.data) return <Wait query={q} />;
  if (!payment.data) return <Wait query={payment} />;
  const d = q.data;
  const { order, requirements, events } = payment.data;
  return (
    <Page
      title={d.id}
      description={d.type + ' · simulated case'}
      actions={<Go to="disputes">All disputes</Go>}
    >
      <Panel title={order.customer}>
        <div className="cu-line">
          <strong>{money(d.amount)}</strong>
          {badge(d.status)}
          <span>{d.severity} severity</span>
        </div>
        <Facts
          data={{
            Description: d.description,
            Transaction: d.transactionReference,
            Order: d.orderId,
            Reviewer: d.reviewer || 'Unassigned',
            Created: when(d.createdAt),
            Resolved: d.resolvedAt && when(d.resolvedAt),
            Remedy: d.remedy,
            Resolution: d.resolution,
          }}
        />
        <div className="cu-line">
          <Go to={'transactions/' + (d.transactionReference || d.paymentId)}>Payment details</Go>
          <Go to={'/admin/orders/list/' + d.orderId}>Order</Go>
          <Go to={'/admin/customers/list/' + d.customerId}>Customer</Go>
        </div>
      </Panel>
      {d.status !== 'Closed' && (
        <Review
          key={d.status + d.notes.length + d.evidence.length + d.reviewer}
          d={d}
          payment={payment.data}
        />
      )}
      <div className="cu-pair">
        <Panel title="Mock evidence">
          {!d.evidence.length && <p>No evidence attached.</p>}
          <ul>
            {d.evidence.map((e, i) => (
              <li key={i}>{e} · simulated</li>
            ))}
          </ul>
        </Panel>
        <Panel title="Internal notes">
          {!d.notes.length && <p>No notes recorded.</p>}
          {d.notes.map((n) => (
            <article key={n.id}>
              <p>{n.content}</p>
              <small>
                {n.by} · {when(n.date)}
              </small>
            </article>
          ))}
        </Panel>
      </div>
      <Panel title="Linked refund requirements">
        <Records
          columns={['Requirement', 'Amount', 'Status', 'Created']}
          rows={requirements
            .filter((r) => r.sourceId === d.id)
            .map((r) => ({
              id: r.id,
              cells: [
                <Go key="l" to={'/admin/returns-refunds/refund-requests/' + r.id}>
                  {r.id}
                </Go>,
                money(r.amount),
                badge(r.status),
                when(r.createdAt),
              ],
            }))}
        />
      </Panel>
      <Panel title="Activity">
        <Records
          columns={['Event', 'Details', 'Change', 'By', 'Date']}
          rows={events
            .filter((e) => e.reference === d.id)
            .map((e) => ({
              id: e.id,
              cells: [
                e.type,
                e.description || '—',
                e.previous === e.next ? '—' : (e.previous && e.previous + ' → ') + e.next,
                e.by,
                when(e.date),
              ],
            }))}
        />
      </Panel>
    </Page>
  );
}
function Review({ d, payment }: { d: Dispute; payment: PaymentDetail }) {
  const limit = Math.min(payment.figures.refundable, d.amount);
  const [v, set] = useState({
    status: d.status as string,
    reviewer: d.reviewer || 'Super Admin',
    note: '',
    evidence: '',
    resolution: '',
    remedy: 'No financial change' as (typeof remedies)[number],
    refundAmount: rupees(limit),
  });
  const send = useSend();
  const resolving = v.status === 'Resolved' && d.status !== 'Resolved';
  return (
    <Panel title="Review dispute">
      <Fields
        data={v}
        set={set}
        keys={[
          'status',
          'reviewer',
          'note',
          'evidence',
          ...(resolving ? (['resolution', 'remedy'] as const) : []),
          ...(resolving && v.remedy === 'Refund requirement' ? (['refundAmount'] as const) : []),
        ]}
        choices={{ status: [d.status, ...disputeTransitions[d.status]], remedy: remedies }}
      />
      {resolving && (
        <p>
          A refund requirement is a pending commitment of up to {money(limit)}. It moves no money.
          The original transaction is kept.
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button permission="payments.update"
          disabled={send.isPending}
          onClick={() =>
            send.mutate({
              action: 'review',
              id: d.id,
              status: v.status as Dispute['status'],
              reviewer: v.reviewer,
              note: v.note,
              evidence: v.evidence,
              resolution: v.resolution,
              remedy: v.remedy,
              refund: toMinor(v.refundAmount),
            })
          }
        >
          Save review
        </Button>
      </div>
    </Panel>
  );
}
