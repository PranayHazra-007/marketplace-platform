import { recurrences, zones } from '../constants';

export type ScheduleValue = {
  at: string;
  zone: (typeof zones)[number];
  recurrence: (typeof recurrences)[number];
  until: string;
};
export const emptySchedule: ScheduleValue = {
  at: '',
  zone: 'Asia/Kolkata',
  recurrence: 'Once',
  until: '',
};
/** Date and time in the chosen zone, plus an optional repeat. The server turns it into one UTC time. */
export function ScheduleFields({
  value,
  onChange,
}: {
  value: ScheduleValue;
  onChange: (v: ScheduleValue) => void;
}) {
  return (
    <div className="cu-fields">
      <label>
        Date and time
        <input
          type="datetime-local"
          value={value.at}
          onChange={(e) => onChange({ ...value, at: e.target.value })}
        />
      </label>
      <label>
        Time zone
        <select
          value={value.zone}
          onChange={(e) => onChange({ ...value, zone: e.target.value as ScheduleValue['zone'] })}
        >
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <label>
        Repeat
        <select
          value={value.recurrence}
          onChange={(e) =>
            onChange({ ...value, recurrence: e.target.value as ScheduleValue['recurrence'] })
          }
        >
          {recurrences.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {value.recurrence !== 'Once' && (
        <label>
          Repeat until (optional)
          <input
            type="datetime-local"
            value={value.until}
            onChange={(e) => onChange({ ...value, until: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
