import { useState, type ComponentProps } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';
import { persistProductImage } from '@/modules/admin/products/utils/product-media';
import { Facts, Panel, Photo } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Go as PlainGo, Records } from '../../payments/shared/UI';
import {
  failed,
  root,
  type Activity,
  type Eligibility,
  type Evidence,
  type PickupEvent,
  type ReturnItem,
  type ReturnRequest,
} from './domain';

export { Checks, Tabs } from '../../shipping/shared/UI';
export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
/** Filters from the address bar, so links can open a filtered list. */
export const useStart = () => {
  const [params] = useSearchParams();
  return { key: params.toString(), initial: Object.fromEntries(params) };
};
export function Product({
  item: i,
  detail,
}: {
  item: {
    name: string;
    sku: string;
    variant: string;
    image: string;
    index: number;
    productId?: string;
  };
  detail?: string;
}) {
  return (
    <span className="cu-cell">
      <Photo row={{ id: i.sku, image: i.image, index: i.index, values: { Product: i.name } }} />
      <span>
        {i.productId ? (
          <Link className="underline" to={'/admin/products/' + i.productId}>
            {i.name}
          </Link>
        ) : (
          i.name
        )}
        <br />
        <small>{[i.sku, i.variant, detail].filter(Boolean).join(' · ')}</small>
      </span>
    </span>
  );
}
export function Items({ items }: { items: ReturnItem[] }) {
  return (
    <Records
      columns={[
        'Product',
        'Delivered',
        'Returned before',
        'Requested',
        'Approved',
        'Received',
        'Accepted',
        'Damaged',
        'Rejected',
        'Missing',
        'Refund value',
      ]}
      rows={items.map((i) => ({
        id: i.itemId,
        cells: [
          <Product key="p" item={i} />,
          i.delivered,
          i.previous,
          i.requested,
          i.approved,
          i.received,
          i.inspection?.accepted ?? '—',
          i.inspection?.damaged ?? '—',
          i.inspection?.rejected ?? '—',
          i.missing,
          money(i.value.total),
        ],
      }))}
    />
  );
}
/** The return in one panel, at the top of every record that belongs to it. */
export function Summary({ r, estimate }: { r: ReturnRequest; estimate: number }) {
  return (
    <Panel title={'Return ' + r.id}>
      <div className="cu-line">
        {badge(r.status)}
        {badge(r.approval)}
        {r.exception && <span>Authorized exception: {r.exception}</span>}
      </div>
      <Items items={r.items} />
      <Facts
        data={{
          Reason: r.reason,
          Resolution: r.resolution,
          Customer: r.customer,
          Seller: r.store,
          Order: r.orderId,
          'Seller order': r.sellerOrderId,
          'Refund value': money(estimate),
          Requested: when(r.createdAt),
        }}
      />
      <div className="cu-line">
        <Go to={'requests/' + r.id}>Return details</Go>
        <Go to={'/admin/orders/list/' + r.orderId}>Order</Go>
      </div>
    </Panel>
  );
}
export function EligibilityPanel({ result: e }: { result: Eligibility }) {
  const problems = failed(e);
  return (
    <Panel title={e.eligible ? 'Eligible' : 'Not eligible under the policy'}>
      {problems.length > 0 && (
        <ul role="alert">
          {problems.map((c) => (
            <li key={c.name}>
              {c.name}: {c.detail}
            </li>
          ))}
        </ul>
      )}
      <Facts
        data={{
          Refund: e.refund,
          'Same-SKU replacement': e.replacement,
          'Variant exchange': e.exchange,
          Evidence: e.evidence ? 'Required' : 'Optional',
          'Estimated refund': money(e.estimate),
          Checked: when(e.date),
        }}
      />
      <Records
        columns={['Item', 'Check', 'Result', 'Detail']}
        rows={e.items.flatMap((i) =>
          i.checks.map((c) => ({
            id: i.itemId + c.name,
            cells: [i.sku, c.name, badge(c.ok ? 'Passed' : 'Failed'), c.detail],
          })),
        )}
      />
      {e.items.map((i) => (
        <p key={i.itemId}>
          {i.sku}: {i.policy.source}. Return by {i.returnBy || '—'}, replace by {i.replaceBy || '—'}
          .
        </p>
      ))}
    </Panel>
  );
}
export function EvidenceList({ list }: { list: Evidence[] }) {
  if (!list.length) return <p>No evidence attached.</p>;
  return (
    <ul className="cu-line">
      {list.map((e) => (
        <li key={e.id} className="cu-cell">
          {e.kind === 'Image' && (
            <Photo row={{ id: e.id, image: e.ref, index: 0, values: { Product: e.name } }} />
          )}
          <span>
            {e.name}
            <br />
            <small>{e.kind}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
/** Images stay in the browser media storage that product pictures use. Only a reference is saved. */
export function EvidenceInput({
  value,
  set,
}: {
  value: Evidence[];
  set: (value: Evidence[]) => void;
}) {
  const [video, name] = useState('');
  const [busy, wait] = useState(false);
  const room = 8 - value.length;
  async function add(files: File[]) {
    wait(true);
    const added: Evidence[] = [];
    for (const file of files.slice(0, room))
      try {
        const ref = await persistProductImage(await prepareImageUpload(file));
        added.push({ id: crypto.randomUUID(), kind: 'Image', name: file.name, ref });
      } catch (e) {
        toast.error(file.name + ': ' + (e instanceof Error ? e.message : 'could not be read'));
      }
    if (files.length > room) toast.error('Attach at most 8 files.');
    set([...value, ...added]);
    wait(false);
  }
  return (
    <div className="cu">
      <div className="cu-fields">
        <label>
          Images (JPG, PNG or WebP, up to 5 MB)
          <input
            type="file"
            multiple
            accept={imageUploadTypes.join(',')}
            disabled={busy || room <= 0}
            onChange={(e) => {
              void add([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </label>
        <label>
          Mock video reference
          <input value={video} placeholder="unboxing.mp4" onChange={(e) => name(e.target.value)} />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={!video.trim() || room <= 0}
          onClick={() => {
            const label = video.trim();
            set([
              ...value,
              {
                id: crypto.randomUUID(),
                kind: 'Mock video reference',
                name: label,
                ref: 'mock-media/' + label,
              },
            ]);
            name('');
          }}
        >
          Add reference
        </Button>
      </div>
      <EvidenceList list={value} />
      {value.length > 0 && (
        <div className="cu-line">
          {value.map((e) => (
            <Button
              key={e.id}
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => set(value.filter((x) => x !== e))}
            >
              Remove {e.name}
            </Button>
          ))}
        </div>
      )}
      <p>Do not attach documents with personal data.</p>
    </div>
  );
}
export function Timeline({ events }: { events: PickupEvent[] }) {
  if (!events.length) return <p>No tracking event yet.</p>;
  return (
    <ol className="grid gap-3">
      {events
        .slice()
        .reverse()
        .map((e) => (
          <li key={e.id} className="border-l-2 pl-4">
            <div className="cu-cell flex-wrap">
              {badge(e.type)}
              <time dateTime={e.date}>{when(e.date)}</time>
            </div>
            <p>{[e.location, e.description].filter(Boolean).join(' · ')}</p>
            <small>{['Simulated', e.by, e.reference].filter(Boolean).join(' · ')}</small>
          </li>
        ))}
    </ol>
  );
}
export function History({
  rows,
  title = 'Activity timeline',
}: {
  rows: Activity[];
  title?: string;
}) {
  return (
    <Panel title={title}>
      <Records
        columns={['Event', 'Reference', 'Details', 'Before', 'After', 'By', 'Date']}
        rows={rows.map((a) => ({
          id: a.id,
          cells: [
            a.type,
            a.reference,
            a.description || '—',
            a.previous || '—',
            a.next || '—',
            a.by,
            when(a.date),
          ],
        }))}
        empty="No activity recorded in Returns & Refunds."
      />
    </Panel>
  );
}
export function Notes({
  rows,
  add,
}: {
  rows: { id: string; content: string; by: string; date: string }[];
  add?: () => void;
}) {
  return (
    <Panel title="Internal notes">
      {rows.map((n) => (
        <p key={n.id}>
          {n.content}
          <br />
          <small>
            {n.by} · {when(n.date)}
          </small>
        </p>
      ))}
      {!rows.length && <p>No notes yet.</p>}
      {add && (
        <div className="cu-line">
          <Button variant="outline" onClick={add}>
            Add note
          </Button>
        </div>
      )}
    </Panel>
  );
}
/** Whole-unit inputs, one for each item, with their limits. */
export function Counts({
  rows,
  value,
  set,
}: {
  rows: { id: string; label: string; max: number }[];
  value: Record<string, number>;
  set: (value: Record<string, number>) => void;
}) {
  return (
    <div className="cu-fields">
      {rows.map((r) => (
        <label key={r.id}>
          {r.label}, of {r.max}
          <input
            type="number"
            min={0}
            max={r.max}
            required
            value={Number.isNaN(value[r.id]) ? '' : value[r.id]}
            onChange={(e) => set({ ...value, [r.id]: e.target.valueAsNumber })}
          />
        </label>
      ))}
    </div>
  );
}
