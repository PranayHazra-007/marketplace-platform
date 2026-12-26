import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  changeEmailSchema,
  challengePath,
  codeSchema,
  resetSchema,
  type VerificationChallenge,
} from '../contracts';
import { getDemoCode, pending, send } from '../service';
import { useAuthAction } from '../hooks';
import OTPInput from '../components/OTPInput';
import { Submit, PasswordInput, PasswordStrength, AuthError } from '../components/Fields';
export default function Verify() {
  const path = useLocation(),
    c = pending();
  return c && challengePath(c) === path.pathname ? (
    <VerificationForm key={c.id} challenge={c} />
  ) : (
    <>
      <h1>Code unavailable</h1>
      <p>Start a new request to continue.</p>
      <Link to={path.pathname === '/reset-password' ? '/forgot-password' : '/login'}>
        Start again
      </Link>
    </>
  );
}
function VerificationForm({ challenge: c }: { challenge: VerificationChallenge }) {
  const [now, tick] = useState(Date.now),
    [demo, reveal] = useState(''),
    [sending, set] = useState(false);
  const { submit, error, suffix } = useAuthAction(),
    reset = c.purpose === 'reset',
    expired = c.expires <= now,
    wait = Math.ceil((c.resendAt - now) / 1000);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const {
    handleSubmit,
    control,
    setValue,
    register,
    formState: { isSubmitting, errors },
  } = useForm<{ code: string; password: string; confirm: string }>({
    resolver: zodResolver(
      reset ? resetSchema : codeSchema.extend({ password: z.string(), confirm: z.string() }),
    ),
    defaultValues: { password: '', confirm: '', code: '' },
  });
  const password = useWatch({ control, name: 'password' });
  return (
    <>
      <h1>
        {reset
          ? 'Choose a new password'
          : c.purpose === 'otp'
            ? 'Enter your login code'
            : 'Verify your ' + c.method}
      </h1>
      <p>
        {reset
          ? 'If the account is eligible, a recovery code is available for '
          : 'Use the simulated code for '}
        <strong>{c.masked}</strong>. No email or SMS was sent.
      </p>
      {import.meta.env.DEV && (
        <button
          type="button"
          disabled={expired}
          className="ca-demo"
          onClick={() =>
            getDemoCode(c.id)
              .then((d) => reveal(d.code))
              .catch(() => reveal('Unavailable'))
          }
        >
          Development only · {demo || 'Show mock code'}
        </button>
      )}
      <form
        noValidate
        onSubmit={handleSubmit((d) =>
          submit(
            () =>
              reset
                ? send('reset-password', { ...d, id: c.id })
                : send(
                    c.purpose === 'otp'
                      ? 'otp/verify'
                      : c.method === 'email'
                        ? 'email/verify'
                        : 'phone/verify',
                    { id: c.id, code: d.code },
                  ),
            reset ? 'Password reset. Sign in with your new password.' : 'Verification complete',
          ),
        )}
      >
        <OTPInput
          error={errors.code?.message}
          onChange={(code) => setValue('code', code, { shouldValidate: !!errors.code })}
        />
        {reset && (
          <>
            <PasswordInput
              label="New password"
              autoComplete="new-password"
              {...register('password')}
              error={errors.password?.message}
            />
            <PasswordStrength value={password} />
            <PasswordInput
              label="Confirm password"
              autoComplete="new-password"
              {...register('confirm')}
              error={errors.confirm?.message}
            />
          </>
        )}
        <AuthError message={expired ? 'Code expired. Request another code.' : error} />
        <Submit
          text={reset ? 'Reset password' : 'Verify code'}
          pending={isSubmitting}
          disabled={expired || sending}
        />
        <button
          type="button"
          disabled={wait > 0 || sending || isSubmitting}
          onClick={async () => {
            set(true);
            await submit(
              () =>
                send(c.method === 'email' ? 'email/request-code' : 'phone/request-code', {
                  id: c.id,
                }),
              'New code ready',
            );
            set(false);
          }}
        >
          {wait > 0 ? 'Resend in ' + wait + 's' : 'Resend code'}
        </button>
      </form>
      {!expired && c.method === 'email' && c.purpose === 'verify' && <ChangeEmail id={c.id} />}
      <Link to={(reset ? '/forgot-password' : '/login') + suffix}>
        {c.purpose === 'verify' ? 'Back to sign in' : 'Change email or number'}
      </Link>
    </>
  );
}
function ChangeEmail({ id }: { id: string }) {
  const { submit, error } = useAuthAction();
  const {
    handleSubmit,
    register,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof changeEmailSchema>>({ resolver: zodResolver(changeEmailSchema) });
  return (
    <details>
      <summary>Correct a pending registration email</summary>
      <form
        noValidate
        onSubmit={handleSubmit((data) =>
          submit(() => send('email/change', { ...data, id }), 'Email updated. Use the new code.'),
        )}
      >
        <label>
          New email
          <input type="email" autoComplete="email" {...register('email')} />
        </label>
        <AuthError message={errors.email?.message || ''} />
        <PasswordInput
          label="Registration password"
          autoComplete="current-password"
          {...register('password')}
          error={errors.password?.message}
        />
        <AuthError message={error} />
        <Submit text="Change email" pending={isSubmitting} />
      </form>
    </details>
  );
}
