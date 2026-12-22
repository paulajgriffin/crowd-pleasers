/**
 * Design 6.9: Ideas. Four fixed shelves of dishes worth planning next, each
 * card one tap from the dish page and one more from the Schedule list.
 * Which dishes are on a shelf is decided by the shared rules (GET /api/ideas);
 * this screen only names the shelves and says why each dish is there.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatAgo } from '../../../shared/dates';
import type { DishListItem, IdeaShelfKey, IsoDate } from '../../../shared/types';
import { errorMessage, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useScreenDetail } from '../../app/usage';
import {
  ButtonLink,
  DishCard,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  Score,
  Shelf,
} from '../../ui';
import { ScheduledNote, ScheduleDish } from '../dishes/ScheduleDish';
import './ideas.css';

const SHELVES: Record<IdeaShelfKey, { title: string; subtitle: string }> = {
  'most-loved': { title: 'Most-loved', subtitle: 'Your best-rated dishes' },
  'try-something-new': { title: 'Try something new', subtitle: 'Never made, recipe ready' },
  'bring-it-back': { title: 'Bring it back', subtitle: 'Liked, but not lately' },
  'heavy-rotation': { title: 'Your heavy rotation', subtitle: 'The ones you keep coming back to' },
};

/** The card's reason line: why this dish is on this shelf. */
function Reason({ shelf, dish }: { shelf: IdeaShelfKey; dish: DishListItem }) {
  const { today } = useSession();
  const { stats } = dish;
  const score = <Score average={stats.average} count={stats.ratingCount} />;
  switch (shelf) {
    case 'most-loved':
      return score;
    case 'try-something-new':
      return <span>Never made</span>;
    case 'bring-it-back':
      return (
        <>
          {score}
          {stats.lastCooked && <span>Last made {formatAgo(stats.lastCooked, today)}</span>}
        </>
      );
    case 'heavy-rotation':
      return (
        <>
          <span>Made {stats.timesCooked}×</span>
          {score}
        </>
      );
  }
}

/** A dish scheduled from this page, kept where it was on a shelf (design 6.9). */
interface Kept {
  shelf: IdeaShelfKey;
  index: number;
  dish: DishListItem;
}

/** What was scheduled last, for the line at the top of the page (design 6.9). */
interface Status {
  date: IsoDate;
  name: string;
}

export function IdeasPage() {
  const api = useApi();
  const [status, setStatus] = useState<Status | null>(null);
  // Until you leave or reload: dishes scheduled here stay on their shelves,
  // marked Scheduled, though the refreshed shelves no longer include them.
  const [kept, setKept] = useState<Kept[]>([]);
  const ideas = useQuery({ queryKey: queryKeys.ideas, queryFn: () => api.ideas.get() });

  // For the usage log: how many cards each shelf showed when the page opened,
  // from fresh data only (coming back to the page first shows the cached shelves).
  const fresh = ideas.isFetchedAfterMount || !ideas.isStale;
  const shown = (key: IdeaShelfKey) =>
    ideas.data?.shelves.find((s) => s.key === key)?.dishes.length ?? 0;
  useScreenDetail(
    '/ideas',
    ideas.data && fresh
      ? {
          shelves: {
            'most-loved': shown('most-loved'),
            'try-something-new': shown('try-something-new'),
            'bring-it-back': shown('bring-it-back'),
            'heavy-rotation': shown('heavy-rotation'),
          },
        }
      : undefined,
  );

  const shelves = (ideas.data?.shelves ?? [])
    .map((shelf) => {
      const dishes = [...shelf.dishes];
      for (const k of kept.filter((k) => k.shelf === shelf.key)) {
        if (!dishes.some((d) => d.id === k.dish.id)) {
          dishes.splice(Math.min(k.index, dishes.length), 0, k.dish);
        }
      }
      return { key: shelf.key, dishes };
    })
    .filter((s) => s.dishes.length > 0);
  const scheduledIds = new Set(kept.map((k) => k.dish.id));

  const onScheduled = (dish: DishListItem, date: IsoDate) => {
    setStatus({ date, name: dish.name });
    const places = shelves.flatMap((s) => {
      const index = s.dishes.findIndex((d) => d.id === dish.id);
      return index < 0 ? [] : [{ shelf: s.key, index, dish: s.dishes[index]! }];
    });
    setKept((prev) =>
      [...prev.filter((k) => k.dish.id !== dish.id), ...places].sort((a, b) => a.index - b.index),
    );
  };

  return (
    <div className="ideas">
      <PageHeader title="Ideas" />
      {status && (
        <div className="ideas__status">
          <ScheduledNote date={status.date} dishName={status.name} />
        </div>
      )}

      {ideas.isPending ? (
        <Loading />
      ) : ideas.isError ? (
        <ErrorState message={errorMessage(ideas.error)} onRetry={() => ideas.refetch()} />
      ) : shelves.length === 0 ? (
        <EmptyState
          icon="idea"
          title="No ideas yet"
          body="Ideas show up here once you've cooked and rated a few dinners."
          action={<ButtonLink to={paths.dishes()}>See your dishes</ButtonLink>}
        />
      ) : (
        <div className="ideas__shelves">
          {shelves.map((shelf) => (
            <Shelf
              key={shelf.key}
              title={SHELVES[shelf.key].title}
              subtitle={SHELVES[shelf.key].subtitle}
            >
              {shelf.dishes.map((d) => (
                <DishCard
                  key={d.id}
                  layout="stack"
                  dish={d}
                  to={paths.dish(d.id)}
                  meta={<Reason shelf={shelf.key} dish={d} />}
                  footer={
                    <ScheduleDish
                      dishId={d.id}
                      dishName={d.name}
                      size="sm"
                      scheduled={scheduledIds.has(d.id)}
                      shelf={shelf.key}
                      onAdded={(date) => onScheduled(d, date)}
                    />
                  }
                />
              ))}
            </Shelf>
          ))}
        </div>
      )}
    </div>
  );
}
