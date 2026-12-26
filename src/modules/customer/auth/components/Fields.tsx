import { useId, useState, type ComponentProps } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { minLength } from '../contracts';
type FieldProps = ComponentProps<'input'> & { label: string; error?: string };
export function Field({ label, error, ...input }: FieldProps) {
  const id = useId();
  return (
    <label className="ca-field">
      {label}
      <input {...input} aria-describedby={id} aria-invalid={!!error} />
      <small id={id} className="ca-error">
        {error}
      </small>
    </label>
  );
}
export function PasswordInput({ label, error, ...input }: FieldProps) {
  const [visible, toggle] = useState(false),
    id = useId();
  return (
    <div className="ca-field">
      <label htmlFor={id}>{label}</label>
      <div className="ca-secret">
        <input
          {...input}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={!!error}
          aria-describedby={id + '-error'}
        />
        <button
          type="button"
          aria-label={(visible ? 'Hide ' : 'Show ') + label}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <small className="ca-error" id={id + '-error'}>
        {error}
      </small>
    </div>
  );
}
export function PasswordStrength({ value = '' }: { value?: string }) {
  const valid = value.length >= minLength && value.length <= 256 && !!value.trim(),
    level = !valid
      ? 0
      : value.length >= 18 && new Set(value).size >= 8
        ? 3
        : value.length >= 13 && new Set(value).size >= 6
          ? 2
          : 1;
  return (
    <div className="ca-strength">
      <meter aria-label="Password strength" max="3" value={level} />
      <small aria-live="polite">
        {valid ? '✓ ' : 'Use '}10–256 characters ·{' '}
        {['Long passphrases welcome', 'Basic', 'Good', 'Strong'][level]}
      </small>
    </div>
  );
}
export function AuthError({ message }: { message: string }) {
  return message ? (
    <p className="ca-error" role="alert">
      {message}
    </p>
  ) : null;
}
export function Submit({
  pending,
  text,
  disabled,
}: {
  pending: boolean;
  text: string;
  disabled?: boolean;
}) {
  return (
    <button className="sf-button" type="submit" disabled={pending || disabled}>
      {pending ? (
        <>
          <LoaderCircle className="sf-spin" size={18} />
          Please wait
        </>
      ) : (
        text
      )}
    </button>
  );
}
