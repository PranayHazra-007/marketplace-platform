import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { ConditionsEditor, RecipientPicker, fieldsOf } from '../../components/Pickers';
import { Go } from '../../components/ui';
import { recipientTypes, root } from '../../constants';
import { useDetail, useSend } from '../../hooks/use-notifications';
import { previewSegment } from '../../services/notifications';
import { segmentSchema, type SegmentInput } from '../../schemas';

export default function SegmentForm() {
  const { segmentId = '' } = useParams();
  const q = useDetail('segment', segmentId);
  if (segmentId && !q.data) return <Wait query={q} />;
  const g = q.data?.segment;
  if (g?.status === 'Archived')
    return (
      <Page title="Edit segment">
        <Panel>
          <p>An archived segment cannot be edited.</p>
          <Go to={'audience/' + g.id}>Back</Go>
        </Panel>
      </Page>
    );
  const initial: SegmentInput = g
    ? {
        name: g.name,
        description: g.description,
        recipientType: g.recipientType,
        type: g.type,
        conditions: g.conditions,
        staticIds: g.staticIds,
      }
    : {
        name: '',
        description: '',
        recipientType: 'Customer',
        type: 'Dynamic',
        conditions: [],
        staticIds: [],
      };
  return <Form key={segmentId || 'new'} id={segmentId} initial={initial} />;
}
function Form({ id, initial }: { id: string; initial: SegmentInput }) {
  const nav = useNavigate();
  const send = useSend('Segment saved');
  const committed = useRef(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const form = useForm<SegmentInput>({
    resolver: zodResolver(segmentSchema),
    defaultValues: initial,
    mode: 'onChange',
  });
  const v = form.watch();
  const err = form.formState.errors;
  const set = (k: keyof SegmentInput, val: unknown) =>
    form.setValue(k, val as never, { shouldDirty: true, shouldValidate: true });
  const ready =
    v.type === 'Static'
      ? v.staticIds.length > 0
      : v.conditions.length > 0 && v.conditions.every((c) => c.value);
  const preview = useQuery({
    queryKey: ['admin', 'notifications', 'segment-preview', v],
    queryFn: () => previewSegment(v),
    enabled: ready,
    retry: false,
  });
  return (
    <Page
      title={id ? 'Edit ' + id : 'Create segment'}
      description="The audience count is worked out from the existing customer, seller, delivery agent and admin records."
      actions={<Go to={id ? 'audience/' + id : 'audience'}>Cancel</Go>}
    >
      <UnsavedWarning
        dirty={form.formState.isDirty}
        pending={send.isPending}
        committed={committed}
      />
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((values) =>
          send.mutate(
            { action: 'segment', id, data: values },
            {
              onSuccess: (r) => {
                committed.current = true;
                nav(root + 'audience/' + r.id);
              },
            },
          ),
        )}
      >
        <Panel title="Segment">
          <div className="cu-fields">
            <label>
              Segment name
              <input {...form.register('name')} aria-invalid={!!err.name} />
              {err.name && <small role="alert">{err.name.message}</small>}
            </label>
            <label>
              Description
              <input {...form.register('description')} />
            </label>
            <Select
              title="Recipient type"
              empty=""
              value={v.recipientType}
              options={recipientTypes}
              set={(t) => {
                set('recipientType', t);
                set('conditions', []);
                set('staticIds', []);
              }}
            />
            <Select
              title="Segment type"
              empty=""
              value={v.type}
              options={['Dynamic', 'Static']}
              set={(t) => set('type', t)}
            />
          </div>
          {v.type === 'Dynamic' ? (
            <ConditionsEditor
              value={v.conditions}
              fields={fieldsOf(v.recipientType)}
              onChange={(c) => set('conditions', c)}
            />
          ) : (
            <RecipientPicker
              type={v.recipientType}
              value={v.staticIds}
              names={names}
              remember={(i, n) => setNames((x) => ({ ...x, [i]: n }))}
              onChange={(ids) => set('staticIds', ids)}
            />
          )}
        </Panel>
        <Panel title="Audience preview">
          {!ready && (
            <p>
              Add {v.type === 'Static' ? 'recipients' : 'a condition with a value'} to see who
              matches.
            </p>
          )}
          {preview.isPending && ready && <p role="status">Counting…</p>}
          {preview.error && <p role="alert">{preview.error.message}</p>}
          {preview.data && (
            <>
              <p role="status">
                <strong>{preview.data.count.toLocaleString('en-IN')}</strong> matching{' '}
                {preview.data.count === 1 ? 'person' : 'people'}.
              </p>
              <small>Examples: {preview.data.sample.map((p) => p.name).join(', ') || 'none'}</small>
            </>
          )}
        </Panel>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending || !ready}>
            {send.isPending ? 'Saving…' : 'Save segment'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
