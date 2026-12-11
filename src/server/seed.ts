/**
 * Load the development dataset (src/shared/fixtures.ts, the same one the fake
 * Api uses) into a database, with dates relative to the household's today.
 * Fixture photos are downloaded once and stored like any upload; a photo that
 * cannot be fetched is skipped (the dish shows its placeholder instead).
 * Fixture site icons are downloaded the same way; a site whose icon cannot be
 * fetched gets no row, so the server looks it up itself at startup.
 * New recipes (Discover) are stored with their previews; the seed never reads
 * the real feeds (design section 10).
 */
import { eq } from 'drizzle-orm';
import { normalizeDishName } from '../shared/rules';
import { normalizeTagName } from '../shared/tags';
import { buildFixtures, fixtureSiteIconUrls } from '../shared/fixtures';
import type { HouseholdRow } from '../shared/types';
import type { Db } from './db/client';
import {
  cook,
  dayNote,
  dish,
  feedback,
  dishTag,
  feedItem,
  household,
  person,
  photo,
  site,
  tag,
} from './db/schema';
import { householdToday } from './household';
import type { PhotoStore } from './photos';
import { iconPng } from './site-icons';

export interface SeedOptions {
  /** Household to fill; created from the fixtures when absent. */
  household?: HouseholdRow;
  timezone: string;
  householdName: string;
  now?: Date;
  /**
   * Fixture photos and site icons: true (default) downloads them, false skips
   * them, or a function supplies each image (end-to-end tests use canned images).
   */
  photos?: boolean | ((url: string) => Promise<Uint8Array>);
  log?: (msg: string) => void;
}

export async function seed(db: Db, store: PhotoStore, opts: SeedOptions) {
  const log = opts.log ?? (() => {});
  const target: HouseholdRow = opts.household ?? {
    id: 'h-home',
    name: opts.householdName,
    timezone: opts.timezone,
  };
  const today = householdToday(target, opts.now);
  const rows = buildFixtures(today, { timezone: target.timezone, householdName: target.name });
  const hid = target.id;

  const fetched = new Map<string, Uint8Array>();
  const supply = typeof opts.photos === 'function' ? opts.photos : null;
  const iconUrls = rows.sites.map((s) => fixtureSiteIconUrls[s.host]!);
  if (opts.photos !== false) {
    const photoUrls = rows.photos.map((p) => p.sourceUrl).filter(Boolean) as string[];
    for (const url of new Set([...photoUrls, ...iconUrls])) {
      if (supply) {
        fetched.set(url, await supply(url));
        continue;
      }
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'crowd-pleasers-seed/1.0' },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        fetched.set(url, new Uint8Array(await res.arrayBuffer()));
      } catch (e) {
        log(`  skipped photo ${url}: ${(e as Error).message}`);
      }
    }
  }

  const keptPhotos = rows.photos.filter((p) => p.sourceUrl && fetched.has(p.sourceUrl));
  for (const p of keptPhotos) await store.save(p.id, fetched.get(p.sourceUrl!)!);

  const keptSites: typeof rows.sites = [];
  for (const s of rows.sites) {
    const bytes = fetched.get(fixtureSiteIconUrls[s.host]!);
    const png = bytes && s.iconId ? await iconPng(bytes) : null;
    if (!png) {
      if (bytes) log(`  skipped the icon of ${s.host}: not an image we can read`);
      continue;
    }
    await store.saveIcon(s.iconId!, png);
    keptSites.push(s);
  }

  db.transaction((tx) => {
    if (!opts.household) tx.insert(household).values(target).run();
    for (const p of rows.people) {
      tx.insert(person)
        .values({ ...p, householdId: hid })
        .run();
    }
    for (const d of rows.dishes) {
      tx.insert(dish)
        .values({ ...d, householdId: hid, nameKey: normalizeDishName(d.name) })
        .run();
    }
    // The fixtures' list of tags takes the place of the household's own (the
    // starter list a new household is given), so the dishes' tags point at it.
    tx.delete(tag).where(eq(tag.householdId, hid)).run();
    for (const t of rows.tags) {
      tx.insert(tag)
        .values({ ...t, householdId: hid, nameKey: normalizeTagName(t.name) })
        .run();
    }
    for (const dt of rows.dishTags) tx.insert(dishTag).values(dt).run();
    for (const c of rows.cooks) {
      tx.insert(cook)
        .values({ ...c, householdId: hid })
        .run();
    }
    for (const f of rows.feedback) {
      tx.insert(feedback).values(f).run();
    }
    for (const p of keptPhotos) {
      tx.insert(photo)
        .values({ ...p, householdId: hid })
        .run();
    }
    for (const s of keptSites) {
      tx.insert(site)
        .values({ ...s, householdId: hid })
        .run();
    }
    for (const f of rows.feedItems) {
      tx.insert(feedItem)
        .values({ ...f, householdId: hid })
        .run();
    }
    for (const n of rows.dayNotes) {
      tx.insert(dayNote)
        .values({ ...n, householdId: hid })
        .run();
    }
  });

  log(
    `Seeded ${rows.people.length} people, ${rows.dishes.length} dishes, ${rows.cooks.length} cooks, ` +
      `${rows.feedback.length} ratings and comments, ${keptPhotos.length} photos, ${keptSites.length} site icons, ${rows.feedItems.length} new recipes (today is ${today}).`,
  );
}
