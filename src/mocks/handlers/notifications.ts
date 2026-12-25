import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { notificationData } from '../data/notifications';

export const notificationHandlers = [
  http.get(env.apiBaseUrl + '/admin/notifications', async () => {
    await delay(230);
    return HttpResponse.json(notificationData);
  }),
];
