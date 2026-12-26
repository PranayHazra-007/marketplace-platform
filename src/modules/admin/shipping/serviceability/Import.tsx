import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '../../customers/shared/UI';
import { Records } from '../../payments/shared/UI';
import { badge } from '../../payments/shared/format';
import { root } from '../shared/domain';
import { useSend } from '../shared/service';
import { Go } from '../shared/UI';

const template =
  'pin,city,district,state,country,zone,warehouse,partner,standard,express,cod,reverse,days,maximum_grams,active,reason\r\n' +
  '700091,Kolkata,North 24 Parganas,West Bengal,India,,,,yes,yes,yes,yes,2,30000,yes,\r\n';
export default function Import() {
  const [csv, set] = useState('');
  const [name, rename] = useState('');
  const send = useSend();
  const nav = useNavigate();
  const rows = send.data?.rows;
  const bad = rows?.filter((r) => r.error).length ?? 0;
  const good = (rows?.length ?? 0) - bad;
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([template], { type: 'text/csv;charset=utf-8' }));
    link.download = 'pin-serviceability-template.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <Page
      title="Import PIN code rules"
      description="Preview first. Rows with an error are never saved."
      actions={
        <>
          <Go to="serviceability">All PIN rules</Go>
          <Button variant="outline" onClick={download}>
            Download template
          </Button>
        </>
      }
    >
      <Panel title="Choose a CSV file">
        <label>
          CSV file, up to 2,000 rows
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              rename(file.name);
              void file.text().then((text) => {
                set(text);
                send.mutate({ action: 'import', csv: text, commit: false });
              });
            }}
          />
        </label>
        <p>
          The columns pin, city and state are required. Zone, warehouse and partner use their codes.
          Yes and no set the switches.
        </p>
        {send.isPending && <p role="status">Checking…</p>}
        {send.error && <p role="alert">{send.error.message}</p>}
      </Panel>
      {rows && (
        <Panel title={'Preview of ' + name}>
          <p role="status">
            {good} rows can be imported. {bad} rows have an error.
          </p>
          <div className="cu-line">
            <Button
              disabled={!good || send.isPending}
              onClick={() =>
                send.mutate(
                  { action: 'import', csv, commit: true },
                  { onSuccess: () => void nav(root + 'serviceability') },
                )
              }
            >
              Import {good} rows
            </Button>
          </div>
          <Records
            columns={['Line', 'PIN', 'City', 'State', 'Result']}
            rows={rows
              // Errors come first, so a long preview still shows every problem.
              .slice()
              .sort((a, b) => Number(!!b.error) - Number(!!a.error))
              .slice(0, 200)
              .map((r) => ({
                id: String(r.line),
                cells: [
                  r.line,
                  r.values.pin,
                  r.values.city,
                  r.values.state,
                  r.error ? <span role="alert">{r.error}</span> : badge('Ready'),
                ],
              }))}
          />
          {rows.length > 200 && <p>The first 200 rows are shown.</p>}
        </Panel>
      )}
    </Page>
  );
}
