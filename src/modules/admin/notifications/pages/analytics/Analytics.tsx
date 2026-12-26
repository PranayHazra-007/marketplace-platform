import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Metrics, Page, Panel, Select, Table, Wait } from '../../../customers/shared/UI';
import { ChartGrid } from '../../../payments/shared/ChartGrid';
import { one, type Chart } from '../../../payments/shared/charts';
import { recent } from '../../../payments/shared/format';
import { categories, channels, recipientTypes, reportNames, root } from '../../constants';
import { useConfig, useList } from '../../hooks/use-notifications';
import { listSource } from '../../services/notifications';
import { kindPath } from '../../utils/paths';

const charts: Chart[] = [
  'Notifications created',
  'Success rate by channel (%)',
  'Open rate by channel (%)',
  'Failure reasons',
].map((title) => ({ title, series: one }));
const blank = { channel: '', category: '', recipientType: '', templateId: '', ruleId: '' };
export default function Analytics() {
  const [params, setParams] = useSearchParams();
  const config = useConfig();
  const requested = params.get('report');
  const report = reportNames.find((r) => r === requested) ?? reportNames[0];
  const [range, setRange] = useState(recent());
  const [pick, setPick] = useState(blank);
  const filters = Object.fromEntries(
    Object.entries({ ...range, ...pick, report }).filter(([, v]) => v),
  ) as Record<string, string>;
  const q = useList('analytics', filters);
  const bad = range.from && range.to && range.from > range.to;
  return (
    <Page
      title="Notification analytics"
      description="All figures are simulated. They come from the same delivery records as every other screen."
    >
      <Panel title="Report and filters">
        <div className="cu-fields">
          <Select
            title="Report"
            empty=""
            value={report}
            options={reportNames}
            set={(r) => setParams({ report: r })}
          />
          <label>
            From
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
            />
          </label>
          <Select
            title="Channel"
            value={pick.channel}
            options={channels}
            set={(channel) => setPick({ ...pick, channel })}
          />
          <Select
            title="Notification category"
            value={pick.category}
            options={categories}
            set={(category) => setPick({ ...pick, category })}
          />
          <Select
            title="Recipient type"
            value={pick.recipientType}
            options={recipientTypes}
            set={(recipientType) => setPick({ ...pick, recipientType })}
          />
          <Select
            title="Template"
            value={pick.templateId}
            options={(config.data?.templates ?? []).map((t) => ({ id: t.id, name: t.name }))}
            set={(templateId) => setPick({ ...pick, templateId })}
          />
          <Select
            title="Automated rule"
            value={pick.ruleId}
            options={(config.data?.rules ?? []).map((r) => ({ id: r.id, name: r.name }))}
            set={(ruleId) => setPick({ ...pick, ruleId })}
          />
        </div>
        {bad && <p role="alert">The start date must be before the end date.</p>}
        <div className="cu-line">
          <Button
            variant="ghost"
            onClick={() => {
              setPick(blank);
              setRange(recent());
            }}
          >
            Reset filters
          </Button>
        </div>
        <p>{q.data?.options.note?.[0]}</p>
      </Panel>
      {!q.data ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={q.data.summary} />
          <ChartGrid charts={charts} data={q.data.charts} />
        </>
      )}
      {!bad && (
        <Table
          key={JSON.stringify(filters)}
          resource="customers"
          source={listSource('analytics', 'Search this report')}
          fixed={filters}
          columns
          stats={false}
          to={(r) =>
            r.id.startsWith('NTF-')
              ? root + r.id
              : r.id.startsWith('TPL-')
                ? root + 'templates/' + r.id
                : r.id.startsWith('RUL-')
                  ? root + 'automated-rules/' + r.id
                  : r.id.startsWith('SEG-')
                    ? root + 'audience/' + r.id
                    : root + kindPath(report, r.id)
          }
        />
      )}
    </Page>
  );
}
