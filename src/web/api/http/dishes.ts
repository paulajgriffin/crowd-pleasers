/** A1 People and dishes: the `dishes` part of the http Api (/api/dishes). */
import type { Dish, DishDetail, DishListItem, LinkedDish, Photo } from '../../../shared/types';
import type { Api } from '../types';
import { query, request, upload } from './client';

const one = (id: string) => `/dishes/${encodeURIComponent(id)}`;

export const dishes: Api['dishes'] = {
  list: (q = {}) =>
    request<DishListItem[]>(
      'GET',
      `/dishes${query({
        q: q.q,
        sort: q.sort,
        archived: q.archived,
        tag: q.tags,
        course: q.courses,
        cuisine: q.cuisines,
        method: q.methods,
        needs: q.needs,
      })}`,
    ),
  linked: (link) => request<LinkedDish>('GET', `/dishes/linked${query({ link })}`),
  get: (id) => request<DishDetail>('GET', one(id)),
  create: (input) => request<Dish>('POST', '/dishes', input),
  update: (id, input) => request<Dish>('PATCH', one(id), input),
  remove: (id) => request<void>('DELETE', one(id)),
  archive: (id) => request<DishDetail>('POST', `${one(id)}/archive`),
  restore: (id) => request<DishDetail>('POST', `${one(id)}/restore`),
  setPhoto: (id, file) => upload<Photo>('PUT', `${one(id)}/photo`, file),
  removePhoto: (id) => request<void>('DELETE', `${one(id)}/photo`),
};
