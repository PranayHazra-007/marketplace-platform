import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import * as settings from '../data/settings-actions';
import * as audit from '../data/audit-query';
import { readSession } from '../data/access-store';

const base = env.apiBaseUrl + '/admin/';

async function serve(fn: () => unknown) {
  try {
    await delay(100);
    if (!readSession())
      return HttpResponse.json(
        { message: 'Your session has expired. Sign in again.' },
        { status: 401 },
      );
    return HttpResponse.json((await fn()) as object);
  } catch (e) {
    if (e instanceof ZodError)
      return HttpResponse.json(
        {
          message: e.issues.map((i) => `${String(i.path.at(-1) ?? '')}: ${i.message}`).join('; '),
          field: String(e.issues[0]?.path.at(-1) ?? ''),
        },
        { status: 422 },
      );
    const status = (e as { status?: number }).status ?? 500;
    return HttpResponse.json(
      { message: e instanceof Error ? e.message : 'The request failed.' },
      { status },
    );
  }
}
type Info = { request: Request; params: Record<string, unknown> };
const body = (request: Request) => request.json().catch(() => ({}));
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const get = (path: string, fn: (id: string, q: Record<string, string>) => unknown) =>
  http.get(base + path, ({ request, params }: Info) =>
    serve(() => fn(String(params.id), query(request))),
  );
const send = (
  method: 'post' | 'patch',
  path: string,
  fn: (id: string, input: Record<string, unknown>) => unknown,
) =>
  http[method](base + path, ({ request, params }: Info) =>
    serve(async () => fn(String(params.id), (await body(request)) as Record<string, unknown>)),
  );

// Specific paths come before `settings/:id`.
export const settingsHandlers = [
  get('settings', settings.allGroups),
  get('settings/tax/rules', settings.taxRules),
  send('post', 'settings/tax/rules', (_, input) => settings.saveTaxRule(input)),
  send('patch', 'settings/tax/rules/:id', (id, input) => settings.saveTaxRule(input, id)),
  get('settings/integrations/list', settings.integrations),
  send('patch', 'settings/integrations/:id', (id, input) =>
    settings.updateIntegration(id, { enabled: input.enabled as boolean }),
  ),
  send('post', 'settings/integrations/:id/test', (id) => settings.updateIntegration(id, 'test')),
  get('settings/legal/policies', settings.legal),
  send('patch', 'settings/legal/policies', (_, input) => settings.linkPolicy(input)),
  get('settings/system-information', settings.systemInformation),
  get('settings/backup/datasets', settings.available),
  send('post', 'settings/backup/export', (_, input) => settings.exportBackup(input)),
  send('post', 'settings/backup/preview', (_, input) => settings.previewRestore(input)),
  send('post', 'settings/backup/restore', (_, input) => settings.restore(input)),
  get('settings/:id', (id) => settings.getGroup(id)),
  get('settings/:id/history', (id) => settings.history(id)),
  send('patch', 'settings/:id', (id, input) => settings.patchGroup(id, input)),
  send('post', 'settings/:id/reset', (id, input) => settings.resetGroup(id, input)),

  get('audit/overview', audit.overview),
  get('audit/events', (_, q) => audit.listEvents(q)),
  get('audit/events/:id', (id) => audit.eventDetail(id)),
  ...['authentication', 'access-control', 'financial', 'configuration', 'system'].map((category) =>
    get('audit/' + category, (_, q) => audit.listEvents({ ...q, category })),
  ),
  get('audit/exports', audit.exports),
  send('post', 'audit/exports', (_, input) => audit.createExport(input)),
  get('audit/exports/:id', (id) => audit.exportDetail(id)),
];
