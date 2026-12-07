/** The `ideas` part of the http Api (/api/ideas, design 6.9). */
import type { IdeasView } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

export const ideas: Api['ideas'] = {
  get: () => request<IdeasView>('GET', '/ideas'),
};
