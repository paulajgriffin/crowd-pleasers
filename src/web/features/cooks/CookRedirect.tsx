/**
 * `/cooks/:id` (design 6.3): cooks no longer have a page of their own. An old
 * link goes to the dish page at that cook.
 */
import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { isIsoDate } from '../../../shared/dates';
import { errorMessage, isApiError, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { ButtonLink, EmptyState, ErrorState, Loading, PageHeader } from '../../ui';
import { useRecipeCooks } from './recipeCooks';

export function CookRedirect() {
  const { id = '' } = useParams();
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.cook(id),
    queryFn: () => api.cooks.get(id),
    // A removed cook is gone for good; don't retry it.
    retry: (count, error) => !(isApiError(error) && error.code === 'not_found') && count < 1,
  });

  if (query.data) {
    return <Navigate to={paths.dishCook(query.data.dish.id, query.data.id)} replace />;
  }
  if (query.isPending) return <Loading />;
  const gone = isApiError(query.error) && query.error.code === 'not_found';
  return (
    <>
      <PageHeader
        back={{ to: paths.plan(), label: 'Plan' }}
        title={gone ? 'Not on the plan any more' : 'Something went wrong'}
      />
      {gone ? (
        <EmptyState
          icon="calendar"
          title="This dish was removed from its day"
          action={<ButtonLink to={paths.plan()}>Back to the plan</ButtonLink>}
        />
      ) : (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      )}
    </>
  );
}

/**
 * `/days/:date/cook` (design 6.12): the cooking view is gone. Its address,
 * which calendar events made before 2026-12-01 carry, leads to the dish page
 * of that day's first dish with a stored recipe, at its cook; a day without
 * one, to the Plan.
 */
export function CookDayRedirect() {
  const { date = '' } = useParams();
  const api = useApi();
  const valid = isIsoDate(date);
  const plan = useQuery({
    queryKey: queryKeys.plan(date, date),
    queryFn: () => api.plan.get(date, date),
    enabled: valid,
  });
  const onDay = plan.data?.days.find((d) => d.date === date)?.cooks ?? [];
  const recipes = useRecipeCooks(onDay);
  if (!valid || plan.isError) return <Navigate to={paths.plan()} replace />;
  if (plan.isPending || !recipes.settled) return <Loading />;
  const first = recipes.cooks[0];
  return <Navigate to={first ? paths.dishCook(first.dish.id, first.id) : paths.plan()} replace />;
}

/** `/dishes/:id/cook`: a dish is cooked from its own page now. */
export function DishCookRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={paths.dish(id)} replace />;
}
