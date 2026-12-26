import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Facts, Fields, Panel, Select, Wait } from '../../customers/shared/UI';
import { shiftDay, todayKey } from '../../dashboard/utils/dates';
import { address, money, sum } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { packageTypes, windows } from '../../shipping/shared/domain';
import { asks } from '../shared/asks';
import { collectable, type Pickup, type ReturnDetail } from '../shared/domain';
import { usePartners, useReturnsConfig, useSend } from '../shared/service';
import { Counts, Go, Timeline } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

/** Reverse pickups of one return, with the create form while no pickup is active. */
export function PickupPanel({ detail: d, only }: { detail: ReturnDetail; only?: string }) {
  const list = only ? d.pickups.filter((p) => p.id === only) : d.pickups;
  return (
    <>
      {!only && d.can.pickup && <PickupForm detail={d} />}
      {!only && !d.can.pickup && !list.length && (
        <Panel title="Reverse pickup">
          <p>
            {d.request.origin === 'Imported'
              ? 'Imported returns have no pickup record.'
              : d.request.withoutReturn
                ? 'This refund was approved without a return.'
                : 'Approve the return before you schedule a pickup.'}
          </p>
        </Panel>
      )}
      {list.map((p) => (
        <PickupCard key={p.id} pickup={p} detail={d} />
      ))}
    </>
  );
}
function PickupForm({ detail: { request: r } }: { detail: ReturnDetail }) {
  const config = useReturnsConfig();
  const [site, choose] = useState('');
  const [picked, pick] = useState('');
  const [form, set] = useState({
    date: shiftDay(todayKey(), 1),
    window: windows[0] as string,
    collector: 'Demo Collector 01',
    notes: '',
    packageType: 'Box',
    'weight(g)': 900,
    'length(cm)': 30,
    'width(cm)': 20,
    'height(cm)': 15,
    fragile: false,
  });
  const send = useSend();
  const warehouseId = site || (config.data?.settings.returnWarehouseId ?? '');
  const options = usePartners(r.id, warehouseId);
  if (!config.data) return <Wait query={config} />;
  const { warehouses, settings } = config.data;
  const keyOf = (o: { partnerId: string; service: string }) => o.partnerId + '|' + o.service;
  const option =
    options.data?.find((o) => keyOf(o) === picked) ??
    options.data?.find((o) => o.partnerId === settings.defaultPartnerId) ??
    options.data?.[0];
  return (
    <Panel title="Create reverse pickup">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          if (!option) return;
          send.mutate({
            action: 'pickup',
            returnId: r.id,
            partnerId: option.partnerId,
            service: option.service,
            warehouseId,
            date: form.date,
            window: form.window as (typeof windows)[number],
            collector: form.collector,
            notes: form.notes,
            parcel: {
              type: form.packageType as (typeof packageTypes)[number],
              grams: form['weight(g)'],
              length: form['length(cm)'],
              width: form['width(cm)'],
              height: form['height(cm)'],
              fragile: form.fragile,
            },
          });
        }}
      >
        <Facts
          data={{
            'Pickup address (order snapshot)': address(r.address),
            'Approved units': sum(r.items, (i) => i.approved),
          }}
        />
        <div className="cu-fields">
          <Select
            title="Return warehouse"
            empty=""
            value={warehouseId}
            set={choose}
            options={warehouses}
          />
        </div>
        {!options.data || options.error ? (
          <Wait query={options} />
        ) : options.data.length ? (
          <Records
            columns={['Partner', 'Service', 'Transit', 'Reverse cost', 'Select']}
            rows={options.data.map((o) => ({
              id: keyOf(o),
              cells: [
                o.partner,
                o.service,
                o.days ? o.days + ' days' : 'Same day',
                money(o.cost),
                <Button
                  key="b"
                  type="button"
                  size="sm"
                  variant={o === option ? 'default' : 'outline'}
                  aria-pressed={o === option}
                  onClick={() => pick(keyOf(o))}
                >
                  {o === option ? 'Selected' : 'Select'}
                </Button>,
              ],
            }))}
          />
        ) : (
          <p role="alert">No active partner collects returns at this address.</p>
        )}
        <Fields
          data={form}
          set={set}
          keys={Object.keys(form) as (keyof typeof form)[]}
          choices={{ window: windows, packageType: packageTypes }}
        />
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!option || send.isPending}>
            {send.isPending ? 'Saving…' : 'Schedule pickup'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
function PickupCard({ pickup: p, detail: d }: { pickup: Pickup; detail: ReturnDetail }) {
  const { ask, dialog } = useAsk();
  const open = collectable.includes(p.status);
  const counting = open || p.status === 'Arrived';
  return (
    <>
      <Panel title={'Reverse pickup ' + p.id}>
        <div className="cu-line">{badge(p.status)}</div>
        <Facts
          data={{
            Partner: p.partner + ' · ' + p.service,
            'Reverse AWB': p.awb,
            Tracking: p.tracking,
            Address: p.address,
            Warehouse: p.warehouse,
            Visit: p.date + ', ' + p.window,
            Collector: p.collector || 'Not assigned',
            'Reverse cost': money(p.cost),
            Notes: p.notes,
          }}
        />
        <Records
          columns={['SKU', 'Approved', 'Collected', 'Received']}
          rows={p.lines.map((l) => ({
            id: l.itemId,
            cells: [
              d.request.items.find((i) => i.itemId === l.itemId)?.sku,
              l.approved,
              l.collected,
              l.received,
            ],
          }))}
        />
        <div className="cu-line">
          {open && (
            <Button permission="returns.manage" onClick={() => ask(asks.assign(p.id, p.collector))}>
              {p.collector ? 'Change collector' : 'Assign collector'}
            </Button>
          )}
          {p.status === 'Picked Up' && (
            <Button permission="returns.update" onClick={() => ask(asks.track(p.id, 'In Transit'))}>Mark in transit</Button>
          )}
          {p.status === 'In Transit' && (
            <Button permission="returns.update" onClick={() => ask(asks.track(p.id, 'Arrived'))}>Confirm arrival</Button>
          )}
          {(open || p.status === 'Failed') && (
            <>
              <Button permission="returns.update" variant="outline" onClick={() => ask(asks.schedule(p.id))}>
                Reschedule
              </Button>
              {open && (
                <Button permission="returns.update" variant="outline" onClick={() => ask(asks.fail(p.id))}>
                  Record failed visit
                </Button>
              )}
              <Button variant="destructive" onClick={() => ask(asks.cancelPickup(p.id))}>
                Cancel pickup
              </Button>
            </>
          )}
          {p.inboundId && (
            <Go to={'/admin/warehouses/inbound/' + p.inboundId}>Warehouse inbound</Go>
          )}
          <Go to={'reverse-pickups/' + p.id}>Pickup details</Go>
        </div>
      </Panel>
      {counting && <CountForm key={p.status === 'Arrived' ? 'in' : 'out'} pickup={p} detail={d} />}
      {p.failures.length > 0 && (
        <Panel title="Failed visits">
          <Records
            columns={['Visit', 'Reason', 'By', 'Date']}
            rows={p.failures.map((f) => ({
              id: String(f.number),
              cells: [f.number, f.reason, f.by, when(f.date)],
            }))}
          />
        </Panel>
      )}
      <Panel title="Reverse tracking">
        <Timeline events={p.events} />
      </Panel>
      {dialog}
    </>
  );
}
/** Counts the units at the customer, and again at the warehouse. */
function CountForm({ pickup: p, detail: d }: { pickup: Pickup; detail: ReturnDetail }) {
  const receiving = p.status === 'Arrived';
  const lines = receiving ? p.lines.filter((l) => l.collected) : p.lines;
  const limit = (l: Pickup['lines'][number]) => (receiving ? l.collected : l.approved);
  const [counts, set] = useState<Record<string, number>>(() =>
    Object.fromEntries(lines.map((l) => [l.itemId, limit(l)])),
  );
  const [reason, explain] = useState('');
  const send = useSend();
  const short = lines.some((l) => counts[l.itemId] < limit(l));
  return (
    <Panel title={receiving ? 'Receive at the warehouse' : 'Confirm collection'}>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: receiving ? 'receive' : 'collect',
            id: p.id,
            lines: lines.map((l) => ({ itemId: l.itemId, quantity: counts[l.itemId] })),
            reason,
          });
        }}
      >
        <Counts
          rows={lines.map((l) => ({
            id: l.itemId,
            label:
              (d.request.items.find((i) => i.itemId === l.itemId)?.sku ?? '') +
              (receiving ? ' received' : ' collected'),
            max: limit(l),
          }))}
          value={counts}
          set={set}
        />
        {short && (
          <label>
            Reason for the missing units
            <input required value={reason} onChange={(e) => explain(e.target.value)} />
          </label>
        )}
        <p>
          {receiving
            ? 'Received units join the warehouse stock as unavailable until the inspection and the stock decision.'
            : 'Collection creates one warehouse inbound record. Stock does not change yet.'}
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending || (!receiving && !p.collector)}>
            {receiving ? 'Confirm receipt' : 'Confirm collection'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
