import type { Ask } from '../../payments/shared/asks';
import type { Command, Kind } from './types/domain';
import { kindNames } from './types/domain';

export type CmsAsk = Ask<Command>;
const noun = (k: Kind) => kindNames[k].toLowerCase();
export const asks = {
  review: (id: string): CmsAsk => ({
    title: 'Submit for review',
    description: 'The content is checked first. A reviewer approves it before it can be published.',
    submit: () => ({ action: 'review', id }),
  }),
  approve: (id: string): CmsAsk => ({
    title: 'Approve content',
    description: 'Approved content can be published or scheduled.',
    submit: () => ({ action: 'approve', id }),
  }),
  publish: (id: string, kind: Kind): CmsAsk => ({
    title: 'Publish ' + noun(kind),
    description:
      'The latest draft becomes the published version. If a check fails, the current published version stays live.',
    data: { notes: '' },
    submit: (d) => ({ action: 'publish', id, notes: String(d.notes) }),
  }),
  unpublish: (id: string, kind: Kind): CmsAsk => ({
    title: 'Unpublish ' + noun(kind),
    description: 'It leaves the storefront. Nothing is deleted, and the history stays.',
    destructive: true,
    submit: () => ({ action: 'unpublish', id }),
  }),
  archive: (id: string, kind: Kind): CmsAsk => ({
    title: 'Archive ' + noun(kind),
    description: 'It leaves the storefront and becomes read-only. It stays available for review.',
    destructive: true,
    submit: () => ({ action: 'archive', id }),
  }),
  duplicate: (id: string, done: (id: string) => void): CmsAsk => ({
    title: 'Duplicate content',
    description: 'Creates a new draft with a new code or slug. History does not carry over.',
    submit: () => ({ action: 'duplicate', id }),
    done,
  }),
  remove: (id: string, done: () => void): CmsAsk => ({
    title: 'Delete draft',
    description:
      'Only a draft that was never published and is not used elsewhere can be deleted. This cannot be undone.',
    destructive: true,
    submit: () => ({ action: 'delete', id }),
    done,
  }),
  restore: (id: string, version: number): CmsAsk => ({
    title: 'Restore version ' + version,
    description:
      'Makes this version the new draft. Later versions stay in the history, and the published version does not change.',
    submit: () => ({ action: 'restore', id, version }),
  }),
  scheduleCancel: (id: string): CmsAsk => ({
    title: 'Cancel schedule',
    description: 'The content stays as it is. The schedule stays in the history.',
    destructive: true,
    submit: () => ({ action: 'scheduleCancel', id }),
  }),
  simulate: (at: string, id?: string): CmsAsk => ({
    title: 'Simulate due releases',
    description:
      'Runs every release that is due at the chosen time. Nothing runs in the background: production needs a scheduling service.',
    submit: () => ({ action: 'simulate', at, ...(id ? { id } : {}) }),
  }),
};
