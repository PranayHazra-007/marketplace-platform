import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { simulationSchema } from '@/modules/admin/roles-permissions/schemas';
import { evaluateAccess } from '@/shared/access-control/utils/evaluate';
import * as actions from '../data/access-actions';
import * as query from '../data/access-query';
import { readAccess, readSession } from '../data/access-store';

const base = env.apiBaseUrl + '/admin/';

async function serve(fn: (actorId: string) => unknown) {
  try {
    await delay(120);
    // The actor always comes from the mock session, never from the request.
    const session = readSession();
    if (!session)
      return HttpResponse.json(
        { message: 'Your session has expired. Sign in again.' },
        { status: 401 },
      );
    return HttpResponse.json((await fn(session.userId)) as object);
  } catch (e) {
    if (e instanceof ZodError)
      return HttpResponse.json(
        {
          message: e.issues.map((i) => i.message).join(' '),
          field: String(e.issues[0]?.path[0] ?? ''),
        },
        { status: 422 },
      );
    const status = e instanceof actions.AccessError ? e.status : 500;
    return HttpResponse.json(
      { message: e instanceof Error ? e.message : 'The request failed.' },
      { status },
    );
  }
}
const params = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
const body = (request: Request) => request.json().catch(() => ({}));
const read = (
  path: string,
  fn: (f: Record<string, string>, id: string, actorId: string) => unknown,
) =>
  http.get(base + path, ({ request, params: p }) =>
    serve((actor) => fn(params(request), String(p.id ?? p.key), actor)),
  );
const write = (
  method: 'post' | 'patch' | 'put' | 'delete',
  path: string,
  fn: (actorId: string, id: string, input: unknown, search: Record<string, string>) => unknown,
) =>
  http[method](base + path, ({ request, params: p }) =>
    serve(async (actor) => fn(actor, String(p.id), await body(request), params(request))),
  );

export const accessHandlers = [
  read('auth/me/permissions', () => query.myAccess(readSession()!)),
  read('access/overview', query.overview),
  read('access/options', query.options),
  read('access/history', query.historyRows),
  read('access/history/:id', (_, id) => query.historyDetail(id)),
  write('post', 'access/simulate', (_, __, input) => {
    const request = simulationSchema.parse(input);
    return evaluateAccess(readAccess(), request);
  }),
  read('permissions', () => query.permissionUsage()),
  read('permissions/:key', (_, key) => query.permissionDetail(key)),
  read('roles', query.roleRows),
  write('post', 'roles', (actor, _, input) => actions.createRole(actor, input)),
  read('roles/:id', (_, id) => query.roleDetail(id)),
  write('patch', 'roles/:id', (actor, id, input) => actions.updateRole(actor, id, input)),
  write('delete', 'roles/:id', (actor, id, _, search) =>
    actions.deleteRole(actor, id, search.replacement),
  ),
  write('post', 'roles/:id/duplicate', (actor, id) => actions.duplicateRole(actor, id)),
  read('roles/:id/permissions', (_, id) => query.roleDetail(id).role.permissions),
  write('put', 'roles/:id/permissions', (actor, id, input) => {
    const { permissions, confirm, confirmHighPrivilege } = input as Record<string, unknown>;
    return actions.updateRole(actor, id, { permissions, confirm, confirmHighPrivilege });
  }),
  read('role-assignments', query.assignmentRows),
  write('post', 'role-assignments', (actor, _, input) => actions.assign(actor, input)),
  write('patch', 'role-assignments/:id', (actor, id, input) =>
    actions.updateAssignment(actor, id, input),
  ),
  write('delete', 'role-assignments/:id', (actor, id, _, search) =>
    actions.revokeAssignment(actor, id, search.confirm === '1'),
  ),
  read('users', query.userRows),
  write('post', 'users', (actor, _, input) => actions.createUser(actor, input)),
  read('users/:id', (_, id) => query.userDetail(id)),
  write('patch', 'users/:id', (actor, id, input) => actions.updateUser(actor, id, input)),
  write('patch', 'users/:id/status', (actor, id, input) => actions.setUserStatus(actor, id, input)),
  read('users/:id/effective-permissions', (_, id) => query.effectivePermissions(id)),
  read('access-policies', query.policyRows),
  write('post', 'access-policies', (actor, _, input) => actions.savePolicy(actor, input)),
  read('access-policies/:id', (_, id) => query.policyDetail(id)),
  write('patch', 'access-policies/:id', (actor, id, input) => actions.savePolicy(actor, input, id)),
  write('delete', 'access-policies/:id', (actor, id) => actions.archivePolicy(actor, id)),
];
