/**
 * One error format for every route (src/shared/types.ts ErrorBody):
 *   { "error": { "code": "not_found" | "invalid" | "conflict" | "rule", "message": "…" } }
 * Messages are written for people; the client shows them as they are.
 */
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { z } from 'zod';
import type { RuleCheck } from '../shared/rules';
import { errorStatus, type ErrorBody, type ErrorCode } from '../shared/types';
import { recordRefusal } from './usage';

export class HttpError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'HttpError';
    this.code = code;
  }
}

export const notFound = (what: string): never => {
  throw new HttpError('not_found', `That ${what} no longer exists.`);
};

/** Throw if a rule from src/shared/rules.ts refuses. */
export function enforce(check: RuleCheck): void {
  if (!check.ok) throw new HttpError(check.code, check.message);
}

/** Validate a value against a contract schema or throw `invalid`. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError('invalid', result.error.issues[0]?.message ?? 'Invalid request.');
  }
  return result.data;
}

/** Read and validate a JSON body. */
export async function jsonBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError('invalid', 'Expected a JSON body.');
  }
  return parse(schema, body);
}

/** A refused change is also noted in the usage log (design section 5, Usage log). */
export function errorResponse(c: Context, code: ErrorCode, message: string) {
  recordRefusal(c, code);
  const body: ErrorBody = { error: { code, message } };
  return c.json(body, errorStatus[code] as ContentfulStatusCode);
}

/** Hono onError: known errors keep their code; SQLite constraint failures become `conflict`. */
export function handleError(err: Error, c: Context) {
  if (err instanceof HttpError) return errorResponse(c, err.code, err.message);
  const sqliteCode = (err as { code?: string }).code;
  if (sqliteCode === 'SQLITE_CONSTRAINT_UNIQUE' || sqliteCode === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
    return errorResponse(c, 'conflict', 'That already exists.');
  }
  console.error(err);
  return c.json(
    { error: { code: 'internal', message: 'Something went wrong on the server.' } },
    500,
  );
}

/** For routes not built yet (Phase 2 fills these in). */
export function notImplemented(c: Context) {
  return c.json(
    {
      error: {
        code: 'not_implemented',
        message: `${c.req.method} ${c.req.path} is not built yet.`,
      },
    },
    501,
  );
}
