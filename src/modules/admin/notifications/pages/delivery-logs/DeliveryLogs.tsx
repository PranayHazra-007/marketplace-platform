import { Page, Table } from '../../../customers/shared/UI';
import { channels, deliveryStatuses, recipientTypes, root } from '../../constants';
import { useStart } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { listSource } from '../../services/notifications';

const reasons = [
  'Invalid recipient address',
  'Missing phone number',
  'Channel disabled',
  'Recipient preference restriction',
  'Simulated provider timeout',
  'Simulated rate limit',
  'Missing template variables',
  'Quiet hours',
  'No registered device',
];
export default function DeliveryLogs() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Delivery logs"
      description="One record for each recipient and channel. Contact details are masked. Retrying never adds a second delivery, and a skipped recipient is never retried."
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('deliveries', 'Delivery, recipient, notification or title')}
        initial={initial}
        filters={{
          notification: 'text',
          recipientType: recipientTypes,
          channel: channels,
          status: deliveryStatuses,
          failure: reasons,
          from: 'date',
          to: 'date',
        }}
        columns
        bulk={(ids, clear) => (
          <button
            type="button"
            className="underline"
            onClick={() =>
              ask({
                ...asks.confirmed(
                  'Retry ' + ids.length + ' deliveries',
                  'Only failures that a retry can fix are tried again, up to the retry limit.',
                  { action: 'retry', ids, scope: 'delivery' },
                ),
                done: clear,
              })
            }
          >
            Retry eligible failures
          </button>
        )}
        to={(r) => root + 'delivery-logs/' + r.id}
        actions={(r) => ({
          'View delivery details': root + 'delivery-logs/' + r.id,
          'View associated notification': root + r.context?.notification,
          'View attempt history': root + 'delivery-logs/' + r.id + '?tab=Attempts',
          'Retry failed delivery':
            r.context?.['can-retry'] === '1' &&
            (() =>
              ask(
                asks.confirmed(
                  'Retry ' + r.id,
                  'One more attempt is made. The delivery record keeps every attempt.',
                  { action: 'retry', ids: [r.id], scope: 'delivery' },
                ),
              )),
        })}
      />
      {dialog}
    </Page>
  );
}
