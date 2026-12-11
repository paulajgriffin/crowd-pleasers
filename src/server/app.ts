/**
 * The whole server as a Hono app: /api/*, /photos/*, and (in production) the
 * built client with a single-page-app fallback. Tests build it with a
 * temporary data directory and call `app.request()`.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type MiddlewareHandler } from 'hono';
import type { AppEnv } from './context';
import type { Db } from './db/client';
import { viewsFor } from './db/rows';
import { household as householdTable } from './db/schema';
import { errorResponse, handleError } from './errors';
import { householdToday } from './household';
import type { PhotoStore } from './photos';
import { bodySizeLimit, refuseDotSegments, sameOriginWrites } from './request-guards';
import { responseHeaders } from './response-headers';
import { bootstrapRoutes } from './routes/bootstrap';
import { calendarFeedRoutes, calendarRoutes } from './routes/calendar';
import { discoverRoutes } from './routes/discover';
import { dishesRoutes } from './routes/dishes';
import { groceriesRoutes } from './routes/groceries';
import { ideasRoutes } from './routes/ideas';
import { internalRoutes } from './routes/internal';
import { peopleRoutes } from './routes/people';
import { planRoutes } from './routes/plan';
import { ratingRoutes } from './routes/rating';
import { suggestionsRoutes } from './routes/suggestions';
import { tagsRoutes } from './routes/tags';
import { usageRoutes } from './routes/usage';
import { testingRoutes } from './testing';
import { requestTiming, type RequestTimingOptions } from './timing';
import { createUsageLog, usageFor } from './usage';

export interface AppDeps {
  db: Db;
  photos: PhotoStore;
  /** The clock; tests pass a fixed one. */
  clock?: () => Date;
  /** Built client to serve, if any (production). */
  clientDir?: string | null;
  /** End-to-end test support (testing.ts). Never in production. */
  testing?: boolean;
  /** How a site's icon is found (site-icons.ts); tests replace it. */
  findSiteIcon?: (link: string) => Promise<Buffer | null>;
  /** The build, for the usage log: the git commit it was made from (config.ts). */
  appVersion?: string;
  /** Request timing (timing.ts): the slow line's threshold; tests pass a timer and a log. */
  timing?: RequestTimingOptions;
}

/** Photos (`<id>.jpg`, `<id>-thumb.jpg`) and site icons (`<id>.png`). */
const PHOTO_FILE = /^[A-Za-z0-9_-]+((-thumb)?\.jpg|\.png)$/;

export function createApp({
  db,
  photos,
  clock = () => new Date(),
  clientDir,
  testing = false,
  findSiteIcon,
  appVersion = 'dev',
  timing,
}: AppDeps) {
  const app = new Hono<AppEnv>();
  app.onError(handleError);
  // Around everything, so the time is the whole of the server's share (design
  // section 9, Request timing).
  app.use('*', requestTiming(timing));
  // On every response, refusals included (design section 9, Response headers).
  app.use('*', responseHeaders);
  // Before anything else (design section 9, Requests the server refuses).
  app.use('*', refuseDotSegments);

  // The usage log (design section 5): one for the app, so its events never share a time.
  const usageLog = createUsageLog({ db, clock, appVersion });

  // What every route handler can use (context.ts).
  const context: MiddlewareHandler<AppEnv> = async (c, next) => {
    const household = db.select().from(householdTable).limit(1).get();
    if (!household) return errorResponse(c, 'not_found', 'No household is set up yet.');
    c.set('db', db);
    c.set('photos', photos);
    c.set('household', household);
    c.set('today', householdToday(household, clock()));
    c.set('now', () => clock().toISOString());
    c.set('newId', () => randomUUID());
    c.set('views', () => viewsFor(db, household));
    c.set('usage', usageFor(usageLog, c, household));
    if (findSiteIcon) c.set('findSiteIcon', findSiteIcon);
    await next();
  };

  // ---------------------------------------------------------------- API
  const api = new Hono<AppEnv>();
  api.use('*', sameOriginWrites);
  // Before the size limit, so a change refused for its size is in the usage log too.
  api.use('*', context);
  api.use('*', bodySizeLimit);

  // Each area is one file; Phase 2 agents each own one.
  api.route('/', bootstrapRoutes()); // core
  api.route('/', peopleRoutes()); // A1
  api.route('/', dishesRoutes()); // A1
  api.route('/', tagsRoutes()); // Tags (design section 5)
  api.route('/', planRoutes()); // A2
  api.route('/', ratingRoutes()); // A3
  api.route('/', ideasRoutes()); // Ideas (design 6.9)
  api.route('/', suggestionsRoutes()); // Suggested dishes (design section 5)
  api.route('/', discoverRoutes()); // Discover (design 6.9)
  api.route('/', groceriesRoutes()); // Groceries (design 6.11)
  api.route('/', calendarRoutes()); // Calendar feed (design section 5)
  api.route('/', usageRoutes()); // Usage log (design section 5)
  api.route('/', internalRoutes()); // Internal pages: the usage dashboards (design 6.13)
  if (testing) api.route('/', testingRoutes());
  api.all('*', (c) => errorResponse(c, 'not_found', 'No such API route.'));
  app.route('/api', api);

  // ------------------------------------------------------ Calendar feed
  // Outside /api and outside Cloudflare Access: the token in the path is the gate.
  const calendar = new Hono<AppEnv>();
  calendar.use('*', context);
  calendar.route('/', calendarFeedRoutes());
  app.route('/calendar', calendar);
  app.all('/calendar/*', (c) => c.notFound());

  // ------------------------------------------------------------- Photos
  app.get('/photos/:file', async (c, next) => {
    if (!PHOTO_FILE.test(c.req.param('file'))) return c.notFound();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    await next();
  });
  app.use(
    '/photos/*',
    serveStatic({ root: photos.dir, rewriteRequestPath: (p) => p.replace(/^\/photos/, '') }),
  );
  app.get('/photos/*', (c) => c.notFound());

  // ------------------------------------------------------------- Client
  if (clientDir && existsSync(join(clientDir, 'index.html'))) {
    // Hashed build files never change, so they keep for a year; only once found.
    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
    });
    app.use('*', serveStatic({ root: clientDir }));
    // A missing build file (an old build's, say) is a 404, never the app shell.
    app.get('/assets/*', (c) => c.notFound());
    // Any other GET is a client route (/, /dishes/…): hand back the app shell.
    app.get('*', serveStatic({ root: clientDir, path: 'index.html' }));
  }

  return app;
}

export type App = ReturnType<typeof createApp>;
