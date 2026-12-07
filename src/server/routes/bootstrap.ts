/**
 * GET /api/bootstrap — household, today, people. Core; owned by the orchestrator.
 *
 * Every page load asks for this before anything else, so it is also where a
 * browser is given its device cookie (design section 5, Usage log). Only a
 * request from the app's own pages is: see `touchDevice` in ../usage.
 */
import { Hono } from 'hono';
import type { AppEnv } from '../context';

export function bootstrapRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/bootstrap', (c) => {
    c.var.usage.touchDevice();
    return c.json(c.var.views().bootstrap(c.var.today));
  });
  return r;
}
