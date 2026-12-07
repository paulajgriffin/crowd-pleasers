/**
 * Design 6.5: "Schedule" on the dish page. A list of the next 14 days with
 * what is already planned; tap one to add the dish there, or pick any later
 * date. Adding follows the Plan's rules (one of each dish per day).
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { addDays, formatMonthDay, formatWeekday } from '../../../shared/dates';
import type { IdeaShelfKey, IsoDate } from '../../../shared/types';
import { errorMessage, queryKeys, useApi, useApiMutation, useRefreshAll } from '../../api';
import { paths } from '../../app/paths';
import { useDayMarks } from '../../app/preferences';
import { useSession } from '../../app/session';
import { useUsage } from '../../app/usage';
import {
  Button,
  ChoiceList,
  DayMarks,
  DateField,
  Dialog,
  ErrorState,
  Icon,
  Loading,
  Pill,
  type Choice,
} from '../../ui';
import './dishes.css';

const DAYS = 14;

const dayLabel = (date: IsoDate) => `${formatWeekday(date)}, ${formatMonthDay(date)}`;

/**
 * The confirmation shown after scheduling: on the dish page, and on Ideas
 * (design 6.9), where it names the dish.
 */
export function ScheduledNote({ date, dishName }: { date: IsoDate; dishName?: string }) {
  return (
    <p className="dish__scheduled" role="status">
      <Icon name="check" size={18} />
      <span>
        Added {dishName ? `${dishName} ` : ''}to {dayLabel(date)}.{' '}
        <Link to={paths.plan()}>See the plan</Link>
      </span>
    </p>
  );
}

export function ScheduleDish({
  dishId,
  dishName,
  onAdded,
  size = 'md',
  scheduled = false,
  shelf,
}: {
  dishId: string;
  dishName: string;
  onAdded: (date: IsoDate) => void;
  /** The button's size: `sm` on an Ideas card, a secondary button. */
  size?: 'sm' | 'md';
  /**
   * Just scheduled from this page (Ideas, design 6.9): the button says
   * "Scheduled" with a check, in the accent. It still opens the list.
   */
  scheduled?: boolean;
  /**
   * On an Ideas card: the shelf it is on. The usage log is then told that the
   * dish was put on a day from that shelf, joined to the new cook by an id
   * (design section 5, Usage log).
   */
  shelf?: IdeaShelfKey;
}) {
  const api = useApi();
  const { track, newActionId } = useUsage();
  const { today } = useSession();
  const marksOn = useDayMarks();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [otherDate, setOtherDate] = useState(addDays(today, DAYS));

  const from = today;
  const to = addDays(today, DAYS - 1);
  const plan = useQuery({
    queryKey: queryKeys.plan(from, to),
    queryFn: () => api.plan.get(from, to),
    enabled: open,
  });

  const refreshAll = useRefreshAll();
  // Tell the page first, then refresh: Ideas keeps a just-scheduled dish in
  // place, which it can only do before the refreshed shelves leave it out.
  const add = useApiMutation({
    invalidate: false,
    mutationFn: (date: IsoDate) => {
      if (!shelf) return api.cooks.create({ dishId, date });
      const actionId = newActionId();
      track(
        'dish_put_on_day',
        { dishId, planDate: date },
        { control: 'ideas_card', shelf },
        actionId,
      );
      return api.cooks.create({ dishId, date }, actionId);
    },
    onSuccess: async (card) => {
      setOpen(false);
      onAdded(card.date);
      await refreshAll();
    },
  });

  const choose = (date: IsoDate) => {
    add.reset();
    add.mutate(date);
  };

  const choices: Choice[] = (plan.data?.days ?? []).map((day) => {
    // The day note too, so a dish is not scheduled on a night out by mistake.
    const marks = marksOn(day.date);
    const names = [...day.cooks.map((c) => c.dish.name), ...(day.note ? [day.note] : [])];
    return {
      key: day.date,
      title:
        marks.length > 0 ? (
          <>
            {dayLabel(day.date)} · <DayMarks marks={marks} />
          </>
        ) : (
          dayLabel(day.date)
        ),
      detail: names.length > 0 ? names.join(', ') : 'Nothing planned',
      badge:
        day.date === today ? (
          <Pill tone="soft">Today</Pill>
        ) : day.date === addDays(today, 1) ? (
          <Pill>Tomorrow</Pill>
        ) : undefined,
      disabled: day.cooks.some((c) => c.dish.id === dishId),
      disabledReason: 'Already planned',
      onChoose: () => choose(day.date),
    };
  });

  return (
    <>
      <Button
        variant={size === 'md' || scheduled ? 'primary' : 'secondary'}
        size={size}
        icon={scheduled ? 'check' : 'calendar'}
        aria-label={
          size === 'sm' ? `${scheduled ? 'Scheduled' : 'Schedule'} ${dishName}` : undefined
        }
        onClick={() => {
          add.reset();
          setPicking(false);
          setOpen(true);
        }}
      >
        {scheduled ? 'Scheduled' : 'Schedule'}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Schedule ${dishName}`}
        footer={
          <Button variant="quiet" onClick={() => setOpen(false)} disabled={add.isPending}>
            Cancel
          </Button>
        }
      >
        <div className="schedule">
          {add.isError && <ErrorState message={errorMessage(add.error)} />}
          {plan.isPending ? (
            <Loading label="Loading the next two weeks…" />
          ) : plan.isError ? (
            <ErrorState message={errorMessage(plan.error)} onRetry={() => plan.refetch()} />
          ) : (
            <ChoiceList
              label="The next two weeks"
              choices={choices}
              busyKey={add.isPending ? (add.variables ?? null) : null}
            />
          )}
          {picking ? (
            <form
              className="schedule__other"
              onSubmit={(e) => {
                e.preventDefault();
                if (otherDate) choose(otherDate);
              }}
            >
              <DateField
                label="Another date"
                value={otherDate}
                min={today}
                required
                onChange={(e) => setOtherDate(e.target.value)}
              />
              <Button type="submit" busy={add.isPending} disabled={!otherDate}>
                Add
              </Button>
            </form>
          ) : (
            <Button variant="quiet" size="sm" icon="calendar" onClick={() => setPicking(true)}>
              Pick another date
            </Button>
          )}
        </div>
      </Dialog>
    </>
  );
}
