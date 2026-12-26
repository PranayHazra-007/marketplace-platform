import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Controller, get, useForm, type UseFormReturn } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { paymentMethods } from '../../dashboard/types';
import { money } from '../../orders/shared/domain';
import { services } from '../../shipping/shared/domain';
import {
  benefitTypes,
  fundingOf,
  homeOf,
  promotionSchema,
  root,
  timeZones,
  views,
  type Benefit,
  type Config,
  type PromotionInput,
  type View,
} from './domain';
import { EvaluationView } from './Evaluation';
import { example } from './example';
import { fromDraft, makeCode, toDraft, toLocal, type Draft } from './format';
import { sections } from './sections';
import { useAudience, usePromotionConfig, useRecord, useSend } from './service';
import { Checks, Go, Picker, type Choice } from './UI';

/** The message that validation put on a field, or nothing. */
const problemOf = (form: Form, name: string) =>
  (get(form.formState.errors, name) as { message?: string } | undefined)?.message;
const schema = z.custom<Draft>().transform(fromDraft).pipe(promotionSchema);
type Form = UseFormReturn<Draft, unknown, PromotionInput>;
const defaults: Record<Benefit['type'], () => Benefit> = {
  Percentage: () => ({ type: 'Percentage', rate: 10, maximum: 0 }),
  'Fixed Amount': () => ({ type: 'Fixed Amount', amount: 100 }),
  Tiered: () => ({
    type: 'Tiered',
    basis: 'Order value',
    method: 'Whole eligible subtotal',
    tiers: [
      { from: 1000, rate: 5 },
      { from: 3000, rate: 10 },
    ],
    maximum: 0,
  }),
  'Flash Sale': () => ({ type: 'Flash Sale', items: [], customerUnits: 0 }),
  'Buy X Get Y': () => ({
    type: 'Buy X Get Y',
    buy: 2,
    get: 1,
    rewardProductIds: [],
    rewardSkuIds: [],
    reward: 'Free',
    value: 0,
    applications: 0,
  }),
  'Free Shipping': () => ({ type: 'Free Shipping', maximum: 0, services: [] }),
};
const blank = (config: Config, preset: Partial<PromotionInput>): Draft => {
  const zone = config.settings.timeZone;
  const start = new Date(Math.ceil(Date.now() / 36e5) * 36e5);
  // The type defaults are already in form units, so they are set after the conversion.
  const { benefit, ...rest } = preset;
  return {
    ...toDraft({
      id: '',
      name: '',
      code: '',
      description: '',
      notes: '',
      activation: 'Coupon',
      owner: 'Platform',
      campaignId: '',
      currency: 'INR',
      benefit: defaults.Percentage(),
      minimumAmount: 0,
      minimumQuantity: 0,
      maximumQuantity: 0,
      priority: config.settings.priority,
      eligibility: {
        productIds: [],
        skuIds: [],
        categoryIds: [],
        brandIds: [],
        sellerIds: [],
        excludedProductIds: [],
        excludedSkuIds: [],
        customerIds: [],
        groupIds: [],
        segmentIds: [],
        tierIds: [],
        methods: [],
        zoneIds: [],
        firstOrder: false,
        newCustomer: false,
      },
      from: start.toISOString(),
      to: new Date(start.getTime() + 30 * 864e5).toISOString(),
      timeZone: zone,
      totalLimit: 0,
      customerLimit: config.settings.customerLimit,
      maximumUnits: 0,
      budget: 0,
      stacking: 'Combine',
      exclusiveGroup: '',
      platformShare: toDraftShare(config),
      commission: 'Marketplace policy',
      status: 'Active',
      ...rest,
    } as PromotionInput),
    benefit: benefit ?? defaults.Percentage(),
  };
};
// The default funding of a new offer: the platform pays, as in Promotion Settings.
const toDraftShare = (c: Config) =>
  c.settings.funding === 'Platform-funded'
    ? 10000
    : c.settings.funding === 'Seller-funded'
      ? 0
      : 5000;

function L({
  form,
  name,
  label,
  note,
  children,
}: {
  form: Form;
  name: string;
  label: string;
  note?: string;
  children: ReactNode;
}) {
  const error = problemOf(form, name);
  return (
    <label>
      {label}
      {children}
      {note && <small>{note}</small>}
      {error && <small role="alert">{String(error)}</small>}
    </label>
  );
}
const tidy = (n: string) => n as 'name';
function Num({
  form,
  name,
  label,
  note,
  step = 1,
}: {
  form: Form;
  name: string;
  label: string;
  note?: string;
  step?: number | 'any';
}) {
  return (
    <L form={form} name={name} label={label} note={note}>
      <input
        type="number"
        min={0}
        step={step}
        {...form.register(tidy(name), { valueAsNumber: true })}
      />
    </L>
  );
}
function Text({
  form,
  name,
  label,
  note,
  ...rest
}: {
  form: Form;
  name: string;
  label: string;
  note?: string;
  disabled?: boolean;
  maxLength?: number;
}) {
  return (
    <L form={form} name={name} label={label} note={note}>
      <input type="text" {...rest} {...form.register(tidy(name))} />
    </L>
  );
}
function Pick({
  form,
  name,
  label,
  options,
  limit = 0,
  note,
}: {
  form: Form;
  name: string;
  label: string;
  options: Choice[];
  limit?: number;
  note?: string;
}) {
  return (
    <Controller
      control={form.control}
      name={name as 'name'}
      render={({ field, fieldState }) => (
        <Picker
          title={label}
          options={options}
          limit={limit}
          note={note}
          value={(field.value as unknown as string[]) ?? []}
          set={(v) => field.onChange(v)}
          error={fieldState.error?.message ?? problemOf(form, name)}
        />
      )}
    />
  );
}
function Select({
  form,
  name,
  label,
  options,
  disabled,
  note,
}: {
  form: Form;
  name: string;
  label: string;
  options: readonly (string | { id: string; name: string })[];
  disabled?: boolean;
  note?: string;
}) {
  return (
    <L form={form} name={name} label={label} note={note}>
      <select disabled={disabled} {...form.register(tidy(name))}>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ),
        )}
      </select>
    </L>
  );
}
const choices = (rows: { id: string; name: string }[]): Choice[] =>
  rows.map(({ id, name }) => ({ id, name }));

export default function PromotionEditor({ view }: { view?: View }) {
  const { id = '' } = useParams();
  const config = usePromotionConfig();
  const record = useRecord('promotions', id);
  const [params] = useSearchParams();
  if (!config.data) return <Wait query={config} />;
  if (id && !record.data) return <Wait query={record} />;
  const found = record.data;
  if (found && found.promotion.status === 'Archived')
    return (
      <Page title="Archived promotion" description="Archived promotions are read-only.">
        <Go to={(view ?? homeOf(found.promotion)) + '/' + id}>Open details</Go>
      </Page>
    );
  const preset = {
    ...(view ? sections[view].preset : {}),
    ...(params.get('campaignId') ? { campaignId: params.get('campaignId')! } : {}),
    ...(view && sections[view].types.length === 1
      ? { benefit: defaults[sections[view].types[0]]() }
      : {}),
  };
  return (
    <PromotionForm
      key={id || 'new'}
      view={view}
      config={config.data}
      initial={found ? toDraft(found.promotion) : blank(config.data, preset)}
      used={!!found?.redemptions.length}
      editing={!!found}
    />
  );
}

function PromotionForm({
  view,
  config,
  initial,
  used,
  editing,
}: {
  view?: View;
  config: Config;
  initial: Draft;
  used: boolean;
  editing: boolean;
}) {
  const form = useForm<Draft, unknown, PromotionInput>({
    resolver: zodResolver(schema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  const { control, watch, setValue, handleSubmit, formState } = form;
  const send = useSend();
  const nav = useNavigate();
  const committed = useRef(false);
  const [problem, setProblem] = useState('');
  const d = watch();
  const type = d.benefit.type;
  const allowed = view ? sections[view].types : benefitTypes;
  const fixed =
    view === 'coupons'
      ? 'Coupon'
      : view === 'automatic-discounts' ||
          view === 'flash-sales' ||
          view === 'bogo' ||
          view === 'free-shipping'
        ? 'Automatic'
        : '';
  const sellerOffer = d.owner === 'Seller';
  const products: Choice[] = config.products.map((p) => ({
    id: p.id,
    name: p.name,
    detail: p.skus.length + ' SKU',
    image: p.image,
    index: p.index,
  }));
  const skus: Choice[] = config.products.flatMap((p) =>
    p.skus.map((k) => ({
      id: k.id,
      name: p.name + ' · ' + k.code,
      detail: [k.variant, money(k.price), p.sellable ? '' : 'not sellable']
        .filter(Boolean)
        .join(' · '),
      image: k.image || p.image,
      index: p.index,
    })),
  );
  const sellers = config.sellers.filter((s) => s.active).map(({ id, name }) => ({ id, name }));
  const setBenefit = (b: Benefit) =>
    setValue('benefit', b, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  const save = (status: PromotionInput['status']) =>
    handleSubmit((data) => {
      setProblem('');
      if (view && !views[view](data)) {
        const home = homeOf(data);
        return setProblem(
          'As configured this would belong to ' +
            sections[home].title +
            ', not ' +
            sections[view].title +
            '. Change the activation, owner or discount type.',
        );
      }
      if (view === 'customer-offers' && !views['customer-offers'](data))
        return setProblem('Choose who the offer is for.');
      send.mutate(
        { action: 'promotion', data: { ...data, status } },
        {
          onSuccess: ({ id }) => {
            committed.current = true;
            void nav(root + (view ?? homeOf(data)) + '/' + id, { replace: true });
          },
        },
      );
    });
  // The audience is a read-only question to the customer data. It waits for typing to stop.
  const [audienceKey, setAudienceKey] = useState<PromotionInput['eligibility'] | null>(null);
  const eligibility = JSON.stringify(d.eligibility);
  useEffect(() => {
    const t = setTimeout(() => setAudienceKey(JSON.parse(eligibility)), 400);
    return () => clearTimeout(t);
  }, [eligibility]);
  const audience = useAudience(audienceKey);
  const parsed = useMemo(
    () => promotionSchema.safeParse(fromDraft(JSON.parse(JSON.stringify(d)))),
    [d],
  );
  const preview = parsed.success
    ? example(parsed.data, config)
    : 'Complete the required fields to see an example.';
  const campaigns = config.campaigns
    .filter((c) => c.status !== 'Archived')
    .map(({ id, name }) => ({ id, name }));
  const first = view ? sections[view].singular : 'promotion';
  const funding = fundingOf({ platformShare: Math.round((Number(d.platformShare) || 0) * 100) });
  return (
    <Page
      title={editing ? 'Edit ' + (initial.name || first) : 'Create ' + first}
      description="Prices and discounts of existing orders never change when this record changes."
      actions={<Go to={view ?? ''}>Cancel</Go>}
    >
      <UnsavedWarning dirty={formState.isDirty} pending={send.isPending} committed={committed} />
      <form className="cu" noValidate onSubmit={(e) => e.preventDefault()}>
        <Panel title="A. Basic information">
          <div className="cu-fields">
            <Text form={form} name="name" label="Name" maxLength={120} />
            <Select
              form={form}
              name="activation"
              label="Activation"
              options={['Coupon', 'Automatic']}
              disabled={!!fixed}
              note={fixed ? 'Set by this section.' : undefined}
            />
            {d.activation === 'Coupon' && (
              <div className="grid gap-2">
                <Text
                  form={form}
                  name="code"
                  label="Coupon code"
                  disabled={used}
                  note={
                    used
                      ? 'Locked after the first use. Duplicate the promotion for a new code.'
                      : '3 to 30 letters, digits, hyphens or underscores.'
                  }
                />
                {!used && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setValue('code', makeCode(config.settings.codeFormat), {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  >
                    Generate code
                  </Button>
                )}
              </div>
            )}
            <Select
              form={form}
              name="campaignId"
              label="Campaign"
              options={[{ id: '', name: 'No campaign' }, ...campaigns]}
              note="The dates must be inside the campaign."
            />
            <Select
              form={form}
              name="owner"
              label="Owner"
              options={['Platform', 'Seller']}
              disabled={
                view !== 'seller-promotions' && view !== undefined && view !== 'customer-offers'
                  ? true
                  : false
              }
              note="Seller offers need approval and are paid by the seller."
            />
          </div>
          <L form={form} name="description" label="Description">
            <textarea rows={2} maxLength={500} {...form.register('description')} />
          </L>
          <L form={form} name="notes" label="Internal notes">
            <textarea rows={2} maxLength={2000} {...form.register('notes')} />
          </L>
        </Panel>

        <Panel title="B. Discount">
          <div className="cu-fields">
            <L form={form} name="benefit.type" label="Discount type">
              <select
                value={type}
                disabled={used}
                onChange={(e) => {
                  const next = e.target.value as Benefit['type'];
                  setBenefit(defaults[next]());
                  if (next === 'Flash Sale') setValue('activation', 'Automatic');
                }}
              >
                {benefitTypes
                  .filter((t) => allowed.includes(t) || t === type)
                  .map((t) => (
                    <option key={t}>{t}</option>
                  ))}
              </select>
              {used && <small>Locked after the first use.</small>}
            </L>
            <BenefitFields form={form} skus={skus} products={products} config={config} />
            <Num
              form={form}
              name="minimumAmount"
              label="Minimum order amount (INR)"
              step="any"
              note="Counted on the original price of eligible items."
            />
            <Num form={form} name="minimumQuantity" label="Minimum eligible units" />
            <Num
              form={form}
              name="maximumQuantity"
              label="Most discounted units per order"
              note="0 is no limit."
            />
          </div>
        </Panel>

        <Panel title="C. Product eligibility">
          <Pick form={form} name="eligibility.productIds" label="Products" options={products} />
          <Pick form={form} name="eligibility.skuIds" label="SKUs" options={skus} />
          <Pick
            form={form}
            name="eligibility.categoryIds"
            label="Categories"
            options={choices(config.categories)}
            note="Subcategories are included."
          />
          <Pick
            form={form}
            name="eligibility.brandIds"
            label="Brands"
            options={choices(config.brands)}
          />
          <Pick
            form={form}
            name="eligibility.sellerIds"
            label="Sellers"
            options={sellers}
            limit={sellerOffer ? 1 : 0}
            note={sellerOffer ? 'A seller offer needs exactly one seller.' : undefined}
          />
          <Pick
            form={form}
            name="eligibility.excludedProductIds"
            label="Excluded products"
            options={products}
          />
          <Pick
            form={form}
            name="eligibility.excludedSkuIds"
            label="Excluded SKUs"
            options={skus}
          />
        </Panel>

        <Panel title="D. Customer eligibility">
          <Pick
            form={form}
            name="eligibility.groupIds"
            label="Customer groups"
            options={choices(config.groups)}
          />
          <Pick
            form={form}
            name="eligibility.segmentIds"
            label="Customer segments"
            options={choices(config.segments)}
          />
          <Pick
            form={form}
            name="eligibility.tierIds"
            label="Loyalty tiers"
            options={choices(config.tiers)}
          />
          <div className="cu-line">
            <label className="cu-check">
              <input type="checkbox" {...form.register('eligibility.firstOrder')} /> First order
              only
            </label>
            <label className="cu-check">
              <input type="checkbox" {...form.register('eligibility.newCustomer')} /> New customers
              only
            </label>
          </div>
          <p role="status">
            {audience.data
              ? audience.data.total +
                ' customer(s) match' +
                (audience.data.sample.length
                  ? ': ' +
                    audience.data.sample.map((s) => s.name).join(', ') +
                    (audience.data.total > audience.data.sample.length ? '…' : '')
                  : '.')
              : audience.error
                ? audience.error.message
                : 'Checking matching customers…'}
          </p>
        </Panel>

        <Panel title="E. Usage restrictions">
          <div className="cu-fields">
            <Num form={form} name="totalLimit" label="Total usage limit" note="0 is no limit." />
            <Num form={form} name="customerLimit" label="Usage limit per customer" />
            <Num form={form} name="maximumUnits" label="Total discounted units" />
            <Num
              form={form}
              name="budget"
              label="Budget (INR)"
              step="any"
              note="Discount money this promotion may spend. 0 is no limit."
            />
          </div>
          <Controller
            control={control}
            name="eligibility.methods"
            render={({ field }) => (
              <Checks
                title="Payment methods"
                options={paymentMethods}
                value={field.value}
                set={field.onChange}
                note="None selected means every method."
              />
            )}
          />
          <Pick
            form={form}
            name="eligibility.zoneIds"
            label="Delivery zones"
            options={choices(config.zones)}
          />
        </Panel>

        <Panel title="F. Schedule">
          <div className="cu-fields">
            <Select
              form={form}
              name="timeZone"
              label="Time zone"
              options={timeZones}
              note="Start and end are read in this time zone."
            />
            <L form={form} name="from" label="Start">
              <input type="datetime-local" {...form.register('from')} />
            </L>
            <L form={form} name="to" label="End">
              <input type="datetime-local" {...form.register('to')} />
            </L>
          </div>
          <p>
            Status follows the clock whenever it is read. No scheduler runs in the background.
            {parsed.success &&
              ' Starts ' +
                toLocal(parsed.data.from, parsed.data.timeZone).replace('T', ' ') +
                ' and ends ' +
                toLocal(parsed.data.to, parsed.data.timeZone).replace('T', ' ') +
                '.'}
          </p>
        </Panel>

        <Panel title="G. Funding and combination">
          <div className="cu-fields">
            <Num
              form={form}
              name="platformShare"
              label="Platform share (%)"
              step="any"
              note={
                sellerOffer
                  ? 'Seller offers are paid by the seller.'
                  : 'The seller pays the rest. Items without a seller are always platform-funded.'
              }
            />
            <Select
              form={form}
              name="commission"
              label="Commission treatment"
              options={[
                'Marketplace policy',
                'Before seller-funded discounts',
                'After seller-funded discounts',
              ]}
            />
            <Select
              form={form}
              name="stacking"
              label="Combination"
              options={['Combine', 'Exclusive']}
              note="Exclusive cannot be used with other promotions."
            />
            <Text
              form={form}
              name="exclusiveGroup"
              label="Exclusive group"
              note="Two promotions in the same group never apply together."
            />
            <Num
              form={form}
              name="priority"
              label="Priority"
              note="The lowest number comes first."
            />
          </div>
          <p>Funding: {funding}.</p>
        </Panel>

        <Panel title="H. Live preview">
          {typeof preview === 'string' ? (
            <p>{preview}</p>
          ) : (
            <>
              <p>{preview.note}</p>
              <EvaluationView e={preview.evaluation} />
            </>
          )}
        </Panel>

        {problem && <p role="alert">{problem}</p>}
        {send.error && <p role="alert">{send.error.message}</p>}
        {Object.keys(formState.errors).length > 0 && (
          <p role="alert">Fix the highlighted fields to save.</p>
        )}
        <div className="cu-line">
          <Button
            type="button"
            disabled={send.isPending}
            onClick={() =>
              void save(editing && initial.status !== 'Draft' ? initial.status : 'Active')()
            }
          >
            {send.isPending ? 'Saving…' : editing ? 'Save changes' : 'Save and activate'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={send.isPending || (editing && used)}
            onClick={() => void save('Draft')()}
          >
            Save as draft
          </Button>
          <Go to={view ?? ''}>Cancel</Go>
        </div>
      </form>
    </Page>
  );
}

function BenefitFields({
  form,
  skus,
  products,
  config,
}: {
  form: Form;
  skus: Choice[];
  products: Choice[];
  config: Config;
}) {
  const b = form.watch('benefit');
  const set = (next: Benefit) =>
    form.setValue('benefit', next, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  if (b.type === 'Percentage')
    return (
      <>
        <Num form={form} name="benefit.rate" label="Percentage (%)" step="any" />
        <Num
          form={form}
          name="benefit.maximum"
          label="Maximum discount (INR)"
          step="any"
          note="0 is no maximum."
        />
      </>
    );
  if (b.type === 'Fixed Amount')
    return <Num form={form} name="benefit.amount" label="Amount off (INR)" step="any" />;
  if (b.type === 'Free Shipping')
    return (
      <>
        <Num
          form={form}
          name="benefit.maximum"
          label="Most shipping discount (INR)"
          step="any"
          note="0 covers the whole customer charge. The carrier cost does not change."
        />
        <Controller
          control={form.control}
          name="benefit.services"
          render={({ field }) => (
            <Checks
              title="Shipping services"
              options={services}
              value={(field.value as string[]) ?? []}
              set={field.onChange}
              note="None selected means every service."
            />
          )}
        />
      </>
    );
  if (b.type === 'Tiered')
    return (
      <>
        <Select
          form={form}
          name="benefit.basis"
          label="Tier basis"
          options={['Order value', 'Quantity']}
        />
        <Select
          form={form}
          name="benefit.method"
          label="Method"
          options={['Whole eligible subtotal', 'Amount within each tier']}
          note="Whole subtotal: the rate of the highest tier reached applies to everything. Within each tier: each slice gets the rate of its own tier."
        />
        <Num form={form} name="benefit.maximum" label="Maximum discount (INR)" step="any" />
        <div className="grid gap-2" style={{ gridColumn: '1 / -1' }}>
          <strong>
            Tiers ({b.basis === 'Order value' ? 'order value from, INR' : 'units from'})
          </strong>
          {b.tiers.map((_, i) => (
            <div className="cu-line" key={i}>
              <Num
                form={form}
                name={'benefit.tiers.' + i + '.from'}
                label={'Tier ' + (i + 1) + ' starts at'}
                step="any"
              />
              <Num
                form={form}
                name={'benefit.tiers.' + i + '.rate'}
                label="Discount (%)"
                step="any"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={'Remove tier ' + (i + 1)}
                disabled={b.tiers.length < 2}
                onClick={() => set({ ...b, tiers: b.tiers.filter((_, n) => n !== i) })}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                set({
                  ...b,
                  tiers: [
                    ...b.tiers,
                    {
                      from: (b.tiers.at(-1)?.from ?? 0) + (b.basis === 'Order value' ? 1000 : 5),
                      rate: (b.tiers.at(-1)?.rate ?? 0) + 5,
                    },
                  ],
                })
              }
            >
              <Plus /> Add tier
            </Button>
          </div>
        </div>
      </>
    );
  if (b.type === 'Buy X Get Y')
    return (
      <>
        <Num form={form} name="benefit.buy" label="Buy (units)" />
        <Num form={form} name="benefit.get" label="Get (units)" />
        <Select
          form={form}
          name="benefit.reward"
          label="Reward"
          options={['Free', 'Percentage', 'Fixed Amount']}
        />
        {b.reward !== 'Free' && (
          <Num
            form={form}
            name="benefit.value"
            label={
              b.reward === 'Percentage' ? 'Reward discount (%)' : 'Reward amount off per unit (INR)'
            }
            step="any"
          />
        )}
        <Num
          form={form}
          name="benefit.applications"
          label="Most applications per order"
          note="0 is no limit."
        />
        <div style={{ gridColumn: '1 / -1' }} className="grid gap-2">
          <Pick
            form={form}
            name="benefit.rewardProductIds"
            label="Reward products"
            options={products}
            note="None: the reward comes from the items that are bought."
          />
          <Pick form={form} name="benefit.rewardSkuIds" label="Reward SKUs" options={skus} />
        </div>
      </>
    );
  const taken = new Set(b.items.map((i) => i.skuId));
  return (
    <div className="grid gap-2" style={{ gridColumn: '1 / -1' }}>
      <Num
        form={form}
        name="benefit.customerUnits"
        label="Units per customer"
        note="0 is no limit."
      />
      <strong>Sale SKUs</strong>
      {b.items.map((item, i) => {
        const sku = config.products
          .flatMap((p) => p.skus.map((k) => ({ ...k, name: p.name })))
          .find((k) => k.id === item.skuId);
        return (
          <div className="cu-line" key={item.skuId}>
            <span>
              {sku ? sku.name + ' · ' + sku.code + ' · regular ' + money(sku.price) : item.skuId}
            </span>
            <Num
              form={form}
              name={'benefit.items.' + i + '.price'}
              label="Sale price (INR)"
              step="any"
            />
            <Num form={form} name={'benefit.items.' + i + '.quota'} label="Units on sale" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={'Remove ' + (sku?.code ?? item.skuId)}
              onClick={() => set({ ...b, items: b.items.filter((_, n) => n !== i) })}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}
      <Picker
        title="Add a SKU"
        options={skus.filter((s) => !taken.has(s.id))}
        value={[]}
        set={([id]) => {
          const sku = config.products.flatMap((p) => p.skus).find((k) => k.id === id);
          if (sku)
            set({
              ...b,
              items: [
                ...b.items,
                {
                  skuId: id,
                  original: sku.price / 100,
                  price: Math.round(sku.price * 0.7) / 100,
                  quota: 10,
                },
              ],
            });
        }}
        note="Choose the SKUs that go on sale. The regular price is recorded when the sale is saved."
        limit={1}
      />
      {problemOf(form, 'benefit.items') && (
        <small role="alert">{problemOf(form, 'benefit.items')}</small>
      )}
    </div>
  );
}
