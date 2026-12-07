/**
 * Data migrations: each migration file run, in order, on a database holding
 * rows written before it.
 */
import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { recipeToText } from '../../src/shared/recipe';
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
