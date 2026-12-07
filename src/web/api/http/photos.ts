/** A3 Rating: the `photos` part of the http Api. */
import type { Photo } from '../../../shared/types';
import type { Api } from '../types';
import { request, upload } from './client';

export const photos: Api['photos'] = {
  addToCook: (cookId, file) =>
    upload<Photo>('POST', `/cooks/${encodeURIComponent(cookId)}/photos`, file),
  remove: (photoId) => request<void>('DELETE', `/photos/${encodeURIComponent(photoId)}`),
};
