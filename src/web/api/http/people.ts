/** A1 People and dishes: the `people` part of the http Api (/api/people). */
import type { Person } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

const one = (id: string) => `/people/${encodeURIComponent(id)}`;

export const people: Api['people'] = {
  list: () => request<Person[]>('GET', '/people'),
  create: (input) => request<Person>('POST', '/people', input),
  update: (id, input) => request<Person>('PATCH', one(id), input),
  remove: (id) => request<void>('DELETE', one(id)),
};
