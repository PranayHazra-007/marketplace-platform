import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Panel, Photo } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Breakdown, Go as PlainGo, Records } from '../../payments/shared/UI';
import {
  root,
  weight,
  type Activity,
  type Quote,
  type ShipmentItem,
  type TrackingEvent,
} from './domain';

export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
export function Tabs({
  names,
  value,
  set,
  label,
}: {
  names: readonly string[];
  value: string;
  set: (name: string) => void;
  label: string;
}) {
  return (
    <div className="cu-line" role="tablist" aria-label={label}>
      {names.map((name) => (
        <Button
          key={name}
          role="tab"
          aria-selected={value === name}
          size="sm"
          variant={value === name ? 'default' : 'outline'}
          onClick={() => set(name)}
        >
          {name}
        </Button>
      ))}
    </div>
  );
}
export function Checks({
  title,
  options,
  value,
  set,
  note,
}: {
  title: string;
  options: readonly (string | { id: string; name: string })[];
  value: string[];
  set: (value: string[]) => void;
  note?: string;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className="cu-line">
        {options.map((o) => {
          const { id, name } = typeof o === 'string' ? { id: o, name: o } : o;
          return (
            <label className="cu-check" key={id}>
              <input
                type="checkbox"
                checked={value.includes(id)}
                onChange={(e) =>
                  set(e.target.checked ? [...value, id] : value.filter((x) => x !== id))
                }
              />
              {name}
            </label>
          );
        })}
      </div>
      {note && <p>{note}</p>}
    </fieldset>
  );
}
export function Items({ items }: { items: ShipmentItem[] }) {
  return (
    <Records
      columns={['Product', 'SKU', 'Variant', 'Quantity', 'Package', 'Fulfillment']}
      rows={items.map((i) => ({
        id: i.id,
        cells: [
          <span key="p" className="cu-cell">
            <Photo
              row={{ id: i.id, index: i.index, image: i.image, values: { Product: i.name } }}
            />
            {i.productId ? <Link to={'/admin/products/' + i.productId}>{i.name}</Link> : i.name}
          </span>,
          i.sku,
          i.variant || '—',
          i.quantity,
          i.packageId || 'Not recorded',
          i.taskId,
        ],
      }))}
    />
  );
}
export function Timeline({ events }: { events: TrackingEvent[] }) {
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
            <p>
              {[e.location, e.description].filter(Boolean).join(' · ')}
              {e.previous && ' · From ' + e.previous}
            </p>
            <small>
              {[e.source === 'Mock provider' ? 'Simulated provider' : e.source, e.by, e.reference]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </li>
        ))}
    </ol>
  );
}
export function History({
  rows,
  title = 'Activity history',
}: {
  rows: Activity[];
  title?: string;
}) {
  return (
    <Panel title={title}>
      <Records
        columns={['Event', 'Reference', 'Details', 'Before', 'After', 'By', 'Source', 'Date']}
        rows={rows.map((a) => ({
          id: a.id,
          cells: [
            a.type,
            a.reference,
            a.description || '—',
            a.previous || '—',
            a.next || '—',
            a.by,
            a.source,
            when(a.date),
          ],
        }))}
        empty="No activity recorded in Shipping Management."
      />
    </Panel>
  );
}
export function QuotePanel({ quote: q, title }: { quote: Quote; title: string }) {
  return (
    <Breakdown
      title={title}
      data={{
        Zone: q.zone,
        Rate: q.rate,
        'Actual weight': weight(q.actual),
        ['Volumetric weight (÷' + q.divisor + ')']: weight(q.volumetric),
        'Chargeable weight': weight(q.chargeable),
        'Billed weight after slabs': weight(q.billable),
        'Base charge': money(q.base),
        'Additional weight': money(q.additional),
        ...(q.distance ? { 'Mock distance': money(q.distance) } : {}),
        ...(q.value ? { 'Order value': money(q.value) } : {}),
        ...(q.adjustment ? { 'Minimum or maximum adjustment': money(q.adjustment) } : {}),
        'Express surcharge': money(q.express),
        'Remote surcharge': money(q.remote),
        'COD fee': money(q.cod),
        'Mock tax': money(q.tax),
        'Estimated carrier cost': money(q.carrier),
        'Rate-based customer charge': money(q.customer),
      }}
      note="Free shipping sets the customer charge to zero. The carrier cost stays."
    />
  );
}
