import { z } from 'zod';
import {
  changeEmailSchema,
  loginSchema,
  requestSchema,
  resetSchema,
  registrationSchema,
  normalizePhone,
  codeSchema,
  type AuthRequests,
  type VerificationChallenge,
  type CustomerAuthResponse,
  type CustomerSession,
  type Policy,
} from '@/modules/customer/auth/contracts';
import type { Customer } from '@/modules/admin/customers/shared/domain';
import { customerData, saveCustomers } from './customers';
import { commit } from './customer-actions';

const key = 'storefront-mock-auth-v1';
type Check = VerificationChallenge & {
  owner: string;
  target: string;
  attempts: number;
  code: string;
  remember: boolean;
};
type Credential = { salt: string; hash: string };
type Ticket = { owner: string; expires: number; remember: boolean; email: string; phone: string };
type State = {
  credentials: Record<string, Credential>;
  tickets: Record<string, Ticket>;
  checks: Record<string, Check>;
  attempts: Record<string, { count: number; until: number }>;
};
const uuid = () => crypto.randomUUID();
function read(): State {
  return (
    JSON.parse(localStorage.getItem(key) ?? 'null') ?? {
      credentials: {},
      tickets: {},
      checks: {},
      attempts: {},
    }
  );
}
function save(s: State) {
  localStorage.setItem(key, JSON.stringify(s));
}
export class CustomerAuthError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
function fail(message = 'Invalid or expired code. Request a new code.', status = 400): never {
  throw new CustomerAuthError(message, status);
}
async function digest(password: string, salt = uuid() as string) {
  const bytes = new TextEncoder();
  const material = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes.encode(salt), iterations: 120000 },
    material,
    256,
  );
  return { salt, hash: Array.from(new Uint8Array(bits)).join('.') };
}
export function policy(): Policy {
  const {
    registration,
    requireBirth,
    requireGender,
    requireEmail,
    requirePhone,
    promotions,
    sources,
  } = customerData().state.settings;
  return {
    registration: registration && sources.split(',').some((x) => x.trim() === 'Website'),
    requireBirth,
    requireGender,
    requireEmail,
    requirePhone,
    promotions,
  };
}
function record(id: string) {
  return customerData().customers.get(id);
}
function lookup(input: string) {
  const matches = customerData().all.filter((x) =>
    input.includes('@')
      ? x.email.toLowerCase() === input.toLowerCase()
      : normalizePhone(x.phone) === normalizePhone(input),
  );
  return matches.length === 1 ? record(matches[0].id) : undefined;
}
function event(c: Customer, name: string, patch: Partial<Customer> = {}) {
  const state = structuredClone(customerData().state),
    date = new Date().toISOString();
  state.customers[c.id] = { ...c, ...patch, lastActivity: date, updatedAt: date };
  state.events.unshift({
    id: uuid(),
    customerId: c.id,
    event: name,
    description: name,
    reference: c.id,
    before: '',
    after: '',
    source: 'Website',
    by: 'Customer',
    date,
  });
  saveCustomers(state);
}
function blocked(c: Customer) {
  return (
    c.status !== 'Active' ||
    customerData().state.restrictions[c.id]?.capabilities.includes('Mock login')
  );
}
function required(c: Customer) {
  const p = policy();
  return p.requireEmail && c.emailCheck !== 'Verified'
    ? 'email'
    : p.requirePhone && c.phoneCheck !== 'Verified'
      ? 'phone'
      : null;
}
function mask(v: string) {
  return v.includes('@') ? v[0] + '•••@' + v.split('@')[1] : '••••••' + v.slice(-4);
}
function issue(
  s: State,
  c: Customer | undefined,
  target: string,
  purpose: Check['purpose'],
  remember: boolean,
): CustomerAuthResponse {
  const method = target.includes('@') ? 'email' : 'phone',
    now = Date.now();
  const challenge: VerificationChallenge = {
    id: uuid(),
    method,
    purpose,
    masked: mask(target),
    expires: now + 300000,
    resendAt: now + 30000,
  };
  for (const old of Object.values(s.checks)) {
    if ((old.target === target && old.purpose === purpose) || old.expires < now - 3600000)
      delete s.checks[old.id];
  }
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  s.checks[challenge.id] = {
    ...challenge,
    owner: c?.id ?? '',
    target,
    code,
    remember,
    attempts: 0,
  };
  if (c) event(c, purpose === 'reset' ? 'Password recovery requested' : 'Verification requested');
  save(s);
  return { challenge };
}
function session(c: Customer, token: string, t: Ticket): CustomerSession {
  return {
    id: c.id,
    name: c.firstName + ' ' + c.lastName,
    email: c.email,
    maskedPhone: mask(c.phone),
    emailCheck: c.emailCheck,
    phoneCheck: c.phoneCheck,
    status: c.status,
    remember: t.remember,
    expires: t.expires,
    token,
  };
}
function enter(s: State, c: Customer, remember: boolean): CustomerAuthResponse {
  if (blocked(c)) fail('This account is unavailable. Contact support.', 403);
  const method = required(c);
  if (method) return issue(s, c, c[method], 'verify', remember);
  const token = uuid(),
    expires = Date.now() + (remember ? 30 * 86400000 : 3600000);
  const ticket = { owner: c.id, expires, remember, email: c.email, phone: c.phone };
  s.tickets[token] = ticket;
  delete s.attempts[c.id];
  event(c, 'Customer signed in', { lastLogin: new Date().toISOString() });
  save(s);
  return { session: session(c, token, ticket) };
}
export function current(token: string) {
  const s = read(),
    t = s.tickets[token],
    c = t && record(t.owner);
  if (
    !t ||
    !c ||
    t.expires <= Date.now() ||
    t.email !== c.email ||
    t.phone !== c.phone ||
    blocked(c) ||
    required(c)
  ) {
    if (t) {
      delete s.tickets[token];
      save(s);
    }
    if (c && blocked(c)) fail('Account unavailable', 403);
    fail('Session expired. Please sign in again.', 401);
  }
  return session(c, token, t);
}
export function demoCode(id: string) {
  const c = read().checks[id];
  if (!import.meta.env.DEV || !c || c.expires <= Date.now()) fail();
  return { code: c.code };
}
async function run(path: keyof AuthRequests, input: unknown): Promise<CustomerAuthResponse> {
  const s = read(),
    now = Date.now();
  for (const [id, t] of Object.entries(s.tickets)) if (t.expires <= now) delete s.tickets[id];
  if (path === 'register') {
    const p = policy(),
      d = registrationSchema(p).parse(input);
    if (!p.registration) fail('Registration is currently closed.');
    const phone = d.country + d.phone;
    if (
      customerData().all.some(
        (x) => x.email.toLowerCase() === d.email || normalizePhone(x.phone) === phone,
      )
    )
      fail('Email or mobile already in use. Sign in or recover your password.', 409);
    const credential = await digest(d.password);
    const cfg = customerData().state.settings,
      marketing = d.marketing && p.promotions;
    const { id } = commit(
      {
        action: 'profile',
        id: '',
        data: {
          firstName: d.firstName,
          lastName: d.lastName,
          email: d.email,
          phone,
          image: '',
          birth: p.requireBirth ? d.birth : '',
          gender: p.requireGender ? d.gender : '',
          language: cfg.language,
          source: 'Website',
          type: 'Individual',
          tags: '',
          groups: cfg.defaultGroup ? [cfg.defaultGroup] : [],
          status: 'Active',
          emailCheck: p.requireEmail ? 'Pending' : 'Unverified',
          phoneCheck: p.requirePhone ? 'Pending' : 'Unverified',
          payment: 'UPI',
          channel: 'Email',
          emailAlerts: cfg.emailAlerts,
          sms: cfg.sms,
          consent: marketing,
          marketing,
        },
      },
      'Customer',
    );
    s.credentials[id] = credential;
    return enter(s, record(id)!, false);
  }
  if (path === 'login') {
    const d = loginSchema.parse(input),
      c = lookup(d.identity),
      stored = c && s.credentials[c.id],
      demo =
        import.meta.env.DEV &&
        c?.id === '5000' &&
        c.email === import.meta.env.VITE_CUSTOMER_EMAIL &&
        import.meta.env.VITE_CUSTOMER_PASSWORD,
      credential = stored || (demo ? await digest(demo) : undefined);
    const test = await digest(d.password, credential?.salt);
    const attempt = c && s.attempts[c.id];
    if (attempt && attempt.count >= 5 && attempt.until > now)
      fail('Too many attempts. Wait five minutes.', 429);
    if (!c || !credential || test.hash !== credential.hash) {
      if (c) {
        s.attempts[c.id] = {
          count: attempt && attempt.until > now ? attempt.count + 1 : 1,
          until: now + 300000,
        };
        save(s);
      }
      fail('Check your sign-in details and try again.', 401);
    }
    return enter(s, c, d.remember);
  }
  if (path === 'session/refresh' || path === 'logout') {
    const { token } = z.object({ token: z.uuid() }).parse(input);
    if (path === 'session/refresh') return { session: current(token) };
    delete s.tickets[token];
    save(s);
    return { done: true };
  }
  if (path === 'otp/request' || path === 'forgot-password') {
    const d = requestSchema.parse(input),
      c = lookup(d.identity);
    return issue(
      s,
      c,
      c ? (d.identity.includes('@') ? c.email : c.phone) : d.identity,
      path === 'otp/request' ? 'otp' : 'reset',
      d.remember,
    );
  }
  const { id } = z.object({ id: z.uuid() }).parse(input),
    check = s.checks[id];
  if (!check) fail();
  const c = record(check.owner);
  if (path === 'email/change') {
    const d = changeEmailSchema.parse(input);
    if (
      !c ||
      check.method !== 'email' ||
      check.purpose !== 'verify' ||
      check.target !== c.email ||
      c.emailCheck !== 'Pending' ||
      check.expires <= now ||
      blocked(c)
    )
      fail();
    if (check.attempts >= 5) fail('Attempt limit reached. Request another code.', 429);
    const credential = s.credentials[c.id];
    if (!credential || (await digest(d.password, credential.salt)).hash !== credential.hash) {
      check.attempts++;
      save(s);
      fail('Check your password.', 401);
    }
    if (customerData().all.some((x) => x.email.toLowerCase() === d.email))
      fail('Choose a different email.', 409);
    for (const item of Object.values(s.checks)) if (item.owner === c.id) delete s.checks[item.id];
    for (const [key, t] of Object.entries(s.tickets)) if (t.owner === c.id) delete s.tickets[key];
    event(c, 'Pending email changed', { email: d.email });
    return issue(s, record(c.id), d.email, 'verify', check.remember);
  }
  if (path.endsWith('request-code')) {
    if (!path.startsWith(check.method) || check.resendAt > now)
      fail('Please wait before resending.', 429);
    return issue(s, c, check.target, check.purpose, check.remember);
  }
  const validPath =
    check.purpose === 'reset'
      ? 'reset-password'
      : check.purpose === 'otp'
        ? 'otp/verify'
        : check.method + '/verify';
  if (validPath !== path || check.expires <= now) fail();
  const { code } = codeSchema.parse(input);
  if (check.attempts >= 5) fail('Attempt limit reached. Request another code.', 429);
  if (!c || check.code !== code || check.target !== c[check.method]) {
    check.attempts++;
    save(s);
    if (check.attempts >= 5) fail('Attempt limit reached. Request another code.', 429);
    fail();
  }
  if (blocked(c)) fail('This account is unavailable.', 403);
  delete s.checks[id];
  if (path === 'reset-password') {
    const d = resetSchema.parse(input);
    s.credentials[c.id] = await digest(d.password);
    for (const [key, t] of Object.entries(s.tickets)) if (t.owner === c.id) delete s.tickets[key];
    for (const [key, t] of Object.entries(s.checks)) if (t.owner === c.id) delete s.checks[key];
    delete s.attempts[c.id];
    event(c, 'Password reset completed');
    save(s);
    return { done: true };
  }
  event(c, 'Customer verified', { [check.method + 'Check']: 'Verified' });
  return enter(s, record(c.id)!, check.remember);
}
let queue = Promise.resolve();
export function authenticate(path: keyof AuthRequests, input: unknown) {
  const job = queue.then(() => run(path, input));
  queue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}
