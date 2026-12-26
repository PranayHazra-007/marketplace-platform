import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Panel } from '../../customers/shared/UI';
import { sum } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import type { Evidence, ReturnDetail } from '../shared/domain';
import { useSend } from '../shared/service';
import { Counts, EvidenceInput, EvidenceList, Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

/** Review actions and the decision history of one return. */
export function ApprovalPanel({ detail: d }: { detail: ReturnDetail }) {
  const { ask, dialog } = useAsk();
  const { request: r, can } = d;
  return (
    <>
      {can.respond && <RespondForm id={r.id} />}
      {can.approve && <ApproveForm key={r.approval} detail={d} />}
      <Panel title="Decision history">
        <Records
          columns={['Decision', 'Notes', 'Reviewer', 'Date']}
          rows={r.decisions.map((x) => ({
            id: x.id,
            cells: [badge(x.type), x.notes || '—', x.by, when(x.date)],
          }))}
          empty="No decision recorded."
        />
        <div className="cu-line">
          {can.review && <Button permission="returns.update" onClick={() => ask(asks.review(r.id))}>Start review</Button>}
          {can.approve && !can.respond && (
            <Button permission="returns.update" variant="outline" onClick={() => ask(asks.request(r.id))}>
              Request information
            </Button>
          )}
          {can.approve && (
            <Button permission="returns.reject" variant="destructive" onClick={() => ask(asks.reject(r.id))}>
              Reject return
            </Button>
          )}
          {can.reopen && (
            <Button permission="returns.update" variant="outline" onClick={() => ask(asks.reopen(r.id))}>
              Reopen review
            </Button>
          )}
          {!can.approve && !r.withoutReturn && can.pickup && (
            <Go to={'requests/' + r.id + '?tab=Reverse Pickup'} variant="default">
              Schedule reverse pickup
            </Go>
          )}
        </div>
      </Panel>
      {dialog}
    </>
  );
}
function ApproveForm({ detail: { request: r } }: { detail: ReturnDetail }) {
  const all = Object.fromEntries(r.items.map((i) => [i.itemId, i.requested]));
  const [counts, set] = useState<Record<string, number>>(all);
  const [notes, write] = useState('');
  const [keep, waive] = useState(false);
  const send = useSend();
  const total = sum(r.items, (i) => counts[i.itemId]);
  const partial = r.items.some((i) => counts[i.itemId] !== i.requested);
  return (
    <Panel title="Approve units">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: 'approve',
            id: r.id,
            lines: r.items.map((i) => ({ itemId: i.itemId, quantity: counts[i.itemId] })),
            notes,
            withoutReturn: keep,
          });
        }}
      >
        <Counts
          rows={r.items.map((i) => ({
            id: i.itemId,
            label: i.name + ' (' + i.sku + ')',
            max: i.requested,
          }))}
          value={counts}
          set={set}
        />
        <p>Enter 0 to reject one item and approve the others.</p>
        <div className="cu-fields">
          <label>
            Approval notes
            <input value={notes} required={keep} onChange={(e) => write(e.target.value)} />
          </label>
          {r.resolution === 'Refund' && (
            <label className="cu-check">
              <input type="checkbox" checked={keep} onChange={(e) => waive(e.target.checked)} />
              Refund without a return (authorized exception)
            </label>
          )}
        </div>
        <p>
          {keep
            ? 'The customer keeps the products. A refund request is created, and it still needs its own approval.'
            : 'Approval does not change stock and does not send money. The return waits for a reverse pickup.'}
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!(total > 0) || send.isPending}>
            {partial ? 'Approve ' + (total || 0) + ' units' : 'Approve all units'}
          </Button>
          {partial && (
            <Button type="button" variant="outline" onClick={() => set(all)}>
              Reset quantities
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
function RespondForm({ id }: { id: string }) {
  const [message, write] = useState('');
  const [evidence, attach] = useState<Evidence[]>([]);
  const send = useSend();
  return (
    <Panel title="Record the customer response">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({ action: 'respond', id, message, evidence });
        }}
      >
        <label>
          Response
          <textarea required value={message} onChange={(e) => write(e.target.value)} />
        </label>
        <EvidenceInput value={evidence} set={attach} />
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            Save response
          </Button>
        </div>
      </form>
    </Panel>
  );
}
export function EvidencePanel({ detail: { request: r } }: { detail: ReturnDetail }) {
  return (
    <Panel title="Customer evidence">
      <p>{r.description}</p>
      <EvidenceList list={r.evidence} />
    </Panel>
  );
}
