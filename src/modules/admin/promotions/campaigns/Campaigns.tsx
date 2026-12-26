import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table, Wait } from '../../customers/shared/UI';
import { root, effectiveStatuses } from '../shared/domain';
import { promotionSource, usePromotions } from '../shared/service';
import { Go, Tabs } from '../shared/UI';
import { asks } from '../shared/asks';
import { useAsk } from '../shared/use-ask';
import { badge } from '../../payments/shared/format';

const months = (d: Date) => d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
/** Month grid. A campaign shows on every day between its start and end. */
function Calendar() {
  const [month, move] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const q = usePromotions('campaigns', { export: '1' });
  if (!q.data) return <Wait query={q} />;
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const key = (day: number) =>
    month.getFullYear() +
    '-' +
    String(month.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0');
  const lead = (first.getDay() + 6) % 7;
  const cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <Panel title="Campaign calendar">
      <div className="cu-line">
        <Button
          variant="outline"
          onClick={() => move(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          Previous
        </Button>
        <strong>{months(month)}</strong>
        <Button
          variant="outline"
          onClick={() => move(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          Next
        </Button>
      </div>
      <div className="cu-scroll">
        <div
          role="grid"
          aria-label={months(month)}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))' }}
        >
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <strong key={d} role="columnheader" className="p-2">
              {d}
            </strong>
          ))}
          {cells.map((day, i) => (
            <div key={i} role="gridcell" className="border p-2" style={{ minHeight: 76 }}>
              {day > 0 && (
                <>
                  <small>{day}</small>
                  {q.data.rows
                    .filter(
                      (r) =>
                        String(r.values['Start Date']).slice(0, 10) <= key(day) &&
                        String(r.values['Expiry Date']).slice(0, 10) >= key(day),
                    )
                    .slice(0, 3)
                    .map((r) => (
                      <a
                        key={r.id}
                        className="block truncate text-xs"
                        href={root + 'campaigns/' + r.id}
                        title={String(r.values.Campaign) + ' · ' + r.values.Status}
                      >
                        {String(r.values.Campaign)}
                      </a>
                    ))}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
export default function Campaigns() {
  const [params, set] = useSearchParams();
  const tab = params.get('tab') === 'Calendar' ? 'Calendar' : 'List';
  const { dialog, ask } = useAsk();
  return (
    <Page
      title="Campaigns"
      description="A campaign groups promotions under one schedule and one shared budget."
      actions={
        <Go to="campaigns/create" variant="default">
          Create campaign
        </Go>
      }
    >
      <Tabs
        label="Campaign views"
        names={['List', 'Calendar']}
        value={tab}
        set={(t) => set({ tab: t })}
      />
      {tab === 'Calendar' ? (
        <Calendar />
      ) : (
        <Table
          resource="customers"
          source={promotionSource('campaigns', 'Campaign name or code')}
          filters={{ status: effectiveStatuses, from: 'date', to: 'date' }}
          columns
          to={(r) => root + 'campaigns/' + r.id}
          actions={(r) => {
            const configured = r.context?.configured;
            return {
              Edit: configured !== 'Archived' && 'campaigns/' + r.id + '/edit',
              Start:
                configured !== 'Active' &&
                configured !== 'Archived' &&
                (() => ask(asks.campaign(r.id, 'Active'))),
              Pause: configured === 'Active' && (() => ask(asks.campaign(r.id, 'Paused'))),
              Archive: configured !== 'Archived' && (() => ask(asks.campaign(r.id, 'Archived'))),
            };
          }}
        />
      )}
      {dialog}
      <p>
        {badge('Scheduled')} {badge('Active')} {badge('Expired')} follow the clock when the page is
        read.
      </p>
    </Page>
  );
}
