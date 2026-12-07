/** The `days` part of the http Api: the rating sheet (A3) and day notes. */
import type { DayNote, DaySheet } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

const path = (date: string) => `/days/${encodeURIComponent(date)}`;

export const days: Api['days'] = {
  get: (date) => request<DaySheet>('GET', path(date)),
  setNote: (date, input) => request<DayNote | null>('PUT', `${path(date)}/note`, input),
  moveNote: (date, input) => request<DayNote>('PATCH', `${path(date)}/note`, input),
  removeNote: (date) => request<void>('DELETE', `${path(date)}/note`),
};
