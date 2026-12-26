import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ActionDialog } from '../../../payments/shared/ActionDialog';
import type { Actions } from '../../../customers/shared/UI';
import { Modal } from '../../../customers/shared/UI';
import { asks, type CmsAsk } from '../asks';
import { toIso, toLocal } from '../utils/time';
import {
  kindPaths,
  root,
  timeZones,
  type Kind,
  type Schedule,
  type Settings,
} from '../types/domain';
import { useCmsConfig, useSend } from '../services/cms-service';

export type Subject = { id: string; context?: Record<string, string> };
type Target = { id: string; title: string; schedule?: Schedule };
/** The dialog that plans a release. It needs two instants and a time zone, which a plain form cannot hold. */
function ScheduleDialog({
  target,
  settings,
  close,
}: {
  target: Target;
  settings: Settings;
  close: () => void;
}) {
  const send = useSend();
  const zone = target.schedule?.timeZone ?? settings.timeZone;
  const [tz, setTz] = useState<(typeof timeZones)[number]>(zone as (typeof timeZones)[number]);
  const [from, setFrom] = useState(target.schedule ? toLocal(target.schedule.publishAt, tz) : '');
  const [to, setTo] = useState(
    target.schedule?.unpublishAt ? toLocal(target.schedule.unpublishAt, tz) : '',
  );
  const ok = !!from && (!to || to > from);
  return (
    <Modal
      title={(target.schedule ? 'Edit schedule: ' : 'Schedule: ') + target.title}
      close={close}
    >
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          const body = {
            publishAt: toIso(from, tz),
            unpublishAt: to ? toIso(to, tz) : '',
            timeZone: tz,
          };
          send.mutate(
            target.schedule
              ? { action: 'scheduleEdit', id: target.schedule.id, ...body }
              : { action: 'schedule', id: target.id, ...body },
            { onSuccess: close },
          );
        }}
      >
        <p>
          The latest saved version is released at the chosen time. Nothing runs in the background:
          use the simulation on the publishing page to apply a due schedule.
        </p>
        <div className="cu-fields">
          <label>
            Time zone
            <select value={tz} onChange={(e) => setTz(e.target.value as typeof tz)}>
              {timeZones.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <label>
            Publish at
            <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            Unpublish at (optional)
            <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {to && to <= from && <p role="alert">The end must be after the start.</p>}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!ok || send.isPending}>
            {send.isPending ? 'Saving…' : 'Save schedule'}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function useCmsAsk() {
  const [ask, open] = useState<CmsAsk>();
  const [target, plan] = useState<Target>();
  const send = useSend();
  const config = useCmsConfig();
  return {
    ask: open,
    schedule: plan,
    dialog: (
      <>
        {ask && (
          <ActionDialog
            key={ask.title}
            ask={ask}
            send={send}
            close={() => {
              send.reset();
              open(undefined);
            }}
          />
        )}
        {target && config.data && (
          <ScheduleDialog
            target={target}
            settings={config.data.settings}
            close={() => plan(undefined)}
          />
        )}
      </>
    ),
  };
}
/** Row menu shared by every list. What a record offers depends on its status. */
export function useEntryActions() {
  const { ask, schedule, dialog } = useCmsAsk();
  const nav = useNavigate();
  const actions = ({ id, context: x = {} }: Subject, base?: string): Actions => {
    const kind = x.kind as Kind;
    const path = x.path ?? kindPaths[kind];
    const status = x.status;
    const open = status !== 'Archived';
    const draftish = ['Draft', 'Unpublished'].includes(status);
    return {
      Edit:
        open && root + path + (kind === 'homepage' || kind === 'footer' ? '' : '/' + id + '/edit'),
      'Preview draft':
        open &&
        (kind === 'page'
          ? root + path + '/' + id + '/preview'
          : root + path + '/' + id + '?tab=Preview'),
      Duplicate:
        kind !== 'homepage' &&
        kind !== 'footer' &&
        (() => ask(asks.duplicate(id, (copy) => nav(root + path + '/' + copy + '/edit')))),
      'Submit for review': draftish && (() => ask(asks.review(id))),
      Approve: status === 'Pending Review' && (() => ask(asks.approve(id))),
      Publish:
        open &&
        status !== 'Pending Review' &&
        status !== 'Scheduled' &&
        (() => ask(asks.publish(id, kind))),
      Schedule: open && !x.schedule && (() => schedule({ id, title: x.title })),
      Unpublish: x.published === '1' && (() => ask(asks.unpublish(id, kind))),
      Archive:
        open && kind !== 'homepage' && kind !== 'footer' && (() => ask(asks.archive(id, kind))),
      'Delete draft':
        !!x.canDelete &&
        (() => ask(asks.remove(id, () => nav(base ?? root + path, { replace: true })))),
    };
  };
  return { ask, schedule, dialog, actions };
}
