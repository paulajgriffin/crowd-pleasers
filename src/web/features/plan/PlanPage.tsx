/**
 * Plan (design 6.1), the home screen.
 *
 * Desktop, the worktop: the days in rows (yesterday, today and the next seven)
 * beside the recipe box of dishes to choose from. "+" on a day picks it, and
 * the recipe box then adds to it; the picked day is in the address.
 * Phone: a day list from today, where "+" opens the add dialog.
 * "Earlier" adds the seven days before, "Show more" the seven days after.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import {
  addDays,
  daysBetween,
  formatRange,
  isIsoDate,
  PLAN_SPAN_STEP,
  planSpan,
  planStepsFor,
} from '../../../shared/dates';
import type { CookCard, IsoDate, PlanDay, PlanView } from '../../../shared/types';
import { errorMessage, queryKeys, useApi, useApiMutation } from '../../api';
import { useSheetBackground } from '../../app/navigation';
import { PLAN_DAY_PARAM, paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useUsage } from '../../app/usage';
import {
  Button,
  DishCard,
  ErrorState,
  Icon,
  Loading,
  PageHeader,
  StatusLine,
  useIsWide,
} from '../../ui';
import type { CookTabsResult } from './cookTabs';
import { withCardAt, type Dragged, type PlanDrag } from './drag';
import { PlanDayView, useDayLabel } from './PlanDayView';
import { PlanRecipeBox, type PickIntent } from './RecipeBox';
import { usePhoneReorder } from './reorder';
import { StillToRate } from './StillToRate';
import './plan.css';

/**
 * How far ahead the recipe box looks for the day a dish is already on ("On
 * Thu, Nov 26"): the longest range one plan request may ask for.
 */
const UPCOMING_DAYS = 364;
/** A picked day in the address further from today than this is ignored. */
const PICK_WITHIN_DAYS = 180;

/**
 * The day picked for the recipe box, from the address (design 6.1). While the
 * rating sheet is open over the Plan the address is the sheet's, so the day is
 * read from the page underneath.
 */
function usePickedDay(today: IsoDate): IsoDate | null {
  const location = useLocation();
  const background = useSheetBackground();
  const day = new URLSearchParams((background ?? location).search).get(PLAN_DAY_PARAM);
  if (!day || !isIsoDate(day)) return null;
  return Math.abs(daysBetween(today, day)) <= PICK_WITHIN_DAYS ? day : null;
}

/** A dish dragged from the recipe box, as it shows on the day until the server answers. */
const placeholderCook = (item: Extract<Dragged, { kind: 'dish' }>, date: IsoDate): CookCard => ({
  id: `adding:${item.dish.id}`,
  date,
  dish: item.dish,
  stats: {
    average: null,
    ratingCount: 0,
    commentCount: 0,
    photoCount: 0,
    madeBy: [],
    hasActivity: false,
  },
});

export function PlanPage() {
  const api = useApi();
  const { today } = useSession();
  const wide = useIsWide();
  const navigate = useNavigate();
  const pickedInAddress = usePickedDay(today);
  // Picking a day is the desktop's; a phone adds through each day's dialog.
  const pickedDate = wide ? pickedInAddress : null;

  // How far "Earlier" and "Show more" have extended the days. Coming back with
  // a day picked (from a dish page, say), the days reach at least to that day.
  const [steps, setSteps] = useState(() =>
    pickedDate ? planStepsFor(today, pickedDate) : { earlier: 0, later: 0 },
  );
  // Desktop: yesterday, today and the next seven days. Phone: a week from today.
  const { from, to } = wide
    ? planSpan(today, steps)
    : {
        from: addDays(today, -PLAN_SPAN_STEP * steps.earlier),
        to: addDays(today, PLAN_SPAN_STEP * (1 + steps.later) - 1),
      };

  const plan = useQuery({
    queryKey: queryKeys.plan(from, to),
    queryFn: () => api.plan.get(from, to),
    placeholderData: keepPreviousData,
  });
  const extending = plan.isPlaceholderData;

  // --- The recipe box (desktop): which day it adds to, and what is already planned.
  const [intent, setIntent] = useState<PickIntent>({ n: 0, date: null, what: 'dish' });
  const pick = (date: IsoDate, what: 'dish' | 'note') => {
    setIntent((i) => ({ n: i.n + 1, date, what }));
    // Replacing, so Back leaves the Plan instead of stepping through the days picked.
    if (date !== pickedDate) {
      navigate(paths.plan(date), { replace: true, preventScrollReset: true });
    }
  };
  const done = useCallback(
    () => navigate(paths.plan(), { replace: true, preventScrollReset: true }),
    [navigate],
  );
  // Escape ends it, like Done, unless a dialog is open over the page.
  useEffect(() => {
    if (!pickedDate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      done();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pickedDate, done]);

  const horizon = addDays(today, UPCOMING_DAYS);
  const upcoming = useQuery({
    queryKey: queryKeys.plan(today, horizon),
    queryFn: () => api.plan.get(today, horizon),
    enabled: wide,
  });
  // For each dish on a day from today onward, the first such day.
  const plannedOn = useMemo(() => {
    const first = new Map<string, IsoDate>();
    for (const day of upcoming.data?.days ?? []) {
      for (const cook of day.cooks) {
        if (!first.has(cook.dish.id)) first.set(cook.dish.id, day.date);
      }
    }
    return first;
  }, [upcoming.data]);

  // --- Drag to move (desktop): move the dish or note at once, put it back if refused.
  const queryClient = useQueryClient();
  const [dragging, setDragging] = useState<Dragged | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  // Cook (desktop): what the browser let through, kept only while some tabs were blocked.
  const [cooked, setCooked] = useState<CookTabsResult | null>(null);
  const { track, newActionId } = useUsage();
  const move = useApiMutation({
    mutationFn: async ({ item, date, index }: { item: Dragged; date: string; index?: number }) => {
      if (item.kind === 'note') {
        await api.days.moveNote(item.date, { date });
      } else if (item.kind === 'dish') {
        // From the recipe box: add it to the day (last), then put it where it was dropped.
        // The usage log is told which control did it, joined to the new cook by an id.
        const actionId = newActionId();
        track(
          'dish_put_on_day',
          { dishId: item.dish.id, planDate: date },
          // A suggested dish says which part gave its reason (design section 5, Suggestions).
          { control: 'box_drag', ...(item.suggested && { suggested: item.suggested }) },
          actionId,
        );
        const cook = await api.cooks.create({ dishId: item.dish.id, date }, actionId);
        if (index !== undefined) await api.cooks.move(cook.id, { date, index });
      } else {
        await api.cooks.move(item.cook.id, index === undefined ? { date } : { date, index });
      }
    },
    onMutate: ({ item, date, index }) => {
      const key = queryKeys.plan(from, to);
      const before = queryClient.getQueryData<PlanView>(key);
      if (before) {
        queryClient.setQueryData<PlanView>(key, {
          ...before,
          days: before.days.map((d) => {
            if (item.kind === 'note') {
              if (d.date === date) return { ...d, note: item.text };
              return d.date === item.date ? { ...d, note: null } : d;
            }
            if (item.kind === 'dish') {
              return d.date === date
                ? { ...d, cooks: withCardAt(d.cooks, placeholderCook(item, date), index) }
                : d;
            }
            const { cook } = item;
            return {
              ...d,
              cooks:
                d.date === date
                  ? withCardAt(d.cooks, { ...cook, date }, index)
                  : d.cooks.filter((c) => c.id !== cook.id),
            };
          }),
        });
      }
      return { key, before };
    },
    onError: (e, { item }, context) => {
      const ctx = context as { key: readonly unknown[]; before?: PlanView } | undefined;
      if (ctx?.before) queryClient.setQueryData(ctx.key, ctx.before);
      setMoveError(errorMessage(e));
      // A dish from the recipe box may have been added before its placing failed.
      if (item.kind === 'dish') void queryClient.invalidateQueries({ queryKey: ['plan'] });
    },
  });
  const drag: PlanDrag = {
    dragging,
    start: (item) => {
      setMoveError(null);
      setDragging(item);
    },
    end: () => setDragging(null),
    drop: (date, index) => {
      if (dragging) {
        move.mutate({ item: dragging, date, index });
        if (dragging.kind === 'dish') dragging.onDropped?.(date);
      }
      setDragging(null);
    },
  };

  // Press and hold to move and reorder on a phone (design 6.1).
  const reorder = usePhoneReorder({
    days: plan.data?.days ?? [],
    today,
    onMove: (cook, date, index) => {
      setMoveError(null);
      move.mutate({ item: { kind: 'cook', cook }, date, index });
    },
  });
  const reordering = !wide && reorder.active;

  // After "Show more" on desktop the new days are below the fold: bring them into view.
  const foot = useRef<HTMLDivElement>(null);
  const scrollToNewDays = useRef(false);
  const dayCount = plan.data?.days.length ?? 0;
  useEffect(() => {
    if (scrollToNewDays.current && !extending) {
      scrollToNewDays.current = false;
      foot.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [dayCount, extending]);

  const earlier = (
    <Button
      variant="quiet"
      busy={extending && steps.earlier > 0}
      icon="chevron-left"
      onClick={() => setSteps((s) => ({ ...s, earlier: s.earlier + 1 }))}
    >
      Earlier
    </Button>
  );
  // Still to rate sits beside the word "Plan", so it never moves tonight down (design 6.1).
  const eyebrow = (
    <>
      Plan
      <StillToRate />
    </>
  );
  const showMore = (
    <Button
      variant={wide ? 'quiet' : 'secondary'}
      block={!wide}
      busy={extending && steps.later > 0}
      onClick={() => {
        scrollToNewDays.current = wide;
        setSteps((s) => ({ ...s, later: s.later + 1 }));
      }}
    >
      Show more
      {wide && <Icon name="chevron-right" size={20} />}
    </Button>
  );
  const title = formatRange(from, to);
  const dayLabel = useDayLabel();

  let body;
  if (plan.isPending) {
    body = <Loading />;
  } else if (plan.isError) {
    body = <ErrorState message={errorMessage(plan.error)} onRetry={() => plan.refetch()} />;
  } else {
    const days = plan.data.days;
    body = wide ? (
      <div className="plan-rows">
        {days.map((day) => (
          <PlanDayView
            key={day.date}
            day={day}
            today={today}
            layout="row"
            drag={drag}
            picked={day.date === pickedDate}
            onPick={pick}
            onCooked={(result) => {
              track(
                'cook_pressed',
                { planDate: day.date },
                { recipes: result.wanted, opened: result.opened },
              );
              setCooked(result.opened < result.wanted ? result : null);
            }}
          />
        ))}
      </div>
    ) : (
      <div
        className="plan-list"
        data-reordering={reordering || undefined}
        // In Reorder mode a tap on a card opens nothing.
        onClickCapture={(e) => {
          if (reorder.active && (e.target as Element).closest('.plan-hold a')) e.preventDefault();
        }}
      >
        {days.map((day) => (
          <PlanDayView key={day.date} day={day} today={today} layout="list" reorder={reorder} />
        ))}
      </div>
    );
  }

  if (wide) {
    // The picked day as the plan has it; until it has loaded, as an empty day.
    const picked: PlanDay | null = pickedDate
      ? (plan.data?.days.find((d) => d.date === pickedDate) ?? {
          date: pickedDate,
          cooks: [],
          note: null,
        })
      : null;
    return (
      <div className="plan plan--wide">
        <div className="plan-days">
          <PageHeader compact eyebrow={eyebrow} title={title} actions={earlier} />
          {moveError && (
            <div className="plan-error">
              <ErrorState message={moveError} />
            </div>
          )}
          {cooked && (
            // The browser opens one tab for a press until pop-ups are allowed for the site.
            <div className="plan-error">
              <StatusLine tone="plain" icon={null}>
                Your browser opened {cooked.opened === 0 ? 'none' : cooked.opened} of{' '}
                {cooked.wanted} dishes. Allow pop-ups for this site, then press Cook again, to open
                the rest.
              </StatusLine>
            </div>
          )}
          {body}
          {plan.data && (
            <div className="plan-foot" ref={foot}>
              {showMore}
            </div>
          )}
        </div>
        <div className="plan-box">
          <PlanRecipeBox
            picked={picked}
            dayLabel={picked ? dayLabel(picked.date) : ''}
            intent={intent}
            plannedOn={plannedOn}
            drag={drag}
            onDone={done}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="plan plan--narrow">
      <PageHeader
        eyebrow={reordering ? 'Plan' : eyebrow}
        title={title}
        actions={reordering ? undefined : earlier}
      />
      {moveError && (
        <div className="plan-error">
          <ErrorState message={moveError} />
        </div>
      )}
      {body}
      {plan.data && !reordering && <div className="plan-more">{showMore}</div>}
      {reorder.lifted && (
        <div className="plan-ghost" style={{ width: reorder.lifted.width }} aria-hidden="true">
          <DishCard dish={reorder.lifted.cook.dish} layout="row" />
        </div>
      )}
      {reordering && (
        <div className="plan-reorder-bar" role="region" aria-label="Reordering">
          <div className="plan-reorder-bar__text">
            <strong>Reordering</strong>
            <span>Drag ≡ to move a dish</span>
          </div>
          <Button variant="primary" onClick={reorder.done}>
            Done
          </Button>
        </div>
      )}
    </div>
  );
}
