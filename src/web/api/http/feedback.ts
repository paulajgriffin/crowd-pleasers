/** A3 Rating: the `feedback` part of the http Api. */
import type { Api, StoredFeedback } from '../types';
import { request } from './client';

export const feedback: Api['feedback'] = {
  /** The server answers `null` when the emptied row was deleted. */
  set: (cookId, personId, patch) =>
    request<StoredFeedback | null>(
      'PUT',
      `/cooks/${encodeURIComponent(cookId)}/feedback/${encodeURIComponent(personId)}`,
      patch,
    ),
};
