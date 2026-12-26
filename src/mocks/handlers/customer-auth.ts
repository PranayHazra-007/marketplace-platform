import { http, delay, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import type { AuthRequests } from '@/modules/customer/auth/contracts';
import { authenticate, CustomerAuthError, current, policy, demoCode } from '../data/customer-auth';
const base = env.apiBaseUrl + '/customer/auth/';
const paths = [
  'email/change',
  'register',
  'login',
  'logout',
  'session/refresh',
  'otp/request',
  'otp/verify',
  'email/request-code',
  'phone/request-code',
  'email/verify',
  'phone/verify',
  'forgot-password',
  'reset-password',
] satisfies (keyof AuthRequests)[];
async function respond(fn: () => unknown) {
  await delay(230);
  try {
    return HttpResponse.json((await fn()) as object, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof CustomerAuthError)
      return HttpResponse.json({ message: e.message }, { status: e.status });
    if (e instanceof ZodError)
      return HttpResponse.json({ message: 'Check the submitted fields.' }, { status: 422 });
    return HttpResponse.json(
      { message: 'Unable to complete the request. Try again later.' },
      { status: 503 },
    );
  }
}
export const customerAuthHandlers = [
  http.get(base + 'policy', () => respond(policy)),
  http.get(base + 'me', ({ request }) =>
    respond(() => current(request.headers.get('X-Demo-Session') ?? '')),
  ),
  ...paths.map((path) =>
    http.post(base + path, ({ request }) =>
      respond(async () => authenticate(path, await request.json())),
    ),
  ),
  ...(import.meta.env.DEV
    ? [http.get(base + 'demo-code/:id', ({ params }) => respond(() => demoCode(String(params.id))))]
    : []),
];
