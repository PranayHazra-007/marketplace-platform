import { Page, Table } from '../../customers/shared/UI';
import { deliveryTags, moderationStatuses, root } from '../shared/domain';
import { reviewsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useReviewActions } from '../shared/use-ask';
import { asks } from '../shared/asks';

export default function DeliveryFeedback() {
  const { key, initial } = useStart();
  const { ask, dialog, actions } = useReviewActions();
  return (
    <Page
      title="Delivery feedback"
      description="Customer opinion about a delivered shipment. On-time and failed delivery rates stay in Shipping Management."
      actions={
        <Go to="products/create?kind=delivery" variant="default">
          Mock delivery feedback
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('delivery', 'Feedback, customer, order, shipment or text')}
        initial={initial}
        filters={{
          partner: 'options',
          agent: 'options',
          shipment: 'text',
          customer: 'text',
          rating: ['1', '2', '3', '4', '5'],
          tag: deliveryTags,
          moderation: moderationStatuses,
          from: 'date',
          to: 'date',
        }}
        columns
        bulk={(ids, clear) => (
          <>
            {(['review', 'approve', 'reject', 'hide'] as const).map((op) => (
              <button
                key={op}
                type="button"
                className="underline"
                onClick={() => ask({ ...asks.bulk(op, ids), done: clear })}
              >
                {{ review: 'Start review', approve: 'Approve', reject: 'Reject', hide: 'Hide' }[op]}
              </button>
            ))}
          </>
        )}
        to={(r) => root + 'delivery/' + r.id}
        actions={(r) => ({
          ...actions(r),
          'Partner performance': root + 'reports?report=Shipping Partner Rating Report',
          'Shipping Management': '/admin/shipping/shipments?search=' + r.values.Shipment,
        })}
      />
      {dialog}
    </Page>
  );
}
