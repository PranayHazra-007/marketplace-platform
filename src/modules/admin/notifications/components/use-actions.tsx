import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Actions } from '../../customers/shared/UI';
import { Modal } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { ActionDialog } from '../../payments/shared/ActionDialog';
import type { Ask as BaseAsk, Form } from '../../payments/shared/asks';
import { root } from '../constants';
import { useSend } from '../hooks/use-notifications';
import type { Command } from '../schemas';
import { ScheduleFields, emptySchedule, type ScheduleValue } from './ScheduleFields';

export type Ask = BaseAsk<Command>;
const text = (d: Form, k: string) => String(d[k] ?? '');
export const asks = {
  confirmed: (title: string, description: string, command: Command, destructive = false): Ask => ({
    title,
    description,
    destructive,
    submit: () => command,
  }),
  send: (id: string): Ask => ({
    title: 'Send ' + id + ' now',
    description:
      'This is a simulated dispatch. No real email, SMS, push or WhatsApp message leaves this browser. Recipients who opted out are skipped.',
    submit: () => ({ action: 'dispatch', id, confirmed: true }),
  }),
  cancel: (id: string): Ask => ({
    title: 'Cancel ' + id,
    description: 'A scheduled notification is not sent. It can be scheduled again later.',
    destructive: true,
    data: { reason: '' },
    submit: (d) => ({ action: 'cancel', id, reason: text(d, 'reason') }),
  }),
  archive: (id: string) =>
    asks.confirmed(
      'Archive ' + id,
      'An archived notification leaves the working lists. Its records and history stay.',
      { action: 'archive', id },
    ),
  duplicate: (id: string) =>
    asks.confirmed(
      'Duplicate ' + id,
      'A new draft is made from this notification. Nothing is sent.',
      { action: 'duplicate', id },
    ),
  remove: (id: string) =>
    asks.confirmed(
      'Delete draft ' + id,
      'The draft is removed for good. Only drafts can be deleted.',
      { action: 'delete', id },
      true,
    ),
  retry: (id: string) =>
    asks.confirmed(
      'Retry failed deliveries of ' + id,
      'Only failures that a retry can fix are tried again, up to the retry limit. Skipped recipients are never retried.',
      { action: 'retry', ids: [id], scope: 'notification' },
    ),
  bulk: (op: 'archive' | 'cancel' | 'dispatch' | 'delete' | 'retry', ids: string[]): Ask => ({
    title:
      {
        archive: 'Archive',
        cancel: 'Cancel',
        dispatch: 'Send',
        delete: 'Delete',
        retry: 'Retry failures of',
      }[op] +
      ' ' +
      ids.length +
      ' notifications',
    description: 'Every selected notification must allow this step, or nothing changes.',
    destructive: op === 'delete' || op === 'cancel',
    submit: () => ({ action: 'bulk', op, ids }),
  }),
};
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
/** Schedule and reschedule in one dialog. */
export function ScheduleDialog({
  id,
  current,
  close,
}: {
  id: string;
  current?: ScheduleValue;
  close: () => void;
}) {
  const [value, set] = useState<ScheduleValue>(current ?? emptySchedule);
  const send = useSend();
  return (
    <Modal title={(current ? 'Reschedule ' : 'Schedule ') + id} close={close}>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({ action: 'schedule', id, schedule: value }, { onSuccess: close });
        }}
      >
        <p>
          The notification is sent by a simulated process while this application is open. Nothing is
          delivered when the browser is closed.
        </p>
        <ScheduleFields value={value} onChange={set} />
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending || !value.at}>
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
/** Row menu for the notification lists. Only steps that the status allows are offered. */
export function useNotificationActions() {
  const { ask, dialog } = useAsk();
  const [schedule, setSchedule] = useState<{ id: string; reschedule: boolean }>();
  const actions = (r: Row): Actions => {
    const x = r.context ?? {};
    const id = x.notification ?? r.id;
    const url = root + id;
    const can = (k: string) => x['can-' + k] === '1';
    return {
      'View notification': url,
      'Edit draft': can('edit') && url + '/edit',
      'Duplicate notification': () => ask(asks.duplicate(id)),
      'Preview notification': url + '?tab=Channel previews',
      'Send draft': can('send') && (() => ask(asks.send(id))),
      'Schedule notification': can('schedule') && (() => setSchedule({ id, reschedule: false })),
      'Reschedule notification': can('reschedule') && (() => setSchedule({ id, reschedule: true })),
      'Cancel scheduled notification': can('cancel') && (() => ask(asks.cancel(id))),
      'Retry eligible failed deliveries': can('retry') && (() => ask(asks.retry(id))),
      'View delivery logs': root + 'delivery-logs?notificationId=' + id,
      'Archive notification': can('archive') && (() => ask(asks.archive(id))),
      'Delete draft': can('delete') && (() => ask(asks.remove(id))),
    };
  };
  return {
    ask,
    actions,
    dialog: (
      <>
        {dialog}
        {schedule && <ScheduleDialog id={schedule.id} close={() => setSchedule(undefined)} />}
      </>
    ),
  };
}
