import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  countries,
  registrationSchema,
  type CustomerRegistrationInput,
  type Policy,
} from '../contracts';
import { ErrorState, LoadingSpinner } from '../../components/feedback';
import { useAuthAction } from '../hooks';
import { send, getPolicy } from '../service';
import { Field, Submit, PasswordInput, PasswordStrength, AuthError } from '../components/Fields';
export default function Register() {
  const q = useQuery({ queryKey: ['customer-policy'], queryFn: getPolicy, staleTime: 0 });
  if (q.isError) return <ErrorState retry={() => q.refetch()} />;
  if (!q.data) return <LoadingSpinner />;
  return q.data.registration ? (
    <RegisterForm policy={q.data} />
  ) : (
    <>
      <h1>Registration is closed</h1>
      <Link to="/login">Sign in</Link>
    </>
  );
}
function RegisterForm({ policy }: { policy: Policy }) {
  const { submit, error, suffix } = useAuthAction();
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerRegistrationInput>({
    resolver: zodResolver(registrationSchema(policy)),
    defaultValues: { country: '+91', marketing: false, gender: '', birth: '' },
  });
  const password = useWatch({ control, name: 'password' });
  return (
    <>
      <h1>Create an account</h1>
      <p>
        Already registered? <Link to={'/login' + suffix}>Sign in</Link>
      </p>
      <form
        noValidate
        onSubmit={handleSubmit((data) => submit(() => send('register', data), 'Account created'))}
      >
        <div className="ca-pair">
          <Field
            label="First name"
            autoComplete="given-name"
            {...register('firstName')}
            error={errors.firstName?.message}
          />
          <Field
            label="Last name"
            autoComplete="family-name"
            {...register('lastName')}
            error={errors.lastName?.message}
          />
        </div>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          {...register('email')}
          error={errors.email?.message}
        />
        <div className="ca-pair ca-phone">
          <label className="ca-field">
            Country code
            <select autoComplete="tel-country-code" {...register('country')}>
              {Object.entries(countries).map(([code, name]) => (
                <option key={code} value={code}>
                  {code} {name}
                </option>
              ))}
            </select>
          </label>
          <Field
            label="Mobile number"
            type="tel"
            autoComplete="tel-national"
            {...register('phone')}
            error={errors.phone?.message}
          />
        </div>
        {policy.requireBirth && (
          <Field
            label="Date of birth"
            type="date"
            {...register('birth')}
            error={errors.birth?.message}
          />
        )}
        {policy.requireGender && (
          <Field label="Gender" {...register('gender')} error={errors.gender?.message} />
        )}
        <PasswordInput
          label="Password"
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
        <label>
          <input type="checkbox" {...register('terms')} /> I accept the{' '}
          <Link to="/terms-and-conditions" target="_blank">
            terms and conditions
          </Link>{' '}
          and acknowledge the{' '}
          <Link to="/privacy-policy" target="_blank">
            privacy policy
          </Link>
          .
        </label>
        <AuthError message={errors.terms?.message ?? ''} />
        {policy.promotions && (
          <label>
            <input type="checkbox" {...register('marketing')} /> Email me occasional offers
            (optional)
          </label>
        )}
        <AuthError message={error} />
        <Submit pending={isSubmitting} text="Create account" />
      </form>
    </>
  );
}
