import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Facts, Panel, Select, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import {
  entitled,
  replacementTransitions,
  type Replacement,
  type ReturnDetail,
} from '../shared/domain';
import { usePartners, useReplacementOptions, useSend } from '../shared/service';
import { Counts, Go, Product, Timeline } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export function ReplacementPanel({ detail: d, only }: { detail: ReturnDetail; only?: string }) {
  const list = only ? d.replacements.filter((r) => r.id === only) : d.replacements;
  return (
    <>
      {!only && d.can.replace && <ReplaceForm detail={d} />}
      {!list.length && !d.can.replace && (
        <Panel title="Replacement">
          <p>
            {d.request.requirementId
              ? 'This return is refunded, so the same units cannot be replaced.'
              : 'A replacement can be created after the approval and the inspection.'}
          </p>
        </Panel>
      )}
      {list.map((r) => (
        <Card key={r.id} rep={r} />
      ))}
    </>
  );
}
function ReplaceForm({ detail: { request: r } }: { detail: ReturnDetail }) {
  const options = useReplacementOptions(r.id);
  const items = r.items.filter((i) => entitled(i));
  const [skus, choose] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((i) => [i.itemId, r.exchangeSkus[i.itemId] || i.skuId])),
  );
  const [counts, set] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((i) => [i.itemId, entitled(i)])),
  );
  const send = useSend();
  if (!options.data) return <Wait query={options} />;
  return (
    <Panel title="Create replacement">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: 'replace',
            returnId: r.id,
            lines: items
              .filter((i) => counts[i.itemId] > 0)
              .map((i) => ({
                itemId: i.itemId,
                skuId: skus[i.itemId],
                quantity: counts[i.itemId],
              })),
          });
        }}
      >
        {items.map((i) => (
          <div key={i.itemId} className="cu-fields">
            <Product item={i} detail={'Paid ' + money(i.price)} />
            <Select
              title="Replacement SKU"
              empty=""
              value={skus[i.itemId]}
              set={(id) => choose({ ...skus, [i.itemId]: id })}
              options={options.data.find((o) => o.itemId === i.itemId)?.options ?? []}
            />
          </div>
        ))}
        <Counts
          rows={items.map((i) => ({ id: i.itemId, label: i.sku + ' units', max: entitled(i) }))}
          value={counts}
          set={set}
        />
        <p>
          Only variants at the same or a lower price are offered, so nothing is charged. A replaced
          unit cannot be refunded too.
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button
            type="submit"
            disabled={send.isPending || !items.some((i) => counts[i.itemId] > 0)}
          >
            Create replacement
          </Button>
        </div>
      </form>
    </Panel>
  );
}
function Card({ rep: p }: { rep: Replacement }) {
  const { ask, dialog } = useAsk();
  const next = replacementTransitions[p.status];
  const step = (name: string, make: (id: string) => Parameters<typeof ask>[0]) => (
    <Button onClick={() => ask(make(p.id))}>{name}</Button>
  );
  return (
    <>
      <Panel title={'Replacement ' + p.id}>
        <div className="cu-line">
          {badge(p.status)}
          {p.exception && <span role="alert">{p.exception}</span>}
        </div>
        <Records
          columns={['Returned SKU', 'Replacement', 'Units']}
          rows={p.lines.map((l) => ({
            id: l.itemId,
            cells: [l.originalSku, <Product key="p" item={l} />, l.quantity],
          }))}
        />
        <Facts
          data={{
            Warehouse: p.warehouse || 'Not allocated',
            'Outbound task': p.outboundId || 'Not created',
            Partner: p.partner ? p.partner + ' · ' + p.service : 'Not chosen',
            AWB: p.awb,
            Tracking: p.tracking,
            'Shipping cost': money(p.cost),
            'Charged to the customer': money(0),
          }}
        />
        <div className="cu-line">
          {(p.status === 'Approved' || p.status === 'Awaiting Stock') &&
            step('Allocate stock', asks.allocate)}
          {p.status === 'Allocated' && step('Pick', asks.pick)}
          {p.status === 'Processing' && step('Pack', asks.pack)}
          {p.status === 'Dispatched' && step('Confirm delivery', asks.delivered)}
          {p.status === 'Delivered' && step('Complete', asks.finish)}
          {p.status === 'Exception' && step('Resolve exception', asks.recover)}
          {next.includes('Exception') && (
            <Button permission="returns.update" variant="outline" onClick={() => ask(asks.hold(p.id))}>
              Report exception
            </Button>
          )}
          {next.includes('Cancelled') && (
            <Button variant="destructive" onClick={() => ask(asks.cancelReplacement(p.id))}>
              Cancel replacement
            </Button>
          )}
          {p.outboundId && <Go to={'/admin/warehouses/outbound/' + p.outboundId}>Outbound task</Go>}
          <Go to={'replacements/' + p.id}>Replacement details</Go>
        </div>
      </Panel>
      {p.status === 'Packed' && <ShipForm rep={p} />}
      <Panel title="Replacement tracking">
        <Timeline events={p.events} />
      </Panel>
      {dialog}
    </>
  );
}
function ShipForm({ rep: p }: { rep: Replacement }) {
  const options = usePartners(p.returnId, p.warehouseId, false);
  const send = useSend();
  if (!options.data) return <Wait query={options} />;
  return (
    <Panel title="Dispatch the replacement">
      <Records
        columns={['Partner', 'Service', 'Expected', 'Cost', 'Dispatch']}
        empty="No active partner delivers to this address."
        rows={options.data.map((o) => ({
          id: o.partnerId + o.service,
          cells: [
            o.partner,
            o.service,
            o.days ? o.days + ' days' : 'Same day',
            money(o.cost),
            <Button permission="returns.update"
              key="b"
              size="sm"
              disabled={send.isPending}
              onClick={() =>
                send.mutate({
                  action: 'ship',
                  id: p.id,
                  partnerId: o.partnerId,
                  service: o.service,
                })
              }
            >
              Dispatch
            </Button>,
          ],
        }))}
      />
      <p>Dispatch deducts the reserved stock once. No courier is contacted.</p>
      {send.error && <p role="alert">{send.error.message}</p>}
    </Panel>
  );
}
