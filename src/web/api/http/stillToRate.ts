/** The `stillToRate` part of the http Api (/api/still-to-rate, design section 5). */
import type { StillToRateView } from '../../../shared/types';
import type { Api } from '../types';
import { query, request } from './client';

export const stillToRate: Api['stillToRate'] = {
  get: (personId) =>
    request<StillToRateView>('GET', `/still-to-rate${query({ person: personId })}`),
};
