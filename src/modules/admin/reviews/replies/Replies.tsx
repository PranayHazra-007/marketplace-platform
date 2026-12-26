import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import { replyStatuses, root } from '../shared/domain';
import { asks } from '../shared/asks';
import { reviewsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { pathOf, useAsk } from '../shared/use-ask';

export default function Replies() {
  const { key, initial } = useStart();
  const [params, set] = useSearchParams();
  const { ask, dialog } = useAsk();
  const unanswered = params.get('unanswered') === 'Yes';
  return (
    <Page
      title="Review replies"
      description="Seller and administrator answers. A reply never changes a rating and must not ask a customer to change a review."
      actions={
        <Button
          variant={unanswered ? 'default' : 'outline'}
          aria-pressed={unanswered}
          onClick={() => set(unanswered ? {} : { unanswered: 'Yes' })}
        >
          {unanswered ? 'Showing reviews without a reply' : 'Show reviews without a reply'}
        </Button>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('replies', 'Reply, review, author, message or subject')}
        initial={initial}
        filters={{
          seller: 'options',
          type: ['product', 'seller'],
          status: replyStatuses,
          author: ['Seller', 'Seller Staff', 'Admin', 'Customer Support'],
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) =>
          r.context?.unanswered ? root + pathOf(r.context.kind) + r.id : root + 'replies/' + r.id
        }
        actions={(r) => {
          const x = r.context ?? {};
          const status = String(r.values['Reply status']);
          const id = r.id;
          if (x.unanswered)
            return {
              'Reply as administrator': () => ask(asks.adminReply(id)),
              'View review': root + pathOf(x.kind) + id,
            };
          return {
            'View reply details': root + 'replies/' + id,
            'View review': root + pathOf(x.kind) + x.review,
            'Publish reply':
              status === 'Draft' && (() => ask(asks.replyOp(id, 'publish', 'Publish reply'))),
            'Approve seller reply':
              status === 'Pending Moderation' &&
              (() => ask(asks.replyOp(id, 'approve', 'Approve reply'))),
            'Reject seller reply':
              status === 'Pending Moderation' &&
              (() => ask(asks.replyOp(id, 'reject', 'Reject reply', true))),
            'Hide reply':
              status === 'Published' && (() => ask(asks.replyOp(id, 'hide', 'Hide reply', true))),
            'Restore reply':
              status === 'Hidden' && (() => ask(asks.replyOp(id, 'restore', 'Restore reply'))),
            'View reply history': root + 'replies/' + id,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
