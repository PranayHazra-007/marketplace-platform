import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { Go, AttachmentInput, Picker } from '../../components/ui';
import { priorities, requesterTypes, root } from '../../constants';
import { useOptions, useSend, useSupport } from '../../hooks/use-support';
import { ticketSchema } from '../../schemas';
import type { EntityRefs, References, TicketDetail, TicketInput } from '../../types';

const labels: Record<keyof EntityRefs, string> = {
  orderId: 'Related order',
  paymentId: 'Related payment',
  shipmentId: 'Related shipment',
  returnId: 'Related return',
  refundId: 'Related refund',
  disputeId: 'Related dispute',
};
/** Which references a category queue asks for. */
const fields: Record<string, (keyof EntityRefs)[]> = {
  general: [],
  complaint: ['orderId'],
  order: ['orderId', 'shipmentId'],
  payment: ['paymentId', 'orderId'],
  refund: ['returnId', 'refundId', 'orderId'],
  dispute: ['orderId', 'returnId', 'disputeId'],
};
const noRefs: EntityRefs = {
  orderId: '',
  paymentId: '',
  shipmentId: '',
  returnId: '',
  refundId: '',
  disputeId: '',
};

export default function TicketForm() {
  const { ticketId } = useParams();
  const existing = useSupport<TicketDetail>('tickets/' + ticketId, undefined, Boolean(ticketId));
  const refs = useSupport<References>('references');
  const options = useOptions();
  if (!refs.data || !options.data) return <Wait query={refs.error ? refs : options} />;
  if (ticketId && existing.data?.ticket.id !== ticketId) return <Wait query={existing} />;
  return (
    <Form
      key={ticketId ?? 'new'}
      refs={refs.data}
      options={options.data}
      current={ticketId ? existing.data : undefined}
    />
  );
}

function Form({
  refs,
  options,
  current,
}: {
  refs: References;
  options: NonNullable<ReturnType<typeof useOptions>['data']>;
  current?: TicketDetail;
}) {
  const t = current?.ticket;
  const { settings, agents } = options;
  const navigate = useNavigate();
  const committed = useRef(false);
  const send = useSend();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<TicketInput>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      subject: t?.subject ?? '',
      requesterType: t?.requesterType ?? 'Customer',
      requesterId: t?.requesterId ?? '',
      category: t?.category ?? '',
      subcategory: t?.subcategory ?? '',
      refs: t?.refs ?? noRefs,
      description: t?.description ?? '',
      priority: t?.priority ?? settings.defaultPriority,
      agentId: t?.agentId ?? '',
      tags: t?.tags ?? [],
      attachments: t?.attachments ?? [],
      note: '',
      allowDuplicate: false,
    },
  });
  // React Compiler cannot memoize watch(); this form re-renders on every change by design.
  const values = watch();
  const category = settings.categories.find((c) => c.name === values.category);
  const change = <K extends Parameters<typeof setValue>[0]>(
    name: K,
    value: Parameters<typeof setValue<K>>[1],
  ) => setValue(name, value, { shouldDirty: true });
  const submit = handleSubmit((data) =>
    send.mutate(t ? { action: 'update', id: t.id, data } : { action: 'create', data }, {
      onSuccess: ({ id }) => {
        committed.current = true;
        navigate(root + 'tickets/' + id);
      },
    }),
  );
  const error = (message?: string) => message && <span role="alert">{message}</span>;
  return (
    <Page title={t ? 'Edit ' + t.id : 'Create Support Ticket'}>
      <UnsavedWarning dirty={isDirty} pending={send.isPending} committed={committed} />
      <form className="cu" onSubmit={submit} noValidate>
        <Panel title="Request">
          <div className="cu-fields">
            <label>
              Ticket subject
              <input {...register('subject')} aria-invalid={Boolean(errors.subject)} />
              {error(errors.subject?.message)}
            </label>
            <label>
              Requester type
              <select
                value={values.requesterType}
                onChange={(e) => {
                  change('requesterType', e.target.value as TicketInput['requesterType']);
                  change('requesterId', '');
                  change('refs', noRefs);
                }}
              >
                {requesterTypes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <Picker
              title={values.requesterType}
              value={values.requesterId}
              set={(v) => change('requesterId', v)}
              options={refs.requesters[values.requesterType]}
              error={errors.requesterId?.message}
            />
            <label>
              Ticket category
              <select
                value={values.category}
                onChange={(e) => {
                  change('category', e.target.value);
                  change('subcategory', '');
                  const next = settings.categories.find((c) => c.name === e.target.value);
                  const keep = fields[next?.queue ?? 'general'];
                  change(
                    'refs',
                    Object.fromEntries(
                      Object.entries(values.refs).map(([k, v]) => [
                        k,
                        keep.includes(k as keyof EntityRefs) ? v : '',
                      ]),
                    ) as EntityRefs,
                  );
                }}
              >
                <option value="">Choose…</option>
                {settings.categories
                  .filter((c) => c.active || c.name === t?.category)
                  .map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
              </select>
              {error(errors.category?.message)}
            </label>
            <label>
              Subcategory
              <select {...register('subcategory')}>
                <option value="">Choose…</option>
                {category?.subcategories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              {error(errors.subcategory?.message)}
            </label>
            {fields[category?.queue ?? 'general'].map((key) => (
              <Picker
                key={key}
                title={labels[key]}
                value={values.refs[key]}
                set={(v) => change(`refs.${key}`, v)}
                options={refs[key].filter((r) =>
                  values.requesterType === 'Customer'
                    ? !r.customerId || r.customerId === values.requesterId
                    : values.requesterType === 'Seller'
                      ? !r.sellerId || r.sellerId === values.requesterId
                      : true,
                )}
              />
            ))}
            <label>
              Priority
              <select {...register('priority')}>
                {priorities.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Assigned agent
              <select {...register('agentId')}>
                <option value="">
                  {t ? 'No change' : settings.autoAssign ? 'Assign automatically' : 'Unassigned'}
                </option>
                {agents
                  .filter((a) => a.eligible || a.id === t?.agentId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.active}/{a.capacity})
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Tags (comma separated)
              <input
                defaultValue={values.tags.join(', ')}
                onChange={(e) =>
                  change(
                    'tags',
                    e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  )
                }
              />
              {error(errors.tags?.message)}
            </label>
          </div>
          <label>
            Description
            <textarea
              rows={6}
              {...register('description')}
              aria-invalid={Boolean(errors.description)}
            />
            {error(errors.description?.message)}
          </label>
          <AttachmentInput
            value={values.attachments}
            set={(v) => change('attachments', v)}
            rules={settings}
          />
          <label>
            Internal notes
            <textarea rows={3} {...register('note')} />
          </label>
          {!t && (
            <label className="cu-check">
              <input type="checkbox" {...register('allowDuplicate')} />
              Create anyway if a similar open ticket exists
            </label>
          )}
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <Button type="submit" disabled={send.isPending}>
              {send.isPending ? 'Saving…' : t ? 'Save changes' : 'Create ticket'}
            </Button>
            <Go to={t ? 'tickets/' + t.id : 'tickets'}>Cancel</Go>
          </div>
        </Panel>
      </form>
    </Page>
  );
}
