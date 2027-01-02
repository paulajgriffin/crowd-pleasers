# Crowd Pleasers

A web app for one household to plan meals and rate them. Read these before any work:

- `docs/design.md` — what to build and why (the source of truth)
- `docs/implementation-plan.md` — phases, agents, folder ownership

If the code and the design doc disagree, the design doc wins. If the design doc
seems wrong, stop and say so; change it first, then the code.

## Rules for every session

1. Read `docs/design.md` in full before writing anything.
2. **Scope.** Build only what design section 3 lists as in. Nothing from "Not in the MVP",
   including a small version of it. If a task seems to need one, stop and report.
3. **Read first, edit on purpose.** Every record opens read-only. Ratings are edited only
   on the day rating sheet.
4. **Kit only.** Screens are composed from `src/web/ui`. Do not style a one-off button,
   field, star or card inside a feature. If the kit lacks something, add it under
   `src/web/ui` in a separate commit whose message starts with `kit:` and list it in your
   final report. Feature CSS is for layout (grids, spacing, placement), never for controls.
5. **Stay in your folders** (implementation plan section 3). Do not edit `src/shared`,
   `src/web/app` or the server core. If the contract or schema looks wrong, stop and
   report instead of working around it.
6. **Dependencies.** Use the stack in design section 9. Adding any other package needs
   the orchestrator's agreement.
7. **Isolation.** Parallel agents work in their own git worktree on branch
   `agent/<task id>`, with their own ports (`WEB_PORT`, `E2E_WEB_PORT`) from `.env.local`.
   Commit in small steps. First check the worktree starts at `main`'s tip
   (`git log -1 main` vs `git log -1`); new worktrees have been cut from an old empty
   commit, so if it differs run `git merge --ff-only main` before any work.
8. **Look at your work.** For any screen, take screenshots at phone (390×844) and desktop
   (1440×900) sizes and check them against the design doc before reporting.
9. **Report honestly.** The final report says what was built, what was not, any deviation
   from the design doc, and any `kit:` commits. `pnpm check` and `pnpm e2e` must pass, or
   the report says which do not.

## How the code fits together

- `src/shared/types.ts` — the data contract (zod). Rows, views, inputs, error codes.
  **Frozen** since the mockup was approved (2026-11-10): the server implements it as is.
- `src/shared/rules.ts` — product rules as pure functions (activity, stats, search
  ranking, guards). `src/shared/views.ts` builds every view from rows using them.
  The fake Api and the server both use these, so they cannot disagree.
  Among them: `stillToRateDates` (design section 5, Still to rate: the days of the last
  seven that a person has given no stars to, which `views.stillToRate(personId, today)`
  gives with their dishes) and `needsDetails(dish)` (design section 5, Dishes that need
  details: no recipe text, `noRecipeNeeded` off, not archived), which every view that
  gives a dish carries as `needsDetails`. Ask those, not `recipe == null`.
- `src/shared/groceries.ts` — the grocery list's rules: reading an ingredient line into
  amount, unit and food, adding foods up, shop sections. `src/shared/cooking.ts` — the
  rules for cooking from the dish page (design section 5, Cooking amounts): a recipe's
  lines at a multiple, built on the grocery reader. (It also finds the ingredients each
  step names, which no screen shows since the cooking view went: design 6.12.)
- `src/shared/pasted.ts` — pasted recipe text (design section 5, Pasted recipe text):
  `readPastedRecipe(text)` reads text pasted into the dish form's recipe box into the
  recipe layout (yield, ingredients, steps), with the title, times and author it names
  and the lines it left out; null when the text is not a recipe to it. Fixed rules on
  the grocery reader, no model: lines are placed, never reworded. The form
  (`DishFormPage.tsx`) reads a paste into an empty box or over all of it, shows what was
  read with Undo, and offers Read as a recipe on a recipe stored as plain text.
- `src/shared/page.ts` — a recipe page's name, image and recipe wherever it was read:
  the helpers the server's link preview uses (`dishName`), and the browser bookmark
  (design 6.6, From the browser bookmark): `bookmarkAddress(origin)` is its program, which
  runs on the recipe site and must stand alone, and `readSentPage(hash, link)` reads what
  it sent in the form's address after the `#`, which reaches no server.
- `src/shared/headings.ts` — the headings among a page's ingredients (design section 5,
  Parts of a recipe): recipe data lists ingredients flat, so `withPageHeadings(recipe, lines)`
  finds them in the page's text (`pageLines(html)` on the server; the bookmark sends its
  own) and adds only the headings, as lines ending in a colon, or nothing at all.
- `src/shared/suggestions.ts` — suggested dishes (design section 5, Suggestions), built on
  the grocery reader: `suggestDishes(dishes, cooks, today)` scores every dish by three parts
  (never had, shares a fresh food with the plan, liked and rested; the numbers are named
  constants at the top) and keeps those scoring 1.0 or more, at most 12, each with the part
  that gave it the most points as its reason; `suggestionLine(reason, today, average)` writes
  that reason's words as parts a page can draw. `views.suggestions(today)` gives each as the
  Dishes list does, with its reason and never its score. A dish is "had" there on any past
  day it was on the Plan, rated or not. "Cooked" (`isCounted` in `rules.ts`) is the same, plus
  today once it has feedback or a photo.
- `src/shared/usage.ts` — the usage log's contract (design section 5, Usage log),
  exported through `types.ts`: `USAGE_EVENTS` (every event, who records it, and a strict
  shape of what its detail may hold: never typed text), the input of `POST /api/usage`,
  and `USAGE_HEADERS`. A new event, or a new key in a detail, is added here first.
- `src/shared/details.ts` — dish details (design section 5, Dish details): a dish's course,
  cuisine, method, times, author and description, read from its recipe's JSON-LD
  (`storedDetails`), with course, cuisine and method worked out from the name and
  ingredients when nothing is stored (`workedOutDetails`); `dishDetails` is what the views
  show. A stored recipe may hold details alone, so ask `hasRecipeText` (`recipe.ts`), not
  `recipe != null`, whether a dish has a recipe to read.
- `src/shared/tags.ts` — tags (design section 5, Tags): the six groups, the starter list a
  household's list begins as, `assignedTagKeys` (the tags the app gives a dish, by word
  lists over its name, ingredients and times), and how dishes are found by tag and detail
  (`foundBy` for search, `passesFilter` for the Dishes list's filter, which also takes
  course, cuisines and methods, and `meantBy` for the tags offered while the search
  field is typed in). A dish gets its
  tags **once, when it is added**, and they are stored; after that only the household
  changes them. So nothing may recompute a dish's tags when it is shown or edited.
- `src/shared/diets.ts` — the Diet group's tags (design section 5, Tags, Diet): Vegan,
  Vegetarian, Pescatarian, Dairy-free and Gluten-free. A diet is a tag and not a dish
  detail. `dietKeys(recipe)` is what the app gives: from the ingredient list (three lines
  or more, never the name), the strictest of Vegan, Vegetarian and Pescatarian with
  Dairy-free beside it, and Gluten-free (ruled out by a food that has gluten in some brands
  only, such as soy sauce or stock), and from what the recipe's page says
  (`suitableForDiet`). A wrong diet tells someone a dish is safe for them, so
  **a rule here must give nothing when in doubt**. `answersFor` lets a stricter diet answer
  for a looser one in the filter and in search. The group's stored name is still `free`.
- `src/shared/search.ts` — search by ingredient (design section 5, Search by ingredient):
  `findDish(dish, q)` says how a search finds a dish, by its name, by a tag or detail
  (`foundBy` in `tags.ts`), or by the foods in its ingredient list, which the grocery
  reader gives, so amounts, units and preparation are never searched. A dish found by an
  ingredient carries the ingredients to show as `foundIn` on its row of the dish list
  (each as the words before the food, and the food); draw them with the kit's
  `FoundIngredients`. Every word typed must be found somewhere.
  `src/shared/food-kinds.ts` is the list of kinds of food (Kinds of food): the foods
  "cheese", "beans" or "squash" stand for, and the names two foods share ("scallions",
  "green onions"). One way, whole words, and used only for the one word left for the
  ingredients. To teach it a food, add the word to its kind there.
- `src/shared/fixtures.ts` — the dev dataset (design section 10), relative to today.
- `src/web/api` — the `Api` interface. Screens get it with `useApi()` and never call
  `fetch`. `VITE_API=http` (default) uses the real server; `VITE_API=fake` runs entirely
  in memory (the approved mockup, `pnpm dev:mock`).
  Use `queryKeys` for queries and `useApiMutation` for changes (it refreshes everything).
- `src/web/ui` — tokens and the UI kit. See it all at `/kit`.
- `src/web/app` — routes, layout, `paths` (every URL), `useSession()` (today, people,
  who you are), `useGoBack()`, `useWakeLock(wanted)` (keeps the screen on while wanted),
  `useKeepScreenOn()` (the dish page's switch, in `preferences.ts`), and `multipliers.ts`
  (each cook's multiplier on this device, shared by Groceries and the dish page).
  `usage.ts` is the page's side of the usage log: `useUsage()` gives a screen
  `track(name, about, detail, actionId?)` and `newActionId()`, for what happens on the
  device that the server cannot see. Events wait in a queue and go out a few at a time;
  nothing there throws, holds up a screen or shows an error. `Layout.tsx` reports each
  screen opened (`useScreenDetail` adds what Ideas and Groceries showed), and
  `useSearchReport` a search.
- `src/web/internal` — internal pages under `/internal` (design 6.13), outside the app's
  chrome and free of the brand book and the kit rule: not for end users.
- `src/web/features/<area>` — the screens. The desktop Plan's recipe box
  (`features/plan/RecipeBox.tsx`) draws the suggested dishes first from
  `api.suggestions.get()` (`queryKeys.suggestions`), and keeps the one piece of state that
  is not the server's answer: a suggested row just put on a day holds its place until the
  picked day is done with (design section 5, Following the plan).
  The Plan's Still to rate (`features/plan/StillToRate.tsx`) asks
  `api.stillToRate.get(me.id)` (`queryKeys.stillToRate`): the one view that depends on
  the person picked on the device.
- `src/web/api/http/` — the http Api, one file per area, using `request`/`upload`
  from `client.ts`. Every request carries the usage log's headers (the picked person,
  the layout, the screen, from `api/usage-context.ts`), and an action id when a call is
  given one (`cooks.create(input, actionId)`), which joins a change to what was pressed.

### Server (`src/server`)

- `app.ts` — the Hono app: `/api/*`, `/photos/*`, and the built client in production.
  A middleware puts `db`, `photos`, `household`, `today`, `now()`, `newId()`,
  `views()` and `usage` on `c.var` for every API route (see `context.ts`).
- `routes/<area>.ts` — `people.ts`, `dishes.ts`, `plan.ts`, `rating.ts`, `bootstrap.ts`.
  `suggestions.ts` is `GET /api/suggestions`, the shared view and nothing else.
  `fetch-guard.ts` is the only way the server fetches the internet (link previews,
  photos from recipe pages); `link-preview.ts` reads a page's title and image.
  Read what was fetched (a page, a robots rule) inside `timeLimited()` from
  `time-limit.ts`, so text built to be slow cannot stall the server.
  `request-guards.ts` refuses paths with dot segments and, under `/api`, changes sent
  from other sites and bodies that are too large (design section 9, Requests the
  server refuses). `response-headers.ts` sets the headers every response carries
  (design section 9, Response headers); its content policy is in force only on the
  built app (`pnpm build`, `pnpm start`), where pages may not use inline scripts,
  `eval`, or scripts and requests to other sites.
  `timing.ts` times every request (design section 9, Request timing): a
  `Server-Timing` header on each response, a "Slow:" line in the output for one that
  takes 300 ms or more (never with a query string or the calendar token), and a
  "Held up" line when the server could not turn to anything for a while.
  `testing.ts` is end-to-end test support (`E2E=1`, never in production).
- `usage.ts` — the usage log (design section 5, Usage log). **After a change succeeds,
  call `c.var.usage.record(name, about, detail)`** with what design section 5's table
  lists for it: ids, dates, counts and fixed words, never anything typed. It checks the
  detail against the contract and never throws; a refused change is recorded from
  `errorResponse`. `routes/bootstrap.ts` gives a browser its device cookie, only when
  the request carries the app's layout header (the container's health check does not);
  `routes/usage.ts` takes what the page reports. Only `routes/internal.ts` reads the log, for
  the internal dashboards (`GET /api/internal/dash`, built by `src/shared/dash.ts`; design 6.13).
- **Build responses with `c.var.views()`** (the shared view builders over the
  household's rows), never with hand-written SQL aggregates. Enforce rules with
  `enforce(check…)` and validate input with `jsonBody(c, Schema)` / `parse()` from
  `errors.ts`; throw `HttpError` or `notFound()` for the contract's error format.
- `db/schema.ts` (Drizzle, SQLite), `db/client.ts` (opens and migrates),
  `db/rows.ts` (`loadRows`, `viewsFor`). Dish rows also store `name_key`
  (`normalizeDishName(name)`); set it whenever `name` is written.
- `tags.ts` — tags in the database: `insertStarterTags` (a new household's list),
  `assignDishTags` (the app's tags for a dish, once), `setDishTags` (the ones the form
  sent). `routes/tags.ts` is the household's list: `GET/POST /api/tags`,
  `PATCH/DELETE /api/tags/:id`.
- `photos.ts` — `PhotoStore.save/remove` (rotate, strip, 1600px + 400px thumb) and
  `readUpload(c)` for multipart field `file`.
- Schema changes: edit `db/schema.ts`, then `pnpm db:generate` (needs orchestrator OK).
- Server tests use `tests/helpers/server.ts`: `createTestServer()` gives an app on a
  temp data dir with a fixed clock, `t.api()`, `t.upload()` and row factories `t.make.*`.

"Today" always comes from `useSession().today` (the household's date from the
server), never from the device clock.

## Commands

- `pnpm dev:mock` — the approved mockup: the client alone on the fake Api at
  http://localhost:5173, also on the home network for a phone
- `pnpm dev` — server (port 8787) plus client on the real server
- `pnpm db:seed` — fill an empty `DATA_DIR` (default `./data`) with the dev dataset;
  `--reset` wipes it first
- `pnpm db:reread-links` — list the dishes whose recipe page would be read again for its
  details; `--write` reads them, slowly (`src/server/reread-links.ts`; design section 5,
  Reading old links again). It makes real requests to recipe sites: try it on a copy.
- `pnpm db:assign-tags` — list the dishes never given tags (added before there were
  any), and those given tags before there were diets, with what each would get;
  `--write` gives them (design section 5, Tags).
- `pnpm db:food-kinds` — what the kinds of food find in the household's own ingredient
  lists, and the foods in no kind, most used first (`--all` for every one), to see what
  `src/shared/food-kinds.ts` misses. Changes nothing (design section 5, Kinds of food).
- `pnpm build` then `pnpm start` — production: one server on `PORT` serving everything
- `pnpm check` — typecheck, lint, format check, unit tests
- `pnpm e2e` — Playwright at phone and desktop sizes against the real server (reset before
  each test, canned outbound fetches); `E2E_API=fake pnpm e2e` runs them on the fake
  (which records no usage log, so `usage.spec.ts` is skipped there).
  Specs import `test`/`expect` from `tests/e2e/fixtures.ts`.
- `pnpm format` — Prettier
