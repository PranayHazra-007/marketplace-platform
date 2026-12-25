import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { dashboardSections } from '@/modules/admin/dashboard/constants';
import { isValidRange, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { getDashboardData } from '../data/dashboard';

export const dashboardHandlers = dashboardSections.map((section, index) =>
  http.get(env.apiBaseUrl + '/admin/dashboard/' + section, async ({ request }) => {
    const { searchParams } = new URL(request.url);
    const range = { from: searchParams.get('from') ?? '', to: searchParams.get('to') ?? '' };
    await delay(270 + index * 22);
    if (!isValidRange(range) || range.to > todayKey()) {
      return HttpResponse.json(
        { message: 'Choose a valid date range ending today or earlier.' },
        { status: 400 },
      );
    }
    if (searchParams.get('scenario') === 'error') {
      return HttpResponse.json(
        { message: 'The dashboard service is temporarily unavailable.' },
        { status: 503 },
      );
    }
    const data =
      searchParams.get('scenario') === 'empty'
        ? null
        : (getDashboardData(range)?.[section] ?? null);
    return HttpResponse.json({ data });
  }),
);
