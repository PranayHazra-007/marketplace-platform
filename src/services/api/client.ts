import { env } from '@/config/env';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly field?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(env.apiBaseUrl + path, { ...init, headers, credentials: 'same-origin' });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError('Unable to reach the service. Check your connection and try again.', 0);
  }

  const payload: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json().catch(() => undefined)
    : undefined;

  if (!response.ok) {
    const message =
      typeof payload === 'object' &&
      payload &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : 'The request could not be completed.';
    const field =
      payload &&
      typeof payload === 'object' &&
      'field' in payload &&
      typeof payload.field === 'string'
        ? payload.field
        : undefined;
    throw new ApiError(message, response.status, field);
  }

  if (payload === undefined)
    throw new ApiError('The service returned an unexpected response.', response.status);
  return payload as T;
}
