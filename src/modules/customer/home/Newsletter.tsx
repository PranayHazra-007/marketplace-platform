import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError } from '@/services/api/client';
import { useCustomer } from '../stores/customer';
import { newsletter, type Subscription } from './model';
import { subscribe } from './service';
export default function Newsletter({ title }: { title: string }) {
  const session = useCustomer((s) => s.session);
  const [success, done] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Subscription>({
    resolver: zodResolver(newsletter),
    defaultValues: { email: session?.email || '', consent: false },
  });
  return (
    <section className="hp-news">
      <div>
        <h2>{title}</h2>
        <p>New releases and store updates. Demo only, no emails sent.</p>
      </div>
      {success ? (
        <p role="status">Your demo subscription is confirmed.</p>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit(async (d) => {
            try {
              await subscribe(d, session?.token);
              done(true);
            } catch (e) {
              setError('root', {
                message:
                  e instanceof ApiError && e.status < 500
                    ? e.message
                    : 'Subscription unavailable. Please retry.',
              });
            }
          })}
        >
          <div>
            <input
              {...register('email')}
              type="email"
              aria-label="Newsletter email"
              autoComplete="email"
              placeholder="Email address"
            />
            <button disabled={isSubmitting} className="sf-button">
              {isSubmitting ? 'Saving…' : 'Subscribe'}
            </button>
          </div>
          <label>
            <input type="checkbox" {...register('consent')} /> I agree to receive marketing emails.
          </label>
          <p role="alert">
            {errors.email?.message || errors.consent?.message || errors.root?.message}
          </p>
        </form>
      )}
    </section>
  );
}
