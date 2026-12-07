/** The `groceries` part of the http Api (/api/groceries, design 6.11). */
import type { GroceriesView } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

export const groceries: Api['groceries'] = {
  get: () => request<GroceriesView>('GET', '/groceries'),
};
