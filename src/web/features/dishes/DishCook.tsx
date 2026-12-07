/**
 * One cook on the dish page (design 6.5), read-only: its date, what everyone
 * thought, its photos, the Rate / Edit ratings button that leads to the day
 * rating sheet, and the Move / Remove menu.
 *
 * - `this`: the cook the page was opened from, in full ("This cook").
 * - `line`: the same cook when it has no feedback yet (tonight before anyone
 *   has rated, or a day to come): one line, under Last time.
 * - `last`: the most recent other cook, in full, where it is read before the
 *   next attempt ("Last time").
 * - `earlier`: any cook before that, compact.
 */
import { Link } from 'react-router';
import { dayState, formatFullDate, formatWeekday, formatWeekdayLong } from '../../../shared/dates';
import type { CookSummary } from '../../../shared/types';
import { useSheetLink } from '../../app/navigation';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { ButtonLink, Card, FeedbackList, Icon, PhotoThumbs, Pill, Score } from '../../ui';
import { CookMenu } from '../cooks/CookMenu';
import { listNames } from './nav-state';

export function DishCook({
  cook,
  as,
  onRemoved,
}: {
  cook: CookSummary;
  as: 'this' | 'line' | 'last' | 'earlier';
  onRemoved?: () => void;
}) {
  const { today, me } = useSession();
  const sheetLink = useSheetLink();
  const state = dayState(cook.date, today);
  const { stats } = cook;
  const iRated = cook.feedback.some((f) => f.person.id === me.id && f.stars != null);
  const menu = <CookMenu cook={cook} onRemoved={onRemoved} />;
  const focused = as === 'this' || as === 'line';
  const rate = (size: 'sm' | 'lg', primary: boolean) => (
    <ButtonLink
      to={paths.rateDay(cook.date, cook.id)}
      {...sheetLink}
      variant={primary ? 'primary' : 'secondary'}
      size={size}
      icon={iRated ? 'edit' : 'star'}
    >
      {iRated ? 'Edit ratings' : 'Rate'}
    </ButtonLink>
  );

  const date = focused ? (
    <h2 className={`dish__cook-date${as === 'this' ? ' dish__cook-date--focused' : ''}`}>
      {state === 'today' && 'Tonight · '}
      {as === 'this' ? formatWeekdayLong(cook.date) : formatWeekday(cook.date)},{' '}
      {formatFullDate(cook.date)}
    </h2>
  ) : (
    <h3 className="dish__cook-date">
      <Link to={paths.dishCook(cook.dish.id, cook.id)}>
        {formatWeekday(cook.date)}, {formatFullDate(cook.date)}
      </Link>
    </h3>
  );

  if (as === 'line') {
    // Nothing to read yet: the day, and the way to rate it once it is here.
    return (
      <Card>
        <div className="dish__cook-line">
          <div className="dish__cook-line-text">
            {date}
            <Pill tone={state === 'future' ? 'soft' : 'muted'}>
              {state === 'future' ? 'Planned' : 'No feedback yet'}
            </Pill>
          </div>
          {state !== 'future' && rate('sm', true)}
          {menu}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="dish__cook">
        <div className="dish__cook-head">
          {date}
          <Score
            average={stats.average}
            count={stats.ratingCount}
            size={as === 'this' ? 'lg' : undefined}
            emptyText={stats.hasActivity ? 'No ratings yet' : 'No feedback yet'}
          />
        </div>
        {stats.madeBy.length > 0 && (
          <div className="dish__cook-meta">
            <Icon name="chef" size={16} />
            <span>Made by {listNames(stats.madeBy)}</span>
          </div>
        )}
        <FeedbackList entries={cook.feedback} compact={as === 'earlier'} />
        <PhotoThumbs photos={cook.photos} name={cook.dish.name} />
        <div className="dish__cook-actions">
          {as === 'this' ? rate('lg', true) : rate('sm', false)}
          {menu}
        </div>
      </div>
    </Card>
  );
}
