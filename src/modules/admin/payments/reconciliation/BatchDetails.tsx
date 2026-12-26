import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Metrics, Modal, Page, Panel, Select, Table, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { discrepancies, root, type Batch, type Item } from '../shared/domain';
import { paymentSource, useBatch, useSend } from '../shared/service';
import { Breakdown, Go, Records } from '../shared/UI';
import { badge, when } from '../shared/format';
import { useAsk } from '../shared/use-ask';

export default function BatchDetails() {
  const { id = '' } = useParams();
  const q = useBatch(id);
  const [item, edit] = useState<Item>();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const b = q.data;
  const t = b.totals;
  const open = b.items.filter((i) => i.match !== 'Matched' && !i.notes).length;
  return (
    <Page
      title={b.id}
      description={b.source + ' · ' + b.from + ' to ' + b.to + ' · ' + b.origin}
      actions={<Go to="reconciliation">All batches</Go>}
    >
      <Panel title="Workflow">
        <div className="cu-line">
          {badge(b.status)}
          <span>
            Created {when(b.createdAt)} by {b.by}
            {b.completedAt && ' · Completed ' + when(b.completedAt)}
          </span>
          {b.status === 'Draft' && (
            <Button permission="payments.reconcile"
              onClick={() =>
                ask({
                  title: 'Match statement records',
                  description:
                    'References are matched first. Currency, amount, status and fee are then compared.',
                  submit: () => ({ action: 'match', id }),
                })
              }
            >
              Match records
            </Button>
          )}
          {b.status === 'In Review' && (
            <Button permission="payments.reconcile"
              onClick={() =>
                ask({
                  title: 'Complete reconciliation',
                  description:
                    (open ? open + ' discrepancies have no notes. ' : '') +
                    'Matched items become reconciled. Unresolved differences stay visible.',
                  submit: () => ({ action: 'complete', id }),
                })
              }
            >
              Complete batch
            </Button>
          )}
        </div>
      </Panel>
      <Metrics
        data={{
          'Statement records': t.records,
          Matched: t.matched,
          Unmatched: t.unmatched,
          Mismatched: t.mismatched,
        }}
      />
      <div className="cu-pair">
        <Breakdown
          title="Gross comparison"
          data={{
            'Internal total': b.status === 'Draft' ? 'Match records first' : money(t.internal),
            'Statement total': money(t.statement),
            Difference: b.status === 'Draft' ? '—' : money(t.difference),
          }}
        />
        <Breakdown
          title="Statement remittance"
          data={{
            'Gross collection': money(t.statement),
            'Provider fees': money(-t.fees),
            'Net remittance': money(t.net),
          }}
        />
      </div>
      {b.status === 'Draft' ? (
        <Panel title="Statement records">
          <Records
            columns={['Reference', 'Amount', 'Fee', 'Currency', 'Status']}
            rows={b.records.slice(0, 20).map((r, i) => ({
              id: String(i),
              cells: [r.reference, money(r.amount), money(r.fee), r.currency, r.status],
            }))}
          />
          {b.records.length > 20 && <p>The first 20 of {b.records.length} records are shown.</p>}
        </Panel>
      ) : (
        <Table
          resource="customers"
          source={{ ...paymentSource('items'), placeholder: 'Internal or statement reference' }}
          fixed={{ batch: id }}
          stats={false}
          filters={{
            match: ['Matched', 'Partially Matched', 'Mismatch', 'Unmatched'],
            issue: discrepancies,
          }}
          actions={(r) => ({
            'Review discrepancy':
              b.status === 'In Review' &&
              r.context?.match !== 'Matched' &&
              (() => edit(b.items.find((i) => i.id === r.id))),
            'Internal payment':
              !!r.context?.internal &&
              root + (b.source === 'COD Remittance' ? 'cod' : 'transactions/' + r.context.internal),
          })}
        />
      )}
      {item && <Review item={item} batch={b} close={() => edit(undefined)} />}
      {dialog}
    </Page>
  );
}
function Review({ item, batch, close }: { item: Item; batch: Batch; close: () => void }) {
  const [notes, write] = useState(item.notes);
  const [link, choose] = useState('');
  const send = useSend();
  const candidates =
    item.type === 'Missing Internal Transaction'
      ? batch.items.filter((i) => i.type === 'Missing Statement Transaction')
      : [];
  return (
    <Modal title={item.type || 'Review item'} close={close}>
      <Breakdown
        title={
          (item.statement || 'No statement record') +
          ' · ' +
          (item.internal || 'No internal record')
        }
        data={{
          'Expected amount': money(item.expected),
          'Statement amount': money(item.amount),
          Difference: money(item.amount - item.expected),
          'Expected fee': money(item.expectedFee),
          'Statement fee': money(item.fee),
        }}
      />
      {item.type === 'Missing Internal Transaction' && (
        <Select
          title="Link an unmatched internal transaction with the same amount"
          empty={candidates.length ? 'Do not link' : 'No unmatched internal transactions'}
          value={link}
          set={choose}
          options={candidates.map((c) => ({
            id: c.internal,
            name: c.internal + ' · ' + money(c.expected),
          }))}
        />
      )}
      <label>
        Resolution notes
        <textarea rows={3} value={notes} onChange={(e) => write(e.target.value)} />
      </label>
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button permission="payments.update"
          disabled={send.isPending || (!notes.trim() && !link)}
          onClick={() =>
            send.mutate({ action: 'item', id: item.id, notes, link }, { onSuccess: close })
          }
        >
          Save review
        </Button>
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
