# Crowd Pleasers: Implementation Plan

Status: Phase 3 complete, 2026-11-10. Next: Paula uses the real app, then Phase 4. Implements `docs/design.md`. Where the two disagree, the design doc wins and this plan gets fixed.

**Reading this from outside the household.** This is the plan the app was built from, kept as it was written, with a record of each later piece of work. "Agents" are AI coding agents, each working to the rules in `CLAUDE.md`; Paula owns the project and approved each gate. The mockups it refers to under `docs/design-iterations/` are not in the repository: they were drawn on the household's own plan and photos, so they are kept privately.

## 1. Shape of the build

```
Phase 0  Mockup
  0.1  Scaffold, shared contract, UI kit, app shell      1 agent
       -- style check: Paula looks at the kit --
  0.2  Screens on fake data                              3 agents in parallel
  0.3  Assemble and consistency pass                     1 agent
       == GATE: Paula approves the mockup ==
Phase 1  Foundation: server, database, photos, harness   1 agent
Phase 2  API by area                                     3 agents in parallel
Phase 3  Integration                                     1 agent
       == GATE: Paula uses the real app ==
Phase 4  Deploy to the home machine                      1 agent, with Paula
```

Agents run in parallel in exactly two places, and only after the things they share are fixed: the UI kit and data contract before 0.2, and the database schema, photo store and contract before Phase 2. Everything that defines a shared thing is done by one agent.

The main Claude Code session is the **orchestrator**. It runs the single-agent steps (itself or by delegating), starts the parallel agents, merges their branches, runs the checks, and stops at each gate.

## 2. How the mockup becomes the app

The design doc requires that approved screens are kept, not redrawn. Four mechanisms make that true.

1. **One data interface.** Screens never call `fetch`. They call an `Api` interface (`src/web/api`) with one method per route in design section 9. It has two implementations: `fake` (in memory, used for the mockup) and `http` (calls the real server). A build setting picks one. Moving from mockup to app is switching that setting, not editing screens.
2. **One contract.** Every request and response shape is a zod schema in `src/shared/types.ts`, written in 0.1 from what the screens need. The fake, the server and the screens all import it. It is frozen when the mockup is approved.
3. **One set of rules.** Activity, "counted", cook average, dish stats, per-person averages, cover photo choice and search ranking are pure functions in `src/shared/rules.ts`. The fake uses them in the browser; the server uses the same functions on rows loaded from SQLite instead of separate SQL aggregates. The two cannot disagree.
4. **One dataset and one set of end-to-end tests.** The fixture data in design section 10 lives in one module that feeds both the fake and the database seed. The Playwright specs written against the fake in 0.3 must pass unchanged against the real server in Phase 3.

## 3. Repo layout and ownership

| Path | Contents | Written in | May be changed later by |
| --- | --- | --- | --- |
| `CLAUDE.md` | The rules in section 4, pointers to both docs | 0.1 | Orchestrator |
| `src/shared/` | `types.ts`, `rules.ts`, `views.ts` (builds every view from rows), `dates.ts`, `fixtures.ts` | 0.1 | Orchestrator only |
| `src/web/ui/` | Design tokens and the UI kit | 0.1 | Orchestrator only (see rule 4) |
| `src/web/app/` | Entry, routes, layout, navigation, name chip, who-are-you picker | 0.1 | Orchestrator only |
| `src/web/api/` | `Api` interface, `fake/`, `http/` (one file per area) | 0.1 (fake), 1 (http stubs) | Phase 2 agents, own area file only |
| `src/web/features/cooks/` | `CookMenu` (Move to another day, Remove), shared by Plan and cook summary | 0.2 (before agents) | Orchestrator only |
| `src/web/features/plan/` | Plan grid and list, add in place, move, remove | 0.2 S1 | — |
| `src/web/features/rate/` | Day rating sheet, cook summary | 0.2 S2 | — |
| `src/web/features/dishes/`, `features/household/` | Dishes list, dish page, dish form, Household | 0.2 S3 | — |
| `src/web/features/ideas/` | Ideas tab (design 6.9), added after Phase 3 | Ideas, 2026-11-15 | — |
| `src/server/` core | App, config, database schema and migrations, time, photo store, first run | 1 | Orchestrator only |
| `src/server/routes/` | One file per area, stubbed in Phase 1 | 1 (stubs) | Phase 2 agents, own area file only |
| `tests/` | `rules/`, `api/<area>`, `e2e/`, `helpers/` | Each phase | Own area only |

## 4. Rules for every agent

These go into `CLAUDE.md` so every session loads them.

1. Read `docs/design.md` in full before writing anything.
2. **Scope.** Build only what design section 3 lists as in. Nothing from "Not in the MVP", including a small version of it. If a task seems to need one, stop and report.
3. **Read first, edit on purpose.** Every record opens read-only. Ratings are edited only on the day rating sheet.
4. **Kit only.** Screens are composed from `src/web/ui`. Do not style a one-off button, field, star or card inside a feature. If the kit lacks something, add it under `src/web/ui` in a separate commit whose message starts with `kit:` and list it in the final report.
5. **Stay in your folders** (section 3). Do not edit `src/shared`, `src/web/app` or the server core. If the contract or schema looks wrong, stop and report instead of working around it.
6. **Dependencies.** Use the stack in design section 9. Adding any other package needs the orchestrator's agreement.
7. **Isolation.** Parallel agents work in their own git worktree on branch `agent/<task id>`, with their own ports and data directory from `.env.local` (git-ignored). Commit in small steps.
8. **Look at your work.** For any screen, take screenshots at phone (390×844) and desktop (1440×900) sizes and check them against the design doc before reporting.
9. **Report honestly.** The final report says what was built, what was not, any deviation from the design doc, and any `kit:` commits. Typecheck, lint and tests must pass, or the report says which do not.

## 5. Phase 0: Mockup

Goal: a clickable app on fake data, with no server, that Paula can use on her phone and desktop to judge flows and look.

### 0.1 Scaffold, contract, kit, shell (one agent)

Builds:

- Project: pnpm, TypeScript, Vite, React, React Router, TanStack Query, ESLint, Prettier, Vitest, Playwright with two projects (phone 390×844, desktop 1440×900). `CLAUDE.md`. `.gitignore` covering worktrees, data and `.env.local`.
- `src/shared/types.ts`: schemas for the six entities and for every route in design section 9.
- `src/shared/rules.ts` and `dates.ts`, with unit tests covering every row of "Derived values" in design section 5 and the activity rule.
- `src/shared/fixtures.ts`: the dataset in design section 10, with dates relative to today.
- `src/web/api`: the `Api` interface and the complete fake. The fake enforces the rules in design section 7 (one dish per day, move and delete guards, empty feedback rows removed), adds a short artificial delay, keeps photos as in-memory object URLs, and returns canned link previews for the seed links.
- Design tokens (warm cookbook, design section 8) with bundled fonts.
- UI kit: Button (primary, quiet, danger), IconButton, Stars (input and display, phone and compact sizes), Card, PhotoTile with the initial placeholder, DishCard, Field (text, textarea, date), search field with results list, Menu, ConfirmDialog, page and sheet headers, NameChip, Saved mark, EmptyState, PhotoInput with browser-side downsizing.
- App shell: top bar on desktop, bottom tabs on phone, name chip, who-are-you picker, all routes registered with placeholder pages.
- `/kit` gallery page showing every kit component plus three composed samples: one Plan day column with dish cards, one rating-sheet section, one cook summary block.

Done when: rule tests pass; the gallery renders at both sizes; the picker works and persists.

**Style check (Paula).** Open `/kit` on a phone and a desktop. This is a quick look at palette, fonts, stars and cards before three agents build the screens on them. Changes are made here, by the same agent.

### 0.2 Screens (three agents in parallel)

Each agent builds its screens against the fake, exactly as specified in the design section named, with Playwright screenshot specs at both sizes.

| Agent | Owns | Builds | Design sections |
| --- | --- | --- | --- |
| S1 Plan | `features/plan/` | Week grid and day list; future, today and past day states; add in place with search, "add as new dish" and the disabled "already on this day" row; Move to another day; Remove with confirmation; Earlier and Show more | 6.1, 7 |
| S2 Rate and review | `features/rate/` | Day rating sheet (sections per dish, row per person, current person first and expanded, tap-to-save stars, tap again to clear, comment autosave, "I made it", photos, Done); cook summary with Rate / Edit ratings that opens the sheet scrolled to that dish | 6.2, 6.3 |
| S3 Dishes and household | `features/dishes/`, `features/household/` | Dishes list with search and sort; dish page with headline stats, per-person averages and history; dish form with link preview proposal, photo upload and the delete guard; Household list, edit, add and remove guard | 6.4 to 6.7 |

Done when (each): every bullet of its design sections is visibly true at both sizes; screenshots reviewed; no styling outside the kit except `kit:` commits.

### 0.3 Assemble and consistency pass (one agent)

- Merge S1, S2, S3. Reconcile any `kit:` commits into one kit with no duplicates.
- Click through the whole loop on the fake at both sizes and fix anything that differs between screens (spacing, headings, button order, empty states, wording).
- Check each screen against design section 6 line by line and fix gaps.
- Write the end-to-end specs for the core loop and the rules (list in Phase 3), running against the fake.
- Add `pnpm dev:mock`, serving on the home network so a phone can open it.
- Final message: a short click-through list for Paula covering each screen and each rule worth trying.

### Gate: mockup approval

Paula uses the mockup on phone and desktop. Rounds of feedback happen here, on the fake, until she approves. Any change to behaviour is written back into `docs/design.md` first, then into `types.ts` and the fake. On approval, `src/shared/types.ts` is frozen.

**Approved 2026-11-10** (at `f8bded4`). The contract is frozen from here on.

## 6. Phase 1: Foundation (one agent)

Builds:

- Hono server on Node with config from the environment: `PORT`, `HOST` (default `127.0.0.1`), `DATA_DIR`, `HOUSEHOLD_NAME`, `HOUSEHOLD_TZ`.
- Drizzle schema for the six tables with every constraint in design section 5 (case-insensitive unique dish name, unique dish and date, feedback primary key, exactly-one-owner check on photos). Migrations run at startup. First-run household creation.
- `time.ts`: today in the household time zone.
- Photo store: accept upload, correct rotation, strip metadata, write full and thumbnail JPEGs, delete, serve `/photos/*`.
- Validation and a single error format shared with the client.
- `GET /api/bootstrap`, implemented.
- Every other router mounted and stubbed (returns 501), one file per area, and every `http` client file created with stubs, so Phase 2 agents only fill in their own files.
- Seed script that loads `src/shared/fixtures.ts` into the database.
- Test harness: an app instance on a temporary data directory per test file, and row factories for person, dish, cook, feedback and photo so area tests do not depend on other areas' routes.
- `pnpm dev` (server and Vite with a proxy, ports from the environment), `pnpm build`, `pnpm start` (serves the built client with a single-page-app fallback).

Done when: the server starts on an empty data directory and creates the household; seed loads; bootstrap test passes; the mockup still runs unchanged on the fake.

## 7. Phase 2: API by area (three agents in parallel)

Each agent implements its routes to the frozen contract, fills in its `http` client file, and writes API tests using the row factories. Agents do not touch screens.

| Agent | Routes | Rules it must enforce and test |
| --- | --- | --- |
| A1 People and dishes | `/api/people` (list, add, edit, remove); `/api/dishes` (search and sort with stats; get with per-person averages and history; create; edit; delete); `/api/link-preview`; `/api/dishes/:id/photo` (upload, replace, remove) and photo-from-link on save | Dish name unique ignoring case; delete only with no counted cooks, taking untouched cooks and photo with it; remove person only with no feedback; link fetch limits in design section 9 (schemes, private addresses, redirects, timeout, size, content type); failed preview is silent |
| A2 Plan and cooks | `GET /api/plan`; `POST`, `PATCH`, `DELETE /api/cooks`; `GET /api/cooks/:id` | One dish per day; move refused when the dish is already on the target day; a cook with activity cannot move to a future date; remove deletes its feedback and photos; past cook with no activity reported as "no feedback" and uncounted |
| A3 Rating | `GET /api/days/:date`; `PUT /api/cooks/:id/feedback/:personId`; `POST /api/cooks/:id/photos`; `DELETE /api/photos/:id` | Stars 1 to 5 or cleared; each field saves independently; empty feedback row is deleted; feedback and cook photos rejected for future dates; every household member appears in the day payload |

Done when (each): all its routes pass tests for the normal path and each listed rule; responses validate against `types.ts`; nothing outside its files changed.

## 8. Phase 3: Integration (one agent)

- Merge A1, A2, A3. Make `http` the default; keep the fake for `pnpm dev:mock`.
- Run the 0.3 end-to-end specs against the real server on a freshly seeded temporary data directory, at both sizes, and fix what fails. They cover:
  - Pick who you are; the choice persists.
  - Plan: add an existing dish by search, create a new dish by name, move it, remove it.
  - Rate a three-dish day in one pass for yourself and another person, with a comment, "I made it" and a photo; Done.
  - The cook summary and the Plan card reflect it; the dish page shows average, times cooked, last cooked, per-person averages and the comment in history.
  - A planned dish left untouched shows "No feedback" the next day and counts for nothing.
  - Delete and move guards behave as in design section 7.
  - A dish link proposes a photo, and a link to a page with recipe data fills the recipe text.
- Rule coverage: confirm every row of design section 5 "Derived values" and section 7 has a test; add any that are missing.
- Size check: load about 1,000 dishes and 3,000 cooks and confirm Plan, dish search and the Dishes list still respond quickly.
- Scope check: confirm nothing from "Not in the MVP" exists in the app.
- README: setup, run, test, seed, settings, where the data lives.
- Final message: what passed, what did not, and a click-through list for Paula.

### Gate: Paula uses the real app

Paula runs it locally, on desktop and from a phone on home wifi (using the `HOST` setting), with seed data and then with a clean database. Fixes happen before deployment.

## 9. Phase 4: Deploy (one agent, with Paula)

Needs the first two open items in design section 13 answered: the home machine's operating system, and how the data directory is backed up.

- Production build and start command; a service definition for that operating system so the server restarts on boot and on failure; a fixed `DATA_DIR` outside the repo checkout.
- A backup instruction for the data directory.
- Written steps and the `cloudflared` config for the tunnel and the Access application. **Paula performs the steps in her Cloudflare account**: creating the tunnel, choosing the hostname, and listing the approved household accounts.
- Check from a phone on mobile data: the Access prompt appears, an approved account gets in, the loop works, a photo uploads.
- Confirm the server is not reachable from another device on the home network except through the tunnel.

## 10. Done means

The MVP is done when all of these are true on the deployed app.

1. On a phone: open the app, pick who you are, tap Rate on today, rate three dishes for three people in one pass, tap Done, and see the summaries.
2. On a desktop: plan a week in the grid by typing in each day; create a dish by name without leaving the grid; move and remove dishes.
3. Opening any cook, dish or person shows a read-only view first.
4. Past days show summaries; a plan that was never made is greyed and uncounted.
5. A dish page shows its average, times cooked, last cooked, each person's average, and past comments.
6. Pasting a recipe link proposes its photo and fills in its recipe.
7. Household members can be added and renamed, with preference notes.
8. Cooked dishes cannot be deleted; removing a rated cook asks first.
9. Nothing from "Not in the MVP" is present.
10. Restarting the server keeps all data, and a copy of the data directory runs as a working backup.

## 11. Risks

| Risk | How the plan handles it |
| --- | --- |
| Parallel screens drift apart visually, as happened last time | Kit and tokens come first and get a style check; the kit-only rule; `kit:` commits are visible; one agent does a consistency pass before Paula sees anything. |
| The real server behaves differently from the approved mockup | Shared contract, shared rule functions, shared fixtures, and the same end-to-end specs run against both. |
| Parallel API agents block on each other | Schema, photo store, stubs and row factories exist before they start; each tests with factories, not with another area's routes. |
| Scope creeps back in | Rule 2 in every session; a scope check in Phase 3; "Done means" item 9. |
| Mockup feedback changes the design | Expected. Changes go into `docs/design.md` first, and the contract freezes only at approval. |

## 12. After the MVP plan: Ideas tab (2026-11-15)

Paula moved the Ideas tab (design 6.9) into scope ahead of deployment. Built by the orchestrator on `agent/ideas`, because it touches the frozen contract and the app shell:

- Contract: `IdeasView` and `GET /api/ideas` in `types.ts`, with Paula's OK. Shelf rules in `rules.ts` (`ideaShelves`, `hasRecipeSource`), `views.ideas()`; the server route `routes/ideas.ts`, `http/ideas.ts` and the fake.
- Fixtures: five more dishes with cooks one to three months back, so every shelf has dishes.
- Kit: `Shelf`, a `footer` slot on `DishCard`, the `idea` icon (each its own `kit:` commit).
- Screen: `features/ideas/`, the third tab, reusing `ScheduleDish` from `features/dishes/`.
- Tests: `tests/rules/ideas.test.ts`, `tests/server/ideas.test.ts`, `tests/e2e/ideas.spec.ts`.

## 13. After the MVP plan: Discover (2026-11-15)

**Removed 2026-12-22** at Paula's request (design section 5, **Discover**, and the decision log). Everything below was taken out except the `feed_item` table, which stays unused with its rows, `robots.ts`, which `pnpm db:reread-links` uses, and the kit's additions. The rest of this section is the record of what was built.

Paula moved Discover (design section 5 **Discover**, 6.9, 6.10, section 9 **Recipe feeds** and **Recipe sources**) into scope. Built by the orchestrator on `agent/discover`, because it touches the frozen contract, the schema and the server core:

- Schema: `feed_item` (migration `0007_feed_item`), with Paula's OK.
- Contract: `FeedItemRow`, `StoredPreview`, `NewRecipeCard`, `NewRecipeDetail`, `NewRecipeView`; `IdeasView.discover`; `GET /api/new-recipes/:id`, `POST` / `DELETE /api/new-recipes/:id/hide`. Saving is the existing `POST /api/dishes`.
- Shared: the source list in `sources.ts`; `cleanFeedLink`, `linkKey`, `isCurrentNewRecipe`, `discoverOrder` in `rules.ts`; `views.ideas().discover` and `views.newRecipe()`.
- Server: `feeds.ts` (feed parsing, runs at startup and every 6 hours, `FEEDS=off`), `routes/discover.ts`; `readLinkPreview` in `link-preview.ts` throws when a page cannot be fetched.
- Fixtures and seed: eleven new recipes from three sources (seven shown), and site icons for NYT Cooking and Bon Appétit.
- Kit: `StatusLine` (its own `kit:` commit).
- Screens: the Discover shelf in `features/ideas/IdeasPage.tsx`, `NewRecipePage.tsx`, `saveNewRecipe.ts`.
- Tests: `tests/rules/discover.test.ts`, `tests/server/discover.test.ts`, `tests/e2e/discover.spec.ts`.

**Revised the same day: read on the site first** (design section 11, **Recipe content and publishers**, option 1 stage 1; decision log **Publishers' recipes**). Also by the orchestrator on `agent/discover`:

- Contract: `StoredPreview` holds only name and image; `NewRecipeCard` gains `linkUrl` and `subscription`; `NewRecipeDetail`, `NewRecipeView`, `GET /api/new-recipes/:id` and `views.newRecipe()` are removed. Data migration `0008_preview_without_recipe` drops recipes already stored.
- Server: `robots.ts` (RFC 9309, by hand) checks Discover's own reads of feeds and pages; `feeds.ts` keeps only the card's name and image; `FetchRefused` carries the HTTP status.
- Kit: `ButtonAnchor`, `DishCard` `href`, the `external` icon (one `kit:` commit).
- Screens: Discover cards open the recipe on its site and offer Save once opened on that device (`features/ideas/opened.ts`, `localStorage`); `saveNewRecipe.ts` reads the page again like the dish form, without the recipe for subscription sites. `NewRecipePage.tsx` is removed and `/ideas/new/:id` redirects to Ideas.
- Fixtures: canned pages for the new recipes' links (`fixtureLinkPreviews`), so saving works without a network in the fake and in end-to-end runs.
- Tests: `tests/server/robots.test.ts`; the Discover specs above, rewritten.

### Recipes keep the page's other properties (2026-11-16)

Paula asked for imported recipes to keep every field of the page's recipe data, not only the ones shown (design section 5, **Recipes**; decision log **Recipe storage**). Reviews and comments are left out, by her choice. Done by the orchestrator, because it touches the frozen contract and `src/shared`:

- Contract: `Recipe` accepts any other JSON properties (`catchall`), at most `RECIPE_EXTRAS_MAX` (64 KB) of them; `JsonValue`, `RECIPE_SHOWN_KEYS` and `recipeExtras` in `types.ts`. No schema change: `dish.recipe` is already JSON text.
- Shared: `normalizeRecipe` keeps the other properties, resolving JSON-LD `@id` references one level (`nodesById`) and dropping the largest past the limit; `withExtras` in `recipe.ts`.
- Server: `link-preview.ts` passes each source's nodes to `normalizeRecipe` for references.
- Screens: the dish form carries the imported recipe's other properties with the recipe text (`DishFormPage.tsx`). Nothing new is shown.
- Fixtures: the risotto page has an author by `@id`, times, nutrition, a rating and a review.
- Tests: `tests/rules/recipe.test.ts`, `tests/server/link-preview.test.ts`, `tests/server/dishes.test.ts`, and an end-to-end test in `tests/e2e/dishes.spec.ts` (real server only).

## 14. After the MVP plan: Groceries (2026-11-23)

Paula moved grocery lists (design section 5 **Grocery list**, 6.11) into scope, with per-dish multipliers, amounts added up, a fifth tab and ticks kept on the device. Built by the orchestrator on `agent/groceries`, because it touches the frozen contract and the app shell:

- Contract: `GroceriesView` and `GET /api/groceries` in `types.ts`, with Paula's OK. No schema change.
- Shared: `groceries.ts` (reading ingredient lines, adding amounts, shop sections, `groceryList`), `views.groceries()`.
- Fixtures: ingredient lists on Black bean soup, Classic risotto and Hamburgers, so the coming week has a list (design 10).
- Server: `routes/groceries.ts`; `http/groceries.ts` and the fake.
- App: the Groceries tab (five tabs on a phone) and `paths.groceries()`.
- Kit: `Stepper`, `CheckLine`, `ListGroup`, `Disclosure`, the `basket` and `minus` icons (each its own `kit:` commit), shown on `/kit`.
- Screen: `features/groceries/`, with the device's choices in `features/groceries/stored.ts`.
- Tests: `tests/rules/groceries.test.ts`, `tests/server/groceries.test.ts`, `tests/e2e/groceries.spec.ts`.
- Items added by hand (same day, Paula's request): `groceryList`'s second argument, kept in `stored.ts` beside the ticks; the Add field and remove buttons on the screen. No contract or schema change.
- Moving a line to another section (same day, Paula's request): `groceryList`'s section overrides, kept in `stored.ts`; `features/groceries/drag.ts` (mouse drag, press and hold on a phone, like `plan/reorder.ts`); `ListGroup` drop states (a `kit:` commit).

## 15. After the MVP plan: the Plan worktop (2026-11-24)

Paula replaced the desktop week grid with the worktop: the days in rows beside a recipe box (design 6.1; decision log **Desktop planning**). What the page is for, the mockups and what was left out are in `docs/design-iterations/2026-11-24-plan-worktop/`. **Built 2026-11-24** on branch `claude/pensive-davinci-61401d` (in the orchestrator's role, because it touches the kit, the app's paths and `src/shared`); not merged until Paula has looked at it. The phone Plan does not change. What was built is under **As built**, below.

Before the build:

- Narrower windows are settled (2026-11-24): below about 1200px wide the recipe box is a list (design 6.1; mockup `n1024-list.jpg`).
- `agent/plan-headliner` (the first dish's photo filling a fixed tile) is superseded by this and is not merged.

The work:

- Contract and schema: no change expected. The days come from `GET /api/plan?from=&to=`, the recipe box from `GET /api/dishes` (newest added first, `q` for the search), and adding and moving from the existing cook and day-note calls. If the build finds it needs more, stop and ask Paula.
- Shared: the span as one function in `dates.ts` (yesterday to seven days after today; "Earlier" and "Show more" in steps of seven), in place of the Monday-based range in `PlanPage.tsx`.
- Kit (each its own `kit:` commit, shown on `/kit`):
  - the dish row of a meal card: photo, name in full, cook average under the name, menu always shown;
  - `Menu` opening over the page and upward near the bottom of the window. Today its list is positioned inside whatever contains it, so a scrolling container cuts it off;
  - the recipe box panel, with its two headings (browsing, and "Adding to …" with Done) and its two forms: cards from about 1200px wide, a list of dish rows below that;
  - Add / Added in `DishCard`'s footer slot.
  - `DayCollage` is removed, and `DayPanel` if nothing else uses it.
- App: the picked day in the Plan's address (`paths`), so that Back from a dish page returns with the day still picked.
- Screen, in `features/plan/`: the desktop side of `PlanPage.tsx` and `PlanDayView.tsx` becomes day rows and the recipe box. The add dialog's search, "On this day" and "Not cooking?" (`AddDish.tsx`) are shown inside the recipe box on desktop and stay a dialog on a phone. Dragging takes cards from the recipe box as well as dishes on a day.
- Tests: `tests/rules/` for the span. In `tests/e2e/plan.spec.ts` the desktop specs are rewritten: every name in full and nothing scrolling inside a day; a dish's menu fully in view on a five-dish day; picking a day, Add and Added; a click on a recipe box card opens the dish and changes nothing; dragging from the recipe box; the span with "Earlier" and "Show more". The phone specs stay as they are.
- Check: screenshots at 1440×900 against `a-worktop.jpg` and `a-worktop-picked.jpg`, at 1024×768 against `n1024-list.jpg`, and at 390×844 to confirm the phone Plan is unchanged.

Done means Paula has planned a week on it and it holds up.

**As built (2026-11-24).** No change to the contract or the schema.

- Shared: `planSpan` and `planStepsFor` in `dates.ts` (`tests/rules/dates.test.ts`).
- Kit, each a `kit:` commit, all on `/kit`: `Menu` drawn over the page (at the end of the page or of the dialog it is in), placed against its button and flipped upward when there is no room below; `MealCard` and `DishRow` (two across; one across where the card is narrower than 445px, a window under about 1020px, added 2026-11-25 after names broke mid-word at 900px; one across at every width from 2026-12-08, at Paula's request); `RecipeBox`, `RecipeBoxDish` and `useRecipeBoxForm` (cards from 1200px, rows below); `AddButton` (Add / Added). Supporting pieces the screen needed, also `kit:` commits: `DayPanel` `layout="row"` with `picked`; `DayNoteLine` `layout="line"`; `AddSlot` without its plus ("Nothing planned"); an `ink` `Button` (the recipe box's Done) and an `outlined` `IconButton` (a day's "+"); a `compact` `PageHeader`. Removed: `DayCollage`, `DishCard`'s `line` layout, and the `tile` layouts of `DayPanel` and `DayNoteLine`. `DayPanel` stays, for the phone's list.
- App: `paths.plan(day)` puts the picked day in the address as `/?day=YYYY-MM-DD`. Picking replaces the history entry, so Back leaves the Plan in one step and returns to it with the day picked.
- Screen: `features/plan/PlanPage.tsx` (the two columns, the span, the picked day, dragging), `PlanDayView.tsx` (`row` on desktop, `list` on a phone), `RecipeBox.tsx` (the recipe box's content), `AddDish.tsx` (the phone's dialog; its search, add, "On this day" and "Not cooking?" are exported for the recipe box), `drag.ts` (a dish from the recipe box; the place in a two-across meal card).
- The day a dish is already on ("On Thu, Nov 26") comes from a second `GET /api/plan`, from today to 364 days ahead, the longest range the route allows.
- Tests: `tests/e2e/plan.spec.ts`. The tests that go through the add dialog are now the phone's; the worktop's are marked "(desktop)". `loop.spec.ts` and `rate.spec.ts` follow the new desktop Plan where they touch it.

## 16. After the MVP plan: the cooking view (2026-11-25)

Paula added a cooking view: a day's recipes to cook from, one dish at a time, with the screen kept on, a multiple per dish and each step's amounts under it (design 6.12 and section 5, **Cooking amounts**; decision log **Cooking view**). What it is for, the three forms mocked and a prototype of its rules are in `docs/design-iterations/2026-11-24-cooking-view/`. **Built 2026-11-25** by the orchestrator on `agent/cooking-view` (it touches the kit, the app's routes and paths, and `src/shared`), and merged into `main` the same day; not yet cooked from. What was built, against the list below:

- Contract and schema: unchanged, as expected.
- Shared: `src/shared/cooking.ts`, with the grocery reader's number, unit and food reading exported from `groceries.ts` for it (and that reader now reads a unit before a closing bracket, "(60ml)"). Run on the household's 29 recipes, the prototype's rules went wrong in ways the build fixed, each written into design section 5: a later number is multiplied only when the line's starting amount is, so no line is half multiplied; an amount offered after "or" follows; of a choice either food is looked for; among ingredients sharing a word, more words win before whole foods; lines without an amount take a turn; a word used for something done ("butter the pan") is not a mention; cuts of meat are left off like "leaves"; water counts. Steps now name 294 of 316 measured lines (93%; the prototype, 88%).
- Kit, four `kit:` commits: `CookingSteps`, `IngredientLines` and the 18px reading size (`--text-read`); `DishSwitcher` (rail and bar); `CookingBar`, `AwakeMark`, `CookingHead`, `Callout`, the `sun` icon and the `--ok-soft`/`--ok-strong` colours; `CookingText` for a free-text recipe. All on `/kit`. `Stepper` and `Disclosure` are reused as they are.
- App: `paths.cookDay`, `paths.cookDish`, both routes with `chrome: 'none'`, `app/wake-lock.ts` (`useWakeLock`), `app/multipliers.ts` (the Groceries multipliers, same key and shape; `features/groceries/stored.ts` reads them through it).
- Screen: `features/cook/CookPage.tsx`, `cook.css` (layout only) and `place.ts`. Each dish's place is kept for the visit and in `sessionStorage`, written when another dish is chosen and when the page is hidden, so it survives the browser reloading the page while the cook is in another app. Cook buttons on today on the Plan and on `DishPage.tsx`.
- Tests: `tests/rules/cooking.test.ts` (37) and `tests/e2e/cook.spec.ts` (10 at each size; the cooking view is also in the every-screen spec), the wake lock through a stand-in for the browser's. `pnpm check` and `pnpm e2e` pass. With Chromium's own wake lock allowed, the mark shows; in the app's preview pane the browser refuses it, and the view says nothing.
- Screenshots at 1440×900, 1100×768 and 390×844 on the mockups' dinner (a copy of the dev data, so the real plan was not touched) match `a-desktop.jpg`, `a-1100.jpg` and `a-phone.jpg`, with these differences: the bar reads "Cooking" under the day, as design 6.12 says, where the mockup read "Cooking Thanksgiving"; the phone bar shows each dish's own name cut to two lines, where the mockup's names were shortened by hand; the multiple's control is the kit's `Stepper` as it is, so it is not tinted when it is not ×1 (the dish's "×2" mark in the switcher says so); step 1 of the gratin also shows the Gruyère, which the tightened rules now find.
- Found while building, and fixed outside the cooking view: `app/session.tsx` replaced every screen with an error page when its own background refresh failed, so coming back to a recipe with the wifi down would have blanked it. Once loaded, the app now stays up and each screen says what it could not load; the cooking view keeps a day and a dish it has already loaded.
- Rebased onto the Plan worktop on 2026-11-25 (section 15 landed first): today's Cook button is beside Rate at the end of today's meal card, and in the card's one-across form (a window under about 1020px) Cook is above Rate, since two buttons side by side squeezed the last dish's name until its words broke.
- Changed on 2026-11-26, after Paula used it on Thanksgiving in a window about 950px wide (design 6.12; options in `docs/design-iterations/2026-11-26-cooking-view-narrow/`). The ingredient list had stayed beside the steps from 900px, which left the steps 196px there; the 1100px screenshot above already had them at 348px and should not have passed. Now the list is beside the steps only where they keep about 480px (a window of 1240px with the rail, 960px for a dish on its own, in `CookPage.tsx`), and is otherwise folded above them as on a phone, with the recipe in a 720px reading column. A step's amounts are at the step's size with the amount in bold: `leadingAmount` in `cooking.ts` finds it (5 more rule tests), and `CookingSteps` sets it. Two `kit:` commits: the bold amounts, `IngredientLines`' `columns` and `useMediaQuery`; then the columns' width. One more end-to-end test, at the desktop size only (a 948px window). `pnpm check` and `pnpm e2e` pass. Screenshots at 390, 768, 899, 948, 1100, 1239, 1240 and 1440px wide; `built-948.jpg` matches the chosen board `a-list-folds.jpg`.
- Changed again the same day, from that build: Paula measures everything before she starts, not as each step calls for it (the agreement of 2026-11-24 the view was built on). So the whole ingredient list is open above the steps, in the reading size with each amount in bold (`IngredientLines`' `size` and its bold amounts, one `kit:` commit; every line of `cookingRecipe`'s list now carries its amount), and the amounts under the steps are behind an **Amounts in steps** switch that starts off: the kit's `ToggleChip`, beside the list's heading, one choice for the view, kept on the device (`features/cook/prefs.ts`). From 1240px the list stays beside the steps, as she chose. The fold and its per-dish open state are gone. End-to-end tests rewritten to match; `pnpm check` and `pnpm e2e` pass. Left as it was: the list beside the steps is still in 15px, small for a list to measure from.
- Not done: the screen staying on has not been seen on a phone. Paula's screenshots of 2026-11-26 show the "Screen stays on" mark, on a screen about 950px wide.

The plan as written before the build:

The work:

- Contract and schema: no change expected. A day's dishes come from `GET /api/plan?from=&to=` for the one date (it answers for any date, future ones included), and each dish's recipe, notes and source from `GET /api/dishes/:id`. If the build finds it needs more, stop and ask Paula.
- Shared: a new `cooking.ts` with the rules of design section 5, **Cooking amounts**, as pure functions: a line at a multiple, the yield at a multiple, and the ingredients each step names. It uses the number, measure and food reading `groceries.ts` already has, exported from there, not copied. `build-data.ts` in the iterations folder is the prototype of these rules; it is not the app's code.
- Kit (each its own `kit:` commit, shown on `/kit`):
  - the recipe for cooking: large steps with the ingredient lines each names under it, and the "as written" and own-amount marks (a variant of `RecipeText`, which stays as it is on the dish page);
  - the dish switcher in its two forms, the rail and the bottom bar;
  - the "Screen stays on" mark;
  - `Stepper` is reused as it is.
- App: `paths.cookDay(date, dishId?)` and `paths.cookDish(id)`; their routes with `chrome: 'none'`, like the rating sheet; and a `useWakeLock()` hook. The hook asks the browser's Screen Wake Lock for the screen when the view opens, asks again each time the page becomes visible (the browser drops it when the page is hidden), and lets it go on leaving. It reports whether it holds the screen, so the mark is shown only when true. A phone on the home network in development has no secure connection, so no wake lock: test it on the deployed app.
- The multipliers move out of `features/groceries/stored.ts` to where both screens can use them, keeping the same `localStorage` key and shape, so nothing stored is lost.
- Screen, in `features/cook/`: `CookPage.tsx` for both addresses. A Cook button on today in `features/plan/` and on `DishPage.tsx`. The Plan's desktop side is about to be rebuilt as the worktop (section 15): whichever of the two lands second adds the button to today's row there.
- Tests: `tests/rules/` for multiplying (both measures of a line, sizes left alone, ranges, a measure's word, the yield, "as written") and for step matching (first mention, "divided", a shared main word, the same food twice, "remaining", a line with no amount), on lines from the household's own recipes. `tests/e2e/cook.spec.ts` at both sizes: open tonight from the Plan; switch dish and come back to the same place; double a dish and see the ingredient list, the step amounts, the yield and the Groceries multiplier follow; a dish with no recipe; a dish on its own from the Dishes list; Close returns to where it was opened from. The screen staying on cannot be seen by a test: check the hook asks for it.
- Check: screenshots at 1440×900 against `a-desktop.jpg`, at 1100×768 against `a-1100.jpg` and at 390×844 against `a-phone.jpg`.

Done means Paula has cooked a dinner from it.

## 17. After the MVP plan: cooking from the dish page (2026-12-01)

Paula moved cooking from the cooking view (section 16) to the dish page and removed the view (design 6.5 and 6.12; decision log **Cooking from the dish page**). It is a **short-term form only**: she has said the app cannot go to a broader launch with cooking in this state, and a lasting answer is an open item (design section 13). What it is for, the eight selector forms that were not taken and the browser-tab test are in `docs/design-iterations/2026-11-30-dish-page-cooking/`. **Built 2026-12-01** by the orchestrator on `agent/dish-page-cooking` (it touches the kit, the app's routes, paths and preferences, and `src/shared`). What was built:

- No change to the contract or schema. The plan's dish cards do not say whether a dish has a recipe, so the desktop Plan asks for each of today's dishes (`features/cooks/recipeCooks.ts`): a handful of requests, for today only.
- Shared: `buildCalendar` takes `hasRecipe(dishId)`, and an event's location is the dish page of the day's first dish with a stored recipe, at that day's cook; the server finds those dishes with one query (`routes/calendar.ts`). `src/shared/cooking.ts` is unchanged: it still finds the ingredients each step names, which nothing shows now.
- Kit, three `kit:` commits: `RecipeYield` (the yield line with a control after it) and `RecipePart` (a part of a recipe under its heading); removed, since only the cooking view used them, `CookingBar`, `CookingHead`, `AwakeMark`, `DishSwitcher` and `RecipeText`; `Callout` moved to a file of its own. `IngredientLines`, `CookingSteps`, `CookingText`, `Stepper` and `ToggleChip` are reused as they are.
- App: `useWakeLock(wanted, onRefused)` asks for the screen only while wanted, and `canKeepScreenOn()` says whether the browser offers it at all. `useKeepScreenOn(today)` in `preferences.ts` is the switch: stored as the day it was pressed on, so it is off again the next day, and shared with other tabs through the `storage` event. `paths.cookDay` and `paths.cookDish` are gone; `/days/:date/cook` and `/dishes/:id/cook` are redirects (`features/cooks/CookRedirect.tsx`).
- Screen, `features/dishes/`: `DishPage.tsx` is rebuilt to design 6.5 (the page's buttons with Keep screen on first; the multiple on the yield line, or beside "Amounts"; the recipe from `cookingRecipe` in the kit's reading sizes; This cook and Last time in the order 6.5 gives; the numbers, the source and Earlier under the recipe; the tab named for the dish). `DishCook.tsx` draws a cook four ways (`this`, `line`, `last`, `earlier`). `place.ts` keeps where a page opened from a cook was left, by cook, until the day changes. `features/cook/` is removed.
- Plan, `features/plan/`: on the desktop Plan today's Cook is a button that calls `openCookTabs` (`cookTabs.ts`) straight from the press, one named tab for each dish with a recipe, so a second press opens only what was closed. When the browser blocks some, a line above the days says how many opened. The phone's Plan has no Cook.
- Tests: `tests/e2e/cook.spec.ts` is rewritten for the dish page at both sizes (the multiple and the Groceries multiplier both ways, "Amounts" with no yield, free text, Last time and the one-line cook, Cook opening tabs and reusing them, blocked tabs, the old addresses, the kept place, and the Keep screen on switch through a stand-in for the browser's wake lock). `tests/rules/calendar.test.ts` and `tests/server/calendar.test.ts` cover the new location. `dishes.spec.ts`, `rate.spec.ts`, `loop.spec.ts` and `screens.spec.ts` follow History becoming Last time and Earlier.

Not checked by a test: which tab Chrome puts in front after Cook (design section 13), and a real browser's pop-up blocking, which Paula tried by hand in Chrome on 2026-12-01.

Done means Paula has cooked a dinner from it.

## 18. After the MVP plan: the usage log (2026-12-07)

Paula added a usage log: the household's own record of what in the app is used, on which device and entered under whose name, kept on the home machine and shown nowhere in the app (design section 5, **Usage log**; decision log **Usage log**). **Built 2026-12-07** by the orchestrator on `agent/usage-log`, in its own worktree (it touches the frozen contract, the schema, the server core and the app shell); not merged, not deployed. It covers collecting the log. How the log is read is open (design section 13) and was not built. No screen changes how it looks, and the kit is not touched. What was built, against the ten steps below:

1. Contract: `src/shared/usage.ts`, exported through `types.ts`. `USAGE_EVENTS` names 42 events, 25 the server records and 17 the page reports, each with a strict shape for its detail. A screen is checked as a route's pattern: a part with a digit in it (an id, a date) is refused. The headers are `X-Usage-Person`, `X-Usage-Layout`, `X-Usage-Screen` and `X-Usage-Action`. The day note's kind became a shared rule, `noteKind` in `rules.ts`, which the Plan's icon (`features/plan/noteIcon.ts`) now reads.
2. Schema: `device` and `usage_event` as design section 5 lists them, migration `0010_usage_log`. `usage_event.source` has a check (`server` or `device`). No existing table changed.
3. Server core, `src/server/usage.ts`: the clock (microseconds, never the same twice; after a restart it starts after the latest event stored, so a clock set back cannot repeat a time), `c.var.usage.record`, refused changes from `errorResponse`, `APP_VERSION` in `config.ts`. `utcOffsetMinutes` is in `shared/dates.ts` beside `todayIn`. In `app.ts` the context is now set before the body size limit, so a change refused for its size is recorded too.
4. The device cookie, `cp_device`, in `routes/bootstrap.ts`: `HttpOnly`, `SameSite=Lax`, 400 days, `Secure` over `https`, and sent only to `/api` (`Path=/api`), since nothing else needs it. A cookie whose row is gone (the data was reset or restored) keeps its id, so the browser stays the same device.
5. `routes/usage.ts`, as planned. A batch that is not one (no build, more than 50 events) is refused as `invalid` and not recorded as a refused change.
6. A `record` call after each change in the six route files. Where a request succeeds without changing anything there is no event: a rating saved with the same values, a move to the same day with no place given, removing a note or photo that is not there. A change that takes others with it records them too: the days a dish comes off when it is archived or deleted are each a cook removed, and putting an archived dish on a day is also a dish restored.
7. Client plumbing as planned, with one addition: the queue is also sent **before the person, layout or screen changes**, so that each event goes out under the headers it happened under (the headers are per request, and a batch can otherwise span two screens). `startUsage` in `main.tsx` sets the layout before the first request, since the bootstrap request is made before `Layout.tsx` is drawn and the cookie depends on it.
8. `track` calls on the screens, and nothing drawn changed (no CSS or kit file is in the diff). Decided while building:
   - Ideas and Groceries know what they showed only once their data has loaded, so their "screen opened" waits for it (`useScreenDetail`), dated when the screen opened, and goes out without it after 5 seconds.
   - A search is reported once the typing has paused for 1.5 seconds, or when it ends before that (the field cleared, a result picked, the screen left): `useSearchReport`.
   - "A dish put on a day" names five controls: `box_add`, `box_drag`, `search_result`, `new_dish`, `ideas_card` (with its shelf). Schedule on the dish page is not one of the design's controls: its cook is recorded by the server with the screen `/dishes/:id` and no action id.
   - Cook pressed carries how many recipes the day has as well as how many tabs opened, so blocked tabs show.
   - Keep screen on is recorded when pressed, also when the browser then refuses it.
   - The first "who are you?" on a device has no screen, since the picker is not a route.
9. The build's version, as planned. Checked: a build with `APP_VERSION` set carries it in the page's code. Not checked: building the image, since this machine has no Docker.
10. `CLAUDE.md`, and this section.

Tests: `tests/rules/usage.test.ts` (141), `tests/server/usage.test.ts` (28), `tests/web/usage.test.ts` (12), `tests/server/migrations.test.ts` (the new tables; no existing table gains a column), and `tests/e2e/usage.spec.ts` (3 at each size, through `GET /api/__test/usage`): the three journeys; a refused change; and every other control pressed once. `pnpm check` and `pnpm e2e` pass. `E2E_API=fake pnpm e2e` fails the same four specs as on `main` (the core loop at both sizes, the Plan's two desktop drag specs); the usage spec is skipped there.

Not covered by a test: a grocery line dragged to another section, and the app shown again after a minute out of sight. Both were read against the code only.

Still to check by hand on the deployed app, as planned: one device for each browser across a day's visits, the cookie `HttpOnly` and `Secure`, and the count of devices not growing while nobody uses the app.

For whoever builds on the log next: an event's detail is strict, so a new fact about an event (a suggested card, say) is a change to `src/shared/usage.ts` first.

The plan as written before the build:

To be built by the orchestrator on `agent/usage-log`, in its own worktree, because it touches the frozen contract, the schema, the server core and the app shell. No screen changes how it looks, and the kit is not touched.

The work, in this order, each step its own commits:

1. Contract, with Paula's OK of 2026-12-07. A new `src/shared/usage.ts`, exported through `types.ts`: the name of every event in design section 5; for each, a strict zod shape of what its `detail` may hold (numbers, yes or no, ids, fixed words; a host for the link preview), so an unknown key or free text fails; the input of `POST /api/usage` (the page's build, and up to 50 events, each with its name, how long ago in milliseconds, what it was about, its detail and its action id); and the names of the four request headers.
2. Schema, with the same OK: `device` and `usage_event` in `db/schema.ts` as design section 5 lists them, `event_time` an integer, indexes on `event_time` and on `name`; then `pnpm db:generate`. `testing.ts`'s reset empties both.
3. Server core, a new `src/server/usage.ts`:
   - The log's clock: microseconds since 1970 from the app's own clock (the one tests replace), never the same value twice. With it, the household's offset from UTC in minutes and its date, from the household's time zone, beside `householdToday`.
   - `c.var.usage.record(name, about, detail)`, set up in `app.ts`'s context from the device cookie and the four headers. It checks the detail against the contract, writes one row, and keeps its own failures to itself (a line in the server's output): a change never fails because the log did.
   - Refused changes: where `handleError` and `errorResponse` answer a request under `/api` that is not a GET with one of the contract's error codes, one event with the route's pattern, the ids in its address and the code.
   - `APP_VERSION` in `config.ts`, `dev` when unset.
4. The device cookie, in `routes/bootstrap.ts` (hono's own cookie helpers, so no new package). A request with no cookie that carries the app's layout header is given one and a `device` row; a request with one has its row's `last_seen_at` and `user_agent` brought up to date. `Secure` when `X-Forwarded-Proto` is `https`, as the calendar feed reads it. **A request without the app's headers gets no cookie and no row.** The container's health check (`Dockerfile`) asks for `/api/bootstrap` every 30 seconds with no cookie; without this rule it would make 2,880 devices a day.
5. `routes/usage.ts`: `POST /api/usage`. Each event's time is the batch's arrival less its age, with the age held between nothing and a day. An event that fails the contract is dropped and the rest are kept. Answers 204.
6. Changes, one `record` call after each write that succeeds, in `routes/people.ts`, `dishes.ts`, `plan.ts`, `rating.ts`, `discover.ts` and `calendar.ts`, carrying what design section 5's table says: for feedback, whose row it is, which of the three changed and the new stars; for a move, both dates; for a new dish, whether it has a link and a recipe and whether the link is a Discover item's; for a day note, its kind from the shared rule the icon uses; for the link preview, the host and what came back.
7. Client plumbing:
   - `src/web/api/usage-context.ts` holds the picked person, the layout and the screen as they are now. `http/client.ts` puts them on every request, uploads included, with the action id when a call is given one.
   - The `Api` gains `usage.report(batch)`, which the fake answers by doing nothing, and `cooks.create` takes an optional action id. No other method changes.
   - `src/web/app/usage.ts`: `useUsage()` gives screens `track(name, about, detail, actionId?)` and `newActionId()`. Events wait in a queue with the moment they happened (`performance.now()`, not the device's clock), and go out every 10 seconds, at 20 events, and when the page is hidden (`fetch` with `keepalive`). A send that fails is dropped.
   - `session.tsx` sets the person and reports "who are you?" picked. `Layout.tsx` sets the layout (the 900px of `useIsWide`) and the screen (the matched route's pattern from `routes.tsx`, never the address), reports a screen opened on each move between routes, and reports the app shown again when the page comes back after a minute or more hidden.
   - `vite.config.ts` hands the page its build as `__APP_VERSION__`.
8. Screens, `track` calls only, no change to what is drawn:
   - `features/plan/`: a dish put on a day, with the control and an action id passed to `cooks.create`; a search, with how many it found; Cook pressed, with how many tabs.
   - `features/ideas/`: how many cards each shelf showed, with the screen opened; Schedule, as a dish put on a day with its shelf and an action id; a Discover card opened.
   - `features/groceries/`: the list's lines and ticks when opened; days, multiplier, tick, item added, line moved, ticks cleared.
   - `features/dishes/`: a search on the list; Keep screen on, the multiple and the recipe's link on the dish page; the form opened with a link in its address.
   - `features/household/`: the two toggles.
9. The build's version: `ARG APP_VERSION=dev` in both stages of the `Dockerfile` (for Vite in the first, as the server's `ENV` in the second); `build.args` in `deploy/compose.yaml`; `deploy/restart.sh` sets it to the short commit before it builds; a line in `deploy/README.md`.
10. Docs: `CLAUDE.md`'s "How the code fits together" (the shared event list, `c.var.usage`, `useUsage()`, the headers in `client.ts`); what was built, written into this section.

Tests:

- `tests/rules/usage.test.ts`: every event's detail shape refuses an unknown key and free text; the local date and offset on both sides of a daylight saving change and of midnight.
- `tests/server/usage.test.ts`: the cookie is given once to a request with the app's headers and never to one without; each change writes its event with the person, device, layout and screen; a rating keeps both people; a refused move is recorded with `conflict`; an action id is kept; `POST /api/usage` keeps the good events of a batch and drops the bad; no two server events share a time; a log that cannot be written does not fail the change; the reset empties it. `tests/server/migrations.test.ts` follows the new tables.
- `tests/web/usage.test.ts`: the queue's ages, its batch sizes, and a failed send being dropped.
- `tests/e2e/usage.spec.ts`, at both sizes, reading the log back through a test-only route in `testing.ts`: schedule a dish from Ideas, rate it, tick a grocery line; then the events are there with the right layout, the Ideas report and the cook share an action id, and the rating names who entered it.
- `pnpm check` and `pnpm e2e` pass; `E2E_API=fake pnpm e2e` fails only the four specs that already fail on `main`.

Checked by hand, since no test can: on the deployed app, that Safari and Chrome on a phone and a laptop each keep one device across a day's visits, that the cookie is `HttpOnly` and `Secure`, and that the count of devices is not growing while nobody uses the app.

Not in this build: any way to read the log (design section 13); events for what happened before the log began; anything shown in the app.

Risks:

- The snapshot fingerprint hashes every row of every table each hour (`backup.ts`), now including the log. At a few thousand rows a week that is nothing for years; if the hourly check ever shows in the server's timing, the log comes out of the fingerprint.
- A page left open from before this build sends none of the four headers, so the changes it makes are recorded without a person, layout or screen until it reloads. Expected, and it stops on its own.
- Every screen gets `track` calls by hand, so a control can be missed. The end-to-end spec covers the three journeys the log is for; the rest is read against design section 5's table before reporting.

Done means a week of the household's use is in the log, and a query over it answers the first question it is for: which dinners were rated, on the day or later, and by whom.

## 19. After the MVP plan: suggested dishes (2026-12-07)

Paula added suggested dishes to the desktop Plan's recipe box: the dishes most likely to be cooked next, as one ranked list of rows, each with its reason (design section 5, **Suggestions**; 6.1; decision log **Suggested dishes**). How they are ranked was tried as a script on a copy of the household's data, and how they look was chosen from mockups on the same copy: `docs/design-iterations/2026-12-07-suggested-dishes/` (`b-rows-six-day-words.jpg` is the chosen form, `b-rows-added.jpg` a dish just added; `suggest.mts` is the rules as a script). **Built 2026-12-07** on `agent/suggested-dishes`, not yet merged: what follows is the plan as it was written, and **As built**, at the end of this section, says what was done and where it differs.

To be built by the orchestrator on `agent/suggested-dishes`, in its own worktree, because it touches the frozen contract, `src/shared`, the kit and the server's `app.ts`. One agent, the steps in order: each needs the one before. The phone does not change, and there is no schema change.

Before the build:

- `docs/design.md` on `main` has to be committed. On 2026-12-07 the Suggestions section was uncommitted there, beside another session's Dish details edits, so a new worktree would not have it.
- Dinner or not is not waited for. Suggestions are built without it; when dishes have a course (design section 5, **Dish details**), it becomes one more multiplier in `suggestDishes` and nothing else here changes.

The work, in this order, each step its own commits:

1. Contract, with Paula's OK of 2026-12-07, in `types.ts`: `SuggestedDish` (the dish as a `DishListItem`, and `reason`, one of three shapes told apart by `part`: `never` with the day the dish was added, `shares` with one or two foods and the planned dish's date, `rested` with the day last had) and `SuggestionsView` (`today`, and `dishes`, at most 12). No score. In `usage.ts`: `dish_put_on_day` may carry `suggested`, one of the three parts.
2. Shared rules, a new `src/shared/suggestions.ts`, pure, beside `groceries.ts` and built on its reader (`readIngredient`, `foodWords`, `shopSection`):
   - `suggestDishes(dishes, cooks, today)`: had and last had from every cook before today, rated or not; the three parts with their weights as named constants (3, 2, 3; 14 days; 14 to 42 days; 3.0 to 5.0, unrated 4.0); the foods worth matching (the three fresh sections; not one used by more than a fifth of the dishes with an ingredient list and by at least five); a shared food worth 2 divided by the dishes that use it, added up to at most 1; never an archived dish, one on the Plan from today on, or one had in the seven days before today; 1.0 or more, highest first, then more recently added, then by name; at most 12; the reason from the part with the most points.
   - `suggestionLine(reason, today)`: the words of design section 5's table ("Added yesterday", "Added 4 weeks ago", "tonight's dinner", "Wednesday's dinner", "the dinner on Dec 16", "last had 5 weeks ago"), as parts the page can draw, so a food can be picked out and the average drawn as a `Score`.
   - `views.suggestions(today)` in `views.ts`, giving each dish the same item `dishList` does.
3. Fixtures (design section 10): what the dev dataset needs so that each kind is suggested. A dish added in the last few days that was never on a day; a dish not on the plan that shares a fresh food few dishes use with one planned in the coming week, which means ingredient lists on both; a well-rated dish last on a day three to six weeks ago. Enough dishes that at least seven are suggested, so "more suggested" shows. Existing specs that count dishes or read the first card follow.
4. Server and Api: `routes/suggestions.ts` (`c.var.views().suggestions(c.var.today)`), added in `app.ts`; `Api.suggestions.get()`, `http/suggestions.ts`, the fake, `queryKeys.suggestions`. Nothing else is needed for them to follow the plan: `useApiMutation` already refreshes every query after a change.
5. Kit, each its own `kit:` commit, shown on `/kit`:
   - `RecipeBox` takes a first list ahead of its own: a heading, a note, its dishes always as rows, and an optional control under them that shows the rest ("6 more suggested", a quiet `Button`). With no first list it draws exactly as today.
   - A food picked out in a row's line (heavier, in ink).
   - Nothing new for a row itself: `RecipeBoxDish` in its `list` form is the row, with `dimmed` and `AddButton` as they are.
6. Screen, in `features/plan/RecipeBox.tsx` (and `drag.ts`, `PlanPage.tsx` for the drag):
   - The suggested rows first, under "Suggested · For the week ahead", their line from `suggestionLine`; six, then the control, which stays open until the Plan is left. The list after them is headed "Other dishes" and leaves the suggested ones out; with none suggested the box is as today, "All dishes".
   - A search replaces both lists, as today.
   - A dish just added holds its place: the screen keeps the row and its place when its dish leaves the answer, dimmed, with its day and "Added", and lets go of it when the picked day is done with (Done, Escape, another day) or the page is left; for a drag with no day picked, when a day is next picked.
   - The usage log: Add on a suggested row and a suggested row dragged onto a day report `box_add` and `box_drag` with `suggested`.
   - Under about 1200px every dish in the box is already a row; the suggested ones come first under their heading, with the same control.
7. Docs: `CLAUDE.md`'s "How the code fits together" (`suggestions.ts`, the view, the route); what was built, written into this section.

Tests:

- `tests/rules/suggestions.test.ts`: each part's points at its edges (the day added, 14 and 28 days; 14, 28 and 42 days rested; averages of 3.0, 4.0, 5.0 and none); an unrated past day counts as had; the staple rule on a small and a large collection; a rarer food counting for more and the cap at 1; the three kinds of dish that are never suggested; the 1.0 line, the cap of 12 and both tie-breaks; which part gives the reason; every form of `suggestionLine`. One test runs the rules on the fixtures and names what is suggested, so a change to either shows.
- `tests/rules/views.test.ts` and `fake-api.test.ts`: the view through the fake, and that putting a dish on a day takes it out.
- `tests/server/suggestions.test.ts`: the route answers with the contract's shape; a planned dish, an archived dish and one had this week are not in it; `tests/server/usage.test.ts`: `suggested` is kept, and an unknown part is dropped.
- `tests/e2e/plan.spec.ts`, desktop: the suggested rows come first with their reasons; six, then the rest; a click on a row opens the dish and changes nothing; Add puts the dish on the picked day, its row stays, dimmed and "Added", and is gone after Done; a search hides them; "Other dishes" does not repeat them. Phone: the add dialog has none. `tests/e2e/usage.spec.ts`: a suggested dish added carries its part.
- `pnpm check` and `pnpm e2e` pass; `E2E_API=fake pnpm e2e` fails only the four specs that already fail on `main`.

Check: screenshots at 1440×900 against `b-rows-six-day-words.jpg` and, with a day picked and a dish just added, `b-rows-added.jpg`; at 1024×768, which was not mocked, for Paula to see before merging; at 390×844 to confirm the phone Plan and its add dialog are unchanged.

Tried during the build and reported, not adopted without Paula: matching foods on their main word, so that "onion" and "red onion" are one (design section 13), run on a copy of the household's data with what it joins that it should not.

Not in this build: anything on a phone, on Ideas or on Groceries; dismissing a suggestion; weights that can be changed in the app; dinner or not; recording how many suggested dishes were shown, or "more suggested" being pressed (each needs a line in design section 5's usage table first); reading the usage log to set the weights.

Risks:

- The fixtures change under tests that were written against them. Kept small by adding dishes and ingredient lists rather than changing the ones there.
- The held row is state the screen keeps apart from the server's answer, the one place the two can disagree. It is let go of on every way out of a picked day, and the spec above covers the main one.
- Every dish's ingredient lines are read on each request. On the household's 65 dishes the script took no time worth measuring; `tests/server/perf.test.ts` gets a case at several hundred dishes, and if it shows, the reading is kept per dish until the dish changes.
- The weights are a first pass (design section 5, **How it was tried**). The build does not tune them.

Done means Paula has planned a week with them on the home machine's data, where liked and rested has not yet been seen on the household's own dishes, and the usage log says which reasons she took.

### As built (2026-12-07)

On `agent/suggested-dishes`, one agent, the seven steps in order, each its own commits. The contract and the usage detail are as step 1 has them, `GET /api/suggestions` and `Api.suggestions.get()` as step 4, and the screen as step 6. No schema change and no new package. `pnpm check` passes. The branch is not merged.

**The rules** (`src/shared/suggestions.ts`), where they are more exact than the plan or differ from the script in the mock folder:

- `suggestDishes` takes what it needs of each dish, not the rows: its id, name, when and on which day it was added, whether it is archived, its ingredient lines and its dish average. `views.suggestions(today)` makes these. `scoreDishes` beside it gives every dish that may be suggested with its points, for the tests and for trying another rule.
- `suggestionLine(reason, today, average)` takes the dish average as well, since the reason carries only the day last had. It returns the average, to be drawn as a score, and the words with each shared food apart.
- **The day a dish was added is the household's**, like "today": a dish added at 7pm is added that day, not on the next day as UTC has it. The script used the UTC date, which made dishes added in the evening a day younger. On the household's data that moves one row of the mocked week: the Orange Chocolate Chunk Cake, sixth, reads "Uses heavy cream, like tonight's dinner" where the mockup has "Added 4 weeks ago" (never had 0.79 against the cream's 0.80).
- **Weeks are counted as the rest of the app counts them** (`formatAgo`): whole weeks, so 25 days is "3 weeks ago", and from 60 days in months. The script rounded to the nearest week, so the mockup's "Added 4 weeks ago" is "Added 3 weeks ago" as built. Chosen so that a row's "last had 5 weeks ago" and the Dishes list's "Last cooked 5 weeks ago" never disagree about the same day.
- A dish on the Plan on any day from today on is left out, as design section 5 has it. The script looked only 13 days ahead. A shared food still counts only against the plan of today and the next 13 days.
- When a shared food and the dish's own part (never had, or liked and rested) give exactly the same points, the reason is the dish's own part.
- A shared food is written as the dish's recipe writes it, without the capital of a line that begins with it ("Lettuce leaves" is "lettuce leaves"; "1 ounce Parmesan" stays "Parmesan").
- An archived dish that is on today still shares its foods with the others, but is not counted among the dishes that use a food.

**Fixtures.** No dish was added. The three never-made dishes are dated in the last few days (Lemon pasta yesterday, Miso salmon 4 days ago, Red lentil dal 9), and Mac and cheese, Lamb kofta and Shrimp tacos gained ingredient lists that share cheddar and butter, onion, and sour cream with dishes planned this week. Pot roast was already well rated and last had five weeks ago. Seven dishes are suggested, so "1 more suggested" shows, and the order of the Dishes list did not change. Four end-to-end specs counted on the old box and follow: two that add or drag Red lentil dal, now the seventh suggested dish, press "1 more suggested" first.

**Kit**, two `kit:` commits, both on `/kit`:

- `RecipeBox` takes `first`: a heading, a note, its dishes always as rows, and `more` for the control under them. Its own `heading` may now be left out (when every dish is a suggested one, there is nothing for "Other dishes" to head). Each list is named by its heading for screen readers.
- `Picked`: a word picked out in a dish row's or card's line, heavier and in ink.

**The screen** (`features/plan/RecipeBox.tsx`):

- Both lists wait for each other, so the dishes do not jump when the suggested ones arrive. If the suggested dishes cannot be read, the box is as it was, under "All dishes".
- **The held row.** The screen keeps, for one picked day, each suggested dish put on a day from the box, with the place it had. While the server still suggests the dish (before its answer catches up, or once the dish has come off its day again) the row shows its reason as before; otherwise it is dimmed and says its day. Rows are let go of whenever the picked day changes: Done, Escape, another day, and for a drag with none picked, the next day picked. Known and left: a held dish taken off its day and no longer suggested (its shared food has gone from the plan too) stays dimmed with that day until the picked day is done with.
- **A suggested dish held back behind "N more suggested" is not among the other dishes either**, since the two lists repeat nothing. It is reached by the control or by search. With twelve suggested that is six dishes a click away: for Paula to see in use.
- The usage log is told `suggested` only for a row that was showing its reason. A held row added again to another day says nothing.
- **Under 1200px six dishes are in view, not about eight.** Design 6.1 says about eight rows show at once in a 1024×768 window. With the suggested dishes first, their heading, the reasons that wrap to a second line in the narrower box and "N more suggested" take the room of two rows: the six suggested rows are in view and the other dishes start at the fold. This is the form design 6.1 lists as not drawn; the spec that counted seven rows now counts six.

**Tests** as listed above, with these beside them: the 1.0 line is tested at exactly 1.0 (scores that close are taken as equal, since sums of fractions are not exact); `tests/server/perf.test.ts` now gives a third of its 1,000 dishes a twelve-line ingredient list.

**Checks.** `pnpm check` passes. `pnpm e2e` passes (199 passed, 27 skipped by size). `E2E_API=fake pnpm e2e` fails the four specs that fail on `main` (the core loop at both sizes, the Plan's two desktop drag specs) and no other, on its second full run. On the first, two more desktop specs failed, neither about suggestions: "when the browser blocks the other tabs" (`cook.spec.ts`) and "in the narrowest desktop window" (`plan.spec.ts`). Both passed 16 times of 16 when run alone on the same code. Each reads the Plan while today's Cook button is still waiting on the fake's slow answers, so they can lose that race in a long run. Left as they are: a follow-up, not this build's.

**How long it takes.** Reading the lists and scoring took about 50 ms for 1,000 dishes with 334 lists on a laptop, and nothing worth measuring for the household's 65. Each request reads every list again; nothing is kept between requests. `todayIn` now keeps its date formatter, which had cost as much again when called once per dish.

**Main-word matching, tried and not adopted.** Run on a scratch copy of the household's data of 2026-12-07 (65 dishes, 29 with an ingredient list), with the main word of design section 5, **Cooking amounts**: a food's last word, or the word before it when the last is one that steps drop ("parmesan cheese" is "parmesan", "chicken thighs" is "chicken").

- It makes 53 fresh foods of the grocery rule's 76, joining 39 of them into 16 groups.
- Joined rightly: onion (onion, yellow onion, red onion: 8 dishes); butter (unsalted butter, butter: 13); parmesan and parmesan cheese (6); whole and unsweetened milk; mozzarella; parsley; thyme and thyme leaves; celery and celery leaves; the three plain yogurts; an orange and its zest.
- Joined wrongly: lemon, lime and orange juice as "juice"; heavy cream, whipped cream and "plain yogurt or sour cream" as "cream", which is the join design section 5 expected; red and green bell pepper as "pepper"; breakfast sausage and Italian sausage. A line that offers a choice is read as its last food only ("milk or buttermilk" is buttermilk, "oil or melted butter" is butter).
- **What it does to the list is mostly to take reasons away.** Onion (8 dishes), cream (7) and parmesan (6) each pass the staple line of 5.8 dishes and stop counting, beside garlic, butter and eggs. On the mocked week the dishes scoring 1.0 or more fall from 15 to 11 and those with any shared food from 7 to 4: the Tomato and Sausage Risotto (second, for parmesan and onion), the Orange Chocolate Chunk Cake and the Cheesy Potato Gratin (for heavy cream) and Gnocchi Parisienne drop out. It does end "onion" as a reason, which section 5 lists as going wrong. One dish comes in, wrongly placed: Maple Pumpkin Overnight Oats, fourth, for the yogurt it shares with the pide.
- With nothing planned it changes nothing, since no food is shared.
- So it is not a plain gain: it fixes onion by making it a staple, and loses parmesan and cream with it. The rule is a parameter of `suggestDishes` (`foodKey`), so another can be tried without changing what the app does.

**Under 1200px, a day picked (2026-12-08).** Paula saw the built screen at 1024×768 and decided, before the branch is merged, that a suggested row's reason is one line there while a day is picked, cut short with an ellipsis (design 6.1, written first). Built as `DishRow`'s `oneLine` in the kit (a third `kit:` commit, shown on `/kit`), which `RecipeBoxDish` passes on; the screen sets it for suggested rows only, in the list form, while a day is picked. The whole reason stays in the page for a screen reader. A spec at 1024×768 covers it: wrapping while browsing, one line and cut with a day picked, wrapping again after Done, never cut from 1200px. What it gives, on the scratch copy with the made-up week, a day later (lasagna tonight, Tue Dec 8):

- **Four dishes are in view with a day picked, where three were.** Not the "about eight" design 6.1 gives for the list. The reason is no longer what costs the room: the box's head (the day, the hint, the search, "On this day", "Not cooking?") is half the box at 768px tall, and a name beside Add wraps to two or three lines, both as they were before suggested dishes.
- **Every reason is cut, the short ones too**, because the line has about 110px. A shared food keeps "Uses" and the first food or most of it, and always loses the day: "Uses parmesan c…", "Uses fresh basil, li…", "Uses heavy crea…", "Uses chicken thig…". A never-had dish keeps its number and unit: "Added 3 weeks a…". A liked and rested dish keeps its average and loses the unit: "★ 5.0 last had 5…", which could be days or weeks. Not changed: the wording is Paula's call.
- Browsing at that width (six in view, reasons wrapping) and everything from 1200px are as they were; the pictures show both.

**Not done:** anything in "Not in this build", above. The window under 1200px was built as the plan says, then changed as above, and still has no mockup to be held against. Liked and rested is still unseen on the household's own rated dinners; on the scratch copy four of its dishes are suggested for it.

**A shared food is up to 5 points (2026-12-09).** Paula raised it from 2; design section 5 first, then `SHARES_POINTS` in `src/shared/suggestions.ts`, and nothing else in the code. The sample data suggests the same seven dishes in a new order: Mac and cheese, Shrimp tacos and Lamb kofta (shared foods) are now ahead of Lemon pasta and Miso salmon, then Pot roast, with Red lentil dal still the seventh. The tests that named the old points or the old order follow (`tests/rules/suggestions.test.ts`, `fake-api.test.ts`, `views.test.ts`, `tests/server/suggestions.test.ts`, `tests/e2e/plan.spec.ts`); the test of the 1.0 line now needs ten dishes sharing a food among fifty-one, so that the food is no staple.

## 20. After the MVP plan: the look of 2026-12-08

Design section 8, rewritten first (with section 1's "What it is for", 6.1's wording for today and for a day note, and the decision log). Appearance only: no screen gained or lost an element, and the contract, the schema and the rules are untouched.

**How it was chosen.** Not from hand-drawn mockups. Each option was one stylesheet laid over the running sample app (`pnpm dev:mock`), drawn at 390×844 and 1440×900 by a script, so what Paula chose between was the real pages. Five rounds, all kept in `docs/design-iterations/2026-12-07-look-and-feel/` with a README of what was said after each.

**How it was built.** By one session with Paula, standing in for the orchestrator: it changed `src/web/ui` and `src/web/app`, which section 3 keeps to the orchestrator.

- The chosen stylesheet was moved into the kit's own files by a script (`port.mts` in that folder), rule by rule into the file that owns each selector, then put in order by hand. The palette, type and shape are in `tokens.css`.
- `kit:` commit: the tokens (aubergine ink, tomato accent, Libre Franklin, square corners, no shadow under a surface, and `--text-label` with `--label-tracking` for small capitals); every component's look; a rating section's card as a white sheet (`.cp-card:has(> .cp-dish-head)`); and `PageHeader`'s new `quiet`, a smaller title, used by the dish form.
- One package changed, with Paula's agreement: `@fontsource-variable/libre-franklin` in place of `@fontsource-variable/figtree`.
- App shell (`app.css`): the bar's links as small capitals, the current one marked on the bar's rule. Feature CSS, layout only: the Plan's days ruled with no gap, a hairline between the Dishes rows on a phone, the dish page's photo from edge to edge on a phone.

**Checks.**

- The built app was drawn on the same 18 screens as the chosen stylesheet (Plan, dish page, rating sheet, Dishes, Ideas, Groceries, Household and the dish form at both sizes, and `/kit`) and the two sets compared pixel by pixel (`compare.py`). 14 are identical. The dish page differs in under 0.1% of its pixels (the count beside the large score sits a fraction differently). `/kit` differs where it should: its rating-sheet sample is now the white sheet, and its stacked dish cards have the larger name.
- `pnpm check` passes. `pnpm e2e` passes after one change to a test: `dishes.spec.ts` read a person's name as drawn, and beside the per-person stars it is now in capitals, so it matches in any case.
- The README's four pictures were retaken from the built app.

**Not done, and deviations.**

- **The logo and favicon** were redrawn on `main` the same day for their shape, then recoloured to the tokens' tomato and page colour (`public/favicon.svg`, with `index.html`'s theme colour). The two PNGs are renders of the SVG by sharp: the 32px one as it is, and the home-screen one as the same toque at nine-tenths size on a full square, which reproduced the earlier PNGs exactly before the colours changed.
- **Sizes are not all tokens.** The type scale's steps are, and the label size; many of the kit's rules set a size of their own between the steps (a dish row's name at 18px, a page title at 52px). The tokens file says so. Before this the kit used only the steps.
- **A day note on a phone is still a white card** while the dishes under it no longer are, as in the pictures Paula chose from. Design 6.1 now says only that it has a dish's text and name size.
- **Not looked at:** the "who are you?" screen, menus and dialogs open, the add dialog on a phone, the Schedule list, drag states, error and empty states, and any width between 900 and 1440. They take the tokens and the kit's rules like everything else; `/kit` shows most of them at rest, and none was drawn with the options.
- **Contrast, measured after the build and then put right** (2026-12-08, with Paula's yes). As chosen, three text colours were just under the usual guideline of 4.5 to 1 for small text: tomato on the page for small labels (4.1), white on a tomato button (4.4), and the faint ink for secondary text (4.1 on the page, 3.7 on the sunk ground); the old look's were about 4.6. The tomato went from `#d8432b` to `#cc3f29` and the faint ink from `#85718a` to `#76647a`, the nearest shades that pass: tomato is now 4.5 on the page and 4.9 on white, white on tomato 4.9, and the faint ink 5.0 on the page and 4.5 on the sunk ground. So the built app is a shade deeper than the pictures Paula chose from. Tomato text on the sunk ground would be 4.1; no label is drawn there.
- The iteration folder is git-ignored and, since this was built in a worktree, has to be copied to the main checkout to be kept.

**After the first build, the same day: rounded corners and Manrope.** Paula asked to see softer type and rounded corners over the built app, kept the rounded corners, and chose Manrope from eleven faces drawn in four goes (design section 8, **How it got here**; the pictures and `measure.mts`, which sets one dish name in each face to compare widths, are in the same folder).

- Design section 8 first. Then one `kit:` commit: `@fontsource-variable/manrope` in place of `@fontsource-variable/libre-franklin` (the second package change, Paula's choice of typeface being the agreement), the radius tokens (6, 10 and 14px), and the five places the first build had fixed a square corner (icon buttons, a toggle's box, a stepper's buttons, pills, the recipe box) plus the rating section's card.
- Checked the same way: the chosen overlay and the built app drawn on the same 18 screens and compared. The 17 app screens are identical; `/kit` differs only in the words of its type sample. `pnpm check` and `pnpm e2e` pass (200 passed, 28 skipped, as before), and the README's pictures were retaken.
- **Manrope has no italic.** The one italic in the app, a person's comment on the dish page, is slanted by the browser. Setting comments upright is a one-line change if the slant looks wrong in use.
- Manrope's weights stop at 800, which is the heaviest the kit asks for.
- Every screen was looked at once in the result, at both sizes. The states listed above as not looked at still were not.

## 21. After the MVP plan: request timing (2026-12-08)

Paula asked for latency logging after the deployed app had a slow spell that probing by hand could not trace (design section 9, **Request timing**; decision log **Request timing**). **Built 2026-12-08** by the orchestrator on `agent/request-timing` (it touches the server core). What was built:

- No change to the contract or schema, and nothing in the client.
- Server: `src/server/timing.ts`. `requestTiming` is the first middleware in `app.ts`, around everything: a `Server-Timing` header on every response and a "Slow:" line for a request of 300 ms or more, with the query string left off and the calendar feed's path written as `/calendar/…`. `watchForHoldUps`, started in `index.ts`, writes "Held up for …ms" when the event loop went 250 ms or more without turning, looked at every 10 seconds. `SLOW_REQUEST_MS` in `config.ts`.
- Deploy: `SLOW_REQUEST_MS` through `deploy/compose.yaml` and `.env.example`; "Is it slow?" in `deploy/README.md`.
- Tests: `tests/server/request-timing.test.ts` (12), with a timer and a log handed to the app through `createTestServer`'s new `timing` option. `pnpm check` passes.

Not checked by a test: the held-up line, tried by hand with a 700 ms block ("Held up for 709ms"). Not checked at all: that Cloudflare passes `Server-Timing` through to the browser, which needs the deployed app.

What it does not see: time on the way to the server (the tunnel, Cloudflare Access, the network) and time in the page. Nothing printed during a slow spell points there.

## 22. After the MVP plan: still to rate, and dishes that need details (2026-12-28)

Paula picked catch-up for missed ratings from the design's future work and asked for a second thing with it: a way to see which dishes are still blank apart from their name (design section 5, **Still to rate** and **Dishes that need details**; decision log, the two rows of those names). What each is for, and the rules that are hers, were put to her as choices and answered before anything was drawn. **Built 2026-12-28** by the orchestrator on `agent/to-rate-and-needs-details`, since both touch the contract, the schema and the shared rules. She was away for the build, so every choice made in it is listed in design section 13 for her to judge.

What was built:

- **Contract** (`src/shared/types.ts`, with Paula's OK): `StillToRateView` and its query; `noRecipeNeeded` on a dish row, on `Dish` and on the dish form's input; `needsDetails` on `DishRef`, `DishListItem` and `Dish`; `needs` on `DishQuery`. In `src/shared/usage.ts`: `toRate` on `screen_opened`, and the event `still_to_rate_pressed`.
- **Rules** (`src/shared/rules.ts`): `stillToRateDates` with `STILL_TO_RATE_DAYS`, and `needsDetails`. `views.stillToRate(personId, today)` and the `needs` filter of `views.dishList` are built on them, so the fake Api and the server agree.
- **Schema**: one column, `dish.no_recipe_needed`, off for every dish there is (migration `0014_needs_details`).
- **Server**: `GET /api/still-to-rate?person=` in `routes/rating.ts`; `needs=details` and `noRecipeNeeded` in `routes/dishes.ts`.
- **Client**: `api.stillToRate.get` (http and fake). The Plan's Still to rate is `features/plan/StillToRate.tsx`: since 2026-12-29 one small button beside the word "Plan" over the title, at both widths, which opens the list over the page (below). "Needs details" is a dish's line on the Plan (`PlanDayView.tsx`), a view of the Dishes list (`DishesPage.tsx`, `/dishes?needs=details`, reached from the count line), a section on the dish page (`DishPage.tsx`) and a switch under the empty recipe box (`DishFormPage.tsx`).
- **Kit**: since 2026-12-29, `Menu` takes a button with words of its own and items that are links with a second line, and a small button in a `PageHeader`'s eyebrow is drawn short so the header is no taller (`kit:` commit), shown at `/kit`. `ToRateList` and `ToRateRow`, the first form's kit pieces, were added in one `kit:` commit and removed in that one. Everything else is composed from what the kit had.
- **Dev dataset**: Penny no longer has stars on the chicken of three days back, so that dinner (chicken and ravioli) is still to rate for her while Theo and Hana have rated it; Hana has two, yesterday's and the risotto of four days back (her stars on it were taken off on 2026-12-29, so that her button opens the list); Theo has none. Pot roast is marked No recipe needed. Eight dishes need details, Ravioli among them on a day to come.
- **Tests**: `tests/rules/still-to-rate.test.ts` (11) and `tests/rules/needs-details.test.ts` (8); in `tests/server`, the view, the switch and the filter (9) and the migration (1); `tests/e2e/still-to-rate.spec.ts` (3 since 2026-12-29, one of them that today's dinner is at the same height with the button as without), `tests/e2e/needs-details.spec.ts` (6) and one more in `usage.spec.ts`, each at both sizes. `pnpm check` passes (1,155 tests). `pnpm e2e` on the real server passed on 2026-12-28 (254 passed, 36 skipped). On 2026-12-29, after Still to rate was made smaller: 255 passed, 36 skipped and 1 failed, `rate.spec.ts` "a failed save does not undo a later one that worked" at desktop size, which waits on the timing of two saves and is not touched by this work; run again three times over, the whole of `rate.spec.ts` passed each time.

As built, where it differs from a first reading of the design or adds to it:

- The Plan's "screen opened" now waits for Still to rate to load, so that it can carry how many dinners it showed (up to 5 seconds, then it goes without), as Ideas and Groceries wait for theirs.
- On the dish page the section is "No recipe yet" and sits after the notes in the column a dish without a recipe has. The older line there ("No recipe, notes or source yet. Add them.") now shows only for an archived dish with nothing at all, since the new section says it for the rest and a dish marked No recipe needed is not asked.
- The Dishes list's count ("17 dishes") is kept as text of its own beside the new link, so the specs that look for it did not change.

- **2026-12-29, Still to rate made smaller.** Paula, on seeing the rows above the days: it takes too much space there. Asked what it has to say, she chose that it says only that dinners are waiting and how many, that tonight's dinner is never moved down, and that this holds at both sizes (design section 5). So it is one button, "3 to rate", which opens the list as a menu, or the sheet at once when there is one dinner. It was first put beside "Earlier", where a phone has no room: the two buttons dropped to a line of their own and moved the days down 54px, which the new spec caught. It is beside the word "Plan" instead, at both widths.

Not done, and known:

- Nothing marks a batch of old dishes as needing no recipe. On the home machine every dish with no recipe text will need details on the day this is deployed (design section 5, **The dishes there were before**).
- The internal dashboards do not read the two new usage details.
- `E2E_API=fake pnpm e2e` fails more than the four specs noted on 2026-11-15, on `main` as on this branch: the fake answers after a random 120 to 240 ms and starts afresh on every page load, which `tags.spec.ts` ("several tags are picked by typing", and at times "a tag and a detail on a dish page") and `bookmark.spec.ts` ("a dish saved earlier with only its link") do not allow for. Checked by running the two Tags specs with `main`'s Dishes page: the same failures. The run on the real server is the one that counts, and it passes.

## 23. After the MVP plan: search by ingredient (2027-01-01)

Paula picked search by ingredient from the design's future work (design section 5, **Search by ingredient**; decision log). Asked what it is for before anything was drawn, she chose: one rule for using up a food and for finding a half-remembered dish; every word typed found, as with tags; and a result that names the ingredient it was found by. One session built it on branch `agent/search-by-ingredient`, acting as the orchestrator for the contract.

What was built:

- **Contract** (`src/shared/types.ts`): `FoundIngredient` (`before`, `food`) and `foundIn` on `DishListItem`, which Paula's third choice needs. In `src/shared/usage.ts`, `byIngredient` on the search event, optional. No schema change and no new route.
- **Rules** (`src/shared/search.ts`, new): `foundInIngredients(lines, words)`, `findDish(dish, q)` and `foundRank`. Built on `foundBy` and the new `wordsNotFound` in `tags.ts`, and on the grocery reader, from which `plainWords` was split out of `foodWords`. `views.dishList` asks `findDish`, so the fake Api and the server agree, and by relevance puts dishes found by an ingredient after those found by a tag or detail.
- **Client**: the found ingredient in the phone's add dialog and the desktop recipe box (`features/plan/AddDish.tsx`, `RecipeBox.tsx`), in place of the average and last cooked, and on the Dishes list (`features/dishes/DishesPage.tsx`) after them. `useSearchReport` (`src/web/app/usage.ts`) now takes the dishes found and reports how many were found by an ingredient.
- **Kit**: `FoundIngredients` beside `Picked` in `MealCard.tsx` (`kit:` commit), shown at `/kit` in the recipe box's rows.
- **Tests**: `tests/rules/search.test.ts` (13); one more in `tests/server/dishes.test.ts`; `tests/e2e/search-by-ingredient.spec.ts` (2, each at both sizes), and a second search in `tests/e2e/usage.spec.ts`. Two older tests changed, since a search for "chi" or "CHICK" now also finds Classic risotto by its chicken stock: `tests/rules/views.test.ts` and `tests/e2e/dishes.spec.ts`.
- **Checks** (2027-01-01): `pnpm check` passes (53 files, 1,169 tests). `pnpm e2e` on the real server: 260 passed, 36 skipped, none failed. A first full run had failed one older test at both sizes, `dishes.spec.ts` "the list searches and sorts", whose search for "CHICK" now finds three dishes; it was updated. On the fake Api only `search-by-ingredient.spec.ts` was run, and passes.
- **Checks after kinds of food** (2027-01-01): `pnpm check` passes (54 files, 1,185 tests). `pnpm e2e` on the real server was run four times. Two runs passed in full: 260 passed, 36 skipped, none failed. In the other two the test server stopped partway (at `bookmark.spec.ts:154` on desktop in one, at `plan.spec.ts:1687` on desktop in the other), and every test after that failed in about 20 ms with the connection refused; before it stopped, nothing had failed. Neither test searches, each passes on its own, and the server printed nothing Playwright shows. The two runs made with the server's output captured (`DEBUG=pw:webserver`) were the two that passed, so the cause was not found. The three full runs before kinds of food did not have it.

**Kinds of food, the same day.** On seeing the search, Paula asked whether "beans" finds chickpeas and "cheese" a dish that lists only cheddar. Neither did. She chose a wide fixed list with a command that shows its gaps (design section 5, **Kinds of food**).

- **The list** (`src/shared/food-kinds.ts`, new): 33 kinds with the foods of each, and 28 sets of names for one food. A kind may take in others (`@fish`), and may name words that rule a food out ("cherry tomatoes" are not fruit, "chicken stock" is not poultry). `foodsMeantBy(words)` gives what the words typed stand for; `isFoodMeant(food, meant)` matches whole words, singular and plural as one, a hyphen read as a space.
- **The rule** (`src/shared/search.ts`): `foundByKind`, asked by `findDish` only after the words as written find nothing, so a food that has the word is shown first. It is used when the words left for the ingredients are one kind's name or one food's name, and not otherwise.
- **The command**: `pnpm db:food-kinds` (`src/server/scripts/food-kinds.ts`, on `foodKindsReport` in the shared file). Tried on the dev dataset only.
- **Tests**: `tests/rules/food-kinds.test.ts` (16), and the kinds in `tests/e2e/search-by-ingredient.spec.ts`.
- **Made while building**, and in design section 13 for Paula: the one-word rule, so "cheese spinach" does not use the kind; what is in each kind (lentils among beans, leeks among onions, tuna and anchovies among fish, sausages a kind of their own); and no kinds for vegetables or dairy.

As built, where it differs from a first reading of the design or adds to it:

- In the recipe box a dish that is already planned shows the day it is on and then the ingredient, so that it still says why it came up. (The design's first wording had the day alone; it was changed before the screens were committed.)
- The grocery reader does not know "ribs" as a unit, so "2 ribs celery" is read as the food "ribs celery": the line is shown whole with "ribs celery" picked out, and a search for "ribs" finds it. "2 stalks celery" is read as celery. The reader was left as it is: a change there changes the grocery list too.
- While a search is catching up with the typing, the Plan's search shows only the dishes found by name, as it has for tags: a dish found by an ingredient appears once the answer for the text as typed has come (about a tenth of a second after the typing stops).
- A line is read by the grocery reader only when one of the words typed is somewhere in it, so a search reads few lines. It was not timed on the home machine's data.

Not done, and known:

- The search has not been tried on the household's own dishes. How many of them have an ingredient list to look in has not been counted.
- The internal dashboards do not read the new count.
- No mockup was drawn: the form of the ingredient line is in design section 13 for Paula to judge from the screenshots and from use.
