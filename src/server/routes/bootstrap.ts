/** GET /api/bootstrap — household, today, people. Core; owned by the orchestrator. */
import { Hono } from 'hono';
import type { AppEnv } from '../context';

export function bootstrapRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/bootstrap', (c) => c.json(c.var.views().bootstrap(c.var.today)));
  return r;
}
