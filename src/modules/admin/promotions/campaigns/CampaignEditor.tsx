import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Controller, get, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { toMinor } from '../../payments/shared/format';
import { campaignSchema, root, type CampaignInput, type Config } from '../shared/domain';
import { toIso, toLocal, when } from '../shared/format';
import { useRecord, usePromotionConfig, useSend } from '../shared/service';
import { Go, Picker } from '../shared/UI';

type Draft = { data: CampaignInput; promotionIds: string[] };
const build = ({ data: d, promotionIds }: Draft) => ({
  data: {
    ...d,
    budget: toMinor(d.budget),
    from: toIso(d.from, 'Asia/Kolkata'),
    to: toIso(d.to, 'Asia/Kolkata'),
  },
  promotionIds,
});
const schema = z
  .custom<Draft>()
  .transform(build)
  .pipe(z.object({ data: campaignSchema, promotionIds: z.array(z.string()) }));

export default function CampaignEditor() {
  const { id = '' } = useParams();
  const config = usePromotionConfig();
  const record = useRecord('campaigns', id);
  if (!config.data) return <Wait query={config} />;
  if (id && !record.data) return <Wait query={record} />;
  const c = record.data?.campaign;
  if (c?.status === 'Archived')
    return (
      <Page title="Archived campaign" description="Archived campaigns are read-only.">
        <Go to={'campaigns/' + id}>Open details</Go>
      </Page>
    );
  const zone = 'Asia/Kolkata';
  const start = new Date(Math.ceil(Date.now() / 36e5) * 36e5);
  const initial: Draft = {
    data: c
      ? { ...c, budget: c.budget / 100, from: toLocal(c.from, zone), to: toLocal(c.to, zone) }
      : {
          id: '',
          name: '',
          code: '',
          description: '',
          budget: 0,
          sellerIds: [],
          categoryIds: [],
          banner: '',
          status: 'Draft',
          from: toLocal(start.toISOString(), zone),
          to: toLocal(new Date(start.getTime() + 14 * 864e5).toISOString(), zone),
        },
    promotionIds: record.data?.promotions.map((p) => p.id) ?? [],
  };
  return <Form key={id || 'new'} config={config.data} initial={initial} editing={!!c} />;
}
function Form({ config, initial, editing }: { config: Config; initial: Draft; editing: boolean }) {
  const form = useForm<Draft, unknown, ReturnType<typeof build>>({
    resolver: zodResolver(schema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  const send = useSend();
  const nav = useNavigate();
  const committed = useRef(false);
  const [problem, setProblem] = useState('');
  const { register, control, formState, handleSubmit, watch } = form;
  const draft = watch();
  const err = (name: string) =>
    (get(formState.errors, name) as { message?: string } | undefined)?.message;
  const field = (
    name: string,
    label: string,
    props: Record<string, unknown> = {},
    note?: string,
  ) => (
    <label>
      {label}
      <input
        {...props}
        {...register(name as 'data.name', props.type === 'number' ? { valueAsNumber: true } : {})}
      />
      {note && <small>{note}</small>}
      {err(name) && <small role="alert">{err(name)}</small>}
    </label>
  );
  const picked = config.promotions.filter((p) => draft.promotionIds.includes(p.id));
  const free = config.promotions.filter((p) => !p.campaignId || p.campaignId === initial.data.id);
  const save = (status: CampaignInput['status']) =>
    handleSubmit((d) => {
      setProblem('');
      send.mutate(
        { action: 'campaign', data: { ...d.data, status }, promotionIds: d.promotionIds },
        {
          onSuccess: ({ id }) => {
            committed.current = true;
            void nav(root + 'campaigns/' + id, { replace: true });
          },
        },
      );
    });
  void setProblem;
  return (
    <Page
      title={editing ? 'Edit campaign' : 'Create campaign'}
      description="Promotions in a campaign must run inside its dates. They share its budget."
      actions={<Go to="campaigns">Cancel</Go>}
    >
      <UnsavedWarning dirty={formState.isDirty} pending={send.isPending} committed={committed} />
      <form className="cu" noValidate onSubmit={(e) => e.preventDefault()}>
        <Panel title="Campaign">
          <div className="cu-fields">
            {field('data.name', 'Name', { type: 'text', maxLength: 120 })}
            {field(
              'data.code',
              'Code',
              { type: 'text', maxLength: 30 },
              'Capital letters, digits and hyphens.',
            )}
            {field(
              'data.budget',
              'Shared budget (INR)',
              { type: 'number', min: 0, step: 'any' },
              '0 is no limit. It applies on top of each promotion budget.',
            )}
            {field('data.from', 'Start (Asia/Kolkata)', { type: 'datetime-local' })}
            {field('data.to', 'End (Asia/Kolkata)', { type: 'datetime-local' })}
            {field(
              'data.banner',
              'Banner reference',
              { type: 'text', maxLength: 200 },
              'A text reference. Banners & CMS is a separate module.',
            )}
          </div>
          <label>
            Description
            <textarea rows={2} maxLength={500} {...register('data.description')} />
          </label>
        </Panel>
        <Panel title="Scope">
          <Controller
            control={control}
            name="data.sellerIds"
            render={({ field: f }) => (
              <Picker
                title="Sellers"
                options={config.sellers.filter((s) => s.active)}
                value={f.value}
                set={f.onChange}
                note="Empty: every seller."
              />
            )}
          />
          <Controller
            control={control}
            name="data.categoryIds"
            render={({ field: f }) => (
              <Picker
                title="Categories"
                options={config.categories}
                value={f.value}
                set={f.onChange}
                note="Empty: every category."
              />
            )}
          />
        </Panel>
        <Panel title="Promotions in this campaign">
          <Controller
            control={control}
            name="promotionIds"
            render={({ field: f }) => (
              <Picker
                title="Add existing promotions"
                options={free.map((p) => ({
                  id: p.id,
                  name: p.name,
                  detail: p.code || 'Automatic',
                }))}
                value={f.value}
                set={f.onChange}
                limit={0}
                note="A promotion belongs to one campaign."
              />
            )}
          />
          <p>
            {picked.length
              ? 'Schedule preview: ' +
                picked.map((p) => p.name + ' (' + p.status + ')').join(', ') +
                '.'
              : 'Create promotions after saving, with the campaign selected.'}
          </p>
          {draft.data.from && (
            <p>
              Runs {when(toIso(draft.data.from, 'Asia/Kolkata'))} to{' '}
              {when(toIso(draft.data.to, 'Asia/Kolkata'))}.
            </p>
          )}
        </Panel>
        {problem && <p role="alert">{problem}</p>}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button
            type="button"
            disabled={send.isPending}
            onClick={() =>
              void save(
                editing && initial.data.status !== 'Draft' ? initial.data.status : 'Active',
              )()
            }
          >
            {send.isPending ? 'Saving…' : editing ? 'Save changes' : 'Save and activate'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={send.isPending}
            onClick={() => void save('Draft')()}
          >
            Save as draft
          </Button>
          <Go to="campaigns">Cancel</Go>
        </div>
      </form>
    </Page>
  );
}
