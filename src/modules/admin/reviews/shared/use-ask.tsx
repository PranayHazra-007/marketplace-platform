import { useState } from 'react';
import type { Actions } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { ActionDialog } from '../../payments/shared/ActionDialog';
import { asks, type Ask } from './asks';
import { root } from './domain';
import { useSend } from './service';

/** One confirmation dialog for every short command. */
export function useAsk() {
  const [ask, open] = useState<Ask>();
  const send = useSend();
  return {
    ask: open,
    dialog: ask && (
      <ActionDialog
        key={ask.title}
        ask={ask}
        send={send}
        close={() => {
          send.reset();
          open(undefined);
        }}
      />
    ),
  };
}
/** Where a record of each type opens. */
export const pathOf = (kind: string) =>
  ({ product: 'products/', seller: 'sellers/', delivery: 'delivery/' })[kind] ?? 'products/';
/** Row menu shared by the lists of reviews. */
export function useReviewActions() {
  const { ask, dialog } = useAsk();
  const actions = (r: Row): Actions => {
    const x = r.context ?? {};
    const id = x.review ?? r.id;
    const url = root + pathOf(x.kind) + id;
    const can = (name: string) => x['can-' + name] === '1';
    return {
      'View review details': url,
      'View product': !!x.product && '/admin/products/' + x.product,
      'View customer': !!r.customerId && '/admin/customers/list/' + r.customerId,
      'View original order': '/admin/orders/list/' + x.order,
      'View shipment': !!x.shipment && '/admin/shipping/shipments/' + x.shipment,
      'Start review': can('review') && (() => ask(asks.review(id))),
      'Approve review': can('approve') && (() => ask(asks.approve(id))),
      'Reject review': can('reject') && (() => ask(asks.reject(id))),
      'Escalate review': can('escalate') && (() => ask(asks.escalate(id))),
      'Hide review': can('hide') && (() => ask(asks.hide(id))),
      'Restore review': can('restore') && (() => ask(asks.restore(id))),
      'Reply to review': can('reply') && url + '?tab=Replies',
      'View reports': root + 'reported?reviewId=' + id,
      'View moderation history': url + '?tab=Moderation History',
    };
  };
  return { ask, dialog, actions };
}
