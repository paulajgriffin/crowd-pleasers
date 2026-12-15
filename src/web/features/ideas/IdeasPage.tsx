/**
 * Design 6.9: Ideas. Four fixed shelves of dishes worth planning next, each
 * card one tap from the dish page and one more from the Schedule list, then
 * Discover: new recipes from trusted sites, each read on its own site first
 * (the publisher gets the visit) and then one tap from being saved.
 * Which dishes are on a shelf is decided by the shared rules (GET /api/ideas);
 * this screen only names the shelves and says why each dish is there.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatAgo } from '../../../shared/dates';
import type { DishListItem, IdeaShelfKey, IsoDate, NewRecipeCard } from '../../../shared/types';
import { errorMessage, queryKeys, useApi, useApiMutation } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useScreenDetail, useUsage } from '../../app/usage';
import {
  Button,
  ButtonAnchor,
  ButtonLink,
  DishCard,
  EmptyState,
  ErrorState,
  Loading,
  Menu,
  PageHeader,
  Score,
  Shelf,
  StatusLine,
} from '../../ui';
import { ScheduledNote, ScheduleDish } from '../dishes/ScheduleDish';
import { readOpened, writeOpened } from './opened';
import { saveNewRecipe } from './saveNewRecipe';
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

const DISCOVER = { title: 'Discover', subtitle: 'New from sites we trust' };

/** "Smitten Kitchen · 3 days ago": where a new recipe is from, and how new it is. */
function SourceLine({ card }: { card: NewRecipeCard }) {
  const { today } = useSession();
  return (
    <span>
      {card.source.name} · {formatAgo(card.publishedAt.slice(0, 10), today)}
    </span>
  );
}

/** A dish scheduled from this page, kept where it was on a shelf (design 6.9). */
interface Kept {
  shelf: IdeaShelfKey;
  index: number;
  dish: DishListItem;
}

/** A new recipe saved from this page, kept where it was on Discover. */
interface KeptNew {
  card: NewRecipeCard;
  dishId: string;
}

/** The line at the top of the page: what the last action did (design 6.9). */
type Status =
  | { kind: 'scheduled'; date: IsoDate; name: string }
  | { kind: 'saved'; name: string; dishId: string; withRecipe: boolean }
  | { kind: 'exists'; name: string; dishId: string | null }
  | { kind: 'hidden'; id: string; name: string }
  | { kind: 'error'; message: string };

export function IdeasPage() {
  const api = useApi();
  const [status, setStatus] = useState<Status | null>(null);
  // New recipes opened on their sites from this device: only these offer Save.
  const [opened, setOpened] = useState<Set<string>>(readOpened);
  const { track } = useUsage();
  const markOpened = (id: string) => {
    track('discover_opened', {}, { itemId: id });
    if (opened.has(id)) return;
    const next = new Set(opened).add(id);
    writeOpened(next);
    setOpened(next);
  };

  // Until you leave or reload: dishes scheduled here stay on their shelves,
  // marked Scheduled, though the refreshed shelves no longer include them.
  const [kept, setKept] = useState<Kept[]>([]);
  // Likewise new recipes saved here stay on Discover, marked Saved.
  const [keptNew, setKeptNew] = useState<KeptNew[]>([]);
  // Hidden here: off the shelf at once, before the refresh.
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const ideas = useQuery({ queryKey: queryKeys.ideas, queryFn: () => api.ideas.get() });

  // Discover keeps the order it had when the page opened: saving or hiding one
  // recipe changes which source's turn it is, which would reshuffle the rest.
  // Taken from fresh data only: coming back to the page first shows the cached
  // shelf, which may still hold a recipe saved or hidden since.
  const [firstOrder, setFirstOrder] = useState<string[] | null>(null);
  const fresh = ideas.isFetchedAfterMount || !ideas.isStale;
  // For the usage log: how many cards each shelf showed when the page opened.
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
            discover: ideas.data.discover.length,
          },
        }
      : undefined,
  );
  if (ideas.data && fresh && firstOrder === null) {
    setFirstOrder(ideas.data.discover.map((c) => c.id));
  }
  const place = (id: string) => {
    const i = firstOrder?.indexOf(id) ?? -1;
    return i < 0 ? Infinity : i;
  };
  const served = ideas.data?.discover ?? [];
  const discover = [
    ...served,
    ...keptNew.map((k) => k.card).filter((card) => !served.some((c) => c.id === card.id)),
  ]
    .filter((c) => !hiddenIds.has(c.id))
    .map((card, serverIndex) => ({ card, serverIndex }))
    .sort((a, b) => place(a.card.id) - place(b.card.id) || a.serverIndex - b.serverIndex)
    .map(({ card }) => card);
  const savedDish = new Map(keptNew.map((k) => [k.card.id, k.dishId]));

  const save = useApiMutation({
    mutationFn: async (card: NewRecipeCard) => {
      const result = await saveNewRecipe(api, card);
      // Tell the page first, then refresh (useApiMutation): the card stays.
      if (result.kind === 'saved') {
        setKeptNew((prev) => [
          ...prev.filter((k) => k.card.id !== card.id),
          { card, dishId: result.dishId },
        ]);
      }
      setStatus(result);
      return result;
    },
    onError: (e) => setStatus({ kind: 'error', message: errorMessage(e) }),
  });
  const hide = useApiMutation({
    mutationFn: async (card: NewRecipeCard) => {
      setHiddenIds((prev) => new Set(prev).add(card.id));
      setStatus({ kind: 'hidden', id: card.id, name: card.name });
      await api.newRecipes.hide(card.id);
    },
    onError: (e, card) => {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(card.id);
        return next;
      });
      setStatus({ kind: 'error', message: errorMessage(e) });
    },
  });
  const unhide = useApiMutation({
    mutationFn: async (id: string) => {
      await api.newRecipes.unhide(id);
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setStatus(null);
    },
    onError: (e) => setStatus({ kind: 'error', message: errorMessage(e) }),
  });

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
    setStatus({ kind: 'scheduled', date, name: dish.name });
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
          <IdeasStatus
            status={status}
            onUndo={(id) => unhide.mutate(id)}
            undoing={unhide.isPending}
          />
        </div>
      )}

      {ideas.isPending ? (
        <Loading />
      ) : ideas.isError ? (
        <ErrorState message={errorMessage(ideas.error)} onRetry={() => ideas.refetch()} />
      ) : shelves.length === 0 && discover.length === 0 ? (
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
          {discover.length > 0 && (
            <Shelf title={DISCOVER.title} subtitle={DISCOVER.subtitle}>
              {discover.map((card) => {
                const dishId = savedDish.get(card.id);
                const saving = save.isPending && save.variables?.id === card.id;
                return (
                  <DishCard
                    key={card.id}
                    layout="stack"
                    dish={card}
                    href={card.linkUrl}
                    onClick={() => markOpened(card.id)}
                    label={`${card.name}, on ${card.source.name} (opens in a new tab)`}
                    meta={<SourceLine card={card} />}
                    menu={
                      dishId ? undefined : (
                        <Menu
                          label={`More for ${card.name}`}
                          tone={card.cover ? 'onphoto' : 'plain'}
                          items={[
                            {
                              label: 'Not for us',
                              icon: 'close',
                              onSelect: () => hide.mutate(card),
                            },
                          ]}
                        />
                      )
                    }
                    footer={
                      dishId ? (
                        <ButtonLink
                          to={paths.dish(dishId)}
                          variant="primary"
                          size="sm"
                          icon="check"
                          aria-label={`Saved ${card.name}: open the dish`}
                        >
                          Saved
                        </ButtonLink>
                      ) : opened.has(card.id) ? (
                        <Button
                          size="sm"
                          icon="plus"
                          aria-label={saving ? `Saving ${card.name}` : `Save ${card.name}`}
                          busy={saving}
                          onClick={() => save.mutate(card)}
                        >
                          {saving ? 'Saving…' : 'Save'}
                        </Button>
                      ) : (
                        <ButtonAnchor
                          href={card.linkUrl}
                          size="sm"
                          icon="external"
                          aria-label={`Open ${card.name} on ${card.source.name} (new tab)`}
                          onClick={() => markOpened(card.id)}
                        >
                          Open to add
                        </ButtonAnchor>
                      )
                    }
                  />
                );
              })}
            </Shelf>
          )}
        </div>
      )}
    </div>
  );
}

function IdeasStatus({
  status,
  onUndo,
  undoing,
}: {
  status: Status;
  onUndo: (id: string) => void;
  undoing: boolean;
}) {
  switch (status.kind) {
    case 'scheduled':
      return <ScheduledNote date={status.date} dishName={status.name} />;
    case 'saved':
      return (
        <StatusLine>
          Saved {status.name} to Dishes{status.withRecipe ? '' : ', without its recipe'}.{' '}
          <Link to={paths.dish(status.dishId)}>Open dish</Link>
        </StatusLine>
      );
    case 'exists':
      return (
        <StatusLine tone="plain" icon={null}>
          You already have a dish called {status.name}.
          {status.dishId && (
            <>
              {' '}
              <Link to={paths.dish(status.dishId)}>Open it</Link>
            </>
          )}
        </StatusLine>
      );
    case 'hidden':
      return (
        <StatusLine
          icon={null}
          tone="plain"
          action={
            <Button size="sm" variant="quiet" busy={undoing} onClick={() => onUndo(status.id)}>
              Undo
            </Button>
          }
        >
          Hidden {status.name}.
        </StatusLine>
      );
    case 'error':
      return <ErrorState message={status.message} />;
  }
}
