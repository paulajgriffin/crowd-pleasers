/** A2 Plan and cooks (Phase 2): the `cooks` part of the http Api. */
import type { CookCard, CookSummary } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

const path = (id: string) => `/cooks/${encodeURIComponent(id)}`;

export const cooks: Api['cooks'] = {
  create: (input, actionId) => request<CookCard>('POST', '/cooks', input, { actionId }),
  get: (id) => request<CookSummary>('GET', path(id)),
  move: (id, input) => request<CookCard>('PATCH', path(id), input),
  remove: (id) => request<void>('DELETE', path(id)),
};
