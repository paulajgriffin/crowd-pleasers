/** GET /api/dishes/linked (design 6.6, From the browser bookmark). */
import { afterEach, expect, it } from 'vitest';
import { LinkedDish } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

it('gives the dish with the link, null for none, and refuses a missing link', async () => {
  t = await createTestServer();
  const d = t.make.dish({ name: 'Gratin', linkUrl: 'https://a.com/gratin?smid=share' });
  const ask = (link: string) => t.api('GET', `/dishes/linked?link=${encodeURIComponent(link)}`);
  expect(LinkedDish.parse((await ask('https://www.a.com/gratin/')).body)).toEqual({
    dishId: d.id,
  });
  expect(LinkedDish.parse((await ask('https://a.com/other')).body)).toEqual({ dishId: null });
  expect((await t.api('GET', '/dishes/linked')).status).toBe(400);
});
