/**
 * POST /api/usage — what happened on the device, for the usage log (design
 * section 5, Usage log), a few events at a time. The server cannot see a
 * screen being opened or a grocery line being ticked, so the page reports it.
 *
 * Each event is dated by the server: the moment the batch arrived, less how
 * long ago the page says it happened. An event that fails the contract is
 * dropped and the rest of its batch are kept. Answers 204 with nothing.
 */
import { Hono } from 'hono';
import { UsageReport } from '../../shared/types';
import type { AppEnv } from '../context';
import { jsonBody } from '../errors';

export function usageRoutes() {
  const r = new Hono<AppEnv>();
  r.post('/usage', async (c) => {
    c.var.usage.report(await jsonBody(c, UsageReport));
    return c.body(null, 204);
  });
  return r;
}
