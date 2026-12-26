import { http, delay, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { current } from '../data/customer-auth';
import { customerData, saveCustomers } from '../data/customers';
import { homepage } from '../data/home';
import { newsletter } from '@/modules/customer/home/model';
const base = env.apiBaseUrl + '/storefront/';
const unavailable = () =>
  HttpResponse.json({ message: 'Please try again later.' }, { status: 503 });
function identity(request: Request) {
  const ticket = request.headers.get('X-Demo-Session');
  if (ticket)
    try {
      return current(ticket);
    } catch {
      return undefined;
    }
}
export const homeHandlers = [
  http.get(base + 'home', async ({ request }) => {
    await delay(130);
    try {
      const params = new URL(request.url).searchParams;
      const session = identity(request);
      const history =
        request.headers.has('X-Demo-Session') && !session ? [] : params.getAll('view').slice(0, 20);
      return HttpResponse.json(
        await homepage(session?.id, history, params.get('device') === 'mobile'),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    } catch {
      return unavailable();
    }
  }),
  http.post(base + 'newsletter/subscribe', async ({ request }) => {
    await delay(250);
    try {
      const result = newsletter.safeParse(await request.json());
      if (!result.success)
        return HttpResponse.json({ message: 'Check your email and consent.' }, { status: 422 });
      const { email } = result.data,
        key = 'storefront-newsletter-v1',
        entries: string[] = JSON.parse(localStorage.getItem(key) || '[]');
      const { state, customers } = customerData();
      if (!state.settings.promotions)
        return HttpResponse.json(
          { message: 'Subscriptions are currently closed.' },
          { status: 403 },
        );
      const session = identity(request),
        self =
          session?.email.toLowerCase() === email && session.emailCheck === 'Verified'
            ? customers.get(session.id)
            : undefined;
      if (self?.marketing || entries.includes(email))
        return HttpResponse.json({ message: 'This email is already subscribed.' }, { status: 409 });
      if (self) {
        const copy = structuredClone(state);
        copy.customers[self.id] = {
          ...self,
          marketing: true,
          consent: true,
          updatedAt: new Date().toISOString(),
        };
        saveCustomers(copy);
      } else localStorage.setItem(key, JSON.stringify([...entries, email]));
      return HttpResponse.json({ subscribed: true });
    } catch {
      return unavailable();
    }
  }),
];
