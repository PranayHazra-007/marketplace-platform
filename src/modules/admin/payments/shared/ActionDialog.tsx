import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Fields, Modal } from '../../customers/shared/UI';
import type { Ask, Form } from './asks';

/** Shared by every module whose commands need a small confirmed form. */
export function ActionDialog<C>({
  ask,
  close,
  send,
}: {
  ask: Ask<C>;
  close: () => void;
  send: UseMutationResult<{ id: string }, Error, C>;
}) {
  const [data, set] = useState<Form>(ask.data ?? {});
  return (
    <Modal title={ask.title} close={close}>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate(ask.submit(data), {
            onSuccess: (r) => {
              close();
              ask.done?.(r.id);
            },
          });
        }}
      >
        {ask.description && <p>{ask.description}</p>}
        <Fields data={data} set={set} keys={Object.keys(data)} choices={ask.choices} />
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button
            type="submit"
            variant={ask.destructive ? 'destructive' : 'default'}
            disabled={send.isPending}
          >
            {send.isPending ? 'Saving…' : 'Confirm'}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
