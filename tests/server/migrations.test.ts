/**
 * Data migrations: each migration file run, in order, on a database holding
 * rows written before it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { recipeToText } from '../../src/shared/recipe';
import { normalizeTagName, starterTagRows } from '../../src/shared/tags';
import { Recipe } from '../../src/shared/types';

const migration = (name: string) =>
  readFileSync(new URL(`../../src/server/db/migrations/${name}.sql`, import.meta.url), 'utf8');

function run(db: Database.Database, name: string) {
  for (const statement of migration(name).split('--> statement-breakpoint')) {
    if (statement.trim()) db.exec(statement);
  }
}

describe('recipe text becomes JSON-LD (0001, 0002)', () => {
  it('keeps old recipe text as free-text instructions, shown exactly as before', () => {
    const db = new Database(':memory:');
    run(db, '0000_init');
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    const insert = db.prepare(
      `INSERT INTO dish (id, household_id, name, name_key, recipe_text, created_at, updated_at)
       VALUES (?, 'h', ?, ?, ?, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')`,
    );
    const written = 'Marinate overnight.\nAt least 1 hour.\n\nGrill 5–6 minutes a side.';
    insert.run('d1', 'Chicken', 'chicken', `\n  ${written}\n\t`);
    insert.run('d2', 'Toast', 'toast', null);
    insert.run('d3', 'Soup', 'soup', ' \n ');

    run(db, '0001_recipe_json');
    run(db, '0002_drop_recipe_text');

    const rows = db.prepare('SELECT id, recipe FROM dish ORDER BY id').all() as {
      id: string;
      recipe: string | null;
    }[];
    expect(rows.map((r) => [r.id, r.recipe === null])).toEqual([
      ['d1', false],
      ['d2', true],
      ['d3', true],
    ]);
    const recipe = Recipe.parse(JSON.parse(rows[0]!.recipe!));
    expect(recipe).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeInstructions: written,
    });
    expect(recipeToText(recipe)).toBe(written);

    const columns = db.prepare('PRAGMA table_info(dish)').all() as { name: string }[];
    expect(columns.map((c) => c.name)).not.toContain('recipe_text');
  });
});

describe('the usage log (0010)', () => {
  /** Every migration file, in order. */
  const all = readdirSync(new URL('../../src/server/db/migrations/', import.meta.url))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => f.replace(/\.sql$/, ''));

  it('adds device and usage_event beside the rows already there, and touches no other table', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    const before = all.filter((name) => name < '0010');
    expect(all.filter((name) => name.startsWith('0010'))).toEqual(['0010_usage_log']);
    for (const name of before) run(db, name);
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    db.prepare(
      `INSERT INTO person (id, household_id, name, notes, created_at)
       VALUES ('p', 'h', 'Penny', '', '2026-11-01T00:00:00Z')`,
    ).run();
    const tables = () =>
      db
        .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all() as { name: string; sql: string }[];
    const earlier = tables();

    run(db, '0010_usage_log');

    // Entered-by lives only in the log: no existing table gains a column.
    expect(tables().filter((t) => !['device', 'usage_event'].includes(t.name))).toEqual(earlier);
    expect(db.prepare('SELECT name FROM person').pluck().all()).toEqual(['Penny']);

    const columns = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string }[]).map(
        (c) => `${c.name} ${c.type}`,
      );
    expect(columns('device')).toEqual([
      'id TEXT',
      'household_id TEXT',
      'first_seen_at TEXT',
      'last_seen_at TEXT',
      'user_agent TEXT',
    ]);
    expect(columns('usage_event')).toEqual([
      'id TEXT',
      'household_id TEXT',
      'event_time INTEGER',
      'event_utc_offset_min INTEGER',
      'event_dt_local TEXT',
      'name TEXT',
      'source TEXT',
      'app_version TEXT',
      'action_id TEXT',
      'device_id TEXT',
      'person_id TEXT',
      'layout TEXT',
      'screen TEXT',
      'dish_id TEXT',
      'cook_id TEXT',
      'plan_dt_local TEXT',
      'subject_person_id TEXT',
      'detail TEXT',
    ]);
    const indexed = (
      db.prepare('PRAGMA index_list(usage_event)').all() as { name: string }[]
    ).flatMap((i) =>
      (db.prepare(`PRAGMA index_info(${i.name})`).all() as { name: string }[]).map((c) => c.name),
    );
    expect(indexed.sort()).toEqual(['event_time', 'id', 'name']);

    // An event is dated in whole microseconds, and outlives what it was about:
    // its ids are plain text, not references to rows.
    const insert = db.prepare(
      `INSERT INTO usage_event
         (id, household_id, event_time, event_utc_offset_min, event_dt_local, name, source,
          app_version, person_id, dish_id)
       VALUES (?, 'h', ?, -480, '2026-12-07', 'dish_deleted', ?, 'dev', 'p', 'a-dish-long-gone')`,
    );
    insert.run('e1', 1796700600000000, 'server');
    db.prepare("DELETE FROM person WHERE id = 'p'").run();
    expect(
      db.prepare('SELECT event_time, typeof(event_time) AS kind, detail FROM usage_event').get(),
    ).toEqual({ event_time: 1796700600000000, kind: 'integer', detail: '{}' });
    // Only the server or a device records an event.
    expect(() => insert.run('e2', 1796700600000001, 'elsewhere')).toThrow(/CHECK/);
  });
});

describe('tags (0011), the Diet group (0012) and Gluten-free from the ingredients (0013)', () => {
  const all = readdirSync(new URL('../../src/server/db/migrations/', import.meta.url))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => f.replace(/\.sql$/, ''));
  const tagsOf = (db: Database.Database, household: string) =>
    db
      .prepare(
        `SELECT tag_group, name, name_key, key, position FROM tag WHERE household_id = ?
         ORDER BY CASE tag_group WHEN 'main' THEN 0 WHEN 'kind' THEN 1 WHEN 'effort' THEN 2
                                 WHEN 'free' THEN 3 WHEN 'occasion' THEN 4 ELSE 5 END, position, name`,
      )
      .all(household);

  it('gives each household there already is the starter list, and leaves its dishes without tags', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    expect(all.filter((name) => name >= '0011')).toEqual([
      '0011_tags',
      '0012_diet_tags',
      '0013_gluten_free_from_ingredients',
      '0014_needs_details',
    ]);
    for (const name of all.filter((n) => n < '0011')) run(db, name);
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h2', 'Other', 'UTC')").run();
    db.prepare(
      `INSERT INTO dish (id, household_id, name, name_key, created_at, updated_at)
       VALUES ('d', 'h', 'Chicken soup', 'chicken soup', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')`,
    ).run();

    run(db, '0011_tags');
    // As a household left it before diets: a dish with Dairy-free, given by hand.
    const dairyFree = db
      .prepare("SELECT id FROM tag WHERE household_id = 'h' AND key = 'dairy-free'")
      .pluck()
      .get() as string;
    db.prepare("INSERT INTO dish_tag (dish_id, tag_id) VALUES ('d', ?)").run(dairyFree);
    run(db, '0012_diet_tags');

    // The two migrations' list is the shared code's starter list, to the letter.
    const expected = starterTagRows('h', (t) => t.key, '').map((t) => ({
      tag_group: t.group,
      name: t.name,
      name_key: normalizeTagName(t.name),
      key: t.key,
      position: t.position,
    }));
    for (const household of ['h', 'h2']) expect(tagsOf(db, household)).toEqual(expected);
    const ids = db.prepare('SELECT id FROM tag').pluck().all();
    expect(new Set(ids).size).toBe(expected.length * 2);
    expect(db.prepare('SELECT created_at FROM tag LIMIT 1').pluck().get()).toMatch(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    );

    // A dish from before is marked as never given tags (pnpm db:assign-tags), and keeps the one it had.
    expect(db.prepare('SELECT tags_assigned_at FROM dish').pluck().all()).toEqual([null]);
    expect(db.prepare('SELECT tag_id FROM dish_tag').pluck().all()).toEqual([dairyFree]);
  });

  it('leaves what a household did to the group as it is (0012)', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    for (const name of all.filter((n) => n < '0012')) run(db, name);
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    const add = db.prepare(
      `INSERT INTO tag (id, household_id, tag_group, name, name_key, key, position, created_at)
       VALUES (?, 'h', ?, ?, ?, ?, ?, '2026-12-12T00:00:00.000Z')`,
    );
    // A household made by the app before diets has only Dairy-free in the group. This one
    // renamed it, added Vegan and Nut-free to the group, and keeps a Vegetarian of its own in Ours.
    add.run('t-dairy', 'free', 'No dairy', 'no dairy', 'dairy-free', 0);
    add.run('t-vegan', 'free', 'Vegan', 'vegan', null, 1);
    add.run('t-nuts', 'free', 'Nut-free', 'nut-free', null, 2);
    add.run('t-veg', 'ours', 'Vegetarian', 'vegetarian', null, 0);

    run(db, '0012_diet_tags');

    const rows = db
      .prepare(
        "SELECT id, tag_group, name, key, position FROM tag WHERE household_id = 'h' ORDER BY tag_group, position",
      )
      .all() as {
      id: string;
      tag_group: string;
      name: string;
      key: string | null;
      position: number;
    }[];
    expect(rows.map((r) => [r.tag_group, r.name, r.key, r.position])).toEqual([
      // Its own Vegan is the starter tag now, with the same id; the app gives it from here on.
      ['free', 'Vegan', 'vegan', 0],
      ['free', 'Pescatarian', 'pescatarian', 2],
      ['free', 'No dairy', 'dairy-free', 3],
      ['free', 'Gluten-free', 'gluten-free', 4],
      // Its own tag in the group comes after the five.
      ['free', 'Nut-free', null, 7],
      // The name is taken, in another group: left alone, and no second Vegetarian is made.
      ['ours', 'Vegetarian', null, 0],
    ]);
    expect(rows.find((r) => r.name === 'Vegan')!.id).toBe('t-vegan');
  });

  it('marks the Gluten-free tag as made now, and touches no other tag (0013)', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    for (const name of all.filter((n) => n < '0013')) run(db, name);
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    const add = db.prepare(
      `INSERT INTO tag (id, household_id, tag_group, name, name_key, key, position, created_at)
       VALUES (?, 'h', ?, ?, ?, ?, ?, '2026-12-22T00:00:00.000Z')`,
    );
    add.run('t-vegan', 'free', 'Vegan', 'vegan', 'vegan', 0);
    // Renamed by the household: it is the starter tag still.
    add.run('t-gluten', 'free', 'No gluten', 'no gluten', 'gluten-free', 4);
    add.run('t-nuts', 'free', 'Nut-free', 'nut-free', null, 5);
    const before = db.prepare("SELECT * FROM tag WHERE id != 't-gluten' ORDER BY id").all();

    run(db, '0013_gluten_free_from_ingredients');

    const made = db.prepare("SELECT created_at FROM tag WHERE id = 't-gluten'").pluck().get();
    // In the form the app writes its times in, so the two compare as text.
    expect(made).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect((made as string) > '2026-12-26').toBe(true);
    expect(db.prepare("SELECT * FROM tag WHERE id != 't-gluten' ORDER BY id").all()).toEqual(
      before,
    );
    expect(db.prepare("SELECT name, position FROM tag WHERE id = 't-gluten'").get()).toEqual({
      name: 'No gluten',
      position: 4,
    });
  });

  it('every dish there already is has No recipe needed off (0014)', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    for (const name of all.filter((n) => n < '0014')) run(db, name);
    db.prepare("INSERT INTO household (id, name, timezone) VALUES ('h', 'Home', 'UTC')").run();
    db.prepare(
      `INSERT INTO dish (id, household_id, name, name_key, created_at, updated_at)
       VALUES ('d', 'h', 'Hamburgers', 'hamburgers', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')`,
    ).run();

    run(db, '0014_needs_details');

    expect(db.prepare('SELECT name, no_recipe_needed FROM dish').all()).toEqual([
      { name: 'Hamburgers', no_recipe_needed: 0 },
    ]);
  });
});
