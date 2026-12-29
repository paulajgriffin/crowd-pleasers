/**
 * Still to rate (design section 5; 6.1): above the Plan's days, the dinners of
 * the last seven days that the person picked on this device has given no
 * stars to, newest first, each opening its day's rating sheet. Three show,
 * then "N more". With none there is nothing here.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { daysBetween, formatMonthDay, formatWeekdayLong } from '../../../shared/dates';
import type { IsoDate, StillToRateDay } from '../../../shared/types';
import { queryKeys, useApi } from '../../api';
import { useSheetLink } from '../../app/navigation';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useScreenDetail, useUsage } from '../../app/usage';
import { ToRateList, ToRateRow } from '../../ui';

/** How many dinners show before "N more" (design 6.1). */
const SHOWN = 3;
/** How many dishes a row names before "and N more". */
const NAMED = 3;

/** "Yesterday", otherwise the weekday and date: "Saturday, Dec 26". */
function dayWords(date: IsoDate, today: IsoDate): string {
  return daysBetween(date, today) === 1
    ? 'Yesterday'
    : `${formatWeekdayLong(date)}, ${formatMonthDay(date)}`;
}

/** The day's dishes by name, in its order: the first three, then "and 2 more". */
function dishWords(day: StillToRateDay): string {
  const names = day.dishes.map((d) => d.name);
  const rest = names.length - NAMED;
  return rest > 0 ? `${names.slice(0, NAMED).join(', ')} and ${rest} more` : names.join(', ');
}

export function StillToRate() {
  const api = useApi();
  const { today, me } = useSession();
  const sheetLink = useSheetLink();
  const { track } = useUsage();
  const [showAll, setShowAll] = useState(false);
  const toRate = useQuery({
    queryKey: queryKeys.stillToRate(me.id),
    queryFn: () => api.stillToRate.get(me.id),
  });
  // How many it showed goes with the Plan's "screen opened" (design section 5, Usage log).
  useScreenDetail('/', toRate.data ? { toRate: toRate.data.days.length } : undefined);

  const days = toRate.data?.days ?? [];
  if (days.length === 0) return null;
  const held = showAll ? 0 : Math.max(0, days.length - SHOWN);
  return (
    <ToRateList
      title="Still to rate"
      more={held > 0 ? { label: `${held} more`, onClick: () => setShowAll(true) } : undefined}
    >
      {days.slice(0, days.length - held).map((day) => (
        <ToRateRow
          key={day.date}
          when={dayWords(day.date, today)}
          what={dishWords(day)}
          to={paths.rateDay(day.date)}
          link={{
            ...sheetLink,
            onClick: () => track('still_to_rate_pressed', { planDate: day.date }, {}),
          }}
        />
      ))}
    </ToRateList>
  );
}
