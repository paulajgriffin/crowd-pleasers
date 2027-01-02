/**
 * Design 6.4: a searchable, sortable list of every dish, filtered by any number
 * of its words at once: tags (diets among them), course, cuisines and methods
 * (design section 5, Tags). Archived dishes (design section 5) are in a view of their
 * own, `/dishes?archived=1`, which has no filter. So are the dishes that need
 * details (design section 5), `/dishes?needs=details`, reached from the line
 * that counts the list.
 */
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { formatAgo } from '../../../shared/dates';
import type { DishListItem, DishSort } from '../../../shared/types';
import { errorMessage, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useSearchReport, useUsage } from '../../app/usage';
import {
  Button,
  ButtonLink,
  DishCard,
  EmptyState,
  ErrorState,
  FoundIngredients,
  Loading,
  PageHeader,
  Score,
  Select,
  TextField,
  useIsWide,
} from '../../ui';
import {
  DishFilter,
  FilterChosen,
  FilterOffered,
  filterCount,
  filterKey,
  filterRows,
  NO_FILTER,
  offeredFor,
  readFilter,
  writeFilter,
  type FilterChoice,
} from './DishFilter';
import './dishes.css';

type ListSort = Extract<DishSort, 'name' | 'average' | 'recent' | 'added'>;

const SORTS: { value: ListSort; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'average', label: 'Highest rated' },
  { value: 'recent', label: 'Recently cooked' },
];

/** The search field, to put the cursor back in once a tag is picked. */
const SEARCH_ID = 'dishes-search';

/** In a query's key, in the filter's place: the dishes that need details. */
const NEEDS_KEY = 'needs:details';

/** Newest dish first unless the address says otherwise (design 6.4). */
const DEFAULT_SORT: ListSort = 'added';

function readSort(value: string | null): ListSort {
  return SORTS.some((s) => s.value === value) ? (value as ListSort) : DEFAULT_SORT;
}

export function DishesPage() {
  const api = useApi();
  const wide = useIsWide();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const sort = readSort(params.get('sort'));
  const archivedView = params.get('archived') === '1';
  // The dishes that need details: a view of its own, like Archived (design 6.4).
  const needsView = !archivedView && params.get('needs') === 'details';
  /** A view of its own has no filter. */
  const plainList = !archivedView && !needsView;
  const filter = archivedView ? 'only' : 'hide';
  const needle = q.trim();
  // The filter (design 6.4) is kept in the address, like the search and the sort.
  const chosen = plainList ? readFilter(params) : NO_FILTER;
  const filtering = filterCount(chosen) > 0;
  const chosenKey = filterKey(chosen);
  const [filterOpen, setFilterOpen] = useState(false);
  const tags = useQuery({
    queryKey: queryKeys.tags,
    queryFn: () => api.tags.list(),
    enabled: plainList,
  });

  const dishes = useQuery({
    queryKey: queryKeys.dishes(needle, sort, filter, needsView ? NEEDS_KEY : chosenKey),
    queryFn: () =>
      api.dishes.list({
        q: needle || undefined,
        sort,
        archived: filter,
        ...(filtering ? chosen : {}),
        ...(needsView ? { needs: 'details' as const } : {}),
      }),
    placeholderData: keepPreviousData,
  });
  // A filtered list is reported once it shows: how many are switched on and
  // how many dishes were found, never which (design section 5, Usage log).
  const { track } = useUsage();
  const reportedFilter = useRef('');
  const foundCount = dishes.isSuccess && !dishes.isPlaceholderData ? dishes.data.length : undefined;
  useEffect(() => {
    if (chosenKey === '') {
      reportedFilter.current = '';
      return;
    }
    if (foundCount === undefined || reportedFilter.current === chosenKey) return;
    reportedFilter.current = chosenKey;
    // The key holds the four lists, in the order `filterKey` writes them.
    const [tagIds, courses, cuisines, methods] = JSON.parse(chosenKey) as string[][];
    track(
      'dishes_filtered',
      {},
      {
        courses: courses!.length,
        cuisines: cuisines!.length,
        methods: methods!.length,
        tags: tagIds!.length,
        found: foundCount,
      },
    );
  }, [chosenKey, foundCount, track]);
  // How many were found, never the words (design section 5, Usage log).
  useSearchReport(needle, dishes.isSuccess && !dishes.isPlaceholderData ? dishes.data : undefined);
  // For the "Archived dishes (3)" link under the full list.
  const archived = useQuery({
    queryKey: queryKeys.dishes('', DEFAULT_SORT, 'only'),
    queryFn: () => api.dishes.list({ sort: DEFAULT_SORT, archived: 'only' }),
    enabled: plainList,
  });
  const archivedCount = archived.data?.length ?? 0;
  // For "7 need details" beside the list's count: every unarchived dish that
  // needs them, whatever is searched for or filtered.
  const needing = useQuery({
    queryKey: queryKeys.dishes('', DEFAULT_SORT, 'hide', NEEDS_KEY),
    queryFn: () => api.dishes.list({ sort: DEFAULT_SORT, needs: 'details' }),
    enabled: plainList,
  });
  const needingCount = needing.data?.length ?? 0;

  const update = (next: { q?: string; sort?: ListSort; filter?: FilterChoice }) => {
    const merged = { q, sort, filter: chosen, ...next };
    const out = new URLSearchParams();
    if (archivedView) out.set('archived', '1');
    if (needsView) out.set('needs', 'details');
    if (merged.q) out.set('q', merged.q);
    if (merged.sort !== DEFAULT_SORT) out.set('sort', merged.sort);
    if (plainList) writeFilter(out, merged.filter);
    setParams(out, { replace: true });
  };

  const list = dishes.data;
  // Everything there is to pick; what the typed text could mean is offered
  // under the search field, and picking one empties it for the next.
  const rows = filterRows(tags.data, chosen);
  const offered = plainList ? offeredFor(rows, q) : [];
  const pick = (next: FilterChoice) => {
    update({ q: '', filter: next });
    document.getElementById(SEARCH_ID)?.focus();
  };

  return (
    <div className="dishes">
      <PageHeader
        title={archivedView ? 'Archived dishes' : needsView ? 'Needs details' : 'Dishes'}
        back={plainList ? undefined : { to: paths.dishes(), label: 'All dishes' }}
        actions={
          plainList && (
            <ButtonLink to={paths.dishNew()} variant="primary" icon="plus">
              New dish
            </ButtonLink>
          )
        }
      />

      {needsView && (
        <p className="dishes__about cp-muted">
          Dishes with no recipe yet. Add one from a dish’s Edit, or say there that it needs none.
        </p>
      )}

      <div className="dishes__tools">
        <div className="dishes__search">
          <TextField
            id={SEARCH_ID}
            label="Search dishes"
            hideLabel
            type="search"
            placeholder="Search dishes"
            autoComplete="off"
            enterKeyHint="search"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
          />
        </div>
        <div className="dishes__sort">
          <Select
            label="Sort by"
            hideLabel
            options={SORTS}
            value={sort}
            onChange={(e) => update({ sort: readSort(e.target.value) })}
          />
        </div>
      </div>

      {plainList && (
        <>
          <FilterOffered options={offered} onPick={pick} />
          <FilterChosen rows={rows} onChange={(next) => update({ filter: next })} />
          <div className="dishes__filter">
            <DishFilter
              open={filterOpen}
              onToggle={setFilterOpen}
              rows={rows}
              count={filterCount(chosen)}
              onChange={(next) => update({ filter: next })}
            />
          </div>
        </>
      )}

      {dishes.isPending ? (
        <Loading />
      ) : dishes.isError ? (
        <ErrorState message={errorMessage(dishes.error)} onRetry={() => dishes.refetch()} />
      ) : list && list.length === 0 && filtering ? (
        <EmptyState
          icon="search"
          title={
            needle ? `No dishes match “${needle}” and the filter` : 'No dishes match the filter'
          }
          body="Switch something off, or clear the filter."
          action={<Button onClick={() => update({ filter: NO_FILTER })}>Clear filter</Button>}
        />
      ) : list && list.length === 0 && needle === '' && needsView ? (
        <EmptyState
          icon="check"
          title="No dishes need details"
          body="Every dish has a recipe, or is marked as needing none."
          action={<ButtonLink to={paths.dishes()}>All dishes</ButtonLink>}
        />
      ) : list && list.length === 0 && needsView ? (
        <EmptyState icon="search" title={`No dishes that need details match “${needle}”`} />
      ) : list && list.length === 0 && needle === '' && archivedView ? (
        <EmptyState
          icon="utensils"
          title="No archived dishes"
          body="A dish you archive leaves the list and Ideas, and shows up here."
          action={<ButtonLink to={paths.dishes()}>All dishes</ButtonLink>}
        />
      ) : list && list.length === 0 && needle === '' ? (
        <EmptyState
          icon="utensils"
          title="No dishes yet"
          body="Add the first one here, or from a day on the plan."
          action={
            <ButtonLink to={paths.dishNew()} variant="primary" icon="plus">
              New dish
            </ButtonLink>
          }
        />
      ) : list && list.length === 0 && archivedView ? (
        <EmptyState icon="search" title={`No archived dishes match “${needle}”`} />
      ) : list && list.length === 0 ? (
        <EmptyState
          icon="search"
          title={`No dishes match “${needle}”`}
          body="Check the spelling, or add it as a new dish."
          action={
            <ButtonLink to={paths.dishNew(needle)} icon="plus">
              New dish “{needle}”
            </ButtonLink>
          }
        />
      ) : (
        <>
          <p className="dishes__count cp-muted" aria-live="polite">
            <span>
              {list!.length} {list!.length === 1 ? 'dish' : 'dishes'}
            </span>
            {plainList && needingCount > 0 && (
              <>
                {' · '}
                <Link to={paths.dishesNeedingDetails()}>
                  {needingCount} {needingCount === 1 ? 'needs' : 'need'} details
                </Link>
              </>
            )}
          </p>
          <ul className={`dishes__list${wide ? ' dishes__list--grid' : ''}`}>
            {list!.map((d) => (
              <li key={d.id}>
                <DishCard
                  dish={d}
                  to={paths.dish(d.id)}
                  layout={wide ? 'stack' : 'row'}
                  meta={<DishMeta dish={d} />}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {plainList && archivedCount > 0 && (
        <p className="dishes__archived-link">
          <Link to={paths.dishesArchived()}>Archived dishes ({archivedCount})</Link>
        </p>
      )}
    </div>
  );
}

function DishMeta({ dish }: { dish: DishListItem }) {
  const { today } = useSession();
  const { stats } = dish;
  // Found by an ingredient: it follows the dish's numbers (design section 5, Search by ingredient).
  const found = dish.foundIn.length > 0 ? <FoundIngredients items={dish.foundIn} /> : null;
  if (stats.timesCooked === 0) {
    return (
      <>
        <span>Never cooked</span>
        {found}
      </>
    );
  }
  return (
    <>
      <Score average={stats.average} count={stats.ratingCount} emptyText="No ratings" />
      <span>Cooked {stats.timesCooked}×</span>
      {stats.lastCooked && <span>Last cooked {formatAgo(stats.lastCooked, today)}</span>}
      {found}
    </>
  );
}
