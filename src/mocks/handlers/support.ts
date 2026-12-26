import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { executeSupport } from '../data/support-actions';
import * as query from '../data/support-query';
import { references } from '../data/support-refs';

const base = env.apiBaseUrl + '/admin/support/';
async function serve(fn: () => unknown) {
  try {
    await delay(150);
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => i.message).join(' ')
        : e instanceof Error
          ? e.message
          : 'Invalid support request';
    return HttpResponse.json({ message }, { status: message.endsWith('not found.') ? 404 : 422 });
  }
}
const filters = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const read = (path: string, fn: (f: Record<string, string>, id: string) => unknown) =>
  http.get(base + path, ({ request, params }) =>
    serve(() => fn(filters(request), String(params.id))),
  );
/** Route parameters and the fixed action override the body. `allowed` limits the actions a body may name. */
const write = (method: 'post' | 'patch', path: string, fixed: object = {}, allowed?: string[]) =>
  http[method](base + path, ({ request, params }) =>
    serve(async () => {
      const command = { ...((await request.json()) as { action?: string }), ...fixed, ...params };
      if (allowed && !allowed.includes(command.action ?? ''))
        throw new Error('This action is not available here.');
      return executeSupport(command);
    }),
  );
const post = (path: string, action: string) => write('post', path, { action });

export const supportHandlers = [
  read('dashboard', query.dashboard),
  read('tickets', (f) => query.ticketRows(f)),
  read('tickets/:id', (_, id) => query.ticketDetail(id)),
  read('options', query.options),
  read('references', references),
  read('agents', query.agentRows),
  read('agents/:id', (_, id) => query.agentDetail(id)),
  read('sla-policies', query.policies),
  read('escalations', query.escalationRows),
  read('articles', query.articleRows),
  read('articles/:id', (_, id) => query.article(id)),
  read('templates', query.templates),
  read('satisfaction', query.satisfactionRows),
  read('reports', query.report),
  read('settings', query.settings),

  // Fixed paths come before 'tickets/:id'.
  post('tickets/merge', 'merge'),
  post('tickets/bulk', 'bulk'),
  post('tickets', 'create'),
  write('patch', 'tickets/:id', {}, ['update', 'priority', 'status', 'archive', 'decision']),
  post('tickets/:id/assign', 'assign'),
  post('tickets/:id/reply', 'reply'),
  post('tickets/:id/notes', 'note'),
  post('tickets/:id/escalate', 'escalate'),
  post('tickets/:id/resolve', 'resolve'),
  post('tickets/:id/reopen', 'reopen'),
  post('tickets/:id/close', 'close'),
  write('patch', 'agents/:id', {}, ['agent']),
  post('agents/:id/transfer', 'transfer'),
  post('sla-policies', 'policy'),
  write('patch', 'sla-policies/:id', { action: 'policy' }),
  post('escalations/run-rules', 'runRules'),
  write('patch', 'escalations/:id', { action: 'escalation' }),
  post('articles', 'article'),
  write('patch', 'articles/:id', {}, ['article', 'articleStatus']),
  post('templates', 'template'),
  write('patch', 'templates/:id', { action: 'template' }),
  write('patch', 'settings', { action: 'settings' }),
];
