import { Page, Table } from '../../customers/shared/UI';
import { moderationStatuses, root, visibilityStatuses } from '../shared/domain';
import { reviewsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useReviewActions } from '../shared/use-ask';
import { asks } from '../shared/asks';

export default function ProductReviews() {
  const { key, initial } = useStart();
  const { ask, dialog, actions } = useReviewActions();
  return (
    <Page
      title="Product reviews"
      description="Reviews of delivered products. Administrators moderate them. Nobody edits a customer's rating or text."
      actions={
        <Go to="products/create" variant="default">
          Mock review submission
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('products', 'Review, customer, product, SKU or review text')}
        initial={initial}
        filters={{
          product: 'text',
          category: 'options',
          brand: 'options',
          seller: 'options',
          customer: 'text',
          rating: ['1', '2', '3', '4', '5'],
          verified: ['Yes', 'No'],
          moderation: moderationStatuses,
          visibility: visibilityStatuses,
          media: ['Yes', 'No'],
          reply: ['Yes', 'No'],
          reported: ['Yes', 'No'],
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
                onClick={() => {
                  ask({ ...asks.bulk(op, ids), done: clear });
                }}
              >
                {{ review: 'Start review', approve: 'Approve', reject: 'Reject', hide: 'Hide' }[op]}
              </button>
            ))}
          </>
        )}
        to={(r) => root + 'products/' + r.id}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
