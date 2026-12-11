/**
 * The one way the http Api talks to the server. Area files call `request` (JSON)
 * or `upload` (a photo as multipart field `file`).
 *
 * Error responses in the contract's format become `ApiError(code, message)`, so
 * screens show the server's message exactly as they show the fake's. Anything
 * else (network down, 5xx) becomes a plain Error with a generic message.
 *
 * Every request, uploads included, also says where it comes from, for the usage
 * log (design section 5): the picked person, the layout and the screen as
 * `usage-context.ts` has them, and the action id when a call is given one.
 */
import { ErrorBody } from '../../../shared/types';
import { ApiError } from '../errors';
import { usageHeaders } from '../usage-context';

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

export interface RequestOptions {
  /** Joins this request's change to what was pressed (design section 5, Action id). */
  actionId?: string;
  /** Let the request outlive the page (a report sent as the page is hidden). */
  keepalive?: boolean;
}

export function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  return send<T>(`/api${path}`, {
    method,
    headers: {
      ...usageHeaders(options.actionId),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...(options.keepalive ? { keepalive: true } : {}),
  });
}

export function upload<T>(method: 'POST' | 'PUT', path: string, file: Blob): Promise<T> {
  const form = new FormData();
  form.append('file', file, 'photo.jpg');
  return send<T>(`/api${path}`, { method, headers: usageHeaders(), body: form });
}

/** `?a=1&b=2`, skipping undefined values; a list repeats its name (`?tag=a&tag=b`). */
export function query(params: Record<string, string | readonly string[] | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string') {
      if (v !== '') q.set(k, v);
    } else {
      for (const item of v ?? []) q.append(k, item);
    }
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Placeholder for methods a Phase 2 agent has not built yet. */
export function notBuilt(name: string): never {
  throw new Error(`${name} is not built yet on the server (Phase 2).`);
}
