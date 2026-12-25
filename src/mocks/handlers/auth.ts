import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { loginSchema } from '@/modules/admin/auth/schemas/login';
import type { AdminUser } from '@/modules/admin/auth/types';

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
    if (
      !submitted.success ||
      submitted.data.email.toLowerCase() !== email.toLowerCase() ||
      submitted.data.password !== password
    ) {
      return HttpResponse.json(
        { message: 'The email or password you entered is incorrect.' },
        { status: 401 },
      );
    }
    const user: AdminUser = { name: 'Super Admin', email, role: 'SUPER_ADMIN', status: 'ACTIVE' };
    return HttpResponse.json(user);
  }),
  http.post(env.apiBaseUrl + '/admin/auth/logout', async () => {
    await delay(170);
    return HttpResponse.json({ success: true });
  }),
];
