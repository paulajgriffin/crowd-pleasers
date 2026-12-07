/** GET /api/groceries — the next 14 days' dishes for the grocery list (design 6.11). */
import { Hono } from 'hono';
import type { AppEnv } from '../context';

export function groceriesRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/groceries', (c) => c.json(c.var.views().groceries(c.var.today)));
  return r;
}
