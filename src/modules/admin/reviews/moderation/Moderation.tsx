import { Page, Table } from '../../customers/shared/UI';
import { kinds, moderationStatuses, root, visibilityStatuses } from '../shared/domain';
import { reviewsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { asks } from '../shared/asks';
import { pathOf, useReviewActions } from '../shared/use-ask';

export default function Moderation() {
  const { key, initial } = useStart();
  const { ask, dialog, actions } = useReviewActions();
  return (
    <Page
      title="Review moderation"
      description="One queue for product reviews, seller ratings and delivery feedback. Criticism that follows the policy is never a reason to reject. The star rating plays no part in a decision."
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('moderation', 'Record, customer, subject or text')}
        initial={initial}
        filters={{
          kind: kinds,
          moderation: moderationStatuses,
          visibility: visibilityStatuses,
          verified: ['Yes', 'No'],
          reported: ['Yes', 'No'],
          seller: 'options',
          customer: 'text',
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
        to={(r) => root + 'moderation/' + r.id}
        actions={(r) => ({
          ...actions(r),
          'Open in its own list': root + pathOf(r.context?.kind ?? 'product') + r.id,
        })}
      />
      {dialog}
    </Page>
  );
}
