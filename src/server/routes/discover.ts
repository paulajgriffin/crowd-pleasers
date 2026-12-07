/**
 * New recipes (design 6.9, section 5 Discover): "Not for us" with its Undo.
 * Their cards come with GET /api/ideas. Saving one is the dish form's link
 * preview and an ordinary POST /api/dishes with its link: a dish linking to it
 * is what makes it saved.
 */
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { feedItem } from '../db/schema';
import { notFound } from '../errors';

export function discoverRoutes() {
  const r = new Hono<AppEnv>();

  const setHidden = (hidden: boolean) =>
    r.on(hidden ? 'POST' : 'DELETE', '/new-recipes/:id/hide', (c) => {
      const { db, household } = c.var;
      const result = db
        .update(feedItem)
        .set({ hiddenAt: hidden ? c.var.now() : null })
        .where(and(eq(feedItem.householdId, household.id), eq(feedItem.id, c.req.param('id'))))
        .run();
      if (result.changes === 0) notFound('recipe');
      c.var.usage.record(hidden ? 'new_recipe_hidden' : 'new_recipe_shown', undefined, {
        itemId: c.req.param('id'),
      });
      return c.body(null, 204);
    });
  setHidden(true);
  setHidden(false);

  return r;
}
