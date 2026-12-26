import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Facts, Go } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { engagementEvents, root } from '../../constants';
import { useDetail } from '../../hooks/use-notifications';

export default function DeliveryDetails() {
  const { deliveryId = '' } = useParams();
  const q = useDetail('delivery', deliveryId);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { delivery: d, notification: n } = q.data;
  return (
    <Page
      title={d.id}
      description={d.channel + ' · ' + d.recipientName}
      actions={
        <>
          <Go to="delivery-logs">All deliveries</Go>
          {n && <Go to={n.id}>Notification</Go>}
        </>
      }
    >
      <Panel title="Delivery">
        <div className="cu-line">
          {badge(d.status)}
          <span>
            {d.attempts.length} attempt{d.attempts.length === 1 ? '' : 's'} of{' '}
            {1 + q.data.maxRetries} allowed
          </span>
          {q.data.retryable && (
            <Button
              onClick={() =>
                ask(
                  asks.confirmed(
                    'Retry ' + d.id,
                    'One more attempt is made. The record keeps every attempt.',
                    { action: 'retry', ids: [d.id], scope: 'delivery' },
                  ),
                )
              }
            >
              Retry delivery
            </Button>
          )}
        </div>
        <Facts
          data={{
            Notification: n ? (
              <Link className="underline" to={root + n.id}>
                {n.id} · {n.title}
              </Link>
            ) : (
              d.notificationId
            ),
            Recipient: d.recipientName + ' (' + d.recipientType + ')',
            Contact: d.contact,
            Channel: d.channel,
            Queued: when(d.queuedAt),
            Sent: d.sentAt ? when(d.sentAt) : '—',
            Delivered: d.deliveredAt ? when(d.deliveredAt) : '—',
            Failed: d.failedAt ? when(d.failedAt) : '—',
            'Failure reason': d.failureReason,
            Title: d.title || n?.title,
            Message: <span style={{ whiteSpace: 'pre-wrap' }}>{d.message}</span>,
          }}
        />
        {!q.data.retryable && d.status !== 'Delivered' && (
          <p>
            {d.status === 'Skipped'
              ? 'A skipped recipient is never retried.'
              : d.status === 'Failed'
                ? 'This failure cannot be fixed by a retry, or the retry limit was reached.'
                : ''}
          </p>
        )}
        <p>This is a simulated delivery. No real message was sent.</p>
      </Panel>
      <Panel title="Attempt history">
        <Records
          columns={['Attempt', 'Time', 'Result', 'Reason']}
          rows={d.attempts.map((a) => ({
            id: String(a.n),
            cells: [a.n, when(a.at), badge(a.result), a.reason || '—'],
          }))}
        />
      </Panel>
      <Panel title="Engagement (simulated)">
        <Records
          empty="No engagement recorded."
          columns={['Event', 'Time']}
          rows={engagementEvents
            .filter((e) => d.engagement[e])
            .map((e) => ({ id: e, cells: [e, when(d.engagement[e]!)] }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
