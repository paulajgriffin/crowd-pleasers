/**
 * Test harness for the server (Phase 1). Each call gives a fresh app on its own
 * temporary data directory, a fixed clock, and row factories, so area tests
 * never depend on another area's routes.
 *
 *   const t = await createTestServer();               // empty household
 *   const t = await createTestServer({ seed: true });  // the fixtures (no photo files)
 *   const p = t.make.person({ name: 'Theo' });
 *   const res = await t.api('GET', '/bootstrap');      // { status, body }
 *   afterEach(() => t.cleanup());
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { nextPosition, normalizeDishName } from '../../src/shared/rules';
import type {
  CookRow,
  DishRow,
  FeedbackRow,
  FeedItemRow,
  HouseholdRow,
  PersonRow,
  PhotoRow,
} from '../../src/shared/types';
import { createApp } from '../../src/server/app';
import { openDb, type Db } from '../../src/server/db/client';
import { cook, dish, feedback, feedItem, person, photo } from '../../src/server/db/schema';
import { ensureHousehold } from '../../src/server/household';
import { createPhotoStore, type PhotoStore } from '../../src/server/photos';
import { seed as seedFixtures } from '../../src/server/seed';
import type { RequestTimingOptions } from '../../src/server/timing';

export interface TestServerOptions {
  /** Household time zone (default America/Los_Angeles). */
  timezone?: string;
  /** The household's "today" (default 2026-11-10); the clock is noon-ish there. */
  today?: string;
  /** Load src/shared/fixtures.ts (without downloading photos or site icons). */
  seed?: boolean;
  /**
   * The site icon search on dish saves. Default: finds nothing, without
   * touching the network.
   */
  findSiteIcon?: (link: string) => Promise<Buffer | null>;
  /** Request timing (src/server/timing.ts): a threshold, a timer and a log for the test to read. */
  timing?: RequestTimingOptions;
}

export interface ApiResult<T = unknown> {
  status: number;
  body: T;
}

/** A small real JPEG, for photo tests. `orientation` sets the EXIF rotation tag. */
export async function testJpeg(width = 64, height = 48, orientation?: number): Promise<Uint8Array> {
  let img = sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 90, b: 60 } },
  }).jpeg();
  if (orientation) img = img.withMetadata({ orientation });
  return new Uint8Array(await img.toBuffer());
}

export async function createTestServer(opts: TestServerOptions = {}) {
  const timezone = opts.timezone ?? 'America/Los_Angeles';
  const today = opts.today ?? '2026-11-10';
  const dataDir = mkdtempSync(join(tmpdir(), 'crowd-pleasers-test-'));
  const db: Db = openDb(join(dataDir, 'app.db'));
  const photos: PhotoStore = createPhotoStore(join(dataDir, 'photos'));

  // A clock fixed at 20:00 UTC on `today`: midday in the Americas, evening in
  // Europe, so "today" in the household zone is `today` for most zones. Tests
  // that need another moment set `t.clock.now`.
  const clock = { now: new Date(`${today}T20:00:00.000Z`) };

  let household: HouseholdRow;
  if (opts.seed) {
    await seedFixtures(db, photos, {
      timezone,
      householdName: 'Test household',
      now: clock.now,
      photos: false,
    });
    household = ensureHousehold(db, { name: 'unused', timezone });
  } else {
    household = ensureHousehold(db, { name: 'Test household', timezone });
  }

  const app = createApp({
    db,
    photos,
    clock: () => clock.now,
    findSiteIcon: opts.findSiteIcon ?? (async () => null),
    timing: opts.timing,
  });

  let seq = 0;
  const next = (prefix: string) => `${prefix}-t${++seq}`;
  const stamp = () => new Date(Date.parse('2026-01-01T00:00:00Z') + ++seq * 1000).toISOString();

  /** Row factories: insert directly, return the row (shared/types shape). */
  const make = {
    person(over: Partial<PersonRow> = {}): PersonRow {
      const row: PersonRow = {
        id: next('p'),
        householdId: household.id,
        name: `Person ${seq}`,
        notes: '',
        createdAt: stamp(),
        ...over,
      };
      db.insert(person).values(row).run();
      return row;
    },
    dish(over: Partial<DishRow> = {}): DishRow {
      const now = stamp();
      const row: DishRow = {
        id: next('d'),
        householdId: household.id,
        name: `Dish ${seq}`,
        linkUrl: null,
        cookbookTitle: null,
        cookbookPage: null,
        recipe: null,
        notes: null,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        tagsAssignedAt: null,
        ...over,
      };
      db.insert(dish)
        .values({ ...row, nameKey: normalizeDishName(row.name) })
        .run();
      return row;
    },
    /**
     * A cook; makes a dish too when `dishId` is not given. Date defaults to
     * today; it goes last on its day unless `position` is given.
     */
    cook(over: Partial<CookRow> = {}): CookRow {
      const date = over.date ?? today;
      const onDay = db.select({ position: cook.position }).from(cook).where(eq(cook.date, date));
      const row: CookRow = {
        id: next('c'),
        householdId: household.id,
        dishId: over.dishId ?? make.dish().id,
        date,
        position: nextPosition(onDay.all()),
        createdAt: stamp(),
        ...over,
      };
      db.insert(cook).values(row).run();
      return row;
    },
    feedback(over: Partial<FeedbackRow> & Pick<FeedbackRow, 'cookId' | 'personId'>): FeedbackRow {
      const row: FeedbackRow = {
        stars: null,
        comment: '',
        madeIt: false,
        updatedAt: stamp(),
        ...over,
      };
      db.insert(feedback).values(row).run();
      return row;
    },
    /**
     * A new recipe (design section 5, Discover): by default current, read, with
     * a recipe, published yesterday on Smitten Kitchen.
     */
    feedItem(over: Partial<FeedItemRow> = {}): FeedItemRow {
      const id = next('n');
      const published = new Date(Date.parse(`${today}T12:00:00.000Z`) - 86_400_000).toISOString();
      const row: FeedItemRow = {
        id,
        householdId: household.id,
        source: 'smitten-kitchen',
        url: `https://smittenkitchen.com/2026/11/${id}/`,
        feedTitle: `Recipe ${seq}`,
        feedImageUrl: null,
        publishedAt: published,
        firstSeenAt: published,
        checkedAt: published,
        hasRecipe: true,
        preview: { title: `Recipe ${seq}`, imageUrl: null },
        hiddenAt: null,
        ...over,
      };
      db.insert(feedItem).values(row).run();
      return row;
    },
    /** A photo row for a cook or a dish; `withFiles` also writes real JPEGs. */
    async photo(
      owner: { cookId: string } | { dishId: string },
      opts2: { withFiles?: boolean } = {},
    ): Promise<PhotoRow> {
      const row: PhotoRow = {
        id: next('ph'),
        householdId: household.id,
        cookId: 'cookId' in owner ? owner.cookId : null,
        dishId: 'dishId' in owner ? owner.dishId : null,
        sourceUrl: null,
        createdAt: stamp(),
      };
      if (opts2.withFiles !== false) await photos.save(row.id, await testJpeg());
      db.insert(photo).values(row).run();
      return row;
    },
  };

  /** Call the API with an optional JSON body, and request headers if any. */
  async function api<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<ApiResult<T>> {
    const res = await app.request(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
  }

  /** Upload a photo as multipart field `file`. */
  async function upload<T = unknown>(
    method: 'POST' | 'PUT',
    path: string,
    image: Uint8Array,
    headers: Record<string, string> = {},
  ): Promise<ApiResult<T>> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), 'photo.jpg');
    const res = await app.request(`/api${path}`, { method, body: form, headers });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
  }

  return {
    app,
    db,
    photos,
    household,
    dataDir,
    clock,
    today,
    make,
    api,
    upload,
    /** Does the photo's file pair exist on disk? */
    photoFilesExist: async (id: string) => {
      const { existsSync } = await import('node:fs');
      return (
        existsSync(join(photos.dir, `${id}.jpg`)) && existsSync(join(photos.dir, `${id}-thumb.jpg`))
      );
    },
    cleanup: () => {
      db.$client.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export type TestServer = Awaited<ReturnType<typeof createTestServer>>;
