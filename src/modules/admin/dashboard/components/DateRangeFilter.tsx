import { CalendarDays, ChevronDown } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { formatDate } from '@/utils/format';
import {
  getPresetRange,
  isValidRange,
  rangeOptions,
  todayKey,
  type RangePreset,
} from '../utils/dates';
import type { DateRange } from '../types';

export function DateRangeFilter({
  preset,
  range,
  onChange,
}: {
  preset: RangePreset;
  range: DateRange;
  onChange: (preset: RangePreset, range: DateRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(range);
  const [error, setError] = useState('');
  const selectRef = useRef<HTMLSelectElement>(null);
  const customButton = useRef<HTMLButtonElement>(null);

  function openCustom() {
    setDraft(range);
    setError('');
    setOpen(true);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidRange(draft) || draft.to > todayKey()) {
      setError(
        'Choose a start date on or before the end date. Both dates must be today or earlier.',
      );
      return;
    }
    onChange('custom', draft);
    setOpen(false);
  }

  return (
    <div className="range-filter">
      {preset === 'custom' && (
        <Button
          ref={customButton}
          variant="outline"
          className="custom-range-button"
          onClick={openCustom}
        >
          <CalendarDays /> {formatDate(range.from)} – {formatDate(range.to)} <ChevronDown />
        </Button>
      )}
      <div className="date-select">
        <CalendarDays className="date-select-icon" aria-hidden="true" />
        <FilterDropdown
          ref={selectRef}
          aria-label="Dashboard date range"
          value={preset}
          onChange={(event) => {
            const value = event.target.value as RangePreset;
            if (value === 'custom') openCustom();
            else onChange(value, getPresetRange(value));
          }}
        >
          {rangeOptions.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </FilterDropdown>
      </div>
      <DialogPanel
        open={open}
        onOpenChange={setOpen}
        title="Custom date range"
        description="Select the first and last reporting days."
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (customButton.current ?? selectRef.current)?.focus();
        }}
      >
        <form className="range-form" onSubmit={apply} noValidate>
          <div className="range-fields">
            <label>
              Start date
              <input
                type="date"
                required
                max={todayKey()}
                value={draft.from}
                onChange={(event) => setDraft({ ...draft, from: event.target.value })}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                required
                max={todayKey()}
                value={draft.to}
                onChange={(event) => setDraft({ ...draft, to: event.target.value })}
              />
            </label>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply date range</Button>
          </div>
        </form>
      </DialogPanel>
    </div>
  );
}
