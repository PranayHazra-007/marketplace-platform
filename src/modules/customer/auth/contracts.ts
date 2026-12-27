import { z } from 'zod';
import type { Customer, Settings } from '@/modules/admin/customers/shared/domain';
export type CustomerAccountStatus = Customer['status'];
export type VerificationStatus = Customer['emailCheck'];
export type VerificationMethod = 'email' | 'phone';
export type CustomerPublicProfile = Pick<
  Customer,
  'id' | 'email' | 'emailCheck' | 'phoneCheck' | 'status'
> & { name: string; maskedPhone: string };
export type CustomerSession = CustomerPublicProfile & {
  token: string;
  expires: number;
  remember: boolean;
};
export type VerificationChallenge = {
  id: string;
  purpose: 'otp' | 'verify' | 'reset';
  method: VerificationMethod;
  masked: string;
  expires: number;
  resendAt: number;
};
export type CustomerAuthResponse =
  { session: CustomerSession } | { challenge: VerificationChallenge } | { done: true };
export type Policy = Pick<
  Settings,
  'registration' | 'requireBirth' | 'requireGender' | 'requireEmail' | 'requirePhone' | 'promotions'
>;
export const countries = {
  '+91': 'India',
  '+1': 'US / Canada',
  '+44': 'United Kingdom',
  '+880': 'Bangladesh',
  '+971': 'United Arab Emirates',
  '+61': 'Australia',
};
export const normalizePhone = (input: string) => {
  const digits = input.replace(/[^0-9]/g, '');
  return '+' + (digits.length === 10 && !input.trim().startsWith('+') ? '91' : '') + digits;
};
export const identity = z
  .string()
  .trim()
  .refine(
    (v) =>
      z.email().safeParse(v).success ||
      (/^\+?[1-9][\d ()-]+$/.test(v) && /^\+\d{8,15}$/.test(normalizePhone(v))),
    'Enter a valid email or mobile number',
  );
export const requestSchema = z.object({ identity, remember: z.boolean() });
export const loginSchema = requestSchema.extend({
  password: z.string().min(1, 'Enter your password'),
});
export const minLength = 10;
const secret = z
  .string()
  .min(minLength, 'Use at least 10 characters')
  .max(256, 'Use at most 256 characters')
  .refine((v) => !!v.trim(), 'Enter a password');
const pair = { password: secret, confirm: z.string() };
const match = (d: { password: string; confirm: string }) => d.password === d.confirm;
const mismatch = { path: ['confirm'], message: 'Passwords do not match' };
export const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Enter all six digits') });
export const resetSchema = codeSchema.extend(pair).refine(match, mismatch);
export const registrationSchema = (policy: Policy) =>
  z
    .object({
      firstName: z.string().trim().min(1, 'Enter your first name').max(80),
      lastName: z.string().trim().min(1, 'Enter your last name').max(80),
      email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
      country: z.enum(Object.keys(countries) as [string, ...string[]]),
      phone: z
        .string()
        .trim()
        .regex(/^[1-9]\d{6,10}$/, 'Use the national number without the country code'),
      ...pair,
      terms: z.boolean().refine(Boolean, 'Accept the terms to register'),
      marketing: z.boolean(),
      birth: policy.requireBirth
        ? z.iso
            .date()
            .refine((v) => v <= new Date().toISOString().slice(0, 10), 'Choose a past date')
        : z.string(),
      gender: policy.requireGender ? z.string().trim().min(1, 'Select a gender') : z.string(),
    })
    .refine(match, mismatch)
    .refine(
      (d) =>
        new RegExp(
          (
            {
              '+91': '^[6-9]\\d{9}$',
              '+1': '^[2-9]\\d{9}$',
              '+44': '^7\\d{9}$',
              '+880': '^1\\d{9}$',
              '+971': '^5\\d{8}$',
              '+61': '^4\\d{8}$',
            } as Record<string, string>
          )[d.country],
        ).test(d.phone),
      { path: ['phone'], message: 'Check the number for the selected country' },
    );
export type CustomerLoginInput = z.infer<typeof loginSchema>;
export type CustomerRegistrationInput = z.infer<ReturnType<typeof registrationSchema>>;
export type OTPLoginRequest = z.infer<typeof requestSchema>;
export type PasswordRecoveryRequest = OTPLoginRequest;
export type PasswordResetInput = z.infer<typeof resetSchema> & { id: string };
export const changeEmailSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Enter your password'),
});
export type AuthRequests = {
  'email/change': z.infer<typeof changeEmailSchema> & { id: string };
  register: CustomerRegistrationInput;
  login: CustomerLoginInput;
  'otp/request': OTPLoginRequest;
  'forgot-password': PasswordRecoveryRequest;
  'reset-password': PasswordResetInput;
  logout: { token: string };
  'session/refresh': { token: string };
  'otp/verify': { id: string; code: string };
  'phone/verify': { id: string; code: string };
  'email/verify': { id: string; code: string };
  'email/request-code': { id: string };
  'phone/request-code': { id: string };
};
export const challengePath = (c: VerificationChallenge) =>
  c.purpose === 'reset' ? '/reset-password' : '/verify-' + c.method;
export function safeDestination(input: string | null) {
  if (
    input &&
    /^\/checkout(?:\/(?:address|shipping|review))?(?:\?mode=(?:cart|buy-now))?$/.test(input)
  )
    return input;
  if (
    !input ||
    !/^\/account(?:\/(?:profile|addresses|orders(?:\/[A-Za-z0-9_-]+)?|wishlist|returns|reviews|notifications|support|settings))?(?:\?[^#\\]*)?(?:#[^\\]*)?$/.test(
      input,
    )
  )
    return '/account';
  return input;
}
