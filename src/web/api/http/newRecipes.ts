/** The `newRecipes` part of the http Api (/api/new-recipes, design 6.9). */
import type { Api } from '../types';
import { request } from './client';

const at = (id: string) => `/new-recipes/${encodeURIComponent(id)}`;

export const newRecipes: Api['newRecipes'] = {
  hide: (id) => request<void>('POST', `${at(id)}/hide`),
  unhide: (id) => request<void>('DELETE', `${at(id)}/hide`),
};
