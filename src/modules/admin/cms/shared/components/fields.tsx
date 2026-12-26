import { Controller, get, useFormContext } from 'react-hook-form';
import type { ReactNode } from 'react';
import { devices, type Device } from '../types/domain';
import { toIso, toLocal } from '../utils/time';
import { Checks } from '../../../shipping/shared/UI';

/** Form controls that read the form from context, so a section lists fields and nothing else. */
export function Field({
  name,
  label,
  note,
  children,
}: {
  name: string;
  label: string;
  note?: string;
  children: ReactNode;
}) {
  const { formState } = useFormContext();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  return (
    <label>
      {label}
      {children}
      {note && <small>{note}</small>}
      {error && <small role="alert">{error}</small>}
    </label>
  );
}
export function Text({
  name,
  label,
  note,
  ...rest
}: {
  name: string;
  label: string;
  note?: string;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
}) {
  const { register } = useFormContext();
  return (
    <Field name={name} label={label} note={note}>
      <input type="text" {...rest} {...register(name)} />
    </Field>
  );
}
export function Num({
  name,
  label,
  note,
  step = 1,
  min = 0,
}: {
  name: string;
  label: string;
  note?: string;
  step?: number | 'any';
  min?: number;
}) {
  const { register } = useFormContext();
  return (
    <Field name={name} label={label} note={note}>
      <input type="number" min={min} step={step} {...register(name, { valueAsNumber: true })} />
    </Field>
  );
}
export function Area({
  name,
  label,
  note,
  rows = 3,
  maxLength,
}: {
  name: string;
  label: string;
  note?: string;
  rows?: number;
  maxLength?: number;
}) {
  const { register } = useFormContext();
  return (
    <Field name={name} label={label} note={note}>
      <textarea rows={rows} maxLength={maxLength} {...register(name)} />
    </Field>
  );
}
export function Sel({
  name,
  label,
  options,
  note,
  disabled,
}: {
  name: string;
  label: string;
  options: readonly (string | { id: string; name: string })[];
  note?: string;
  disabled?: boolean;
}) {
  const { register } = useFormContext();
  return (
    <Field name={name} label={label} note={note}>
      <select disabled={disabled} {...register(name)}>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ),
        )}
      </select>
    </Field>
  );
}
export function Check({ name, label }: { name: string; label: string }) {
  const { register } = useFormContext();
  return (
    <label className="cu-check">
      <input type="checkbox" {...register(name)} /> {label}
    </label>
  );
}
export function Colour({ name, label }: { name: string; label: string }) {
  const { register } = useFormContext();
  return (
    <Field name={name} label={label}>
      <input type="color" {...register(name)} />
    </Field>
  );
}
/** Stores an instant. The browser shows it as a local date and time in the chosen time zone. */
export function DateTime({
  name,
  label,
  zone,
  note,
}: {
  name: string;
  label: string;
  zone: string;
  note?: string;
}) {
  const { control } = useFormContext();
  return (
    <Field name={name} label={label} note={note}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <input
            type="datetime-local"
            value={field.value ? toLocal(field.value as string, zone) : ''}
            onChange={(e) => field.onChange(e.target.value ? toIso(e.target.value, zone) : '')}
          />
        )}
      />
    </Field>
  );
}
export function DeviceChecks({ name }: { name: string }) {
  const { control } = useFormContext();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Checks
          title="Devices"
          options={devices}
          value={field.value as string[]}
          set={(v) => field.onChange(v as Device[])}
          note="Content is hidden on devices that are not selected."
        />
      )}
    />
  );
}
