import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { loginSchema } from '@/modules/admin/auth/schemas/login';
import type { AdminUser } from '@/modules/admin/auth/types';
import { groupValues } from '@/shared/configuration/store';
import { myAccess } from '../data/access-query';
import { bootstrapUserId, endSession, readAccess, startSession } from '../data/access-store';

const attemptsKey = 'commerce-admin-login-attempts';

/** Development only: sign in as a synthetic admin to try restricted roles. No password exists for these. */
function demoHandlers() {
  return [
    http.get(env.apiBaseUrl + '/admin/auth/demo-users', () => {
      const store = readAccess();
      return HttpResponse.json(
        store.users
          .filter((u) => u.id !== bootstrapUserId)
          .map((u) => ({
            id: u.id,
            name: u.name,
            status: u.status,
            roles: myAccess({ userId: u.id, expiresAt: '' }).roles.map((r) => r.name),
          })),
      );
    }),
    http.post(env.apiBaseUrl + '/admin/auth/demo-login', async ({ request }) => {
      const { userId } = (await request.json()) as { userId?: string };
      const found = readAccess().users.find((u) => u.id === userId);
      if (!found) return HttpResponse.json({ message: 'Unknown demo admin.' }, { status: 404 });
      if (found.status !== 'ACTIVE')
        return HttpResponse.json(
          { message: `This account is ${found.status.toLowerCase()} and cannot sign in.` },
          { status: 403 },
        );
      startSession(found.id);
      const user: AdminUser = {
        id: found.id,
        name: found.name,
        email: found.email,
        role: 'ADMIN',
        status: 'ACTIVE',
      };
      return HttpResponse.json(user);
    }),
  ];
}

export const authHandlers = [
  http.post(env.apiBaseUrl + '/admin/auth/login', async ({ request }) => {
    await delay(480);
    const submitted = loginSchema.safeParse(await request.json().catch(() => undefined));
    const email = import.meta.env.VITE_SUPER_ADMIN_EMAIL?.trim();
    const password = import.meta.env.VITE_SUPER_ADMIN_PASSWORD;
    if (!email || !password) {
      return HttpResponse.json(
        { message: 'The demo credentials are missing from the local environment.' },
        { status: 503 },
      );
    }
    // Simulated lockout. It counts every failed sign-in in this browser.
    const { maxAttempts, lockMinutes } = groupValues('security');
    const tries = JSON.parse(localStorage.getItem(attemptsKey) ?? '{"count":0,"until":0}') as {
      count: number;
      until: number;
    };
    if (tries.until > Date.now())
      return HttpResponse.json(
        { message: 'Too many failed attempts. Try again later.' },
        { status: 429 },
      );
    if (
      !submitted.success ||
      submitted.data.email.toLowerCase() !== email.toLowerCase() ||
      submitted.data.password !== password
    ) {
      const count = tries.count + 1;
      const locked = count >= Number(maxAttempts);
      localStorage.setItem(
        attemptsKey,
        JSON.stringify({
          count: locked ? 0 : count,
          until: locked ? Date.now() + Number(lockMinutes) * 60_000 : 0,
        }),
      );
      return HttpResponse.json(
        { message: 'The email or password you entered is incorrect.' },
        { status: 401 },
      );
    }
    localStorage.removeItem(attemptsKey);
    startSession(bootstrapUserId);
    const user: AdminUser = {
      id: bootstrapUserId,
      name: 'Super Admin',
      email,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    };
    return HttpResponse.json(user);
  }),
  ...(import.meta.env.DEV ? demoHandlers() : []),
  http.post(env.apiBaseUrl + '/admin/auth/logout', async () => {
    await delay(170);
    endSession();
    return HttpResponse.json({ success: true });
  }),
];
