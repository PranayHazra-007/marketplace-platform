import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { env } from '@/config/env';
import { useLogin } from '../hooks/use-auth';
import { loginSchema } from '../schemas/login';
import type { LoginCredentials } from '../types';

export default function LoginPage() {
  const [visible, setVisible] = useState(false);
  const login = useLogin();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginCredentials>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  return (
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-icon">
        <LockKeyhole />
      </div>
      <h1 id="login-title">Super Admin sign in</h1>
      <p>Enter your credentials to access {env.appName}.</p>
      <form onSubmit={handleSubmit((values) => login.mutate(values))} noValidate>
        <div className="form-field">
          <label htmlFor="email">Email address</label>
          <div className="login-input">
            <Mail aria-hidden="true" />
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              {...register('email', {
                onChange: () => {
                  if (login.isError) login.reset();
                },
              })}
            />
          </div>
          {errors.email && (
            <small id="email-error" role="alert">
              {errors.email.message}
            </small>
          )}
        </div>
        <div className="form-field">
          <label htmlFor="password">Password</label>
          <div className="login-input">
            <LockKeyhole aria-hidden="true" />
            <input
              id="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password', {
                onChange: () => {
                  if (login.isError) login.reset();
                },
              })}
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? 'Hide password' : 'Show password'}
            >
              {visible ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          {errors.password && (
            <small id="password-error" role="alert">
              {errors.password.message}
            </small>
          )}
        </div>
        {login.isError && (
          <p className="form-error" role="alert">
            {login.error.message}
          </p>
        )}
        <Button className="login-submit" type="submit" disabled={login.isPending}>
          {login.isPending ? (
            <>
              <LoaderCircle className="spin" /> Signing in…
            </>
          ) : (
            <>
              Sign in <ArrowRight />
            </>
          )}
        </Button>
      </form>
    </section>
  );
}
