/** /api/people (design 6.7, 7): list, add, edit, remove with the feedback guard. */
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createFakeApi } from '../../src/web/api/fake';
import { createFakeStore, setFakeDelay } from '../../src/web/api/fake/store';
import { ErrorBody, Person } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const People = z.array(Person);
const errorOf = (body: unknown) => ErrorBody.parse(body).error;

describe('GET /api/people', () => {
  it('lists people in household order with their notes', async () => {
    t = await createTestServer();
    t.make.person({ name: 'Theo', notes: 'tree nut allergy', createdAt: '2026-01-02T00:00:00Z' });
    t.make.person({ name: 'Penny', createdAt: '2026-01-01T00:00:00Z' });
    const res = await t.api('GET', '/people');
    expect(res.status).toBe(200);
    expect(People.parse(res.body).map((p) => [p.name, p.notes])).toEqual([
      ['Penny', ''],
      ['Theo', 'tree nut allergy'],
    ]);
  });

  it('matches the fake on the seeded data', async () => {
    t = await createTestServer({ seed: true });
    setFakeDelay(0);
    const fake = createFakeApi(createFakeStore(t.household.timezone));
    expect((await t.api('GET', '/people')).body).toEqual(await fake.people.list());
  });
});

describe('POST /api/people', () => {
  it('adds a person with only a name; notes default to empty', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/people', { name: '  Hana ' });
    expect(res.status).toBe(201);
    const p = Person.parse(res.body);
    expect(p).toMatchObject({ name: 'Hana', notes: '' });
    const list = People.parse((await t.api('GET', '/people')).body);
    expect(list).toEqual([p]);
  });

  it('keeps notes, and adds new people at the end of the household order', async () => {
    t = await createTestServer();
    t.make.person({ name: 'Penny', createdAt: '2026-01-01T00:00:00Z' });
    const res = await t.api('POST', '/people', { name: 'Kid', notes: 'no mushrooms' });
    expect(Person.parse(res.body).notes).toBe('no mushrooms');
    const list = People.parse((await t.api('GET', '/people')).body);
    expect(list.map((p) => p.name)).toEqual(['Penny', 'Kid']);
  });

  it('names may collide; the id tells them apart', async () => {
    t = await createTestServer();
    const a = Person.parse((await t.api('POST', '/people', { name: 'Sam' })).body);
    const b = Person.parse((await t.api('POST', '/people', { name: 'Sam' })).body);
    expect(a.id).not.toBe(b.id);
  });

  it.each([[{}], [{ name: '' }], [{ name: '   ' }], [{ name: 3 }], [{ name: 'A', notes: 1 }]])(
    'refuses %j as invalid',
    async (body) => {
      t = await createTestServer();
      const res = await t.api('POST', '/people', body);
      expect(res.status).toBe(400);
      expect(errorOf(res.body).code).toBe('invalid');
    },
  );

  it('the missing-name message matches the fake', async () => {
    t = await createTestServer();
    setFakeDelay(0);
    const fake = createFakeApi();
    const res = await t.api('POST', '/people', { name: ' ' });
    await expect(fake.people.create({ name: ' ' })).rejects.toMatchObject({
      code: 'invalid',
      message: errorOf(res.body).message,
    });
  });

  it('refuses a body that is not JSON', async () => {
    t = await createTestServer();
    const res = await t.app.request('/api/people', { method: 'POST', body: 'name=x' });
    expect(res.status).toBe(400);
    expect(errorOf(await res.json()).code).toBe('invalid');
  });
});

describe('PATCH /api/people/:id', () => {
  it('renames and edits notes, each on its own', async () => {
    t = await createTestServer();
    const p = t.make.person({ name: 'Theo', notes: 'old' });
    const renamed = await t.api('PATCH', `/people/${p.id}`, { name: ' Tullulah ' });
    expect(renamed.status).toBe(200);
    expect(Person.parse(renamed.body)).toEqual({ id: p.id, name: 'Tullulah', notes: 'old' });
    const noted = await t.api('PATCH', `/people/${p.id}`, { notes: 'tree nut allergy' });
    expect(Person.parse(noted.body)).toEqual({
      id: p.id,
      name: 'Tullulah',
      notes: 'tree nut allergy',
    });
    const cleared = await t.api('PATCH', `/people/${p.id}`, { notes: '' });
    expect(Person.parse(cleared.body).notes).toBe('');
    const nothing = await t.api('PATCH', `/people/${p.id}`, {});
    expect(Person.parse(nothing.body)).toEqual({ id: p.id, name: 'Tullulah', notes: '' });
  });

  it('refuses an empty name', async () => {
    t = await createTestServer();
    const p = t.make.person({ name: 'Theo' });
    const res = await t.api('PATCH', `/people/${p.id}`, { name: '  ' });
    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('invalid');
  });

  it('404s for someone who does not exist', async () => {
    t = await createTestServer();
    const res = await t.api('PATCH', '/people/nobody', { name: 'X' });
    expect(res.status).toBe(404);
    expect(errorOf(res.body)).toEqual({
      code: 'not_found',
      message: 'That person no longer exists.',
    });
  });
});

describe('DELETE /api/people/:id', () => {
  it('removes someone with no feedback (204, no body)', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const res = await t.app.request(`/api/people/${p.id}`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(People.parse((await t.api('GET', '/people')).body)).toEqual([]);
  });

  it('refuses to remove someone who has left feedback, with the fake message', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const c = t.make.cook();
    t.make.feedback({ cookId: c.id, personId: p.id, comment: 'nice' });
    const res = await t.api('DELETE', `/people/${p.id}`);
    expect(res.status).toBe(422);
    expect(errorOf(res.body)).toEqual({
      code: 'rule',
      message: 'Someone who has left feedback cannot be removed. You can rename them instead.',
    });
    expect(People.parse((await t.api('GET', '/people')).body)).toHaveLength(1);
  });

  it('404s for someone who does not exist', async () => {
    t = await createTestServer();
    const res = await t.api('DELETE', '/people/nobody');
    expect(res.status).toBe(404);
    expect(errorOf(res.body).code).toBe('not_found');
  });
});
