import { z } from 'zod';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, requestSchema, type CustomerLoginInput } from '../contracts';
import { useAuthAction } from '../hooks';
import { send } from '../service';
import { AuthError, Field, PasswordInput, Submit } from '../components/Fields';
export default function Login({ forgot = false }: { forgot?: boolean }) {
  const [otp, toggle] = useState(false);
  return (
    <Access
      key={String(otp) + String(forgot)}
      forgot={forgot}
      otp={otp}
      toggle={() => toggle(!otp)}
    />
  );
}
function Access({ forgot, otp, toggle }: { forgot: boolean; otp: boolean; toggle: () => void }) {
  const { submit, error, suffix } = useAuthAction(),
    password = !otp && !forgot;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerLoginInput>({
    resolver: zodResolver(password ? loginSchema : requestSchema.extend({ password: z.string() })),
    defaultValues: { password: '', remember: false },
  });
  return (
    <>
      <h1>{forgot ? 'Reset your password' : otp ? 'Sign in with a code' : 'Welcome back'}</h1>
      <p>
        {forgot
          ? 'Start recovery with your registered email or mobile number.'
          : otp
            ? 'Request a six-digit demo code.'
            : 'Sign in to your customer account.'}
      </p>
      <form
        noValidate
        onSubmit={handleSubmit((d) =>
          submit(() =>
            password
              ? send('login', d)
              : send(forgot ? 'forgot-password' : 'otp/request', {
                  identity: d.identity,
                  remember: d.remember,
                }),
          ),
        )}
      >
        <Field
          label="Email or mobile number"
          autoComplete="username"
          placeholder="Email or number with country code"
          {...register('identity')}
          error={errors.identity?.message}
        />
        {password && (
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            {...register('password')}
            error={errors.password?.message}
          />
        )}
        {!forgot && (
          <div className="ca-between">
            <label>
              <input type="checkbox" {...register('remember')} /> Remember me
            </label>
            {password && <Link to={'/forgot-password' + suffix}>Forgot password?</Link>}
          </div>
        )}
        <AuthError message={error} />
        <Submit
          pending={isSubmitting}
          text={forgot ? 'Request recovery code' : otp ? 'Request login code' : 'Sign in'}
        />
        {!forgot && (
          <button className="ca-alt" type="button" disabled={isSubmitting} onClick={toggle}>
            {otp ? 'Use password instead' : 'Sign in with OTP'}
          </button>
        )}
      </form>
      {forgot ? (
        <Link to={'/login' + suffix}>Back to sign in</Link>
      ) : (
        <p>
          New here? <Link to={'/register' + suffix}>Create an account</Link>
        </p>
      )}
    </>
  );
}
