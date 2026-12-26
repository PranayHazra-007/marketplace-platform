import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { shiftDay, todayKey } from '../../dashboard/utils/dates';
import { Page, Panel, Select } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { root, sources, type StatementRecord } from '../shared/domain';
import { useSend } from '../shared/service';
import { parseStatement } from '../shared/statement';
import { Go, Records } from '../shared/UI';

export default function CreateBatch() {
  const [source, setSource] = useState<string>(sources[0]);
  const [from, start] = useState(shiftDay(todayKey(), -3));
  const [to, end] = useState(todayKey());
  const [upload, setUpload] = useState(false);
  const [records, load] = useState<StatementRecord[]>();
  const [error, fail] = useState('');
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  async function read(file?: File) {
    load(undefined);
    fail('');
    if (!file) return;
    try {
      if (file.size > 500_000) throw Error('Choose a CSV under 500 KB.');
      load(parseStatement(await file.text()));
    } catch (e) {
      fail(e instanceof Error ? e.message : 'The file could not be read.');
    }
  }
  return (
    <Page
      title="New reconciliation batch"
      description="Synthetic statements include deliberate discrepancies. Payments from the imported snapshot older than seven days are already reconciled."
      actions={<Go to="reconciliation">Cancel</Go>}
    >
      <UnsavedWarning dirty={!!records} pending={send.isPending} committed={committed} />
      <Panel title="Statement">
        <div className="cu-fields">
          <Select title="Source" empty="" value={source} set={setSource} options={sources} />
          <label>
            From
            <input type="date" max={to} value={from} onChange={(e) => start(e.target.value)} />
          </label>
          <label>
            To
            <input
              type="date"
              min={from}
              max={todayKey()}
              value={to}
              onChange={(e) => end(e.target.value)}
            />
          </label>
          <Select
            title="Statement records"
            empty=""
            value={upload ? 'csv' : 'demo'}
            set={(v) => setUpload(v === 'csv')}
            options={[
              { id: 'demo', name: 'Synthetic demo statement' },
              { id: 'csv', name: 'Upload mock CSV' },
            ]}
          />
        </div>
        {upload && (
          <label>
            CSV with reference, amount, fee, currency and status columns. Amounts in INR.
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
      </Panel>
      {upload && records && (
        <Panel
          title={
            'Preview · ' +
            records.length +
            ' records · ' +
            money(records.reduce((n, r) => n + r.amount, 0))
          }
        >
          <Records
            columns={['Reference', 'Amount', 'Fee', 'Net', 'Currency', 'Status']}
            rows={records.slice(0, 20).map((r, i) => ({
              id: String(i),
              cells: [
                r.reference,
                money(r.amount),
                money(r.fee),
                money(r.amount - r.fee),
                r.currency,
                r.status,
              ],
            }))}
          />
          {records.length > 20 && <p>The first 20 records are shown.</p>}
        </Panel>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button
          disabled={send.isPending || !from || !to || (upload && !records)}
          onClick={() =>
            send.mutate(
              {
                action: 'batch',
                source: source as (typeof sources)[number],
                from,
                to,
                ...(upload ? { records } : {}),
              },
              {
                onSuccess: (r) => {
                  committed.current = true;
                  nav(root + 'reconciliation/' + r.id, { replace: true });
                },
              },
            )
          }
        >
          {send.isPending ? 'Creating…' : 'Create batch'}
        </Button>
      </div>
    </Page>
  );
}
