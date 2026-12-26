import type { Ask as BaseAsk, Form } from '../../payments/shared/asks';
import { moderationReasons, replyAuthors, reportReasons, severities, type Command } from './domain';

export type Ask = BaseAsk<Command>;
const text = (d: Form, key: string) => String(d[key] ?? '');
type Moderated = 'reject' | 'hide';
/** Rejecting or hiding needs a documented reason. */
const withReason =
  (action: Moderated, title: string, description: string) =>
  (id: string): Ask => ({
    title: title + ' ' + id,
    description,
    destructive: true,
    data: { reason: moderationReasons[0], note: '' },
    choices: { reason: moderationReasons },
    submit: (d) => ({ action, id, reason: text(d, 'reason'), note: text(d, 'note') }),
  });
type Noted = 'approve' | 'restore' | 'requestInfo' | 'note' | 'review';
const withNote =
  (action: Noted, title: string, description: string) =>
  (id: string): Ask => ({
    title: title + ' ' + id,
    description,
    data: { note: '' },
    submit: (d) => ({ action, id, reason: '', note: text(d, 'note') }),
  });
export const asks = {
  review: withNote('review', 'Start review of', 'The record moves to Under Review.'),
  approve: withNote(
    'approve',
    'Approve',
    'An approved record is published and counts in the public rating. An edited version replaces the public one.',
  ),
  reject: withReason(
    'reject',
    'Reject',
    'The original text and rating are kept. Criticism of a product, seller or delivery is not a reason.',
  ),
  hide: withReason(
    'hide',
    'Hide',
    'The review leaves the public rating. It can be restored later.',
  ),
  restore: withNote(
    'restore',
    'Restore',
    'The review becomes public and counts in the rating again.',
  ),
  requestInfo: withNote(
    'requestInfo',
    'Request information for',
    'Write what the customer should add. The record stays in the queue.',
  ),
  note: withNote('note', 'Add internal note to', 'Only administrators see internal notes.'),
  escalate: (id: string): Ask => ({
    title: 'Escalate ' + id,
    description: 'A second moderator decides.',
    data: { reason: '', note: '' },
    submit: (d) => ({ action: 'escalate', id, reason: text(d, 'reason'), note: text(d, 'note') }),
  }),
  archive: (id: string): Ask => ({
    title: 'Archive ' + id,
    description: 'An archived record leaves the working lists. Its history stays.',
    destructive: true,
    data: { reason: '' },
    submit: (d) => ({ action: 'archive', id, reason: text(d, 'reason'), note: '' }),
  }),
  withdraw: (id: string): Ask => ({
    title: 'Withdraw ' + id + ' (mock customer action)',
    description:
      'Development only. A customer withdraws the review. The same purchase can be reviewed again.',
    destructive: true,
    data: { reason: '' },
    submit: (d) => ({ action: 'withdraw', id, reason: text(d, 'reason') }),
  }),
  adminReply: (reviewId: string): Ask => ({
    title: 'Reply to ' + reviewId + ' as administrator',
    description:
      'The reply shows the marketplace as its author. It must not ask the customer to change the review or contain private details.',
    data: { message: '', publish: true },
    submit: (d) => ({
      action: 'reply',
      reviewId,
      author: 'Admin',
      authorRef: '',
      message: text(d, 'message'),
      publish: !!d.publish,
    }),
  }),
  sellerReply: (reviewId: string, sellerId: string): Ask => ({
    title: 'Mock seller reply to ' + reviewId,
    description:
      'Development only, until the Seller Panel exists. A seller reply waits for moderation when the settings ask for it.',
    data: { author: replyAuthors[0], message: '', publish: true },
    choices: { author: ['Seller', 'Seller Staff'] },
    submit: (d) => ({
      action: 'reply',
      reviewId,
      author: text(d, 'author') as 'Seller',
      authorRef: sellerId,
      message: text(d, 'message'),
      publish: !!d.publish,
    }),
  }),
  replyOp: (
    id: string,
    op: 'publish' | 'approve' | 'reject' | 'hide' | 'restore' | 'archive',
    title: string,
    reasoned = false,
  ): Ask => ({
    title: title + ' ' + id,
    destructive: op === 'reject' || op === 'hide',
    data: reasoned ? { reason: '' } : {},
    submit: (d) => ({ action: 'replyUpdate', id, op, message: '', reason: text(d, 'reason') }),
  }),
  replyEdit: (id: string, message: string): Ask => ({
    title: 'Edit reply ' + id,
    description:
      'Earlier versions stay in the reply history. An edited seller reply may go back to moderation.',
    data: { message },
    submit: (d) => ({
      action: 'replyUpdate',
      id,
      op: 'edit',
      message: text(d, 'message'),
      reason: '',
    }),
  }),
  media: (id: string, op: 'approve' | 'hide' | 'restore'): Ask => ({
    title:
      { approve: 'Approve media', hide: 'Hide media', restore: 'Restore media' }[op] + ' ' + id,
    description:
      op === 'hide'
        ? 'Only this file leaves the public review. The review stays as it is.'
        : op === 'approve'
          ? 'An approved file shows with the review while the review is public.'
          : 'The file shows with the review again.',
    destructive: op === 'hide',
    data: op === 'hide' ? { reason: moderationReasons[7] } : {},
    choices: op === 'hide' ? { reason: moderationReasons } : undefined,
    submit: (d) => ({ action: 'media', id, op, reason: text(d, 'reason') }),
  }),
  report: (reviewId: string): Ask => ({
    title: 'Record a report on ' + reviewId,
    description: 'A report is an allegation. It never hides or removes the review.',
    data: {
      reporterType: 'Admin',
      reporterRef: 'Super Admin',
      reason: reportReasons[0],
      severity: 'Medium',
      description: '',
    },
    choices: {
      reporterType: ['Customer', 'Seller', 'Admin', 'System'],
      reason: reportReasons,
      severity: severities,
    },
    submit: (d) => ({
      action: 'report',
      reviewId,
      reporterType: text(d, 'reporterType') as 'Admin',
      reporterRef: text(d, 'reporterRef'),
      reason: text(d, 'reason') as (typeof reportReasons)[number],
      severity: text(d, 'severity') as 'Medium',
      description: text(d, 'description'),
      evidence: [],
    }),
  }),
  step: (id: string, op: 'assign' | 'investigate' | 'reopen' | 'dismiss', title: string): Ask => ({
    title: title + ' ' + id,
    description:
      op === 'dismiss'
        ? 'Dismiss a report that is invalid. Explain why. The review is not changed.'
        : op === 'assign'
          ? 'Choose who investigates.'
          : undefined,
    destructive: op === 'dismiss',
    data: op === 'assign' ? { moderator: '' } : op === 'investigate' ? {} : { notes: '' },
    submit: (d) => ({
      action: 'reportStep',
      id,
      op,
      moderator: text(d, 'moderator'),
      notes: text(d, 'notes'),
      outcome: 'No action',
      reason: '',
      supportCase: false,
    }),
  }),
  resolve: (id: string): Ask => ({
    title: 'Resolve report ' + id,
    description:
      'Choose the result. Hiding or rejecting changes the review through the normal moderation rules and needs a reason. Resolution notes are required.',
    data: { outcome: 'No action', reason: moderationReasons[0], notes: '', supportCase: false },
    choices: { outcome: ['No action', 'Hidden', 'Rejected'], reason: moderationReasons },
    submit: (d) => ({
      action: 'reportStep',
      id,
      op: 'resolve',
      moderator: '',
      notes: text(d, 'notes'),
      outcome: text(d, 'outcome') as 'Hidden',
      reason: text(d, 'reason'),
      supportCase: !!d.supportCase,
    }),
  }),
  bulk: (op: 'review' | 'approve' | 'reject' | 'hide', ids: string[]): Ask => ({
    title:
      { review: 'Start review of', approve: 'Approve', reject: 'Reject', hide: 'Hide' }[op] +
      ' ' +
      ids.length +
      ' records',
    description: 'Every selected record must allow this step, or nothing changes.',
    destructive: op === 'reject' || op === 'hide',
    data: op === 'reject' || op === 'hide' ? { reason: moderationReasons[0] } : {},
    choices: op === 'reject' || op === 'hide' ? { reason: moderationReasons } : undefined,
    submit: (d) => ({ action: 'bulk', op, ids, reason: text(d, 'reason') }),
  }),
  vote: (reviewId: string, customers: { id: string; name: string }[]): Ask => ({
    title: 'Mock helpful vote for ' + reviewId,
    description: 'Development only. A customer can vote once on a review that they did not write.',
    data: { customerId: customers[0]?.id ?? '', type: 'Helpful' },
    choices: { customerId: customers.map((c) => c.id), type: ['Helpful', 'Not helpful', 'Remove'] },
    submit: (d) => ({
      action: 'vote',
      reviewId,
      customerId: text(d, 'customerId'),
      type: text(d, 'type') as 'Helpful',
    }),
  }),
};
