/** GET /api/ideas — the Ideas shelves (design 6.9), built by the shared view. */
import { Hono } from 'hono';
import type { AppEnv } from '../context';

export function ideasRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/ideas', (c) => c.json(c.var.views().ideas(c.var.today)));
  return r;
}
