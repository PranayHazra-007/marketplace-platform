import { Page, Table } from '../../customers/shared/UI';
import { moderationStatuses, root } from '../shared/domain';
import { reviewsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useReviewActions } from '../shared/use-ask';
import { asks } from '../shared/asks';

export default function SellerRatings() {
  const { key, initial } = useStart();
  const { ask, dialog, actions } = useReviewActions();
  return (
    <Page
      title="Seller ratings"
      description="Feedback about one seller order. It is separate from product ratings and from delivery feedback."
      actions={
        <Go to="products/create?kind=seller" variant="default">
          Mock seller rating
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('sellers', 'Rating, seller, customer, order or feedback text')}
        initial={initial}
        filters={{
          seller: 'options',
          customer: 'text',
          rating: ['1', '2', '3', '4', '5'],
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
        to={(r) => root + 'sellers/' + r.id}
        actions={(r) => ({
          ...actions(r),
          'View seller profile': '/admin/sellers/list/' + r.context?.seller,
          'View seller order': '/admin/orders/seller-orders/' + r.values['Seller order'],
          'Seller rating report': root + 'reports?report=Seller Rating Report',
        })}
      />
      {dialog}
    </Page>
  );
}
