import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import {
  categories,
  eventTypes,
  eventVariables,
  recipientTypes,
  variableDefs,
  zones,
} from '@/modules/admin/notifications/constants';
import { endpoints, eventInput, lists, type Action } from '@/modules/admin/notifications/schemas';
import { executeNotification, testRule } from '../data/notif-engine';
import {
  announcementDetail,
  deliveryDetail,
  inboxList,
  inboxUnread,
  notifQuery,
  notificationDetail,
  previewAudience,
  previewSegment,
  recipientSearch,
  ruleDetail,
  segmentDetail,
  templateDetail,
} from '../data/notif-query';
import { readNotifications, saveNotifications } from '../data/notif-store';

const base = env.apiBaseUrl + '/admin/';
async function serve(fn: () => unknown) {
  try {
    await delay(readNotifications().settings.latency);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid notification request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const read = (path: string, fn: (id: string, q: Record<string, string>) => unknown) =>
  http.get(base + path, ({ request, params }) =>
    serve(() => fn(String(params.id), query(request))),
  );
const post = (path: string, fn: (body: never, id: string) => unknown) =>
  http.post(base + path, ({ request, params }) =>
    serve(async () => fn((await request.json()) as never, String(params.id))),
  );
function config() {
  const s = readNotifications();
  return {
    settings: s.settings,
    categories,
    zones,
    recipientTypes,
    eventTypes,
    eventVariables,
    variables: variableDefs,
    templates: s.templates.map((t) => ({
      id: t.id,
      name: t.name,
      key: t.key,
      event: t.event,
      channels: t.channels,
      status: t.status,
      category: t.category,
      purpose: t.purpose,
      subject: t.subject,
      title: t.title,
      body: t.body,
      html: t.html,
      version: t.version,
    })),
    segments: s.segments.map((g) => ({
      id: g.id,
      name: g.name,
      recipientType: g.recipientType,
      type: g.type,
      status: g.status,
    })),
    rules: s.rules.map((r) => ({ id: r.id, name: r.name })),
  };
}
/** The test endpoint keeps its own record of the dry run. */
function runTest(body: unknown, id: string) {
  const s = readNotifications();
  const input =
    body && (body as { event?: unknown }).event
      ? eventInput.parse((body as { event: unknown }).event)
      : undefined;
  const result = testRule(s, id, input);
  saveNotifications(s);
  return result;
}

export const notificationHandlers = [
  // Fixed paths come before 'notifications/:id'.
  ...Object.entries(lists).map(([section, path]) => read(path, (_, q) => notifQuery(section, q))),
  read('notifications/rules/:id/executions', (id, q) =>
    notifQuery('executions', { ...q, ruleId: id }),
  ),
  read('notifications/announcements/:id', announcementDetail),
  read('notifications/templates/:id', templateDetail),
  read('notifications/rules/:id', ruleDetail),
  read('notifications/segments/:id', segmentDetail),
  read('notifications/deliveries/:id', deliveryDetail),
  read('notifications/inbox', (_, q) => inboxList(q)),
  read('notifications/inbox/unread-count', () => inboxUnread()),
  read('notifications/recipients', (_, q) =>
    recipientSearch(recipientTypes.find((t) => t === q.type) ?? 'Customer', q.search ?? ''),
  ),
  read('notifications/config', config),
  read('notifications/settings', config),
  read('notifications/:id', notificationDetail),
  post('notifications/audience/preview', (body) => previewAudience(body)),
  post('notifications/segments/preview', (body: never) => previewSegment(body)),
  post('notifications/rules/:id/test', (body, id) => runTest(body, id)),
  http.post(base + 'notifications/deliveries/:id/retry', ({ params }) =>
    serve(() =>
      executeNotification({ action: 'retry', ids: [String(params.id)], scope: 'delivery' }),
    ),
  ),
  http.patch(base + 'notifications/inbox/:id/read', ({ params }) =>
    serve(() => executeNotification({ action: 'inbox', id: String(params.id), op: 'read' })),
  ),
  http.post(base + 'notifications/inbox/read-all', () =>
    serve(() => executeNotification({ action: 'inbox', id: '', op: 'all' })),
  ),
  ...(Object.entries(endpoints) as [Action, [string, string]][]).flatMap(
    ([action, [method, path]]) => {
      const handle = ({ request, params }: { request: Request; params: Record<string, unknown> }) =>
        serve(async () =>
          executeNotification({
            ...((await request.json().catch(() => ({}))) as object),
            ...params,
            action,
          }),
        );
      const verb = method === 'POST' ? http.post : method === 'DELETE' ? http.delete : http.patch;
      const edit = (['save', 'announcement', 'template', 'rule', 'segment'] as Action[]).includes(
        action,
      );
      return [
        verb(base + path, handle as never),
        ...(edit ? [http.patch(base + path + '/:id', handle as never)] : []),
      ];
    },
  ),
];
