/** A1 People and dishes: POST /api/link-preview. The server answers nulls for an unreadable page. */
import type { LinkPreview } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

export const linkPreview: Api['linkPreview'] = (url) =>
  request<LinkPreview>('POST', '/link-preview', { url });
