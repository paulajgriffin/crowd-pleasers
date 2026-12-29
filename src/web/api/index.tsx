/**
 * How screens get data: `useApi()` for the Api, TanStack Query for caching.
 *
 * Which implementation runs is a build setting, `VITE_API`:
 *   http (default) — the real server
 *   fake           — in memory, no server (the mockup; pnpm dev:mock)
 */
import { createContext, useContext, type ReactNode } from 'react';
import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { createFakeApi } from './fake';
import { createHttpApi } from './http';
import type { Api } from './types';
import type { DishArchivedFilter } from '../../shared/types';

export type { Api, StoredFeedback } from './types';
export { ApiError, errorMessage, isApiError } from './errors';

export function createApi(): Api {
  const kind = import.meta.env.VITE_API ?? 'http';
  switch (kind) {
    case 'fake':
      return createFakeApi();
    case 'http':
      return createHttpApi();
    default:
      throw new Error(`Unknown VITE_API "${kind}".`);
  }
}

const ApiContext = createContext<Api | null>(null);

export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error('useApi must be used inside <ApiProvider>.');
  return api;
}

/**
 * Query keys. Every screen uses these so one mutation can refresh everything
 * that depends on it.
 */
export const queryKeys = {
  bootstrap: ['bootstrap'] as const,
  people: ['people'] as const,
  plan: (from: string, to: string) => ['plan', from, to] as const,
  cook: (id: string) => ['cook', id] as const,
  day: (date: string) => ['day', date] as const,
  /** `filter` is the Dishes list's filter as text (design 6.4); empty for none. */
  dishes: (q: string, sort: string, archived: DishArchivedFilter = 'hide', filter = '') =>
    ['dishes', q, sort, archived, filter] as const,
  dish: (id: string) => ['dish', id] as const,
  linkedDish: (link: string) => ['linked-dish', link] as const,
  tags: ['tags'] as const,
  ideas: ['ideas'] as const,
  suggestions: ['suggestions'] as const,
  stillToRate: (personId: string) => ['still-to-rate', personId] as const,
  dash: (days: string) => ['internal-dash', days] as const,
  groceries: ['groceries'] as const,
  calendar: ['calendar'] as const,
  linkPreview: (url: string) => ['link-preview', url] as const,
};

/**
 * A mutation that refreshes every query when it succeeds. The data set is
 * small, so refetching everything is simpler and safer than targeted updates.
 * Pass `invalidate: false` for changes the screen already shows optimistically
 * (e.g. tapping stars), then call `useRefreshAll()` when leaving the screen.
 */
export function useApiMutation<TData, TVars>(
  options: UseMutationOptions<TData, Error, TVars> & { invalidate?: boolean },
) {
  const queryClient = useQueryClient();
  const { invalidate = true, onSuccess, ...rest } = options;
  return useMutation<TData, Error, TVars>({
    ...rest,
    onSuccess: async (data, vars, onMutateResult, context) => {
      if (invalidate) {
        await queryClient.invalidateQueries({
          predicate: (q) => q.queryKey[0] !== 'link-preview',
        });
      }
      await onSuccess?.(data, vars, onMutateResult, context);
    },
  });
}

export function useRefreshAll(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'link-preview' });
}
