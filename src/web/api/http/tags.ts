/** Tags (design section 5): the `tags` part of the http Api (/api/tags). */
import type { Tag, TagList } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

const one = (id: string) => `/tags/${encodeURIComponent(id)}`;

export const tags: Api['tags'] = {
  list: () => request<TagList>('GET', '/tags'),
  create: (input) => request<Tag>('POST', '/tags', input),
  rename: (id, input) => request<Tag>('PATCH', one(id), input),
  remove: (id) => request<void>('DELETE', one(id)),
};
