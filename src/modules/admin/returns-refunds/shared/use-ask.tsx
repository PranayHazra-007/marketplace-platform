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
/** Row menu shared by the lists that show returns. */
export function useReturnActions() {
  const { ask, dialog } = useAsk();
  const actions = (r: Row): Actions => {
    const x = r.context ?? {};
    const id = x.return;
    const url = root + 'requests/' + id;
    const can = (name: string) => x['can-' + name] === '1';
    return {
      'View return': url,
      'Review eligibility': can('approve') && root + 'approvals/' + id,
      'Start review': can('review') && (() => ask(asks.review(id))),
      'Approve return': can('approve') && root + 'approvals/' + id,
      'Request information': can('approve') && !can('respond') && (() => ask(asks.request(id))),
      'Reject return': can('approve') && (() => ask(asks.reject(id))),
      'Reopen review': can('reopen') && (() => ask(asks.reopen(id))),
      'Schedule reverse pickup': can('pickup') && url + '?tab=Reverse Pickup',
      'View reverse pickup': !!x.pickup && root + 'reverse-pickups/' + x.pickup,
      'View inspection': !!x.inspection && root + 'inspections/' + x.inspection,
      'View refund': !!x.refund && root + 'refund-requests/' + x.refund,
      'Create replacement': can('replace') && url + '?tab=Replacement',
      'View replacement': !!x.replacement && root + 'replacements/' + x.replacement,
      'Create dispute': !!x.managed && root + 'disputes/create?return=' + id,
      'Close return': can('resolve') && (() => ask(asks.resolve(id))),
      'Cancel return': can('cancel') && (() => ask(asks.cancel(id))),
      'View order': '/admin/orders/list/' + x.order,
      'View customer': !!r.customerId && '/admin/customers/list/' + r.customerId,
    };
  };
  return { ask, dialog, actions };
}
