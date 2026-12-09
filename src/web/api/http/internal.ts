/** The `internal` part of the http Api (/api/internal/*, design 6.13). */
import type { DashDays, DashView } from '../../../shared/dash';
import type { Api } from '../types';
import { request } from './client';

export const internal: Api['internal'] = {
  dash: (days: DashDays) => request<DashView>('GET', `/internal/dash?days=${days}`),
};
