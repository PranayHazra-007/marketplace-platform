import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { Records } from '../../payments/shared/UI';
import { badge } from '../../payments/shared/format';
import { persistProductBlob, persistProductImage } from '../../products/utils/product-media';
import { Tabs } from '../../shipping/shared/UI';
import {
  contentSchema,
  deliveryTags,
  fits,
  mediaTypes,
  type Choice,
  type Command,
  type Kind,
} from '../shared/domain';
import { useChoices, useEligibility, useReviewsConfig, useSend } from '../shared/service';
import { Facts, Go, MediaThumb } from '../shared/UI';
import { Product } from '../../returns-refunds/shared/UI';

type Attachment = NonNullable<Extract<Command, { action: 'submit' }>['media']>[number];
const kindNames: Record<Kind, string> = {
  product: 'Product review',
  seller: 'Seller rating',
  delivery: 'Delivery feedback',
};
const seconds = (file: File) =>
  new Promise<number | null>((done) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      done(Math.round(v.duration));
      URL.revokeObjectURL(url);
    };
    v.onerror = () => {
      done(null);
      URL.revokeObjectURL(url);
    };
    v.src = url;
  });
function StarInput({
  label,
  value,
  set,
  optional = false,
}: {
  label: string;
  value: number | null;
  set: (v: number | null) => void;
  optional?: boolean;
}) {
  return (
    <fieldset className="cu-line" style={{ border: 0, padding: 0 }}>
      <legend>
        {label}
        {optional ? ' (optional)' : ''}
      </legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <Button
          key={n}
          type="button"
          size="sm"
          variant={value === n ? 'default' : 'outline'}
          aria-pressed={value === n}
          aria-label={n + (n === 1 ? ' star' : ' stars')}
          onClick={() => set(value === n && optional ? null : n)}
        >
          {'★'.repeat(n)}
        </Button>
      ))}
      {value !== null && <span>{value} / 5</span>}
    </fieldset>
  );
}

/** Development-only. The Customer Website does not exist yet, so this form stands in for it. */
export default function MockSubmit() {
  const [params, setParams] = useSearchParams();
  const kind =
    (['product', 'seller', 'delivery'] as const).find((k) => k === params.get('kind')) ?? 'product';
  const nav = useNavigate();
  const config = useReviewsConfig();
  const send = useSend(true);
  const committed = useRef(false);
  const [token] = useState(() => crypto.randomUUID());
  const [step, go] = useState(0);
  const [search, find] = useState('');
  const [customerId, pickCustomer] = useState('');
  const [pick, choose] = useState<{ orderId: string; id: string; line: Choice['lines'][number] }>();
  const [overall, setOverall] = useState<number | null>(null);
  const [d1, s1] = useState<number | null>(null);
  const [d2, s2] = useState<number | null>(null);
  const [d3, s3] = useState<number | null>(null);
  const [d4, s4] = useState<number | null>(null);
  const [fit, setFit] = useState<(typeof fits)[number]>('');
  const [recommend, setRecommend] = useState<boolean | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [media, setMedia] = useState<Attachment[]>([]);
  const [busy, wait] = useState(false);
  const steps =
    kind === 'product'
      ? ['Customer', 'Purchase', 'Rating', 'Evidence', 'Submit']
      : ['Customer', 'Purchase', 'Rating', 'Submit'];
  const listing = useChoices(customerId ? '' : search, customerId);
  const target = pick
    ? kind === 'product'
      ? pick.line.itemId
      : kind === 'seller'
        ? pick.line.sellerOrderId
        : pick.line.shipmentId
    : '';
  const check = useEligibility(
    pick && customerId ? { kind, customerId, orderId: pick.orderId, itemId: target } : null,
  );
  if (!config.data) return <Wait query={config} />;
  const cfg = config.data.settings;
  const customers = [...new Map((listing.data ?? []).map((c) => [c.customerId, c])).values()];
  const e = check.data;
  const detail = cfg.detailedRatings;
  const content = {
    title,
    text: body,
    rating: overall ?? 0,
    quality: d1,
    value: d2,
    accuracy: d3,
    fit,
    recommend,
  };
  const parsed = contentSchema.safeParse(content);
  const textOk = body.trim().length >= 10;
  const ready = [
    !!customerId,
    !!pick && !!e?.eligible && !check.isFetching,
    kind === 'product' ? parsed.success : overall !== null && textOk,
    true,
    true,
  ];
  const last = steps.length - 1;
  const dirty = !!customerId || !!title || !!body || media.length > 0;
  async function add(files: File[]) {
    wait(true);
    const added: Attachment[] = [];
    const types = cfg.fileTypes.split(',').map((t) => t.trim());
    for (const file of files)
      try {
        const video = file.type.startsWith('video/');
        if (!types.includes(file.type)) throw new Error('This file type is not allowed.');
        if (file.size > cfg.maxFileMb * 1024 * 1024)
          throw new Error('The file is larger than ' + cfg.maxFileMb + ' MB.');
        const all = [...media, ...added];
        if (video ? !cfg.videos : !cfg.images)
          throw new Error((video ? 'Videos' : 'Images') + ' are turned off.');
        if (
          video
            ? all.some((m) => m.type === 'Review Video')
            : all.filter((m) => m.type !== 'Review Video').length >= cfg.maxImages
        )
          throw new Error(
            video ? 'Attach at most one video.' : 'Attach at most ' + cfg.maxImages + ' images.',
          );
        if (video) {
          const length = await seconds(file);
          if (length !== null && length > cfg.maxVideoSeconds)
            throw new Error('The video is longer than ' + cfg.maxVideoSeconds + ' seconds.');
          added.push({
            type: 'Review Video',
            ref: await persistProductBlob(file),
            name: file.name,
            size: file.size,
            mime: file.type,
            seconds: length,
            description: '',
          });
        } else {
          const ref = await persistProductImage(await prepareImageUpload(file));
          added.push({
            type: 'Review Image',
            ref,
            name: file.name,
            size: file.size,
            mime: file.type,
            seconds: null,
            description: '',
          });
        }
      } catch (err) {
        toast.error(file.name + ': ' + (err instanceof Error ? err.message : 'could not be read'));
      }
    setMedia([...media, ...added]);
    wait(false);
  }
  function submit() {
    if (!pick) return;
    const base = { token, customerId, orderId: pick.orderId };
    const command: Command =
      kind === 'product'
        ? { action: 'submit', ...base, itemId: pick.line.itemId, content, media }
        : kind === 'seller'
          ? {
              action: 'submitSeller',
              ...base,
              sellerOrderId: pick.line.sellerOrderId,
              rating: overall ?? 0,
              communication: d1,
              fulfillment: d2,
              accuracy: d3,
              service: d4,
              text: body,
            }
          : {
              action: 'submitDelivery',
              ...base,
              shipmentId: pick.line.shipmentId,
              rating: overall ?? 0,
              timeliness: d1,
              handling: d2,
              experience: d3,
              tags: tags as never,
              text: body,
            };
    send.mutate(command, {
      onSuccess: ({ id }) => {
        committed.current = true;
        toast.success(kindNames[kind] + ' ' + id + ' submitted for moderation');
        nav(
          '/admin/reviews/' +
            { product: 'products', seller: 'sellers', delivery: 'delivery' }[kind] +
            '/' +
            id,
        );
      },
    });
  }
  const orders = (listing.data ?? []).filter((c) => !customerId || c.customerId === customerId);
  return (
    <Page
      title="Mock review submission"
      description="Development only. The Customer Website does not exist yet. Use fictional text. Nothing here is a real customer opinion."
      actions={<Go to="products">Cancel</Go>}
    >
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <Tabs
        label="Kind of feedback"
        names={Object.values(kindNames)}
        value={kindNames[kind]}
        set={(n) => {
          setParams({ kind: Object.entries(kindNames).find(([, v]) => v === n)![0] });
          go(0);
          choose(undefined);
          setOverall(null);
        }}
      />
      <div className="cu-line" role="list" aria-label="Steps">
        {steps.map((name, i) => (
          <Button
            key={name}
            role="listitem"
            type="button"
            size="sm"
            variant={i === step ? 'default' : 'outline'}
            aria-current={i === step ? 'step' : undefined}
            disabled={i > step && !ready.slice(0, i).every(Boolean)}
            onClick={() => go(i)}
          >
            {i + 1}. {name}
          </Button>
        ))}
      </div>
      {step === 0 && (
        <Panel title="Select the customer">
          <label className="cu-search">
            Search customers by name, code, email or order number
            <input
              type="search"
              value={search}
              onChange={(ev) => {
                find(ev.target.value);
                pickCustomer('');
                choose(undefined);
              }}
            />
          </label>
          {customerId && (
            <p>
              Selected customer:{' '}
              <strong>
                {customers.find((c) => c.customerId === customerId)?.customer ?? customerId}
              </strong>
            </p>
          )}
          <Records
            empty={
              listing.isFetching ? 'Searching…' : 'No customer with a delivered order matches.'
            }
            columns={['Customer', 'Delivered orders', 'Select']}
            rows={[
              ...new Map((listing.data ?? []).map((c) => [c.customerId, c.customer])).entries(),
            ].map(([id, name]) => ({
              id,
              cells: [
                name,
                (listing.data ?? []).filter((c) => c.customerId === id).length,
                <Button
                  key="b"
                  size="sm"
                  variant={customerId === id ? 'default' : 'outline'}
                  onClick={() => {
                    pickCustomer(id);
                    choose(undefined);
                  }}
                >
                  {customerId === id ? 'Selected' : 'Select'}
                </Button>,
              ],
            }))}
          />
        </Panel>
      )}
      {step === 1 && (
        <Panel
          title={
            kind === 'product'
              ? 'Select the purchased product'
              : kind === 'seller'
                ? 'Select the seller order'
                : 'Select the delivered shipment'
          }
        >
          {!orders.length && <p>This customer has no delivered order.</p>}
          {orders.map((o) => (
            <div key={o.orderId} className="grid gap-1">
              <strong>
                {o.orderId} · {o.date.slice(0, 10)}
              </strong>
              {o.lines
                .filter((l) => kind !== 'delivery' || l.shipmentId)
                .filter(
                  (l, i, all) =>
                    kind === 'product' ||
                    all.findIndex((x) =>
                      kind === 'seller'
                        ? x.sellerOrderId === l.sellerOrderId
                        : x.shipmentId === l.shipmentId,
                    ) === i,
                )
                .map((l) => {
                  const selected = pick?.line.itemId === l.itemId && pick.orderId === o.orderId;
                  return (
                    <div key={l.itemId} className="cu-line">
                      {kind === 'product' ? (
                        <Product item={{ ...l, productId: l.productId }} />
                      ) : (
                        <span>
                          {kind === 'seller'
                            ? l.store + ' · ' + l.sellerOrderId
                            : l.shipmentId + ' · ' + l.partner}
                        </span>
                      )}
                      {kind === 'product' && l.reviewed && (
                        <span>
                          {badge('Published')} Already reviewed: {l.reviewed}
                        </span>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        aria-pressed={selected}
                        onClick={() => choose({ orderId: o.orderId, id: l.itemId, line: l })}
                      >
                        {selected ? 'Selected' : 'Select'}
                      </Button>
                    </div>
                  );
                })}
            </div>
          ))}
          {pick && (
            <Panel title="Eligibility">
              {!e ? (
                <p>Checking the order and delivery records…</p>
              ) : (
                <>
                  <p role="status">
                    {e.eligible
                      ? 'Eligible. ' +
                        (e.verified
                          ? 'This will be a verified purchase.'
                          : 'Not a verified purchase.')
                      : 'Not eligible: ' + (e.reasons[0] ?? 'see the checks.')}
                  </p>
                  <Records
                    columns={['Check', 'Result', 'Detail']}
                    rows={e.checks.map((c, i) => ({
                      id: String(i),
                      cells: [c.name, c.passed ? 'Passed' : 'Failed', c.detail],
                    }))}
                  />
                </>
              )}
            </Panel>
          )}
        </Panel>
      )}
      {step === 2 && (
        <Panel title="Rating">
          <StarInput label="Overall rating" value={overall} set={setOverall} />
          {detail && kind === 'product' && (
            <>
              <StarInput label="Product quality" value={d1} set={s1} optional />
              <StarInput label="Value for money" value={d2} set={s2} optional />
              <StarInput label="Accuracy of description" value={d3} set={s3} optional />
            </>
          )}
          {detail && kind === 'seller' && (
            <>
              <StarInput label="Communication" value={d1} set={s1} optional />
              <StarInput label="Fulfillment experience" value={d2} set={s2} optional />
              <StarInput label="Product accuracy" value={d3} set={s3} optional />
              <StarInput label="Service quality" value={d4} set={s4} optional />
            </>
          )}
          {detail && kind === 'delivery' && (
            <>
              <StarInput label="Delivery timeliness" value={d1} set={s1} optional />
              <StarInput label="Package handling" value={d2} set={s2} optional />
              <StarInput label="Delivery experience" value={d3} set={s3} optional />
            </>
          )}
          <div className="cu-fields">
            {kind === 'product' && (
              <>
                <label>
                  Fit or size
                  <select value={fit} onChange={(ev) => setFit(ev.target.value as typeof fit)}>
                    {fits.map((f) => (
                      <option key={f} value={f}>
                        {f || 'Not applicable'}
                      </option>
                    ))}
                  </select>
                </label>
                {cfg.recommendations && (
                  <label>
                    Would recommend
                    <select
                      value={recommend === null ? '' : String(recommend)}
                      onChange={(ev) =>
                        setRecommend(ev.target.value === '' ? null : ev.target.value === 'true')
                      }
                    >
                      <option value="">No answer</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </label>
                )}
                <label>
                  Review title
                  <input
                    value={title}
                    maxLength={100}
                    onChange={(ev) => setTitle(ev.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          {kind === 'delivery' && (
            <fieldset className="cu-line" style={{ border: 0, padding: 0 }}>
              <legend>Feedback tags</legend>
              {deliveryTags.map((t) => (
                <label key={t} className="cu-check">
                  <input
                    type="checkbox"
                    checked={tags.includes(t)}
                    onChange={(ev) =>
                      setTags(ev.target.checked ? [...tags, t] : tags.filter((x) => x !== t))
                    }
                  />
                  {t}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            {kind === 'product' ? 'Review' : 'Feedback'} ({body.trim().length}/2000, at least 10)
            <textarea
              rows={5}
              value={body}
              maxLength={2000}
              style={{ width: '100%' }}
              onChange={(ev) => setBody(ev.target.value)}
            />
          </label>
          {kind === 'product' && !parsed.success && (overall !== null || title || body) && (
            <p role="alert">{parsed.error.issues[0].message}</p>
          )}
        </Panel>
      )}
      {kind === 'product' && step === 3 && (
        <Panel title="Evidence (optional)">
          <label>
            Images ({imageUploadTypes.map((t) => t.replace('image/', '')).join(', ')}) and one video
            (mp4 or webm), up to {cfg.maxFileMb} MB each
            <input
              type="file"
              multiple
              accept={cfg.fileTypes}
              disabled={busy}
              onChange={(ev) => {
                void add([...(ev.target.files ?? [])]);
                ev.target.value = '';
              }}
            />
          </label>
          <p>
            At most {cfg.maxImages} images and one video of up to {cfg.maxVideoSeconds} seconds. Use
            generic test pictures. Do not show people or personal data.
          </p>
          <div className="cu-line" style={{ alignItems: 'flex-start' }}>
            {media.map((m, i) => (
              <div key={m.ref} className="grid gap-1" style={{ width: 170 }}>
                <MediaThumb large media={m} />
                <small>
                  {m.name} · {Math.round(m.size / 1024)} KB
                </small>
                {m.type !== 'Review Video' && (
                  <select
                    aria-label={'Type of ' + m.name}
                    value={m.type}
                    onChange={(ev) =>
                      setMedia(
                        media.map((x, j) =>
                          j === i ? { ...x, type: ev.target.value as Attachment['type'] } : x,
                        ),
                      )
                    }
                  >
                    {mediaTypes
                      .filter((t) => t !== 'Review Video')
                      .map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                  </select>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setMedia(media.filter((_, j) => j !== i))}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {step === last && (
        <Panel title="Check and submit">
          <Facts
            data={{
              Type: kindNames[kind],
              Customer: customers.find((c) => c.customerId === customerId)?.customer ?? customerId,
              Purchase: pick
                ? pick.orderId +
                  ' · ' +
                  (kind === 'product'
                    ? pick.line.name
                    : kind === 'seller'
                      ? pick.line.store
                      : pick.line.shipmentId)
                : '—',
              Verified: e?.verified ? 'Yes, from the order and delivery records' : 'No',
              'Overall rating': overall ?? '—',
              Title: kind === 'product' ? title : '—',
              Text: body,
              Attachments: media.length,
              Moderation: cfg.manualModeration
                ? 'It will wait for a moderator.'
                : 'Manual moderation is off. It will be approved and published.',
            }}
          />
          {send.error && <p role="alert">{send.error.message}</p>}
          <Button
            type="button"
            disabled={send.isPending || ready.slice(0, 3).some((x) => !x)}
            onClick={submit}
          >
            {send.isPending ? 'Submitting…' : 'Submit for moderation'}
          </Button>
        </Panel>
      )}
      <div className="cu-line">
        <Button type="button" variant="outline" disabled={step === 0} onClick={() => go(step - 1)}>
          Back
        </Button>
        {step < last && (
          <Button type="button" disabled={!ready[step]} onClick={() => go(step + 1)}>
            Next
          </Button>
        )}
      </div>
    </Page>
  );
}
