/** The calendar feed's link (design section 5, Calendar feed): /api/calendar. */
import type { CalendarLink } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

export const calendar: Api['calendar'] = {
  get: () => request<CalendarLink>('GET', '/calendar'),
  newLink: () => request<CalendarLink>('POST', '/calendar'),
};
