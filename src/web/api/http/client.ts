/**
 * The one way the http Api talks to the server. Area files call `request` (JSON)
 * or `upload` (a photo as multipart field `file`).
 *
 * Error responses in the contract's format become `ApiError(code, message)`, so
 * screens show the server's message exactly as they show the fake's. Anything
 * else (network down, 5xx) becomes a plain Error with a generic message.
 */
import { ErrorBody } from '../../../shared/types';
import { ApiError } from '../errors';

async function toError(res: Response): Promise<Error> {
  try {
    const parsed = ErrorBody.safeParse(await res.json());
    if (parsed.success) return new ApiError(parsed.data.error.code, parsed.data.error.message);
  } catch {
    // Not JSON: fall through.
  }
  return new Error(`Server error ${res.status}`);
}

async function send<T>(input: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, { credentials: 'same-origin', ...init });
  } catch {
    throw new Error('Could not reach the server. Check your connection.');
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  return send<T>(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function upload<T>(method: 'POST' | 'PUT', path: string, file: Blob): Promise<T> {
  const form = new FormData();
  form.append('file', file, 'photo.jpg');
  return send<T>(`/api${path}`, { method, body: form });
}

/** `?a=1&b=2`, skipping undefined values. */
export function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Placeholder for methods a Phase 2 agent has not built yet. */
export function notBuilt(name: string): never {
  throw new Error(`${name} is not built yet on the server (Phase 2).`);
}
