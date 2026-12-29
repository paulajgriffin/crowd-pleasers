/**
 * Design 6.5: the read-only dish page. It is also where a dish is cooked from
 * (6.12): the recipe in reading sizes with a multiple, a switch to keep the
 * screen on, and what was said last time beside the recipe.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  COOKING_MULTIPLIERS,
  cookingMultiplier,
  cookingRecipe,
  stepMultiplier,
} from '../../../shared/cooking';
import { formatFullDate } from '../../../shared/dates';
import { formatMinutes } from '../../../shared/details';
import { formatMultiplier } from '../../../shared/groceries';
import { hasRecipeText } from '../../../shared/recipe';
import type { DishDetail, IsoDate, Recipe } from '../../../shared/types';
import { errorMessage, isApiError, queryKeys, useApi, useApiMutation } from '../../api';
import { readMultipliers, writeMultiplier } from '../../app/multipliers';
import { paths } from '../../app/paths';
import { useKeepScreenOn } from '../../app/preferences';
import { useUsage } from '../../app/usage';
import { useSession } from '../../app/session';
import { canKeepScreenOn, useWakeLock } from '../../app/wake-lock';
import {
  Button,
  ButtonLink,
  Callout,
  CookingSteps,
  CookingText,
  EmptyState,
  ErrorState,
  Icon,
  IngredientLines,
  Initial,
  Loading,
  PageHeader,
  PhotoTile,
  Pill,
  RecipePart,
  RecipeYield,
  Score,
  Section,
  SiteIcon,
  StarsDisplay,
  Stepper,
  ToggleChip,
} from '../../ui';
import { DishCook } from './DishCook';
import { filterPath } from './DishFilter';
import { FROM_DISH_PAGE } from './nav-state';
import { readPlace, writePlace } from './place';
import { ScheduledNote, ScheduleDish } from './ScheduleDish';
import './dishes.css';

export function DishPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const dish = useQuery({ queryKey: queryKeys.dish(id), queryFn: () => api.dishes.get(id) });

  // Opened from a cook (a Plan card, the Plan's Cook button, another cook's date, an old cook link).
  const [params] = useSearchParams();
  const cookId = params.get('cook');
  const back = cookId
    ? { to: paths.plan(), label: 'Plan' }
    : { to: paths.dishes(), label: 'Dishes' };

  if (dish.isPending) return <Loading />;
  if (dish.isError) {
    const gone = isApiError(dish.error) && dish.error.code === 'not_found';
    return (
      <>
        <PageHeader title="Dish" back={back} />
        {gone ? (
          <EmptyState
            icon="utensils"
            title="That dish no longer exists"
            action={<ButtonLink to={paths.dishes()}>All dishes</ButtonLink>}
          />
        ) : (
          <ErrorState message={errorMessage(dish.error)} onRetry={() => dish.refetch()} />
        )}
      </>
    );
  }
  return <DishView dish={dish.data} cookId={cookId} back={back} />;
}

function DishView({
  dish,
  cookId,
  back,
}: {
  dish: DishDetail;
  cookId: string | null;
  back: { to: string; label: string };
}) {
  const { stats } = dish;
  const api = useApi();
  const navigate = useNavigate();
  const { today } = useSession();
  const cookQuery = useQuery({
    queryKey: queryKeys.cook(cookId ?? ''),
    queryFn: () => api.cooks.get(cookId!),
    enabled: cookId != null,
    // A removed cook is gone for good; don't retry it.
    retry: (count, error) => !(isApiError(error) && error.code === 'not_found') && count < 1,
  });
  // A cook of some other dish, or one that no longer exists, shows nothing.
  const cook = cookId && cookQuery.data?.dish.id === dish.id ? cookQuery.data : null;
  const cookPending = cookId != null && cookQuery.isPending;

  // Last time: the most recent counted cook other than the one the page was opened from.
  const last = dish.history.find((c) => c.id !== cook?.id) ?? null;
  const earlier = dish.history.filter((c) => c.id !== cook?.id && c.id !== last?.id);
  // This cook leads when it has something to read; otherwise Last time does.
  const thisFirst = cook != null && cook.stats.hasActivity;

  const [scheduled, setScheduled] = useState<string | null>(null);
  const hasSource = dish.linkUrl || dish.cookbookTitle || dish.cookbookPage || dish.details.author;
  // A stored recipe can hold details alone: that is not a recipe to read (section 5, Dish details).
  const recipe = hasRecipeText(dish.recipe) ? dish.recipe : null;
  const hasText = dish.notes || recipe;
  const restore = useApiMutation({ mutationFn: () => api.dishes.restore(dish.id) });

  // The browser tab is named for the dish, so a row of tabs reads as the dinner (6.12).
  useEffect(() => {
    const before = document.title;
    document.title = dish.name;
    return () => {
      document.title = before;
    };
  }, [dish.name]);

  // The multiple: the Groceries multiplier of the cook the page was opened from,
  // else one that lasts while the page is open (6.12).
  const [stored, setStored] = useState(readMultipliers);
  const [own, setOwn] = useState(1);
  const multiplier = cookingMultiplier(cookId && (cook || cookPending) ? stored[cookId] : own);
  const { track } = useUsage();
  const onStep = (by: 1 | -1) => {
    const next = stepMultiplier(multiplier, by);
    if (next !== multiplier) {
      track('dish_multiple_changed', { dishId: dish.id, cookId: cook?.id }, { multiple: next });
    }
    if (cook) {
      writeMultiplier(cook.id, next);
      setStored((m) => ({ ...m, [cook.id]: next }));
    } else setOwn(next);
  };

  // Keep screen on: a switch that starts off, one choice for every dish page today.
  const [keepOn, setKeepOn] = useKeepScreenOn(today);
  const offerKeepOn = recipe != null && canKeepScreenOn();
  useWakeLock(offerKeepOn && keepOn, () => setKeepOn(false));

  useKeptPlace(today, cook?.id ?? null);

  // Beside a recipe the photo is wider than it is tall, so that it and Last time
  // both fit the window's height while the recipe scrolls (design 6.5, Layout).
  const photo = (
    <div className="dish__photo">
      <PhotoTile
        photo={dish.cover}
        name={dish.name}
        variant="hero"
        ratio={recipe ? '16 / 10' : undefined}
        alt={dish.name}
      />
    </div>
  );

  const thisCook = cook && (
    <div className="dish__this-cook" role="group" aria-label="This cook">
      <DishCook
        cook={cook}
        as={thisFirst ? 'this' : 'line'}
        onRemoved={() => navigate(paths.dish(dish.id), { replace: true })}
      />
    </div>
  );
  const lastTime = last ? (
    <Section title="Last time">
      <div role="group" aria-label="Last time">
        <DishCook cook={last} as="last" />
      </div>
    </Section>
  ) : cook && !thisFirst ? (
    // Tonight's cook, or one to come, of a dish never cooked before.
    <Section title="Last time">
      <p className="cp-muted">First time making this.</p>
    </Section>
  ) : null;
  const cooks = (thisCook || lastTime) && (
    <div className="dish__cooks">
      {thisFirst && thisCook}
      {lastTime}
      {!thisFirst && thisCook}
    </div>
  );

  const notes = dish.notes && (
    <Section title="Notes">
      <p className="cp-prose">{dish.notes}</p>
    </Section>
  );
  // A dish that needs details says so where its recipe would be (design 6.5).
  const needsDetails = dish.needsDetails && (
    <Section title="No recipe yet">
      <p className="cp-muted">
        With a recipe, this dish gets a grocery list, its diets and amounts to cook from. If it
        needs none, say so when you edit it.
      </p>
      <div>
        <ButtonLink to={paths.dishEdit(dish.id)} state={FROM_DISH_PAGE} icon="edit" size="sm">
          Add details
        </ButtonLink>
      </div>
    </Section>
  );
  // Said by the line above for a dish that needs details, and not wanted for one that needs none.
  const nothingYet = !hasText && !hasSource && !dish.needsDetails && !dish.noRecipeNeeded && (
    <p className="cp-muted">
      No recipe, notes or source yet.{' '}
      <Link to={paths.dishEdit(dish.id)} state={FROM_DISH_PAGE}>
        Add them
      </Link>
      .
    </p>
  );

  const facts = (
    <div className="dish__facts">
      <div className="dish__headline" aria-label="Summary">
        {stats.timesCooked === 0 ? (
          <Pill tone="muted">Never cooked</Pill>
        ) : (
          <>
            <Score
              average={stats.average}
              count={stats.ratingCount}
              size="lg"
              emptyText="No ratings yet"
            />
            <div className="dish__headline-meta">
              <span>Cooked {stats.timesCooked}×</span>
              {stats.lastCooked && <span>Last cooked {formatFullDate(stats.lastCooked)}</span>}
            </div>
          </>
        )}
      </div>
      {dish.perPerson.length > 0 && (
        <Section title="By person">
          <ul className="dish__people" aria-label="Average by person">
            {dish.perPerson.map((p) => (
              <li key={p.person.id}>
                <span className="dish__person-name">
                  <Initial name={p.person.name} />
                  {p.person.name}
                </span>
                <StarsDisplay value={p.average} size={18} />
                <span className="dish__person-avg">{p.average.toFixed(1)}</span>
                <span className="dish__person-count cp-muted">
                  {p.count} {p.count === 1 ? 'rating' : 'ratings'}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
  // Details (design 6.5), each where it is used. What the dish is goes above
  // its name; the description under it; the times on the yield line; the author in Source.
  const d = dish.details;
  // What the dish is, each word a link to the dishes that share it (design 6.5).
  const whatItIs = [
    ...(d.course ? [{ label: d.course, to: filterPath({ courses: [d.course] }) }] : []),
    ...d.cuisine.map((c) => ({ label: c, to: filterPath({ cuisines: [c] }) })),
    ...d.method.map((m) => ({ label: m, to: filterPath({ methods: [m] }) })),
  ];
  const times = [
    d.totalMinutes !== null ? formatMinutes(d.totalMinutes) : null,
    d.handsOnMinutes !== null ? `${formatMinutes(d.handsOnMinutes)} hands-on` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // The description, then the dish's tags as a row of small labels, each a link
  // to the dishes with that tag (design 6.5, Tags).
  const description = (d.description || dish.tags.length > 0) && (
    <>
      {d.description && <p className="cp-prose dish__description">{d.description}</p>}
      {dish.tags.length > 0 && (
        <ul className="dish__tags" aria-label="Tags">
          {dish.tags.map((tag) => (
            <li key={tag.id}>
              <Pill to={filterPath({ tags: [tag.id] })}>{tag.name}</Pill>
            </li>
          ))}
        </ul>
      )}
    </>
  );
  const source = hasSource && (
    <Section title="Source">
      <ul className="dish__source">
        {dish.linkUrl && (
          <li>
            <SiteIcon src={dish.siteIcon} fallback={<Icon name="link" size={18} />} />
            <a
              href={dish.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('recipe_link_opened', { dishId: dish.id }, {})}
              onAuxClick={(e) => {
                if (e.button === 1) track('recipe_link_opened', { dishId: dish.id }, {});
              }}
            >
              {displayLink(dish.linkUrl)}
            </a>
          </li>
        )}
        {(dish.cookbookTitle || dish.cookbookPage) && (
          <li>
            <Icon name="book" size={18} />
            <span>
              {dish.cookbookTitle && <cite>{dish.cookbookTitle}</cite>}
              {dish.cookbookTitle && dish.cookbookPage && ', '}
              {dish.cookbookPage && `page ${dish.cookbookPage}`}
            </span>
          </li>
        )}
        {dish.details.author && (
          <li>
            <Icon name="chef" size={18} />
            <span>By {dish.details.author}</span>
          </li>
        )}
      </ul>
    </Section>
  );
  const earlierCooks = (
    <Section title="Earlier">
      {earlier.length === 0 ? (
        <p className="cp-muted">
          {dish.history.length === 0
            ? 'Nothing yet. Each time it is cooked and rated, what everyone thought shows up here.'
            : 'No other times yet.'}
        </p>
      ) : (
        <ol className="dish__history" aria-label="Earlier">
          {earlier.map((c) => (
            <li key={c.id}>
              <DishCook cook={c} as="earlier" />
            </li>
          ))}
        </ol>
      )}
    </Section>
  );

  return (
    <article className="dish">
      <PageHeader
        title={dish.name}
        eyebrow={
          whatItIs.length > 0
            ? whatItIs.map((word, i) => (
                <Fragment key={word.to}>
                  {i > 0 && ' · '}
                  <Link to={word.to}>{word.label}</Link>
                </Fragment>
              ))
            : undefined
        }
        back={back}
        actions={
          <>
            {/* By what it changes: the screen and the dish by the title (design 6.5). */}
            {offerKeepOn && (
              <ToggleChip
                icon="sun"
                pressed={keepOn}
                onChange={(on) => {
                  track('keep_screen_on_switched', { dishId: dish.id }, { on });
                  setKeepOn(on);
                }}
              >
                Keep screen on
              </ToggleChip>
            )}
            {/* An archived dish is restored before it is scheduled (design 6.5). */}
            {!dish.archived && (
              <ScheduleDish dishId={dish.id} dishName={dish.name} onAdded={setScheduled} />
            )}
            <ButtonLink to={paths.dishEdit(dish.id)} state={FROM_DISH_PAGE} icon="edit">
              Edit
            </ButtonLink>
            <ButtonLink to={paths.dishNew()} icon="plus">
              New dish
            </ButtonLink>
          </>
        }
      />
      {scheduled && <ScheduledNote date={scheduled} />}
      {dish.archived && (
        <div className="dish__archived" role="status">
          <Pill tone="muted">Archived</Pill>
          <span className="cp-muted">Not in the Dishes list or Ideas. Its history is kept.</span>
          <Button size="sm" busy={restore.isPending} onClick={() => restore.mutate()}>
            Restore
          </Button>
          {restore.isError && <ErrorState message={errorMessage(restore.error)} />}
        </div>
      )}

      {recipe ? (
        /*
          A page for reading the recipe. Phone: photo, This cook and Last time,
          notes and recipe, then the numbers, the source and Earlier. Desktop:
          the recipe has the wide, left column; the photo and the two cooks are
          on the right and stay in view while it scrolls; the rest is under both.
        */
        <>
          <div className="dish__layout dish__layout--recipe">
            <div className="dish__side">
              {photo}
              {cooks}
            </div>
            <div className="dish__main">
              {description}
              {notes}
              <DishRecipe
                dish={dish}
                recipe={recipe}
                times={times}
                multiplier={multiplier}
                onStep={onStep}
                canStep={!cookPending}
              />
            </div>
          </div>
          <div className="dish__below">
            {facts}
            {source}
            {earlierCooks}
          </div>
        </>
      ) : (
        // No recipe: the photo keeps the left, with the rest on the right in the same order.
        <div className="dish__layout">
          <div className="dish__lead">{photo}</div>
          <div className="dish__rest">
            {description}
            {cooks}
            {times && <p className="cp-muted">{times}</p>}
            {notes}
            {needsDetails}
            {nothingYet}
            {facts}
            {source}
            {earlierCooks}
          </div>
        </div>
      )}
    </article>
  );
}

const SAID: Record<number, string> = {
  0.5: 'halved',
  1.5: 'multiplied by 1½',
  2: 'doubled',
  3: 'tripled',
  4: 'multiplied by 4',
};

/**
 * The recipe, set out to cook from: the yield line with the multiple after it
 * ("Amounts" when the recipe has no yield), the whole ingredient list with each
 * amount in bold, and the steps in reading size. A free-text recipe is shown
 * as written, with no multiple.
 */
function DishRecipe({
  dish,
  recipe: stored,
  times,
  multiplier,
  onStep,
  canStep,
}: {
  dish: DishDetail;
  recipe: Recipe;
  /** How long it takes ("40 min · 10 min hands-on"), or empty: read with the yield (design 6.5). */
  times: string;
  multiplier: number;
  onStep: (by: 1 | -1) => void;
  /** False while the cook whose multiple this is has not loaded. */
  canStep: boolean;
}) {
  const recipe = useMemo(() => cookingRecipe(stored, multiplier), [stored, multiplier]);
  const at = COOKING_MULTIPLIERS.indexOf(multiplier);
  const scaled = recipe.scalable && multiplier !== 1;
  const steps = recipe.steps.map((s) => ({
    section: s.section,
    text: s.text,
    note: s.ownAmount ? 'The amounts written in this step are for ×1.' : undefined,
  }));
  return (
    <Section title="Recipe">
      <div className="dish__recipe">
        {(recipe.scalable || recipe.recipeYield || times) && (
          <RecipeYield
            asWritten={recipe.recipeYield?.asWritten}
            aside={recipe.scalable || recipe.recipeYield ? times : undefined}
            control={
              recipe.scalable && (
                <Stepper
                  label={`${dish.name} amount`}
                  value={formatMultiplier(multiplier)}
                  canDecrement={canStep && at > 0}
                  canIncrement={canStep && at < COOKING_MULTIPLIERS.length - 1}
                  onDecrement={() => onStep(-1)}
                  onIncrement={() => onStep(1)}
                />
              )
            }
          >
            {recipe.recipeYield?.text ?? (recipe.scalable ? 'Amounts' : times)}
          </RecipeYield>
        )}
        {scaled && (
          <Callout label="About these amounts">
            Amounts are {SAID[multiplier]}. Numbers written into the steps, pan sizes, temperatures
            and times are as the recipe gives them.
          </Callout>
        )}
        {recipe.ingredients.length > 0 && (
          <RecipePart title="Ingredients">
            <IngredientLines
              lines={recipe.ingredients}
              label={`Ingredients for ${dish.name}`}
              size="read"
              columns
            />
          </RecipePart>
        )}
        {steps.length > 0 && (
          <RecipePart title="Steps">
            <CookingSteps steps={steps} />
          </RecipePart>
        )}
        {recipe.text &&
          (recipe.ingredients.length > 0 ? (
            <RecipePart title="Steps">
              <CookingText text={recipe.text} />
            </RecipePart>
          ) : (
            <CookingText text={recipe.text} />
          ))}
      </div>
    </Section>
  );
}

/**
 * A page opened from a cook reopens where it was left, until the day changes
 * (design 6.12): going to another of the dinner's dishes and back does not
 * lose the step. The place is kept on the device, by cook.
 */
function useKeptPlace(today: IsoDate, cookId: string | null) {
  useEffect(() => {
    if (!cookId) return;
    let top = readPlace(today, cookId);
    // After the router has put the new page at its top.
    const frame = top > 0 ? requestAnimationFrame(() => window.scrollTo(0, top)) : 0;
    let timer: number | undefined;
    const keep = () => writePlace(today, cookId, top);
    const onScroll = () => {
      top = window.scrollY;
      window.clearTimeout(timer);
      timer = window.setTimeout(keep, 300);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') keep();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', keep);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', keep);
      keep();
    };
  }, [today, cookId]);
}

/** "smittenkitchen.com/2010/04/new-york-cheesecake" — readable without the scheme. */
function displayLink(url: string): string {
  try {
    const u = new URL(url);
    const rest = `${u.pathname}${u.search}`.replace(/\/$/, '');
    return `${u.host.replace(/^www\./, '')}${rest}`;
  } catch {
    return url;
  }
}
