import type { Ask } from '../../payments/shared/asks';
import type { Command } from './domain';

export type PromotionAsk = Ask<Command>;
export const asks = {
  duplicate: (id: string, name: string, done: (id: string) => void): PromotionAsk => ({
    title: 'Duplicate ' + name,
    description: 'Creates a draft with a new code. Usage and activity do not carry over.',
    submit: () => ({ action: 'duplicate', id }),
    done,
  }),
  activate: (id: string, scheduled: boolean): PromotionAsk => ({
    title: 'Activate promotion',
    description: scheduled
      ? 'It runs from its start date. Nothing runs in the background: the status follows the clock whenever it is read.'
      : 'Customers can use it now.',
    data: scheduled ? { startNow: false } : {},
    submit: (d) => ({ action: 'activate', id, now: !!d.startNow }),
  }),
  pause: (id: string): PromotionAsk => ({
    title: 'Pause promotion',
    description: 'New carts stop using it. Reserved and completed redemptions stay.',
    submit: () => ({ action: 'pause', id }),
  }),
  archive: (id: string): PromotionAsk => ({
    title: 'Archive promotion',
    description: 'An archived promotion is read-only and cannot start again. History stays.',
    destructive: true,
    submit: () => ({ action: 'archive', id }),
  }),
  remove: (id: string, done: () => void): PromotionAsk => ({
    title: 'Delete draft',
    description: 'Only a draft without any redemption can be deleted. This cannot be undone.',
    destructive: true,
    submit: () => ({ action: 'delete', id }),
    done,
  }),
  approve: (id: string): PromotionAsk => ({
    title: 'Approve offer',
    description:
      'The offer starts as scheduled. The seller funds it unless a platform share is set.',
    data: { note: '' },
    submit: (d) => ({ action: 'approve', id, note: String(d.note) }),
  }),
  reject: (id: string): PromotionAsk => ({
    title: 'Reject offer',
    description: 'A reason is required. The offer stays as a draft.',
    data: { note: '' },
    destructive: true,
    submit: (d) => ({ action: 'reject', id, note: String(d.note) }),
  }),
  campaign: (id: string, status: 'Active' | 'Paused' | 'Archived'): PromotionAsk => ({
    title:
      status === 'Active'
        ? 'Start campaign'
        : status === 'Paused'
          ? 'Pause campaign'
          : 'Archive campaign',
    description:
      status === 'Archived'
        ? 'An archived campaign is read-only. Its promotions keep their own status.'
        : status === 'Paused'
          ? 'Promotions in this campaign stop applying until it starts again.'
          : 'Promotions in this campaign apply inside their own dates.',
    destructive: status === 'Archived',
    submit: () => ({ action: 'campaignStatus', id, status }),
  }),
  release: (token: string): PromotionAsk => ({
    title: 'Release reservation',
    description:
      'Gives the reserved use and budget back. A completed redemption cannot be released.',
    data: { reason: '' },
    destructive: true,
    submit: (d) => ({ action: 'release', token, reason: String(d.reason) }),
  }),
  expire: (): PromotionAsk => ({
    title: 'Run the simulated expiry check',
    description:
      'Releases reservations whose time has passed. No scheduler runs in the background.',
    submit: () => ({ action: 'expire' }),
  }),
};
