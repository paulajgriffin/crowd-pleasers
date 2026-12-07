/** The usage log (design section 5): what the page reports. Its failures are the caller's to drop. */
import type { Api } from '../types';
import { request } from './client';

export const usage: Api['usage'] = {
  // `keepalive`, so a report sent as the page is hidden or closed still goes out.
  report: (batch) => request<void>('POST', '/usage', batch, { keepalive: true }),
};
