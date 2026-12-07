/** A2 Plan and cooks (Phase 2): the `plan` part of the http Api. */
import type { PlanView } from '../../../shared/types';
import type { Api } from '../types';
import { query, request } from './client';

export const plan: Api['plan'] = {
  get: (from, to) => request<PlanView>('GET', `/plan${query({ from, to })}`),
};
