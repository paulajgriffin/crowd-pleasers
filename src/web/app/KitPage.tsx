/**
 * /kit: every kit component, plus three composed samples (a Plan day column,
 * a rating-sheet section, a cook summary block) for the style check before
 * Phase 0.2. Uses the fixtures directly so it never changes as data does.
 * The samples are only sketches for judging the look; the real screens are
 * built in Phase 0.2.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { formatAgo, formatMonthDay, formatWeekday } from '../../shared/dates';
import { buildFixtures, fixtureSiteIconUrls } from '../../shared/fixtures';
import { cookingRecipe } from '../../shared/cooking';
import { recipeFromText } from '../../shared/recipe';
import type { CookCard, DishListItem } from '../../shared/types';
import { createViews } from '../../shared/views';
import {
  AddButton,
  AddSlot,
  Button,
  BookmarkButton,
  ButtonAnchor,
  ButtonLink,
  Card,
  ChoiceList,
  ConfirmDialog,
  DateField,
  DayNoteLine,
  DayPanel,
  DishSectionHead,
  FeedbackList,
  PhotoGallery,
  RaterList,
  RaterRow,
  FoundIngredients,
  Picked,
  RecipeBox,
  RecipeBoxDish,
  Callout,
  CookingSteps,
  CookingText,
  IngredientLines,
  RecipePart,
  RecipeYield,
  ResultLine,
  DishCard,
  DishRow,
  EmptyState,
  ErrorState,
  IconButton,
  Loading,
  MealCard,
  Menu,
  NameChip,
  PageHeader,
  PhotoInput,
  PhotoThumbs,
  PhotoTile,
  SiteIcon,
  Pill,
  Row,
  SavedMark,
  Score,
  SearchBox,
  Section,
  Shelf,
  Select,
  StatusLine,
  Stack,
  StarsDisplay,
  StarsInput,
  TextArea,
  TextField,
  ToggleChip,
  CheckLine,
  Disclosure,
  Icon,
  ListGroup,
  Stepper,
  type SaveState,
} from '../ui';
import { useSession } from './session';
import './kit-page.css';

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div className="kit-swatch">
      <span className="kit-swatch__chip" style={{ background: `var(${varName})` }} />
      <span className="kit-swatch__name">{name}</span>
      <code className="kit-swatch__var">{varName}</code>
    </div>
  );
}

function Specimen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="kit-specimen">
      <h2 className="kit-specimen__title">{title}</h2>
      <div className="kit-specimen__body">{children}</div>
    </section>
  );
}

/** Stepper, CheckLine, ListGroup and Disclosure, as on the Groceries tab (design 6.11). */
function GroceryKit() {
  const steps = ['Skip', '×½', '×1', '×1½', '×2'];
  const [at, setAt] = useState(2);
  const [ticked, setTicked] = useState<Record<string, boolean>>({ tomato: true });
  const [open, setOpen] = useState(false);
  const lines = [
    { key: 'onions', title: '3 onions', detail: 'Black bean soup · Hamburgers' },
    { key: 'tomato', title: '1 tomato', detail: 'Hamburgers' },
  ];
  return (
    <Specimen title="Groceries: Stepper, CheckLine, ListGroup, Disclosure, basket icon">
      <Row gap={4}>
        <Stepper
          label="Black bean soup amount"
          value={steps[at] ?? ''}
          muted={at === 0}
          canDecrement={at > 0}
          canIncrement={at < steps.length - 1}
          onDecrement={() => setAt(at - 1)}
          onIncrement={() => setAt(at + 1)}
        />
        <Icon name="basket" size={24} />
        <Icon name="minus" size={24} />
      </Row>
      <ListGroup title="Produce" aside="A note beside the heading">
        {lines.map((l) => (
          <li key={l.key}>
            <CheckLine
              checked={ticked[l.key] ?? false}
              onChange={(on) => setTicked({ ...ticked, [l.key]: on })}
              title={l.title}
              detail={l.detail}
            />
          </li>
        ))}
      </ListGroup>
      <Disclosure summary="Shopping for Mon 23 – Sun 29" open={open} onToggle={setOpen}>
        What is folded away.
      </Disclosure>
    </Specimen>
  );
}

const MENU_ITEMS = [
  { label: 'Move to another day', icon: 'calendar' as const, onSelect: () => {} },
  { label: 'Remove', icon: 'trash' as const, danger: true, onSelect: () => {} },
];

const TO_RATE_ITEMS = [
  { label: 'Yesterday', detail: 'Simple lasagna, Green salad', to: '#' },
  {
    label: 'Saturday, Dec 26',
    detail: 'Roast turkey, Cranberry sauce, Dressing and 2 more',
    to: '#',
  },
  { label: 'Friday, Dec 25', detail: 'Miso chicken', to: '#' },
];

/** Menu in a scrolling box: its list opens over the page, so the box cannot cut it off. */
function MenuKit() {
  return (
    <Specimen title="Menu: opens over the page, and upward near the bottom of the window">
      <div className="kit-scrollbox">
        {['Roast turkey', 'Cranberry sauce', 'Dressing', 'Potato gratin', 'Apple pie'].map((n) => (
          <div key={n} className="kit-scrollbox__line">
            <span>{n}</span>
            <Menu label={`Actions for ${n}`} items={MENU_ITEMS} />
          </div>
        ))}
      </div>
      <p className="cp-muted">
        The box scrolls and is shorter than a menu. Scroll this line to the bottom of the window and
        the menu opens upward.
      </p>
      <PageHeader
        eyebrow={
          <>
            Plan
            <Menu
              label="Still to rate"
              align="start"
              button={{ text: '3 to rate', icon: 'star', size: 'sm' }}
              items={TO_RATE_ITEMS}
            />
          </>
        }
        title="Dec 29 – Jan 4"
      />
      <p className="cp-muted">
        With a button of its own, and items that are links with a second line: a count that opens a
        short list of places to go. In a PageHeader&rsquo;s eyebrow the button is drawn short, so
        the header is no taller for it.
      </p>
    </Specimen>
  );
}

/** The recipe box in both forms and with both headings (design 6.1). */
function RecipeBoxKit({ dishes }: { dishes: DishListItem[] }) {
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState<string[]>([dishes[2]?.id ?? '']);
  const shown = dishes
    .filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 8);
  const meta = (d: DishListItem, i: number) =>
    i === 1 ? (
      'On Thu, Nov 26'
    ) : d.stats.average != null ? (
      <>
        <Score average={d.stats.average} count={d.stats.ratingCount} showCount={false} />
        <span>Nov 16</span>
      </>
    ) : (
      'Never made'
    );
  // A first list of rows ahead of the cards (the Plan's suggested dishes).
  const [showAll, setShowAll] = useState(false);
  const first = dishes.slice(0, 5);
  const rest = dishes.slice(5, 13);
  const reasons = [
    'Added 3 days ago',
    <>
      Uses <Picked>fresh basil</Picked> and <Picked>onion</Picked>, like tonight’s dinner
    </>,
    'Added 4 weeks ago',
    'On Thu, Nov 26',
    <FoundIngredients
      key="found"
      items={[
        { before: '1 pound ', food: 'chicken thighs' },
        { before: '5 ounces ', food: 'spinach' },
      ]}
    />,
  ];
  return (
    <>
      <Specimen title="RecipeBox: browsing as cards, and adding to a day as a list">
        <div className="kit-boxes">
          <div className="kit-box kit-box--cards">
            <RecipeBox
              title="What could go on the plan"
              hint="Drag a dish onto a day, or pick a day with its + to add to it."
              search={{
                value: query,
                onChange: setQuery,
                label: 'Search your dishes',
                placeholder: 'Search your dishes',
              }}
              heading="All dishes"
              note="Newest first"
              form="cards"
            >
              {shown.map((d, i) => (
                <RecipeBoxDish
                  key={d.id}
                  form="cards"
                  dish={d}
                  to="#"
                  meta={meta(d, i)}
                  dimmed={i === 1}
                />
              ))}
            </RecipeBox>
          </div>
          <div className="kit-box kit-box--list">
            <RecipeBox
              title="What could go on the plan"
              adding={{ day: 'Saturday, Nov 28', onDone: () => {} }}
              hint="Add puts a dish on Saturday. Clicking a dish opens it."
              search={{
                value: query,
                onChange: setQuery,
                label: 'Search your dishes',
                placeholder: 'Search your dishes',
              }}
              extra={<p className="cp-muted">On this day: {dishes[2]?.name}</p>}
              heading="All dishes"
              note="Newest first"
              form="list"
              after={
                query.trim() ? <AddSlot>Add "{query.trim()}" as a new dish</AddSlot> : undefined
              }
            >
              {shown.map((d, i) => (
                <RecipeBoxDish
                  key={d.id}
                  form="list"
                  dish={d}
                  to="#"
                  meta={meta(d, i)}
                  dimmed={i === 1}
                  action={
                    <AddButton
                      added={added.includes(d.id)}
                      label={`${added.includes(d.id) ? 'Added' : 'Add'} ${d.name}`}
                      onAdd={() => setAdded([...added, d.id])}
                    />
                  }
                />
              ))}
            </RecipeBox>
          </div>
        </div>
      </Specimen>
      <Specimen title="RecipeBox: a first list of rows ahead of its own dishes, with a control that shows the rest; Picked: a food picked out in a row's line; FoundIngredients: the ingredients a search found a dish by (the last row); oneLine: a row's line cut short beside Add (the second box)">
        <div className="kit-boxes">
          <div className="kit-box kit-box--cards">
            <RecipeBox
              title="What could go on the plan"
              hint="Drag a dish onto a day, or pick a day with its + to add to it."
              search={{
                value: query,
                onChange: setQuery,
                label: 'Search your dishes',
                placeholder: 'Search your dishes',
              }}
              first={{
                heading: 'Suggested',
                note: 'For the week ahead',
                children: first
                  .slice(0, showAll ? 5 : 3)
                  .map((d, i) => (
                    <RecipeBoxDish
                      key={d.id}
                      form="list"
                      dish={d}
                      to="#"
                      meta={<span>{reasons[i]}</span>}
                      dimmed={i === 3}
                    />
                  )),
                more: showAll
                  ? undefined
                  : { label: '2 more suggested', onClick: () => setShowAll(true) },
              }}
              heading="Other dishes"
              note="Newest first"
              form="cards"
            >
              {rest.map((d, i) => (
                <RecipeBoxDish key={d.id} form="cards" dish={d} to="#" meta={meta(d, i + 5)} />
              ))}
            </RecipeBox>
          </div>
          <div className="kit-box kit-box--list">
            <RecipeBox
              title="What could go on the plan"
              adding={{ day: 'Saturday, Nov 28', onDone: () => {} }}
              hint="Add puts a dish on Saturday. Clicking a dish opens it."
              search={{
                value: query,
                onChange: setQuery,
                label: 'Search your dishes',
                placeholder: 'Search your dishes',
              }}
              first={{
                heading: 'Suggested',
                note: 'For the week ahead',
                // Beside Add the line has half the box: `oneLine` cuts it short.
                children: first.slice(0, 4).map((d, i) => (
                  <RecipeBoxDish
                    key={d.id}
                    form="list"
                    dish={d}
                    to="#"
                    meta={
                      i === 3 ? (
                        <>
                          <Score average={4.6} showCount={false} />
                          <span>last had 5 weeks ago</span>
                        </>
                      ) : (
                        <span>{i === 0 ? 'On Sat, Nov 28' : reasons[i]}</span>
                      )
                    }
                    dimmed={i === 0}
                    oneLine
                    action={
                      <AddButton
                        added={i === 0}
                        label={`${i === 0 ? 'Added' : 'Add'} ${d.name}`}
                        onAdd={() => {}}
                      />
                    }
                  />
                )),
              }}
              heading="Other dishes"
              note="Newest first"
              form="list"
            >
              {rest.map((d, i) => (
                <RecipeBoxDish
                  key={d.id}
                  form="list"
                  dish={d}
                  to="#"
                  meta={meta(d, i + 5)}
                  action={<AddButton added={false} label={`Add ${d.name}`} onAdd={() => {}} />}
                />
              ))}
            </RecipeBox>
          </div>
        </div>
      </Specimen>
    </>
  );
}

/** The desktop Plan's pieces (design 6.1, the worktop). */
function WorktopKit({ cooks }: { cooks: CookCard[] }) {
  const menu = (c: CookCard) => <Menu label={`Actions for ${c.dish.name}`} items={MENU_ITEMS} />;
  return (
    <>
      <Specimen title="MealCard and DishRow: a day's dishes as equal rows, one under another">
        <div className="kit-worktop">
          <MealCard>
            {cooks.map((c, i) => (
              <DishRow
                key={c.id}
                dish={c.dish}
                to="#"
                action={
                  i === cooks.length - 1 ? (
                    <Button variant="primary" icon="star" size="sm">
                      Rate
                    </Button>
                  ) : undefined
                }
                meta={
                  c.stats.ratingCount > 0 ? (
                    <Score
                      average={c.stats.average}
                      count={c.stats.ratingCount}
                      showCount={false}
                    />
                  ) : undefined
                }
                end={menu(c)}
              />
            ))}
          </MealCard>
          <p className="kit-sample__label">A past day (quiet), one dish with no feedback</p>
          <MealCard quiet>
            {cooks.slice(0, 2).map((c, i) => (
              <DishRow
                key={c.id}
                dish={c.dish}
                to="#"
                muted={i === 1}
                meta={i === 1 ? 'No feedback' : <Score average={4.5} count={2} showCount={false} />}
                end={menu(c)}
              />
            ))}
          </MealCard>
          <p className="kit-sample__label">Dragging a dish here: data-drop-mark</p>
          <MealCard>
            {cooks.map((c, i) => (
              <div key={c.id} data-drop-mark={i === 1 ? 'before' : undefined}>
                <DishRow dish={c.dish} to="#" end={menu(c)} />
              </div>
            ))}
          </MealCard>
          <p className="kit-sample__label">
            A narrow card: the names wrap, the action stays before the last row&apos;s menu
          </p>
          <div className="kit-worktop__narrow">
            <MealCard>
              {cooks.map((c, i) => (
                <div key={c.id} data-drop-mark={i === 1 ? 'before' : undefined}>
                  <DishRow
                    dish={c.dish}
                    to="#"
                    action={
                      i === cooks.length - 1 ? (
                        <Button variant="primary" icon="star" size="sm">
                          Rate
                        </Button>
                      ) : undefined
                    }
                    end={menu(c)}
                  />
                </div>
              ))}
            </MealCard>
          </div>
          <p className="kit-sample__label">DishRow with its own surface (the recipe box's list)</p>
          <DishRow surface dish={cooks[0]!.dish} to="#" meta="Never made" />
        </div>
      </Specimen>
      <Specimen title="AddButton: Add and Added, in a DishCard's footer and at the end of a DishRow">
        <div className="kit-cards">
          {cooks.slice(0, 2).map((c, i) => (
            <DishCard
              key={c.id}
              layout="stack"
              dish={c.dish}
              to="#"
              meta="Never made"
              footer={
                <AddButton
                  added={i === 1}
                  label={`${i === 1 ? 'Added' : 'Add'} ${c.dish.name}`}
                  onAdd={() => {}}
                />
              }
            />
          ))}
          <DishRow
            surface
            dish={cooks[2]!.dish}
            to="#"
            meta="Never made"
            end={<AddButton added={false} label={`Add ${cooks[2]!.dish.name}`} onAdd={() => {}} />}
          />
        </div>
      </Specimen>
      <Specimen title="PageHeader, compact: the desktop Plan's heading">
        <div className="kit-worktop">
          <PageHeader
            compact
            eyebrow="Plan"
            title="Nov 23 – Dec 1"
            actions={
              <Button variant="quiet" icon="chevron-left">
                Earlier
              </Button>
            }
          />
        </div>
      </Specimen>
      <Specimen title="DayPanel as a row: the days of the desktop Plan">
        <div className="kit-worktop">
          <DayPanel layout="row" tone="past" title="Mon" subtitle="Nov 23">
            <MealCard quiet>
              <DishRow
                dish={cooks[0]!.dish}
                to="#"
                muted
                meta="No feedback"
                end={menu(cooks[0]!)}
              />
            </MealCard>
          </DayPanel>
          <DayPanel
            layout="row"
            tone="today"
            title="Tue"
            subtitle="Nov 24"
            badge={<Pill tone="accent">Today</Pill>}
          >
            <MealCard>
              <DishRow
                dish={cooks[1]!.dish}
                to="#"
                action={
                  <Button variant="primary" icon="star" size="sm">
                    Rate
                  </Button>
                }
                end={menu(cooks[1]!)}
              />
            </MealCard>
          </DayPanel>
          <DayPanel layout="row" title="Thu" subtitle="Nov 26" note="Thanksgiving" picked>
            <MealCard>
              {cooks.map((c) => (
                <DishRow key={c.id} dish={c.dish} to="#" end={menu(c)} />
              ))}
            </MealCard>
          </DayPanel>
          <DayPanel layout="row" title="Wed" subtitle="Nov 25">
            <DayNoteLine
              layout="line"
              icon="utensils"
              text="Dining out: order pizza"
              menu={<Menu label="Actions for the note" items={MENU_ITEMS} />}
            />
          </DayPanel>
          <DayPanel layout="row" title="Sat" subtitle="Nov 28">
            <AddSlot icon={null} align="start">
              Nothing planned
            </AddSlot>
          </DayPanel>
          <DayPanel layout="row" title="Sun" subtitle="Nov 29" picked>
            <AddSlot icon={null} align="start">
              Nothing planned
            </AddSlot>
          </DayPanel>
          <AddSlot>Add "Pumpkin soup" as a new dish</AddSlot>
          <p className="kit-sample__label">
            A dish dragged over a day it can go to, and one it can't
          </p>
          <DayPanel layout="row" title="Fri" subtitle="Nov 27" data-drop="ok" data-drop-over="true">
            <MealCard>
              <DishRow dish={cooks[2]!.dish} to="#" end={menu(cooks[2]!)} />
            </MealCard>
          </DayPanel>
          <DayPanel layout="row" title="Sat" subtitle="Nov 28" data-drop="no">
            <MealCard>
              <DishRow dish={cooks[0]!.dish} to="#" end={menu(cooks[0]!)} />
            </MealCard>
          </DayPanel>
        </div>
      </Specimen>
    </>
  );
}

/** A recipe to cook from (design 6.5), doubled: the steps, the list, and the yield line with the multiple. */
function CookingRecipeKit() {
  const recipe = cookingRecipe(
    recipeFromText(
      'Serves 4\n\nIngredients\n- 6 cups chicken stock\n- 2 tablespoons butter\n- 1 1/2 cups arborio rice\nTo finish:\n- Zest of 1 lemon\n- 1 cup grated parmesan\n\nSteps\n1. Warm the stock in a small pan and keep it at a bare simmer.\n2. Toast the rice in 1 tablespoon of the butter, then add the stock a ladle at a time, stirring, until just tender.\nFinish\n3. Off the heat, stir in the parmesan and the lemon zest.',
    )!,
    2,
  );
  return (
    <Specimen title="Recipe for cooking: CookingSteps, IngredientLines (here at ×2)">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 40, alignItems: 'start' }}>
        <div style={{ flex: '1 1 320px', maxWidth: 640, minWidth: 0 }}>
          <CookingSteps
            steps={recipe.steps.map((s) => ({
              ...s,
              note: s.ownAmount ? 'The amounts written in this step are for ×1.' : undefined,
            }))}
          />
        </div>
        <div style={{ flex: '0 1 280px', minWidth: 0 }}>
          <IngredientLines lines={recipe.ingredients} />
        </div>
      </div>
      <p className="cp-muted">
        On the dish page (design 6.5): the yield line with the multiple and the times after it, then
        each part under its heading, the list in the reading size with columns where there is room
        for two.
      </p>
      <RecipeYield
        asWritten={recipe.recipeYield?.asWritten}
        control={
          <Stepper label="Sample amount" value="×2" onDecrement={() => {}} onIncrement={() => {}} />
        }
        aside="1 hr 30 min · 20 min hands-on"
      >
        {recipe.recipeYield?.text}
      </RecipeYield>
      <RecipePart title="Ingredients">
        <IngredientLines lines={recipe.ingredients} size="read" columns />
      </RecipePart>
      <CookingText
        text={
          'Marinate 2 lb boneless thighs in olive oil, lemon and garlic.\n\nGrill 5–6 minutes a side.'
        }
      />
    </Specimen>
  );
}
export function KitPage() {
  const { today } = useSession();
  const views = useMemo(
    () =>
      createViews(
        buildFixtures(today),
        (p) => ({
          id: p.id,
          url: p.sourceUrl ?? '',
          thumbUrl: p.sourceUrl ?? '',
        }),
        (s) => fixtureSiteIconUrls[s.host] ?? '',
      ),
    [today],
  );
  const tonight = views.plan(today, today, today).days[0]!;
  const tacos = views.cookSummary('c-05')!;
  const soup = tonight.cooks[0]!;
  const dishes = views.dishList({}, today);

  const [stars, setStars] = useState<Record<string, number | null>>({
    'p-penny': 4,
    'p-theo': 5,
    'p-hana': null,
  });
  const [madeIt, setMadeIt] = useState(true);
  const [comment, setComment] = useState('Crema needed more lime');
  const [expanded, setExpanded] = useState<string>('p-penny');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [query, setQuery] = useState('chi');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [demoStars, setDemoStars] = useState<number | null>(3);

  const results = dishes
    .filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 4);

  const sheetPeople = [
    { id: 'p-penny', name: 'Penny', you: true },
    { id: 'p-theo', name: 'Theo' },
    { id: 'p-hana', name: 'Hana' },
  ];

  return (
    <div className="kit">
      <PageHeader
        eyebrow="Style check"
        title="UI kit"
        actions={<ButtonLink to="/">Back to the app</ButtonLink>}
      />
      <p className="kit-lede">
        Every shared control, and the larger pieces the screens are built from. Screens use only
        these; anything new is added here first.
      </p>

      <h2 className="kit-part">Composed samples</h2>
      <div className="kit-samples">
        {/* Plan: one day */}
        <div className="kit-sample">
          <p className="kit-sample__label">Plan: DayPanel</p>
          <DayPanel
            title={formatWeekday(tonight.date)}
            subtitle={formatMonthDay(tonight.date)}
            badge={<Pill tone="accent">Today</Pill>}
            tone="today"
            footer={
              <>
                <Button variant="primary" icon="star" block>
                  Rate
                </Button>
                <Button variant="quiet" icon="plus" size="sm" block>
                  Add a dish
                </Button>
              </>
            }
          >
            {tonight.cooks.map((c) => (
              <DishCard
                key={c.id}
                layout="stack"
                dish={c.dish}
                to="#"
                meta={
                  c.stats.ratingCount > 0 ? (
                    <Score average={c.stats.average} count={c.stats.ratingCount} />
                  ) : undefined
                }
                menu={
                  <Menu
                    tone={c.dish.cover ? 'onphoto' : 'plain'}
                    items={[
                      { label: 'Move to another day', icon: 'calendar', onSelect: () => {} },
                      { label: 'Remove', icon: 'trash', danger: true, onSelect: () => {} },
                    ]}
                  />
                }
              />
            ))}
          </DayPanel>
          <DayPanel title="Mon" subtitle="Nov 2" tone="past">
            <DishCard
              layout="stack"
              dish={views.cookCard('c-07')!.dish}
              to="#"
              muted
              meta={<Pill tone="muted">No feedback</Pill>}
            />
          </DayPanel>
          <DayPanel title="Tue" subtitle="Nov 3" tone="past">
            <DayNoteLine
              text="Leftovers"
              menu={
                <Menu
                  items={[
                    { label: 'Edit', icon: 'edit', onSelect: () => {} },
                    { label: 'Remove', icon: 'trash', danger: true, onSelect: () => {} },
                  ]}
                />
              }
            />
          </DayPanel>
          <p className="kit-sample__label">Dragging a card here: data-drop-mark</p>
          <DayPanel title="Wed" subtitle="Nov 4" data-drop="ok" data-drop-over="true">
            {tonight.cooks.slice(0, 2).map((c, i) => (
              <div key={c.id} data-drop-mark={i === 1 ? 'before' : undefined}>
                <DishCard layout="stack" dish={c.dish} to="#" />
              </div>
            ))}
          </DayPanel>
        </div>

        {/* Rating sheet: one dish */}
        <div className="kit-sample kit-sample--wide">
          <p className="kit-sample__label">Rating sheet: DishSectionHead, RaterList, RaterRow</p>
          <Card padded={false}>
            <DishSectionHead
              dish={soup.dish}
              actions={<PhotoInput onPick={() => {}} label="Add photo" />}
            />
            <RaterList>
              {sheetPeople.map((p) => (
                <RaterRow
                  key={p.id}
                  name={p.name}
                  note={p.you ? '(you)' : undefined}
                  open={expanded === p.id}
                  onToggle={() => setExpanded(expanded === p.id ? '' : p.id)}
                  status={p.you ? <SavedMark state={saveState} /> : undefined}
                  stars={
                    <StarsInput
                      value={stars[p.id] ?? null}
                      label={`${p.name}'s rating`}
                      onChange={(v) => {
                        setStars((s) => ({ ...s, [p.id]: v }));
                        setSaveState('saving');
                        setTimeout(() => setSaveState('saved'), 400);
                      }}
                    />
                  }
                >
                  <TextArea
                    label={`${p.name}'s comment`}
                    hideLabel
                    rows={2}
                    placeholder="Add a comment…"
                    value={p.you ? comment : ''}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  <ToggleChip pressed={p.you === true && madeIt} onChange={setMadeIt} icon="chef">
                    I made it
                  </ToggleChip>
                </RaterRow>
              ))}
            </RaterList>
          </Card>
        </div>

        {/* Cook summary */}
        <div className="kit-sample kit-sample--wide">
          <p className="kit-sample__label">Cook summary: PhotoGallery, FeedbackList</p>
          <Card>
            <Stack gap={4}>
              <PhotoGallery photos={tacos.photos} name={tacos.dish.name} />
              <Row gap={4}>
                <Score average={tacos.stats.average} count={tacos.stats.ratingCount} size="lg" />
                <Button variant="primary" icon="edit">
                  Edit ratings
                </Button>
              </Row>
              <FeedbackList entries={tacos.feedback} />
              <p className="kit-sample__label">Compact, as in dish history</p>
              <FeedbackList entries={tacos.feedback.filter((f) => f.comment)} compact />
            </Stack>
          </Card>
        </div>
      </div>

      <h2 className="kit-part">Tokens</h2>
      <Specimen title="Colour">
        <div className="kit-swatches">
          <Swatch name="Paper" varName="--paper" />
          <Swatch name="Paper raised" varName="--paper-raised" />
          <Swatch name="Paper sunk" varName="--paper-sunk" />
          <Swatch name="Ink" varName="--ink" />
          <Swatch name="Ink soft" varName="--ink-soft" />
          <Swatch name="Ink faint" varName="--ink-faint" />
          <Swatch name="Line" varName="--line-strong" />
          <Swatch name="Accent" varName="--accent" />
          <Swatch name="Accent soft" varName="--accent-soft" />
          <Swatch name="Star" varName="--star" />
          <Swatch name="OK" varName="--ok" />
          <Swatch name="Danger" varName="--danger" />
        </div>
      </Specimen>
      <Specimen title="Type">
        <Stack gap={2}>
          <span className="cp-page-header__eyebrow">A label, in small capitals</span>
          <h1 style={{ fontSize: 'var(--text-2xl)' }}>The largest step, 34px</h1>
          <h2 style={{ fontSize: 'var(--text-xl)' }}>A step down, 26px</h2>
          <h3 style={{ fontSize: 'var(--text-lg)' }}>And another, 20px</h3>
          <p>
            Manrope throughout; body text at 17px. Came out a little dry; next time pull it from the
            oven five minutes sooner and rest it under foil.
          </p>
          <p className="cp-muted" style={{ fontSize: 'var(--text-sm)' }}>
            Secondary text, 15px · last cooked {formatAgo('2026-10-20', '2026-11-10')}
          </p>
        </Stack>
      </Specimen>
      <Specimen title="Placeholder tiles">
        <div className="kit-tiles">
          {dishes
            .filter((d) => !d.cover)
            .concat(dishes.filter((d) => d.cover).slice(0, 2))
            .map((d) => (
              <div key={d.id} className="kit-tile">
                <PhotoTile photo={d.cover} name={d.name} />
                <span>{d.name}</span>
              </div>
            ))}
        </div>
      </Specimen>

      <Specimen title="Site icons: SiteIcon (badge, inline), on DishCard">
        <Stack gap={3}>
          <Row gap={3}>
            {Object.values(fixtureSiteIconUrls).map((src) => (
              <Row key={src} gap={2}>
                <SiteIcon src={src} variant="badge" size={24} />
                <SiteIcon src={src} />
              </Row>
            ))}
          </Row>
          <div style={{ maxWidth: 360 }}>
            <Stack gap={2}>
              {dishes
                .filter((d) => d.siteIcon)
                .slice(0, 2)
                .map((d) => (
                  <DishCard key={d.id} dish={d} to="#" />
                ))}
            </Stack>
          </div>
        </Stack>
      </Specimen>

      <h2 className="kit-part">Components</h2>
      <Specimen title="Buttons">
        <Row gap={3}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="quiet" icon="plus">
            Quiet
          </Button>
          <Button variant="danger" icon="trash">
            Danger
          </Button>
          <Button variant="primary" busy>
            Saving
          </Button>
          <Button disabled>Disabled</Button>
          <Button variant="ink" size="sm">
            Done
          </Button>
        </Row>
        <Row gap={3}>
          <Button size="sm">Small</Button>
          <Button size="lg" variant="primary" icon="star">
            Large
          </Button>
          <IconButton icon="close" label="Close" />
          <IconButton icon="more" label="More" size="sm" />
          <IconButton icon="plus" label="Add" size="sm" tone="outlined" />
          <Menu
            items={[
              { label: 'Move to another day', icon: 'calendar', onSelect: () => {} },
              { label: 'Remove', icon: 'trash', danger: true, onSelect: () => {} },
            ]}
          />
          <NameChip name="Penny" onClick={() => {}} />
        </Row>
      </Specimen>
      <Specimen title="Stars and scores">
        <Row gap={6}>
          <StarsInput value={demoStars} onChange={setDemoStars} label="Demo rating" />
          <StarsInput
            value={demoStars}
            onChange={setDemoStars}
            label="Demo rating, medium"
            size="md"
          />
        </Row>
        <Row gap={6}>
          <StarsDisplay value={4.3} />
          <StarsDisplay value={2} size={20} />
          <Score average={4.3} count={3} />
          <Score average={4.6} showCount={false} />
          <Score average={null} />
          <Score average={4.3} count={6} size="lg" />
        </Row>
      </Specimen>
      <Specimen title="Toggles, pills and saving">
        <Row gap={3}>
          <ToggleChip pressed={madeIt} onChange={setMadeIt} icon="chef">
            I made it
          </ToggleChip>
          <Pill tone="accent">Tonight</Pill>
          <Pill tone="soft">Today</Pill>
          <Pill>Cooked 6×</Pill>
          <Pill tone="muted">No feedback</Pill>
          <Pill to="/kit">A link</Pill>
          <SavedMark state="saving" />
          <SavedMark state="saved" />
          <SavedMark state="error" />
        </Row>
      </Specimen>
      <Specimen title="Dish cards">
        <div className="kit-cards">
          {dishes.slice(0, 4).map((d) => (
            <DishCard
              key={d.id}
              dish={d}
              to="#"
              meta={
                <>
                  <Score
                    average={d.stats.average}
                    count={d.stats.ratingCount}
                    emptyText="Never rated"
                  />
                  <span>
                    {d.stats.lastCooked ? formatAgo(d.stats.lastCooked, today) : 'never cooked'}
                  </span>
                </>
              }
            />
          ))}
        </div>
      </Specimen>
      <Specimen title="Search with results">
        <div style={{ maxWidth: 360 }}>
          <SearchBox
            label="Find a dish"
            placeholder="Find or add a dish"
            value={query}
            onChange={setQuery}
            results={[
              ...results.map((d) => ({
                key: d.id,
                disabled: d.id === 'd-chicken',
                onPick: () => setQuery(''),
                content: (
                  <ResultLine
                    media={<PhotoTile photo={d.cover} name={d.name} variant="thumb" />}
                    title={d.name}
                    meta={
                      d.id === 'd-chicken'
                        ? 'already on this day'
                        : `${d.stats.average?.toFixed(1) ?? '–'} · ${
                            d.stats.lastCooked
                              ? formatAgo(d.stats.lastCooked, today)
                              : 'never cooked'
                          }`
                    }
                  />
                ),
              })),
              ...(query.trim()
                ? [
                    {
                      key: 'new',
                      onPick: () => setQuery(''),
                      content: (
                        <ResultLine icon="plus" title={`Add “${query.trim()}” as a new dish`} />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </Specimen>
      <Specimen title="Fields">
        <div className="kit-fields">
          <TextField label="Name" defaultValue="Classic risotto" />
          <TextField
            label="Link"
            defaultValue="https://example.com/risotto"
            hint="With an action beside it"
            action={<Button>Re-fetch recipe</Button>}
          />
          <TextField
            label="Link"
            placeholder="https://"
            hint="We'll look for a photo on the page."
          />
          <TextField
            label="With an error"
            defaultValue="Ravioli"
            error="There is already a dish called “Ravioli”."
          />
          <DateField label="Move to" defaultValue={today} />
          <Select
            label="Sort"
            defaultValue="name"
            options={[
              { value: 'name', label: 'Name' },
              { value: 'average', label: 'Highest rated' },
              { value: 'recent', label: 'Recently cooked' },
            ]}
          />
          <TextArea label="Notes" defaultValue={'Warm the stock first.\nParmesan off the heat.'} />
        </div>
      </Specimen>
      <Specimen title="Photos">
        <Row gap={4}>
          <PhotoInput onPick={() => {}} />
          <PhotoInput onPick={() => {}} label="Change photo" variant="quiet" />
        </Row>
        <PhotoThumbs
          photos={tacos.photos.concat(views.cookSummary('c-11')!.photos)}
          name="Sample"
          onRemove={() => {}}
        />
      </Specimen>
      <Specimen title="Callout, and the sun icon of Keep screen on">
        <Row gap={4}>
          <Icon name="sun" size={24} />
        </Row>
        <div style={{ maxWidth: 720, display: 'grid', gap: 12 }}>
          <Callout tone="quiet" label="Notes">
            Use the 10-inch dish. Foil for the first half hour.
          </Callout>
          <Callout>
            Amounts are doubled. Numbers written into the steps, pan sizes, temperatures and times
            are as the recipe gives them.
          </Callout>
        </div>
      </Specimen>
      <CookingRecipeKit />
      <Specimen title="Choice list">
        <div style={{ maxWidth: 420 }}>
          <ChoiceList
            label="Sample days"
            choices={[
              {
                key: 'a',
                title: 'Tue, Nov 10',
                detail: 'Black bean soup, Galette',
                badge: <Pill tone="soft">Today</Pill>,
                onChoose: () => {},
              },
              { key: 'b', title: 'Wed, Nov 11', detail: 'Nothing planned', onChoose: () => {} },
              {
                key: 'c',
                title: 'Thu, Nov 12',
                disabled: true,
                disabledReason: 'Already planned',
                onChoose: () => {},
              },
            ]}
          />
        </div>
      </Specimen>
      <Specimen title="Dialogs">
        <Row>
          <Button variant="danger" icon="trash" onClick={() => setConfirmOpen(true)}>
            Remove from this day
          </Button>
        </Row>
        <ConfirmDialog
          open={confirmOpen}
          title="Remove Fish tacos from Nov 1?"
          message="This deletes 3 ratings, 3 comments and 1 photo."
          confirmLabel="Remove"
          danger
          onConfirm={() => setConfirmOpen(false)}
          onCancel={() => setConfirmOpen(false)}
        />
      </Specimen>
      <Specimen title="Shelf (Ideas): a row of stacked DishCards with a footer">
        <Shelf title="A shelf" subtitle="One short line about what is on it">
          {dishes.slice(0, 8).map((d) => (
            <DishCard
              key={d.id}
              layout="stack"
              dish={d}
              to="#"
              meta={<Score average={d.stats.average} count={d.stats.ratingCount} />}
              footer={
                <Button size="sm" icon="calendar">
                  Schedule
                </Button>
              }
            />
          ))}
        </Shelf>
      </Specimen>
      <Specimen title="DishCard with href and ButtonAnchor: a card that opens another site">
        <Shelf title="A shelf" subtitle="Each card opens its page on another site">
          {dishes.slice(0, 2).map((d) => (
            <DishCard
              key={d.id}
              layout="stack"
              dish={d}
              href="https://example.com/"
              meta={<span>Smitten Kitchen · 3 days ago</span>}
              footer={
                <ButtonAnchor href="https://example.com/" size="sm" icon="external">
                  Open
                </ButtonAnchor>
              }
            />
          ))}
        </Shelf>
      </Specimen>
      <Specimen title="BookmarkButton: dragged to the bookmarks bar; pressing it only says so">
        <BookmarkButton address="javascript:void 0" onPress={() => {}}>
          Add to Crowd Pleasers
        </BookmarkButton>
      </Specimen>
      <Specimen title="StatusLine: a confirmation at the top of a page">
        <StatusLine>
          Saved Sticky miso chicken to Dishes. <a href="#">Open dish</a>
        </StatusLine>
        <StatusLine
          action={
            <Button size="sm" variant="quiet">
              Undo
            </Button>
          }
        >
          Hidden Pecan cream pie.
        </StatusLine>
        <StatusLine tone="plain" icon={null}>
          You already have a dish called Ravioli. <a href="#">Open it</a>
        </StatusLine>
      </Specimen>
      <GroceryKit />
      <MenuKit />
      <WorktopKit cooks={tonight.cooks} />
      <RecipeBoxKit dishes={views.dishList({ sort: 'added' }, today)} />
      <Specimen title="States">
        <Section
          title="A section"
          actions={
            <Button size="sm" icon="edit">
              Edit
            </Button>
          }
        >
          <p className="cp-muted">Section body.</p>
        </Section>
        <Loading />
        <ErrorState message="That dish no longer exists." onRetry={() => {}} />
        <EmptyState
          icon="utensils"
          title="No dishes yet"
          body="Add the first one from the plan."
          action={<Button variant="primary">New dish</Button>}
        />
      </Specimen>
    </div>
  );
}
