/**
 * GET /api/suggestions — the dishes most likely to be cooked next, for the
 * desktop Plan's recipe box (design section 5, Suggestions), built by the
 * shared view. Worked out from the rows on every request; nothing is stored.
 */
import { Hono } from 'hono';
import type { AppEnv } from '../context';

export function suggestionsRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/suggestions', (c) => c.json(c.var.views().suggestions(c.var.today)));
  return r;
}
