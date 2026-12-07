/**
 * The day rating sheet (design 6.2): the only place ratings are edited.
 * One page, a section per dish, a row per household member, everything saves
 * as you go. Done goes back to wherever the sheet was opened from.
 */
import { useEffect, useId, useMemo, useRef } from 'react';
import { useIsMutating, useMutationState, useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router';
import {
  formatAgo,
  formatFullDate,
  formatMonthDay,
  formatWeekday,
  isIsoDate,
} from '../../../shared/dates';
import type { IsoDate } from '../../../shared/types';
import { errorMessage, queryKeys, useApi, useRefreshAll } from '../../api';
import { useGoBack, useSheetBackground } from '../../app/navigation';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import {
  ButtonLink,
  EmptyState,
  ErrorState,
  Loading,
  ModalSheet,
  SavedMark,
  SheetHeader,
  type SaveState,
} from '../../ui';
import { DishSection, sectionId } from './DishSection';
import type { SaveKey } from './saving';
import './rate.css';

/** "Tue Nov 3", with the year when it is not this year. */
function dayLabel(date: IsoDate, today: IsoDate): string {
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return `${formatWeekday(date)} ${sameYear ? formatMonthDay(date) : formatFullDate(date)}`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The header's mark: saving while anything is in flight, else how the last save went. */
function useSheetSaveState(saveKey: SaveKey): SaveState {
  const inFlight = useIsMutating({ mutationKey: saveKey });
  const statuses = useMutationState({
    filters: { mutationKey: saveKey },
    select: (m) => m.state.status,
  });
  if (inFlight > 0) return 'saving';
  const last = statuses.at(-1);
  if (last === 'error') return 'error';
  if (last === 'success') return 'saved';
  return 'idle';
}

/** Refresh every screen's data when the sheet is left, however it is left. */
function useRefreshOnLeave() {
  const refreshAll = useRefreshAll();
  const latest = useRef(refreshAll);
  useEffect(() => {
    latest.current = refreshAll;
  });
  useEffect(() => {
    const ref = latest;
    return () => void ref.current();
  }, []);
}

export function DaySheetPage() {
  const { date = '' } = useParams();
  const [params] = useSearchParams();
  const targetCook = params.get('cook');
  const { today, me } = useSession();
  const api = useApi();
  const goBack = useGoBack(paths.plan());
  // On desktop, opened from a page: a modal over it (design 6.2).
  const asModal = useSheetBackground() != null;
  const visit = useId();
  const saveKey = useMemo<SaveKey>(() => ['rate', date, visit], [date, visit]);
  const saveState = useSheetSaveState(saveKey);
  useRefreshOnLeave();

  const validDate = isIsoDate(date);
  const isFuture = validDate && date > today;
  const query = useQuery({
    queryKey: queryKeys.day(date),
    queryFn: () => api.days.get(date),
    enabled: validDate && !isFuture,
  });
  const sheet = query.data;

  // Everyone, the current person first (design 6.2).
  const people = useMemo(() => {
    const all = sheet?.people ?? [];
    return [...all.filter((p) => p.id === me.id), ...all.filter((p) => p.id !== me.id)];
  }, [sheet?.people, me.id]);

  // `?cook=` scrolls to that dish once the sheet has drawn.
  const scrolled = useRef(false);
  const loaded = sheet != null;
  useEffect(() => {
    if (!loaded || !targetCook || scrolled.current) return;
    scrolled.current = true;
    document.getElementById(sectionId(targetCook))?.scrollIntoView({ block: 'start' });
  }, [loaded, targetCook]);

  const done = () => {
    // Leaving the comment field saves it (on blur) before the page goes.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    goBack();
  };

  const isToday = date === today;
  const title = !validDate ? 'Rate' : isToday ? 'Tonight' : dayLabel(date, today);
  const subtitle = !validDate
    ? undefined
    : isToday
      ? dayLabel(date, today)
      : date < today
        ? capitalise(formatAgo(date, today))
        : undefined;
  const backToPlan = (
    <ButtonLink to={paths.plan()} variant="secondary">
      Back to the plan
    </ButtonLink>
  );

  let body;
  if (!validDate) {
    body = <EmptyState icon="calendar" title="That isn't a date" action={backToPlan} />;
  } else if (isFuture) {
    body = (
      <EmptyState
        icon="calendar"
        title="Not yet"
        body={`${dayLabel(date, today)} is still to come. Dishes can be rated from their day onward.`}
        action={backToPlan}
      />
    );
  } else if (!sheet) {
    body = query.isError ? (
      <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
    ) : (
      <Loading />
    );
  } else if (sheet.cooks.length === 0) {
    body = (
      <EmptyState
        icon="utensils"
        title="Nothing to rate"
        body={`No dishes were on the plan for ${dayLabel(date, today)}.`}
        action={backToPlan}
      />
    );
  } else {
    body = (
      <div className="rate-sheet__sections">
        {sheet.cooks.map((cook) => (
          <DishSection
            key={cook.id}
            sheet={sheet}
            cook={cook}
            people={people}
            meId={me.id}
            saveKey={saveKey}
          />
        ))}
      </div>
    );
  }

  const content = (
    <div className={asModal ? 'rate-sheet rate-sheet--modal' : 'rate-sheet'}>
      <SheetHeader
        title={title}
        subtitle={subtitle}
        status={<SavedMark state={saveState} />}
        onDone={done}
      />
      <main className="rate-sheet__body">{body}</main>
    </div>
  );
  return asModal ? (
    <ModalSheet label={title} onClose={done}>
      {content}
    </ModalSheet>
  ) : (
    content
  );
}
