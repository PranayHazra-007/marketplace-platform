import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table, Wait } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { useCmsAsk } from '../shared/hooks/use-ask';
import { cmsSource, useCmsList } from '../shared/services/cms-service';
import { kindNames, kindPaths, root, type Kind } from '../shared/types/domain';
import { Tabs } from '../../shipping/shared/UI';

const tabs = ['Queue', 'Calendar', 'Content checks', 'Activity'];
const month = (d: Date) => d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
function Calendar() {
  const [at, move] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const q = useCmsList('publishing', { export: '1' });
  if (!q.data) return <Wait query={q} />;
  const days = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate();
  const key = (d: number) =>
    at.getFullYear() +
    '-' +
    String(at.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d).padStart(2, '0');
  const lead = (at.getDay() + 6) % 7;
  const cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <Panel title="Publishing calendar">
      <div className="cu-line">
        <Button
          variant="outline"
          onClick={() => move(new Date(at.getFullYear(), at.getMonth() - 1, 1))}
        >
          Previous
        </Button>
        <strong>{month(at)}</strong>
        <Button
          variant="outline"
          onClick={() => move(new Date(at.getFullYear(), at.getMonth() + 1, 1))}
        >
          Next
        </Button>
      </div>
      <div className="cu-scroll">
        <div
          role="grid"
          aria-label={month(at)}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(120px, 1fr))' }}
        >
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <strong key={d} role="columnheader" className="p-2">
              {d}
            </strong>
          ))}
          {cells.map((d, i) => (
            <div key={i} role="gridcell" className="border p-2" style={{ minHeight: 80 }}>
              {d > 0 && (
                <>
                  <small>{d}</small>
                  {q.data.rows
                    .flatMap((r) => [
                      String(r.values['Publish at']).slice(0, 10) === key(d) && {
                        r,
                        label: 'Publish',
                        warn: r.values.Conflict === 'Yes',
                      },
                      String(r.values['Unpublish at']).slice(0, 10) === key(d) && {
                        r,
                        label: 'Unpublish',
                        warn: false,
                      },
                    ])
                    .filter(Boolean)
                    .slice(0, 3)
                    .map((x) => {
                      const e = x as {
                        r: (typeof q.data.rows)[number];
                        label: string;
                        warn: boolean;
                      };
                      return (
                        <Link
                          key={e.r.id + e.label}
                          className="block truncate text-xs"
                          style={{ color: e.warn ? 'var(--destructive)' : undefined }}
                          to={root + 'publishing/' + e.r.id}
                          title={e.label + ' · ' + e.r.values.Status}
                        >
                          {e.label}: {String(e.r.values.Content)}
                        </Link>
                      );
                    })}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <p>
        Red entries are schedules that conflict with another release. Times are shown in the browser
        time zone.
      </p>
    </Panel>
  );
}
export default function Publishing() {
  const [params, set] = useSearchParams();
  const tab = tabs.find((t) => t === params.get('tab')) ?? tabs[0];
  const { ask, dialog } = useCmsAsk();
  const [local, setLocal] = useState('');
  return (
    <Page
      title="Publishing & scheduling"
      description="The release queue. Nothing runs in the background: due releases are applied by the simulation below. A real scheduler needs a backend."
    >
      <Panel title="Simulate due releases">
        <div className="cu-line">
          <label>
            Simulate at
            <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} />
          </label>
          <Button
            disabled={!local}
            onClick={() => ask(asks.simulate(new Date(local).toISOString()))}
          >
            Run releases due at this time
          </Button>
        </div>
        <p>
          A release that fails its content checks leaves the live version in place and is marked
          Failed.
        </p>
      </Panel>
      <Tabs
        label="Publishing views"
        names={tabs}
        value={tab}
        set={(t) => set({ tab: t }, { replace: true })}
      />
      {tab === 'Queue' && (
        <Table
          resource="customers"
          source={cmsSource('publishing', 'Content or schedule')}
          filters={{
            status: ['Pending', 'Executed', 'Failed', 'Cancelled'],
            type: Object.values(kindNames),
            from: 'date',
            to: 'date',
          }}
          columns
          to={(r) => root + 'publishing/' + r.id}
          actions={(r) => ({
            'View schedule': root + 'publishing/' + r.id,
            'View content': r.context?.kind
              ? root +
                kindPaths[r.context.kind as Kind] +
                (r.context.kind === 'homepage' || r.context.kind === 'footer'
                  ? ''
                  : '/' +
                    r.context.entryId +
                    (['banner', 'page', 'article'].includes(r.context.kind) ? '' : '/edit'))
              : undefined,
            'Preview scheduled content': r.context?.entryId
              ? root + kindPaths[r.context.kind as Kind] + '/' + r.context.entryId + '?tab=Preview'
              : undefined,
            'Simulate this schedule':
              r.context?.status === 'Pending' &&
              (() =>
                ask(
                  asks.simulate(
                    new Date(String(r.values['Publish at']).replace(' ', 'T')).toISOString(),
                    r.id,
                  ),
                )),
            'Cancel schedule':
              r.context?.status === 'Pending' && (() => ask(asks.scheduleCancel(r.id))),
          })}
        />
      )}
      {tab === 'Calendar' && <Calendar />}
      {tab === 'Content checks' && (
        <Table
          resource="customers"
          source={cmsSource('issues', 'Content or problem')}
          filters={{ severity: ['Error', 'Warning'] }}
          columns
          to={(r) =>
            root +
            kindPaths[r.context!.kind as Kind] +
            (r.context!.kind === 'homepage' || r.context!.kind === 'footer'
              ? ''
              : '/' +
                r.context!.entryId +
                (['banner', 'page', 'article'].includes(r.context!.kind) ? '' : '/edit'))
          }
        />
      )}
      {tab === 'Activity' && (
        <Table
          resource="customers"
          source={cmsSource('activity', 'Event or record')}
          filters={{ type: 'options', from: 'date', to: 'date' }}
          columns
        />
      )}
      {dialog}
    </Page>
  );
}
