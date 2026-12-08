/** The `suggestions` part of the http Api (/api/suggestions, design section 5). */
import type { SuggestionsView } from '../../../shared/types';
import type { Api } from '../types';
import { request } from './client';

export const suggestions: Api['suggestions'] = {
  get: () => request<SuggestionsView>('GET', '/suggestions'),
};
