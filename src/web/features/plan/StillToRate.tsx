/**
 * Still to rate (design section 5; 6.1): one small button beside the word
 * "Plan" over the Plan's title, "3 to rate", when the person picked on this device has dinners of
 * the last seven days they have given no stars to. With several it opens a
 * list of them over the page, newest first, each opening its day's rating
 * sheet; with one it opens that sheet at once. With none there is nothing
 * here. It adds no height: tonight's dinner stays where it is.
 */
import { useQuery } from '@tanstack/react-query';
import { daysBetween, formatMonthDay, formatWeekdayLong } from '../../../shared/dates';
import type { IsoDate, StillToRateDay } from '../../../shared/types';
import { queryKeys, useApi } from '../../api';
import { useSheetLink } from '../../app/navigation';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useScreenDetail, useUsage } from '../../app/usage';
import { ButtonLink, Menu } from '../../ui';

/** How many dishes a dinner names before "and N more". */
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
  const toRate = useQuery({
    queryKey: queryKeys.stillToRate(me.id),
    queryFn: () => api.stillToRate.get(me.id),
  });
  // How many it counted goes with the Plan's "screen opened" (design section 5, Usage log).
  useScreenDetail('/', toRate.data ? { toRate: toRate.data.days.length } : undefined);

  const days = toRate.data?.days ?? [];
  const pressed = (day: StillToRateDay) => () =>
    track('still_to_rate_pressed', { planDate: day.date }, {});
  const words = `${days.length} to rate`;
  const only = days.length === 1 ? days[0] : undefined;
  if (only) {
    return (
      <ButtonLink
        to={paths.rateDay(only.date)}
        size="sm"
        icon="star"
        aria-label={`${words}: ${dayWords(only.date, today)}, ${dishWords(only)}`}
        {...sheetLink}
        onClick={pressed(only)}
      >
        {words}
      </ButtonLink>
    );
  }
  if (days.length === 0) return null;
  return (
    <Menu
      label="Still to rate"
      align="start"
      button={{ text: words, icon: 'star', size: 'sm' }}
      items={days.map((day) => ({
        label: dayWords(day.date, today),
        detail: dishWords(day),
        to: paths.rateDay(day.date),
        link: sheetLink,
        onSelect: pressed(day),
      }))}
    />
  );
}
