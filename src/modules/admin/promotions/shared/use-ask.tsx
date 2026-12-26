import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ActionDialog } from '../../payments/shared/ActionDialog';
import type { Actions } from '../../customers/shared/UI';
import { asks, type PromotionAsk } from './asks';
import { root, type View } from './domain';
import { useSend } from './service';
import { copy } from './copy';

/** One confirmation dialog for every promotion command. */
export function useAsk() {
  const [ask, open] = useState<PromotionAsk>();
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
export type Subject = {
  id: string;
  /** The row context: effective and configured status, approval, code and home page. */
  context?: Record<string, string>;
};
/** Row menu and detail buttons. A promotion has the same actions in every submodule that lists it. */
export function usePromotionActions(view?: View) {
  const { ask, dialog } = useAsk();
  const nav = useNavigate();
  const actions = ({ id, context }: Subject): Actions => {
    const x = context ?? {};
    const home = view ?? x.view;
    const configured = x.configured;
    const pending = x.approval === 'Pending';
    const live = configured === 'Active';
    const open = configured !== 'Archived';
    return {
      Edit: open && home + '/' + id + '/edit',
      Duplicate: () =>
        ask(asks.duplicate(id, x.name, (copyId) => nav(root + home + '/' + copyId + '/edit'))),
      'Copy Code': !!x.code && (() => void copy(x.code)),
      'Preview Eligibility': 'overview/simulator?promotionId=' + id,
      Activate:
        open &&
        !live &&
        !pending &&
        x.approval !== 'Rejected' &&
        (() => ask(asks.activate(id, x.status === 'Scheduled' || configured === 'Draft'))),
      Pause: live && (() => ask(asks.pause(id))),
      Approve: pending && (() => ask(asks.approve(id))),
      Reject: pending && (() => ask(asks.reject(id))),
      'View Usage History': 'usage-history?promotionId=' + id,
      Archive: open && (() => ask(asks.archive(id))),
      'Delete Draft':
        !!x.canDelete && (() => ask(asks.remove(id, () => nav(root + home, { replace: true })))),
    };
  };
  return { ask, dialog, actions };
}
