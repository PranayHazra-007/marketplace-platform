import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ZodType } from 'zod';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page } from '../../customers/shared/UI';
import { root, type Command } from './domain';
import { useSend } from './service';
import { Go } from './UI';

/** Create and edit form of one configuration record, validated by the schema that the API uses. */
export function Editor<D extends object, T>({
  title,
  description,
  back,
  initial,
  schema,
  build,
  command,
  children,
}: {
  title: string;
  description: string;
  back: string;
  initial: D;
  schema: ZodType<T>;
  /** Converts displayed units to stored units. */
  build: (draft: D) => unknown;
  command: (data: T) => Command;
  children: (draft: D, set: (draft: D) => void, data: T | undefined) => ReactNode;
}) {
  // A background refresh gives a new object, which must not count as an edit.
  const [start] = useState(initial);
  const [draft, set] = useState(start);
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  const parsed = schema.safeParse(build(draft));
  const dirty = draft !== start;
  return (
    <Page title={title} description={description} actions={<Go to={back}>Cancel</Go>}>
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          if (!parsed.success) return;
          send.mutate(command(parsed.data), {
            onSuccess: () => {
              committed.current = true;
              void nav(root + back, { replace: true });
            },
          });
        }}
      >
        {children(draft, set, parsed.data)}
        {dirty && !parsed.success && (
          <ul role="alert">
            {parsed.error.issues.map((i) => (
              <li key={i.path.join('.') + i.message}>{i.path.join('.') + ': ' + i.message}</li>
            ))}
          </ul>
        )}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!dirty || !parsed.success || send.isPending}>
            {send.isPending ? 'Saving…' : 'Save'}
          </Button>
          <Go to={back}>Cancel</Go>
        </div>
      </form>
    </Page>
  );
}
