/**
 * What every route handler can use, set up per request by app.ts:
 *
 *   const { db, photos, household, today } = c.var;
 *   const views = c.var.views();   // createViews over the household's current rows
 *   c.var.usage.record('cook_added', { cookId, dishId, planDate });   // after a change
 *
 * Routes never compute "today" themselves and never read another household's rows.
 */
import type { Hono } from 'hono';
import type { HouseholdRow, IsoDate } from '../shared/types';
import type { Views } from '../shared/views';
import type { Db } from './db/client';
import type { PhotoStore } from './photos';
import type { Usage } from './usage';

export interface AppVariables {
  db: Db;
  photos: PhotoStore;
  household: HouseholdRow;
  /** Today in the household's time zone. */
  today: IsoDate;
  /** Current time as an ISO timestamp, for created_at / updated_at. */
  now: () => string;
  /** New row id. */
  newId: () => string;
  /** Build views from the household's rows as they are now (call again after writing). */
  views: () => Views;
  /** The usage log, as this request sees it (usage.ts): `usage.record(name, about, detail)`. */
  usage: Usage;
  /** Replaces the site icon search (site-icons.ts) in tests; unset in the app. */
  findSiteIcon?: (link: string) => Promise<Buffer | null>;
}

export type AppEnv = { Variables: AppVariables };

/** Each area's routes are a sub-app mounted under /api. */
export type AreaRoutes = Hono<AppEnv>;
