import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Facts, Fields, Panel } from '../../customers/shared/UI';
import { sum } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import {
  checklist,
  conditions,
  dispositions,
  held,
  packaging,
  resellable,
  type Disposition,
  type Evidence,
  type InspectionLine,
  type ReturnDetail,
  type ReturnItem,
} from '../shared/domain';
import { useSend } from '../shared/service';
import { Checks, Counts, EvidenceInput, EvidenceList, Go, Product } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export function InspectionPanel({ detail: d }: { detail: ReturnDetail }) {
  const { ask, dialog } = useAsk();
  const i = d.inspection;
  if (!i)
    return (
      <Panel title="Quality inspection">
        <p>
          {d.request.origin === 'Imported'
            ? 'Imported returns have no inspection record.'
            : 'The inspection opens after the warehouse receives the products.'}
        </p>
      </Panel>
    );
  return (
    <>
      <Panel title={'Inspection ' + i.id}>
        <div className="cu-line">{badge(i.status)}</div>
        <Facts
          data={{
            Warehouse: i.warehouse,
            Inspector: i.inspector || 'Not started',
            Started: i.startedAt && when(i.startedAt),
            Completed: i.completedAt && when(i.completedAt),
            Notes: i.notes,
          }}
        />
        {i.completedAt && (
          <>
            <Records
              columns={[
                'Product',
                'Received',
                'Accepted',
                'Damaged',
                'Rejected',
                'Missing',
                'Refundable',
                'Condition',
                'Packaging',
                'Accessories',
                'Serial number',
                'Notes',
              ]}
              rows={d.request.items
                .filter((x) => x.inspection)
                .map((x) => {
                  const r = x.inspection!;
                  return {
                    id: x.itemId,
                    cells: [
                      <Product key="p" item={x} />,
                      x.received,
                      r.accepted,
                      r.damaged,
                      r.rejected,
                      x.missing,
                      r.refundable,
                      r.condition,
                      r.packaging,
                      r.accessories ? 'Complete' : 'Incomplete',
                      r.serial,
                      r.notes || '—',
                    ],
                  };
                })}
            />
            <p>Checked: {i.checklist.join(', ') || 'no checklist'}.</p>
            <EvidenceList list={i.evidence} />
          </>
        )}
        <div className="cu-line">
          {i.status === 'Pending' && (
            <Button permission="returns.update" onClick={() => ask(asks.inspect(i.id))}>Start inspection</Button>
          )}
          <Go to={'/admin/warehouses/inbound/' + i.inboundId}>Warehouse inbound</Go>
          <Go to={'inspections/' + i.id}>Inspection details</Go>
        </div>
      </Panel>
      {i.status === 'In Progress' && <InspectionForm detail={d} id={i.id} />}
      {dialog}
    </>
  );
}
const start = (i: ReturnItem): InspectionLine => ({
  itemId: i.itemId,
  accepted: i.received,
  damaged: 0,
  rejected: 0,
  refundable: i.received,
  condition: 'Opened and Resellable',
  packaging: 'Opened',
  accessories: true,
  serial: 'Not applicable',
  notes: '',
});
function InspectionForm({ detail: d, id }: { detail: ReturnDetail; id: string }) {
  const items = d.request.items.filter((i) => i.approved);
  const [initial] = useState(() => items.map(start));
  const [lines, set] = useState(initial);
  const [done, check] = useState<string[]>([]);
  const [evidence, attach] = useState<Evidence[]>([]);
  const [notes, write] = useState('');
  const committed = useRef(false);
  const send = useSend();
  const wrong = items.filter((i, n) => {
    const l = lines[n];
    return l.accepted + l.damaged + l.rejected !== i.received;
  });
  return (
    <form
      className="cu"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(
          { action: 'completeInspection', id, lines, checklist: done, evidence, notes },
          { onSuccess: () => (committed.current = true) },
        );
      }}
    >
      <UnsavedWarning
        dirty={lines !== initial || !!done.length || !!evidence.length || !!notes}
        pending={send.isPending}
        committed={committed}
      />
      {items.map((i, n) => {
        const l = lines[n];
        const update = (next: Partial<InspectionLine>) =>
          set(lines.map((x, k) => (k === n ? { ...x, ...next } : x)));
        return (
          <Panel key={i.itemId} title={'Inspect ' + i.sku}>
            <Product item={i} detail={i.received + ' received, ' + i.missing + ' missing'} />
            <Fields
              data={{
                accepted: l.accepted,
                damaged: l.damaged,
                rejected: l.rejected,
                refundable: l.refundable,
                condition: l.condition as string,
                packaging: l.packaging as string,
                serialNumber: l.serial as string,
                accessoriesComplete: l.accessories,
                notes: l.notes,
              }}
              keys={[
                'accepted',
                'damaged',
                'rejected',
                'refundable',
                'condition',
                'packaging',
                'serialNumber',
                'accessoriesComplete',
                'notes',
              ]}
              choices={{
                condition: conditions,
                packaging,
                serialNumber: ['Not applicable', 'Verified', 'Mismatch'],
              }}
              set={({ serialNumber, accessoriesComplete, condition, packaging: pack, ...rest }) =>
                update({
                  ...rest,
                  condition: condition as InspectionLine['condition'],
                  packaging: pack as InspectionLine['packaging'],
                  serial: serialNumber as InspectionLine['serial'],
                  accessories: accessoriesComplete,
                  // The refund follows the accepted units until it is changed separately.
                  ...(rest.accepted !== l.accepted && l.refundable === l.accepted
                    ? { refundable: rest.accepted }
                    : {}),
                })
              }
            />
            <p>
              Accepted, damaged and rejected units must add up to {i.received}. Refundable units are
              a separate decision: a damaged product can still be refunded. Rejected units go back
              to the customer.
            </p>
          </Panel>
        );
      })}
      <Panel title="Checklist and evidence">
        <Checks title="Inspection checklist" options={checklist} value={done} set={check} />
        <EvidenceInput value={evidence} set={attach} />
        <label>
          Inspection notes
          <textarea value={notes} onChange={(e) => write(e.target.value)} />
        </label>
        {wrong.length > 0 && (
          <p role="alert">Check the unit counts of {wrong.map((i) => i.sku).join(', ')}.</p>
        )}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!!wrong.length || send.isPending}>
            {send.isPending ? 'Saving…' : 'Complete inspection'}
          </Button>
        </div>
      </Panel>
    </form>
  );
}

/** Decides where every received unit goes. It is the only step that can make returned stock sellable. */
export function DispositionPanel({ detail: d }: { detail: ReturnDetail }) {
  const { ask, dialog } = useAsk();
  const { request: r } = d;
  const rows = r.items.flatMap((i) => i.dispositions.map((x) => ({ i, ...x })));
  return (
    <>
      {d.can.dispose && <DispositionForm detail={d} />}
      <Panel title="Inventory disposition">
        <Records
          columns={['Product', 'Units', 'Decision', 'Stock effect', 'Next']}
          rows={rows.map(({ i, disposition, quantity }) => ({
            id: i.itemId + disposition,
            cells: [
              <Product key="p" item={i} />,
              quantity,
              disposition,
              held.includes(disposition)
                ? 'On hand, unavailable'
                : disposition === 'Restock as Sellable'
                  ? 'Available for sale'
                  : 'Removed from stock',
              held.includes(disposition) ? (
                <Button permission="returns.update"
                  key="b"
                  size="sm"
                  variant="outline"
                  onClick={() => ask(asks.release(r.id, i, disposition, quantity))}
                >
                  Decide
                </Button>
              ) : (
                '—'
              ),
            ],
          }))}
          empty={
            r.withoutReturn
              ? 'The customer keeps the products, so stock does not change.'
              : d.can.dispose
                ? 'No decision recorded yet.'
                : 'No unit needs a stock decision.'
          }
        />
        <div className="cu-line">
          {r.inboundId && (
            <Go to={'/admin/warehouses/inbound/' + r.inboundId}>Warehouse inbound</Go>
          )}
          <Go to="/admin/inventory/stock">Inventory</Go>
        </div>
      </Panel>
      {dialog}
    </>
  );
}
function DispositionForm({ detail: d }: { detail: ReturnDetail }) {
  const items = d.request.items.filter((i) => i.received);
  const sellable = (i: ReturnItem) =>
    i.policy.restock && resellable.includes(i.inspection!.condition) ? i.inspection!.accepted : 0;
  const key = (i: ReturnItem, disposition: string) => i.itemId + '|' + disposition;
  const [counts, set] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      items.flatMap((i) => {
        const good = sellable(i);
        const rejected = i.inspection!.rejected;
        return dispositions.map((x) => [
          key(i, x),
          x === 'Restock as Sellable'
            ? good
            : x === 'Return to Seller'
              ? rejected
              : x === 'Quarantine'
                ? i.received - good - rejected
                : 0,
        ]);
      }),
    ),
  );
  const [notes, write] = useState('');
  const send = useSend();
  const total = (i: ReturnItem) => sum([...dispositions], (x) => counts[key(i, x)]);
  const wrong = items.filter((i) => total(i) !== i.received);
  return (
    <Panel title="Record the stock decision">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: 'dispose',
            id: d.request.id,
            lines: items.flatMap((i) =>
              dispositions
                .map((disposition: Disposition) => ({
                  itemId: i.itemId,
                  disposition,
                  quantity: counts[key(i, disposition)],
                }))
                .filter((l) => l.quantity > 0),
            ),
            notes,
          });
        }}
      >
        {items.map((i) => (
          <div key={i.itemId} className="cu">
            <Product
              item={i}
              detail={
                i.received +
                ' received · ' +
                i.inspection!.condition +
                ' · up to ' +
                sellable(i) +
                ' sellable'
              }
            />
            <Counts
              rows={dispositions.map((x) => ({
                id: key(i, x),
                label: x,
                max: x === 'Restock as Sellable' ? sellable(i) : i.received,
              }))}
              value={counts}
              set={set}
            />
          </div>
        ))}
        <label>
          Notes
          <input value={notes} onChange={(e) => write(e.target.value)} />
        </label>
        <p>
          The received units are already on hand as unavailable stock. Restocking makes them
          available. It does not raise the on-hand quantity again.
        </p>
        {wrong.length > 0 && (
          <p role="alert">
            Decide on every unit of {wrong.map((i) => i.sku + ' (' + i.received + ')').join(', ')}.
          </p>
        )}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!!wrong.length || send.isPending}>
            Save stock decision
          </Button>
        </div>
      </form>
    </Panel>
  );
}
