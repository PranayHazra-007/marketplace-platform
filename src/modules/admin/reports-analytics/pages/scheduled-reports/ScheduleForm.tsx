import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Select, Wait } from '@/modules/admin/customers/shared/UI';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  exportFormats,
  frequencies,
  presets,
  root,
  timeZone,
  type ExportFormat,
} from '../../constants';
import { useAction, useSaved, useSchedule } from '../../hooks/use-analytics';
import { analytics } from '../../services/analytics-api';
import { scheduleInput } from '../../schemas';
import '../../reports.css';

const blank = {
  name: '',
  reportId: '',
  format: 'PDF' as ExportFormat,
  frequency: 'Weekly' as (typeof frequencies)[number],
  date: todayKey(),
  time: '09:00',
  zone: timeZone as 'Asia/Kolkata' | 'UTC',
  period: 'last7' as (typeof presets)[number][0],
  recipients: '',
  active: true,
};
export default function ScheduleForm() {
  const { scheduleId } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const existing = useSchedule(scheduleId);
  const reports = useSaved({ pageSize: 100, sort: 'name', direction: 'asc' });
  const [f, setF] = useState({ ...blank, reportId: sp.get('report') ?? '' });
  const [errors, setErrors] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    const s = existing.data;
    if (s)
      setF({
        name: s.name,
        reportId: s.reportId,
        format: s.format,
        frequency: s.frequency,
        date: s.date,
        time: s.time,
        zone: s.zone as 'Asia/Kolkata',
        period: s.period,
        recipients: s.recipients.join(', '),
        active: s.active,
      });
  }, [existing.data]);
  const save = useAction(
    (body: unknown) =>
      scheduleId ? analytics.updateSchedule(scheduleId, body) : analytics.saveSchedule(body),
    scheduleId ? 'Schedule updated.' : 'Schedule created.',
    () => {
      done.current = true;
      nav(root + 'scheduled');
    },
  );
  if (scheduleId && !existing.data)
    return existing.error ? (
      <Wait query={existing} />
    ) : (
      <Wait query={{ error: null, refetch: () => undefined }} />
    );
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF({ ...f, [k]: v });
    setDirty(true);
  };
  function submit() {
    const body = {
      ...f,
      id: scheduleId ?? '',
      recipients: f.recipients.split(/[,\s;]+/).filter(Boolean),
    };
    const r = scheduleInput.safeParse(body);
    if (!r.success) return setErrors(r.error.issues.map((i) => i.message));
    setErrors([]);
    save.mutate(r.data, { onError: (e) => setErrors([e.message]) });
  }
  return (
    <Page
      title={scheduleId ? 'Edit schedule' : 'Schedule a report'}
      description="The report is exported at the time you choose. The file goes to Export History and a mock notification is sent. No email is sent."
    >
      <UnsavedWarning dirty={dirty} pending={save.isPending} committed={done} />
      <Panel>
        <div className="cu-fields">
          <label>
            Name
            <input value={f.name} maxLength={80} onChange={(e) => set('name', e.target.value)} />
          </label>
          <Select
            title="Saved report"
            empty="Choose a report"
            value={f.reportId}
            set={(v) => set('reportId', v)}
            options={(reports.data?.items ?? []).map((r) => ({ id: r.id, name: r.name }))}
          />
          <Select
            title="File format"
            empty=""
            value={f.format}
            set={(v) => set('format', v as ExportFormat)}
            options={exportFormats}
          />
          <Select
            title="Frequency"
            empty=""
            value={f.frequency}
            set={(v) => set('frequency', v as typeof f.frequency)}
            options={frequencies}
          />
          <label>
            {f.frequency === 'One-time' ? 'Date' : 'First run date'}
            <input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          <label>
            Time
            <input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} />
          </label>
          <Select
            title="Time zone"
            empty=""
            value={f.zone}
            set={(v) => set('zone', v as 'UTC')}
            options={['Asia/Kolkata', 'UTC']}
          />
          <Select
            title="Period of data"
            empty=""
            value={f.period}
            set={(v) => set('period', v as typeof f.period)}
            options={presets.filter((p) => p[0] !== 'custom').map(([id, name]) => ({ id, name }))}
          />
          <label>
            Recipients (mock, no email is sent)
            <input
              value={f.recipients}
              placeholder="finance@example.test"
              onChange={(e) => set('recipients', e.target.value)}
            />
          </label>
          <label className="cu-check">
            <input
              type="checkbox"
              checked={f.active}
              onChange={(e) => set('active', e.target.checked)}
            />
            Active
          </label>
        </div>
        <p>
          Each run uses the period of data counted back from the moment it runs. A run that was
          missed while the application was closed is skipped, not repeated.
        </p>
        {errors.length > 0 && (
          <ul role="alert" className="ra-error">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="cu-line">
          <Button variant="outline" onClick={() => nav(root + 'scheduled')}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save schedule'}
          </Button>
        </div>
      </Panel>
    </Page>
  );
}
