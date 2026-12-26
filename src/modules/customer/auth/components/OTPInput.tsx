import { useRef } from 'react';
export default function OTPInput({
  onChange,
  error,
}: {
  onChange: (code: string) => void;
  error?: string;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  function write(i: number, text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    if (digits.length === 6) i = 0;
    const fields = inputs.current;
    if (!digits && fields[i]) fields[i]!.value = '';
    for (let j = 0; j < digits.length && fields[i + j]; j++) fields[i + j]!.value = digits[j];
    fields[Math.min(i + digits.length, 5)]?.focus();
    onChange(fields.map((f) => f?.value).join(''));
  }
  return (
    <fieldset>
      <legend>Six-digit code</legend>
      <div className="ca-otp">
        {Array.from({ length: 6 }, (_, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            aria-label={'Digit ' + (i + 1)}
            aria-invalid={!!error}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            onFocus={(e) => e.target.select()}
            onPaste={(e) => {
              e.preventDefault();
              write(i, e.clipboardData.getData('text'));
            }}
            onChange={(e) => write(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !e.currentTarget.value && i) {
                e.preventDefault();
                write(i - 1, '');
              } else if (e.key === 'ArrowLeft') inputs.current[i - 1]?.focus();
              else if (e.key === 'ArrowRight') inputs.current[i + 1]?.focus();
            }}
          />
        ))}
      </div>
      <small role="alert" className="ca-error">
        {error}
      </small>
    </fieldset>
  );
}
