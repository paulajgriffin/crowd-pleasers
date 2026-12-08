/**
 * Which of a day's dishes have a stored recipe (design 6.12): the ones Cook
 * opens, and the one an old cooking address leads to. The plan's cards do not
 * say, so each dish is asked for; that is a handful for one day.
 */
import { useQueries } from '@tanstack/react-query';
import { hasRecipeText } from '../../../shared/recipe';
import type { CookCard } from '../../../shared/types';
import { queryKeys, useApi } from '../../api';

export function useRecipeCooks(
  cooks: CookCard[],
  enabled = true,
): { cooks: CookCard[]; settled: boolean } {
  const api = useApi();
  const details = useQueries({
    queries: cooks.map((c) => ({
      queryKey: queryKeys.dish(c.dish.id),
      queryFn: () => api.dishes.get(c.dish.id),
      enabled,
    })),
  });
  return {
    cooks: cooks.filter((_, i) => hasRecipeText(details[i]?.data?.recipe)),
    settled: details.every((q) => q.data !== undefined || q.isError),
  };
}
