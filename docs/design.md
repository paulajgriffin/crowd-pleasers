# Crowd Pleasers: Design Doc

Status: agreed MVP design, 2026-11-10. Source notes: `scratch_initial_notes.md`.
Next: a separate implementation plan, then the build.

**Reading this from outside the household.** This is the working design doc of a personal project, kept as it was written. It records decisions as they were made, with their dates, and names Paula, who owns the project and uses the app with her household. Changes since the first agreed design are marked where they apply and listed in the decision log (section 14). The mockups it refers to under `docs/design-iterations/` are not in the repository: they were drawn on the household's own plan and photos, so they are kept privately.

## 1. What this is

Crowd Pleasers is a web app for one household to plan meals and record what everyone thought of them, so that the next plan is built on what people liked.

**What it is for** (Paula, 2026-12-07; "appreciated" is her wording of 2026-12-09): the app makes the household's cook feel appreciated for the work they do. In this household the cook is usually the first to say how a dinner went, and wants the others to add their stars and words to hers. This is why the app is called what it is, and it sets the look (section 8). It adds no feature: nothing in sections 3 to 7 changed when it was written down.

The whole product is one loop:

1. **Plan**: put dishes on upcoming days.
2. **Rate**: on the day, everyone gives each dish 1 to 5 stars, with optional comment, photo and "I made it".
3. **Review**: past days and dish pages show what people thought, read-only.

Rating happens mostly on a phone. Planning happens mostly on a desktop. Both are the same app at different widths.

## 2. Why this version exists

A first version was built and discarded on 2026-11-09/10. Three things went wrong, and each one is a rule for this version.

| What went wrong | Rule for this version |
| --- | --- |
| Scope crept: logins, roles, requests, tags, push, discovery all landed before the core loop felt right. | Build only what section 3 lists as in. Nothing from "not in the MVP" gets built, including a "small version" of it. If a screen seems to need one, stop and ask. |
| Flows did not make sense: ratings were always shown in edit mode, with no way to just look. | **Read first, edit on purpose.** Every record opens read-only. Editing is a separate screen reached by one clearly labelled button. |
| Rating was too much work. | One sheet rates a whole day for the whole household. Stars save on tap. No Save button, no "acting as" mode. |
| Desktop planning was a phone layout stretched wide. | The desktop Plan screen is built for a desktop: the days beside a recipe box of dishes to choose from, so choosing and placing happen on one screen. (A week grid with a search on every day until 2026-11-24; section 6.1.) |
| It looked generic. | A named visual direction (section 8), settled in mockups before the build. |

## 3. Scope

**In the MVP**

- Plan screen: on desktop the days in a column beside a recipe box of dishes to choose from, on a phone a day list; add, move, reorder and remove dishes on any day.
- Day notes: one short line at the top of a day, for a meal that is not cooked ("Leftovers", "Out: Thai place") or what makes the day special ("Grandma visiting"); never rated or counted.
- Dishes: name (required), link, cookbook title and page, recipe (stored as schema.org JSON-LD), notes, one photo. A dish never cooked can be deleted; a cooked one can be archived and restored (section 5, **Archived dishes**).
- Site icons: a dish linked to a website shows that site's icon as a small badge on its card and beside its link (section 5, **Site icons**).
- Pulling a dish photo, a suggested name and the recipe (ingredients and steps, plus the page's other recipe data, stored but not shown: section 5, **Recipes**) from its recipe link.
- Dish details: a dish's course, cuisine, method, total time, hands-on time, author and description, kept in its recipe's JSON-LD under schema.org's own property names. They come from the recipe page where it gives them; course, cuisine and method are worked out from the dish's name and ingredients where nothing is stored; all are shown on the dish page and changed on the dish form (section 5, **Dish details**; added 2026-12-07; diets were among them until 2026-12-22 and are tags since). A command reads the pages of dishes saved earlier once more for their details, slowly (**Reading old links again**, 2026-12-09).
- Tags: words on a dish for what its details cannot say, in six fixed groups (main ingredient, kind of dish, effort, diet, occasion, and the household's own), each with a list the household can rename, add to and remove from. The app gives a dish its tags once, when it is added; after that they are the household's to change. Search on the Dishes list and the Plan finds dishes by their tags and details as well as their names, and the Dishes list can be filtered by them: several at once, picked by typing or from the whole list, and a tag or detail on a dish's page opens the list of dishes that share it (section 5, **Tags**; added 2026-12-10, picking by typing and the links on 2026-12-15).
- Search by ingredient: search on the Plan and the Dishes list also finds a dish by the foods in its ingredient list, and a dish found that way shows the ingredient it was found by. A word that names a kind of food finds the foods of that kind: "cheese" finds cheddar, "beans" finds chickpeas (section 5, **Search by ingredient**; added 2027-01-01).
- Reading pasted recipe text: text pasted into the dish form's recipe box from anywhere (a page, an email, a note) is read into the recipe's yield, ingredients and steps, and the times and author it names, by fixed rules in the shared code. It is shown in the box to check before saving, with Undo; a recipe stored as free text can be read the same way from its form (section 5, **Pasted recipe text**; 6.6; added 2026-12-14).
- Rating: 1 to 5 stars, comment and "I made it" per person per cook; photos per cook.
- Still to rate: on the Plan, each person is told how many dinners of the last seven days they have not rated, and reaches each one's rating sheet from there (section 5, **Still to rate**; 6.1; added 2026-12-28, made smaller 2026-12-29).
- Dishes that need details: a dish with no recipe text is marked where it is planned and listed in a view of the Dishes list, until it gets a recipe or someone says it needs none (section 5, **Dishes that need details**; added 2026-12-28).
- A dish made from another: a dish's Edit form can save what it holds as a new dish, with a name of its own and no stars, which remembers the dish it was made from and shows the app's logo as its source icon. And when an edit changes what the app would tag a dish with, the form suggests those tag changes for the person to take or leave, and changes the dish's diets itself to match the recipe, in sight before Save (section 5, **A dish made from another**, and **Tags**, Suggested changes; 6.5, 6.6; designed 2027-01-01, not yet built).
- Easy modifications: a dish that a small, named change would make vegan, vegetarian, dairy-free or gluten-free says so ("Can be vegan: use margarine for the butter"), and the Dishes list's diet filter includes such dishes when asked. A dinner can be made to fit a diet ("Make it vegan"): its recipe's lines say the change, the grocery list buys the substitute, the Plan shows it, and the dinner says afterwards that it was made vegan (section 5, **Easy modifications**; 6.1, 6.4, 6.5, 6.11; designed 2027-01-01, not yet built).
- Read-only summaries: per cook, and per dish (average, times cooked, last cooked, per-person averages, history).
- Household page: add and rename people, freeform preference and allergy notes; per-device settings to show holidays and food days on the Plan.
- Ideas tab: four fixed shelves of dishes to plan next (Most-loved, Try something new, Bring it back, Your heavy rotation), each dish one tap from the Schedule list (6.9).
- A "who are you?" picker in place of login.
- Share-to: adding a dish from a recipe page through the phone's share sheet, by an Apple Shortcut that opens the dish form with the page's link (6.6, **From the share sheet**).
- The browser bookmark: on a computer, a bookmark pressed on an open recipe page that opens the dish form with that page's recipe, read in the person's own browser (6.6, **From the browser bookmark**; added 2026-12-22).
- Groceries tab: a shopping list for the days you pick, from the ingredient lists of the dishes planned on them, with each dish's amounts multiplied as you choose, like ingredients added up, each line naming the dishes that use it, grouped into shop sections and ticked off on the device, with items that are not in any recipe added by hand (6.11, section 5 **Grocery list**).
- Cooking from the dish page: a dish's amounts multiplied as you choose, a switch to keep the screen on, and, on a laptop, a Cook button on today that opens each of the day's recipes in its own browser tab (6.5, 6.12). A short-term form, not one for a broader launch (6.12, **Standing**). Until 2026-12-01 this was the cooking view, a screen of its own.
- Calendar feed: every planned day, past and future, as an all-day event in Google Calendar, Apple Calendar or any app that subscribes to a calendar by address, through a private link made on the Household page (section 5, **Calendar feed**; 6.7).
- Suggested dishes: the desktop Plan's recipe box puts first the dishes most likely to be cooked next, as one ranked list, each showing its reason: added lately and never had, sharing a fresh food with a planned dish, or liked and not had for a while (section 5, **Suggestions**; 6.1; added 2026-12-07).
- Usage log: the household's own record of what in the app is used, on which device and entered under whose name, kept on the home machine and shown on no household screen (section 5, **Usage log**; added 2026-12-07). It is read on an internal page, `/internal/dash` (6.13; added 2026-12-09).
- Internal pages under `/internal`, for whoever runs and improves the app, not for the household as users: the usage dashboards (6.13; added 2026-12-09).

**Not in the MVP** (see section 11 for what was already decided about each)

- Guests of any kind, guest QR links, promoting guests.
- Dish status marks (Keeper, Special occasion). Retired is covered by archiving (section 5). Since 2026-12-10 the household's own tags are where a mark like these goes (section 5, **Tags**).
- For still to rate: a prompt anywhere but the Plan, a notification or reminder, a way to skip a dinner or to say who was not there, anyone's missing stars but the picked person's, and dinners more than seven days back (section 5, **Still to rate**). (Until 2026-12-28 this line was "Catch-up prompts for meals you did not rate on the day.")
- For dishes that need details: a mark on Ideas, in the recipe box, in search results or on Groceries (which says "No ingredient list" already); saying what else a dish lacks (a photo, times, tags); and the app deciding for itself that a dish needs no recipe (section 5, **Dishes that need details**).
- For a dish made from another: a part kept once and used by several dishes (one dough, many fillings); the app deciding, or proposing, that a change is a new dish; stars, comments, photos of dinners or days moved or copied to the new dish; showing what differs between a dish and the one it was made from; a mark in a dish's history of when its recipe changed; changing or removing what a dish is based on after it is saved; and more of the family than one step either way (section 5, **A dish made from another**).
- For easy modifications: Nut-free, or anything else a dish can be free of (left for later by Paula, 2027-01-01); a modification for Pescatarian; a swap that changes the amount or the step (cream, cheese, eggs, meat); rewriting a step's words; a swap the household adds to the list, or turns off for one dish; the label in search, the Plan's search, the recipe box, Ideas or suggestions; the app knowing who is at the table, or choosing a dinner's diet by itself; and the diet in the calendar feed or on the rating sheet (section 5, **Easy modifications**).
- For Groceries: a list shared between devices or saved on the server, a pantry, converting between US and metric measures, and sending the list to another app (section 11, **Recipe manager features**).
- For cooking: a way to move between the day's dishes inside the app, each step showing the amounts it calls for, timers, a highlighted current step, crossing off ingredients, ending in the rating sheet, multiples other than the Groceries steps, and a multiple remembered for a dish or shared between devices (6.12).
- For dish details: nutrition; servings as a number; sorting by a detail; a length of time to filter by; a cuisine or a method outside the app's own lists offered to pick (a dish that has one links to it, and typing the word in search finds it: section 5, **Tags**, Finding dishes); reading old links again from inside the app, or on a schedule. (What schema.org's `Recipe` has no property for is a tag since 2026-12-10.)
- For tags: a tag changed by the app after the dish is added anywhere but on the dish form, where the change is seen before Save (a better rule does not reach a dish by itself; since 2027-01-01 an edit suggests tag changes and makes a diet's: section 5, **Tags**, Suggested changes); diets worked out whenever a dish is shown; suggested changes to a dish's details; a diet worked out for a dish with no ingredient list, Gluten-free for a dish whose list names a food that has gluten in some brands only (by hand), and other things a dish is free of, such as nuts (they wait for allergy matching, section 11); the three later steps (suggestions that use the course, a note on the Plan when the week repeats itself, averages by tag: section 13); a list of tags to pick from in planning search or on Ideas; tags on dish cards; putting a tag's dishes on the plan together; new groups, a tag in two groups, and tags inside tags.
- For search by ingredient: dishes with either of two foods, or without a food ("no nuts" is allergy matching, section 11); a food as a filter to switch on, kept in the address; kinds of food worked out by a model or taken from a food database, a kind changed in the app, "vegetables" and "dairy" as kinds, and a kind used when two or more words are left for the ingredients ("cheese spinach"); putting first the dishes that use the most of a food; a pantry; finding a dish with no ingredient list by what is in it; and any search on Ideas (section 5, **Search by ingredient**).
- For pasted recipe text: any AI model, online or on the home machine; reading a photo, a scan or a PDF (Live Text copies a photo's text to paste); reading text pasted anywhere but the recipe box; rewording, joining, splitting or reordering pasted lines; converting stored free-text recipes without someone pressing Read as a recipe; and recording what the reader does, to improve it (section 11, **Learning from pasted recipes**).
- For the calendar feed: times, alerts or reminders, a feed per person, turning the feed off other than by making a new link, and changing the plan from a calendar.
- Push notifications, a native app or share extension, more Ideas shelves or any search or filter on the Ideas tab, meal slots (breakfast/lunch/dinner), attendance tracking, dark theme, multiple households.
- For suggested dishes: any on a phone, in the add dialog or on the Ideas tab; a way to dismiss one or to tune the weights in the app; telling dinners from desserts and baking (a design of its own, section 13); how much of a shared food is left over; suggesting recipes from other sites; and using the usage log to rank (section 5, **Suggestions**; section 11).
- Discover, or any other suggestion of recipes from other sites, and any reading of sites that nobody asked for (removed 2026-12-22, section 5, **Discover**).
- For the usage log: any household screen that shows it, a device, or who entered what (internal pages may, 6.13); a name for a device; any outside analytics service, or anything sent off the home machine; recording typed text; using the identity Cloudflare Access provides; joining one person's devices together.

## 4. People and access

- Everyone in the MVP is a **household member**. There are no roles and no guests.
- The app has no login. Cloudflare Access in front of the app is the only gate (section 9). Inside it, anyone can be anyone.
- The one address outside that gate is the calendar feed's (section 5, **Calendar feed**), since a calendar app cannot sign in to Access. Its secret link is the only thing that protects it, and it shows only what is on the Plan.
- **Who are you?** On first visit a device shows the list of household members as large buttons. The choice is stored on the device (`localStorage`) and shown as a name chip in the header; tapping the chip reopens the picker. The server does nothing with who is acting except note it in the usage log (section 5, **Usage log**; added 2026-12-07, until when the server was never told).
- The picker only affects presentation: whose row is first on the rating sheet, and whether a cook's button says "Rate" or "Edit ratings". It changes nothing a person may do. Since 2026-12-07 it is also the name the usage log records beside a change.
- **Everyone can edit everything**: any dish, any day's plan, anyone's stars, comments, "I made it" and notes. There is no ownership. This is how ratings get entered for kids and for adults who do not use the app. Since 2026-12-07 the usage log notes which picked name and which device a change came from (section 5, **Usage log**); that is shown nowhere in the app and limits nothing. (Until then there was no "entered by" record at all.)

## 5. Data model

Every top-level record carries `household_id` so a second household can be added later without restructuring. The MVP seeds exactly one household and has no UI for it.

| Table | Fields | Rules |
| --- | --- | --- |
| `household` | id, name, timezone (IANA name) | One row in the MVP. |
| `person` | id, household_id, name, notes, created_at | `notes` is freeform preferences and allergies. Names may collide; the id disambiguates. |
| `dish` | id, household_id, name, link_url, cookbook_title, cookbook_page, recipe, notes, created_at, updated_at, archived_at, tags_assigned_at, no_recipe_needed, based_on_dish_id | Only `name` is required. Name is unique within the household, ignoring case and surrounding spaces, archived dishes included. `archived_at` is null unless the dish is archived. `cookbook_page` is text ("142", "142-3"). `recipe` is a schema.org `Recipe` in JSON-LD (see **Recipes** below). `tags_assigned_at` is when the app gave the dish its tags, null for a dish added before there were tags and not yet given them (see **Tags**; added 2026-12-10). `no_recipe_needed` is yes when someone has said the dish is fine without a recipe, and no otherwise (see **Dishes that need details**; added 2026-12-28). `based_on_dish_id` is the dish this one was made from with Save as a new dish, null for every other dish, and null again if that dish is deleted (see **A dish made from another**; designed 2027-01-01, not yet built). |
| `tag` | id, household_id, tag_group, name, name_key, key, position, created_at | Added 2026-12-10 (see **Tags**). One row per tag on the household's list. `tag_group` is one of the six groups. `name` is unique within the household, ignoring case and surrounding spaces (`name_key`). `key` names the starter tag it began as, and so the rule that assigns it; null for a tag the household made. `position` orders the tags within a group. |
| `dish_tag` | dish_id, tag_id | Added 2026-12-10. Primary key (dish_id, tag_id): the dish has the tag. Rows go with their dish, and with their tag. |
| `cook` | id, household_id, dish_id, date, position, created_at, made_as | One time a dish is on a day. `made_as` is the diets this dinner is made to fit by an easy modification, by their keys, null when it is cooked as written (see **Easy modifications**; designed 2027-01-01, not yet built). `date` is a calendar date (`YYYY-MM-DD`) with no time. Unique on (dish_id, date). Within a day, cooks are in the household's order: `position` ascending, top first. A cook added to a day, or moved there from its menu, goes last; dragging puts it where it is dropped (section 6.1). |
| `feedback` | cook_id, person_id, stars, comment, made_it, updated_at | Primary key (cook_id, person_id). `stars` is 1 to 5 or null. A row with no stars, an empty comment and `made_it` false is deleted rather than stored. |
| `photo` | id, household_id, cook_id, dish_id, source_url, created_at | Exactly one of cook_id / dish_id is set. A cook can have many photos; a dish has at most one of its own. Files live on disk named by id (section 9). |
| `day_note` | household_id, date, text, updated_at | Primary key (household_id, date): at most one note per day. `text` is trimmed, 1 to 80 characters; saving empty text deletes the note. |
| `site` | household_id, host, icon_id, checked_at | Primary key (household_id, host): one row per website the household's dish links point to, not per dish. `host` is the link's host name, lower-cased, without a leading `www.`. `icon_id` names the stored icon file, or is null when none could be fetched. `checked_at` is when the icon was last looked for. Added 2026-11-15 (see **Site icons**). |
| `calendar_feed` | household_id, token, created_at | Added 2026-11-30 (see **Calendar feed**). Primary key `household_id`: at most one row, none until someone makes the calendar link. `token` is the secret part of the feed's address, 32 random bytes written in base64url. Making a new link replaces the token, so the old address stops working at once. |
| `feed_item` | id, household_id, source, url, feed_title, feed_image_url, published_at, first_seen_at, checked_at, has_recipe, preview, hidden_at | Added 2026-11-15 for **Discover** and unused since it was removed on 2026-12-22: nothing reads or writes it. The table and its rows are kept, so that removing the feature deleted nothing. |
| `device` | id, household_id, first_seen_at, last_seen_at, user_agent | Added 2026-12-07 (see **Usage log**). One row per browser that has opened the app. `id` is the random value of that browser's device cookie. `user_agent` is the browser's description of itself, as last sent. Never shown in the app. |
| `usage_event` | id, household_id, event_time, event_utc_offset_min, event_dt_local, name, source, app_version, action_id, device_id, person_id, layout, screen, dish_id, cook_id, plan_dt_local, subject_person_id, detail | Added 2026-12-07 (see **Usage log**). One row per event, only ever added. `event_time` is the moment it happened, a whole number of microseconds since the start of 1970 (UTC) by the server's clock. `event_utc_offset_min` is how many minutes the household's time zone was ahead of UTC at that moment (negative west of UTC: -480 for Pacific standard time), and `event_dt_local` is the household's date at that moment, in the household's time zone and not UTC. `name` is the event, and `source` says who recorded it: `server` for a change, `device` for what the page reported. `app_version` is the build that recorded it, and `action_id`, where there is one, is shared by a page's report and the change it led to. `device_id` and `person_id` are the browser and the name picked on it, either of which may be null. `layout` is `phone` or `desktop`; `screen` is a route's pattern. `dish_id`, `cook_id`, `plan_dt_local` (the day on the Plan, a date in the household's calendar like every plan date) and `subject_person_id` say what the event was about, where it was about one. `detail` is a small JSON object whose keys are fixed for each event, never typed text. The ids are plain text, not links to rows, so an event outlives a dish, cook or person that is later removed. Indexed on `event_time` and on `name`. |

### A planned dish and a cooked dish are the same record

Adding a dish to a day creates the `cook` row immediately. There is no status field and no "did you make it?" step. Whether it counts as cooked is derived:

- A cook has **activity** when it has at least one of: a star rating, a non-empty comment, an "I made it" tick, a photo.
- Activity can only be added on or after the cook's date (the server rejects feedback and cook photos for future dates).
- A cook is **counted** when its date is before today, or when it has activity. A dinner nobody rated was usually still cooked. Only counted cooks feed "cooked X times", "last cooked" and dish history. (Until 2026-12-22 only a cook with activity was counted, so a dish cooked and never rated read "Never cooked".)
- Today's cook counts once it has activity; without any, it counts from tomorrow. A cook on a later day never counts.
- A past cook with no activity is shown greyed as "No feedback" on the Plan screen. It adds nothing to an average, which is made of stars only. If the dish was not cooked after all, remove it from that day or move it, and it no longer counts.

### A day note is not a dish

Nights that are not cooking (leftovers, dining out, takeaway), and anything else worth knowing first about a day ("Grandma visiting", "Theo's birthday"), are a **day note**: a line of text on a date, not a dish and not a cook. So a day note never appears in the Dishes list or in planning search, never gets a row on the rating sheet, and never touches any derived value below. A note has no ratings, comments or photos. It can be put on any day, past, today or future, alongside dishes or on its own. It moves to another day the way a dish does (section 6.1), to any date; since a day holds one note, it cannot move to a day that already has one.

### Archived dishes

Added 2026-11-15. A dish can leave the household's day-to-day lists in one of two ways, decided by whether it has been cooked:

- **Never cooked** (no counted cooks): **Delete**. The dish, its photo and its planned cooks are gone for good; the confirmation says it cannot be undone. Nothing is lost, because it has no history.
- **Cooked**: **Archive**. It is a mark on the dish (`archived_at`), not a deletion, so it can always be undone with **Restore**, and its history is kept.

An archived dish:

- is left out of the Dishes list (6.4), which has an "Archived" view of its own; out of the Ideas shelves (6.9); and out of the Schedule button (its dish page has Restore instead).
- comes last in planning search (6.1), marked "Archived", so it stays findable with its score and is not added again as a new dish by mistake. Picking it there restores it and adds it to the day. Putting an archived dish on any day restores it.
- keeps everything it had: past cooks stay on the Plan and on their rating sheets, its ratings, comments and photos are unchanged, and its dish page still opens from them, saying it is archived.
- keeps its name, so a new dish cannot take it; the form says the name belongs to an archived dish.

Archiving takes the dish off every day after today (those cooks have no activity, section 5). Today and past days keep it. Archiving needs one confirmation that says this; Restore needs none.

### Still to rate

Added 2026-12-28 at Paula's request, moving catch-up for missed ratings in from section 11. Until then the only prompt to rate was the Rate button on today (6.1), so a dinner nobody got to on the night was rated only by someone who went looking for it: on a phone the Plan starts at today, and yesterday is behind "Earlier".

**What it is for.** The app is for the cook to feel appreciated (section 1): the cook is usually the first to rate, and wants the others to add their stars. So it is for each person, about their own stars, and it answers "which dinners have I not said anything about yet?". It is not a record of who has not rated, and it shows nobody anyone else's missing stars.

Decided by Paula on 2026-12-28, from the choices put to her:

- **Whose stars: the picked person's own.** A person is shown the dinners that the name picked in "who are you?" on that device has not rated. A dinner nobody rated is therefore shown to everyone. Not chosen: only the dinners nobody at all rated (the others would never be asked once the cook had rated), and every dinner until the whole household has rated it (it would keep showing dinners someone was not at).
- **How a dinner leaves: it is rated, or seven days pass.** There is no Skip and nothing is stored. A dinner someone was not at shows for them for a week and then goes, which is the price of having no attendance (section 11, **Considered and declined for now**). Not chosen: a Skip kept on the device, and no cutoff at all.

Decided by Paula on 2026-12-29, after seeing the first form (a heading and up to three rows above today's dinner), which took too much room:

- **How much it says: that dinners are waiting, and how many.** Which dinners they are can wait until it is pressed. Not chosen: naming the latest dinner only, and naming every dinner up front, as the first form did.
- **Tonight comes first, always.** The reminder is seen on every visit to the Plan and never moves tonight's dinner down. Not chosen: the reminder first, kept short; and no reminder on arrival, with unrated dinners marked only where past days are looked at.
- **On a phone and on desktop alike.**

The rules, in the shared code (`src/shared/rules.ts`), so the fake Api and the server cannot disagree:

- **A dinner is a day**, since the rating sheet rates a day (6.2). A day is **still to rate** for a person when it is one of the seven days before today, it has at least one dish, and that person has stars on none of its dishes.
- **Stars on any one dish are enough.** Someone who rated the main and not the salad has said how dinner was, and may not have eaten the salad. So a day leaves the list with the person's first star on it, and a day with seven dishes does not stay until all seven are rated. A comment or "I made it" without stars does not count: stars are what is asked for.
- **Today is never on it.** Today has its Rate button, and is not late yet.
- **A day with only a note is never on it**: there is nothing to rate (**A day note is not a dish**).
- **A dinner that was planned and not made** is on it like any other, since the app cannot tell it from one nobody rated (**A planned dish and a cooked dish are the same record**). Removing the dish from its day takes it off.
- **An archived dish** on such a day still counts: it was eaten.
- **Nothing is stored and nothing is remembered.** The list is worked out from the rows each time it is shown. It follows the picked person: picking another name shows that person's.
- The seven is a named number in the shared rules.

Where it shows, and what it looks like, is in 6.1 (**Still to rate**).

**Usage.** The Plan's "screen opened" says how many dinners the list showed, and pressing one is an event of its own, about its day (**Usage log**). With "Feedback set", which already says how many days after the dinner the stars came, that is enough to see whether the list is what brings late ratings in.

**Contract and schema.** No change to the schema. To the contract frozen on 2026-11-10 it adds one view, `GET /api/still-to-rate?person=<id>`, with Paula's OK of 2026-12-28: the household's date, and the days still to rate for that person, newest first, each with its date and its dishes in the day's order as cards are given everywhere else. It is the first view that depends on who is asking. That is still presentation, as section 4 has it: the person is a parameter of the request, anyone can ask for anyone's, and it changes nothing anyone may do.

### Dishes that need details

Added 2026-12-28 at Paula's request. Dishes come into the app half finished on purpose. A dish typed on the Plan is created with only its name, its details to be filled in later (6.1, **Add from the day**), and a recipe found on a phone is saved with its name and link and finished later on a computer (6.6, **From the browser bookmark**). Until now nothing said afterwards which dishes were still waiting.

**What it is for.** Finishing those dishes, at two moments. When someone sits down to tidy up, a list of them to work through. And when a dish is planned for the coming days, a mark on it there, because that is when it matters: a dish with no recipe text gives the grocery list nothing (6.11), has no diets (**Tags**, Diet), shares no food in suggestions (**Suggestions**), and has nothing to cook from on its page (6.5).

Decided by Paula on 2026-12-28, from the choices put to her:

- **When the app says so: both.** A list to work through, and a mark where the dish is planned. Not chosen: either one alone.
- **Which dishes: those with no recipe text**, whatever else they have. A dish saved with only its link counts, since it is waiting to be finished. Not chosen: only dishes with nothing to cook from at all (no recipe text, link or cookbook), and only dishes with nothing but a name.
- **A dish can be fine as it is, and that is kept on the dish**, for the whole household: a dish the household knows by heart (Hamburgers), or one cooked from a book on the shelf. Not chosen: keeping it on each device (a dish marked fine on the laptop would still be marked on every phone), and working it out from how often the dish has been cooked.

The rule, in the shared code:

- A dish **needs details** when it has no recipe text (no ingredients and no steps: **Dish details**, "A dish without recipe text"), nobody has said it needs no recipe, and it is not archived.
- **No recipe needed** is a switch on the dish form (6.6), off for every new dish and for every dish there was before 2026-12-28. Only a person turns it on or off. It is about the dish, not about a night: it stays until someone changes it.
- A dish with recipe text never needs details, whatever the switch says. If its recipe is emptied later, the switch stands as it was left.
- An archived dish never needs details: it has left the household's day-to-day lists (**Archived dishes**). Restored, it needs them again if it did.
- The name says "details" because that is Paula's word for it and what the Plan has always called them ("details are filled in later"). What is checked is the recipe text alone: a dish with a recipe and no photo, times or tags does not need details.

Where it shows:

- **On the Plan**, on today and later days: a dish that needs details says "Needs details" under its name (6.1). Past days do not: that dinner is over.
- **On the Dishes list**, a view of its own, as Archived is: every dish that needs details (6.4).
- **On the dish's page**, where the recipe would be, with the way to its form (6.5).

Nowhere else: not on Ideas, in the recipe box, in search results, in the Schedule list or on Groceries, which already says "No ingredient list" for such a dish.

**The dishes there were before.** Every one of them with no recipe text needs details from the day this is deployed, the ones the household knows by heart included, until someone turns on No recipe needed for those. That is by Paula's choice of which dishes count; the list is where they are gone through.

**Usage.** Nothing new is recorded. Turning the switch on or off is an edit to a dish, which is recorded already, and the view is the Dishes list.

**Contract and schema.** One new column, `dish.no_recipe_needed`, agreed by Paula on 2026-12-28. To the contract frozen on 2026-11-10 it adds, with her OK the same day: `noRecipeNeeded` on the dish form's input and on a dish as its page and form read it; `needsDetails` on a dish wherever one is given (its page, the Dishes list, and the cards on the Plan and elsewhere); and `needs` on the Dishes list's query, for the view.

### A dish made from another

Added 2027-01-01 at Paula's request. Designed that day and not yet built. A household tailors a recipe over time: the onions left out for someone who does not like them, the broiler where the recipe says the grill, ground beef, zucchini and mozzarella in a pide whose recipe says lamb and eggplant. Until now that was written in the dish's notes, which nothing reads. So the grocery list bought the lamb (**Grocery list**), suggestions matched the dish on its eggplant (**Suggestions**), the dish stayed tagged Lamb (**Tags**), and the Plan told the household they were getting a dinner they were not.

**What it is for.** Keeping what the app reads true to what the household cooks, and letting a recipe that has become a different dish be one, with its own name and its own stars.

**Three kinds of change.** Agreed with Paula on 2027-01-01, before anything about a screen. A recipe moves through them over time.

| Kind | Paula's examples | Where it goes |
| --- | --- | --- |
| A note | "Needs extra 5 minutes in our oven", "next time try adding lemon juice", "do NOT substitute with garlic powder" | The dish's notes, as now. Nothing in the recipe changes. |
| A changed recipe | The onions removed for someone who does not like them; grilled changed to the broiler | The recipe's own lines, edited on the dish form, which has always been possible. It is the same dish, with its name and its stars. |
| A new dish | A beef and zucchini pide, from the lamb and eggplant one | **Save as a new dish**, below. |

- **What is bought belongs in the ingredient list**, never in a note, because the list is what the app reads. This needs no threshold: a swap, an addition or a food left out is a change to the list. An idea becomes a line once it works: "try lemon juice" is a note until it is the recipe.
- **Whether a changed recipe is still the same dish is the cook's call**, made when it is saved: the form has both ways to save. The app does not decide, and does not propose. Two tests settle it in practice. The stars: would the old ratings mislead about what is cooked now? And the name: a new dish must have a name of its own (names are unique), so a change nobody would call by another name is a changed recipe.
- **When every rating is already of the changed recipe**, the dish needs a new name and an edited recipe, not a new dish. A household that only ever cooked the beef and zucchini pide renames the lamb one and changes its lines, and its stars stay where they were earned.

Decided by Paula on 2027-01-01, from the choices put to her:

- **A new dish starts fresh.** No stars, comments, dinner photos or days come with it. Not chosen: its ratings sitting with those of the dish it was made from.
- **The dish it was made from stays a dish.** The original is sometimes cooked again and sometimes not, so nothing happens to it. When it is not wanted it is archived or deleted by the usual rules (**Archived dishes**).
- **The whole recipe is copied, not shared.** Her changes run across a recipe (a food out, a method changed) more often than they keep one part of it ("their dough, my filling"). So a new dish has its own copy of every line, and a part kept once for several dishes is left out.
- **Save as a new dish**, a second way to save on a dish's Edit form, so that the choice is made with the changed recipe in front of the cook.
- **Tags follow an edit as suggestions the person confirms** (**Tags**, Suggested changes). Diets are the exception: the form keeps them in step with the recipe itself, both ways, and shows what it changed. (Her first choice that day was for only a diet's removal to be made without a press.)
- **The photo comes along.** A dish without one looks unfinished, and it can be replaced or removed before saving.
- **The app's logo is its source icon**, in place of a recipe site's (**Site icons**): the dish is the household's now.

**Save as a new dish.**

- It is on the Edit form of any saved dish, beside Save (6.6). It saves what the form holds as a new dish. The dish that was opened is left exactly as it was: none of the form's changes reach it.
- **The name has to be changed**, by the rule that names are unique. Left as it was, the save is refused at the name field like any name already taken.
- **What comes along** is everything the form holds, each changeable before saving: the link, the cookbook and page, the recipe with the page's other properties (**Recipes**), the details, the notes, the tags as the form shows them, and No recipe needed. The dish's own photo is copied, so each dish has its own file; a cover that was a dinner's photo stays with that dinner.
- **What does not:** the days the dish was or is on, and their stars, comments, "I made it" and photos. The new dish has never been cooked.
- **Based on.** The new dish keeps which dish it was made from (`based_on_dish_id`). Nothing on the form changes that afterwards.
- **Its tags** are the ones showing on the form when it is saved, as for any dish (**Tags**), and it keeps the moment as when it was given them. The app gives it none of its own on top.
- Nothing is stored until it is pressed, and Cancel leaves without a dish, as with Save.

**What each says of the other.** On their dish pages (6.5).

- The new dish says **Based on** with the name of the dish it was made from, which opens that dish's page.
- The dish it was made from lists its **Variations**: the dishes made from it, by name, each opening its page.
- One step only, each way. A dish made from a dish that was itself made from another names only the one it was made from.
- An archived dish is still named, marked "Archived". A deleted one is gone: a dish made from it no longer says what it was based on, and shows its link's site icon again.

**What follows, with no rule of its own.**

- The new dish is a dish added today. So it leads the recipe box's suggestions as "Added today" (**Suggestions**), sits on Try something new when it has a recipe (6.9), and reads "Never made" until it is cooked.
- The grocery list, suggestions' shared foods and the dish page's amounts read each dish's own lines, so the new dish buys the beef and the original still buys the lamb.
- A dinner planned on the original stays on the original. To cook the new dish that night, put it on the day and take the other off.

**Where it falls short.**

- The two recipes are separate from the moment of saving. A correction made to one is not made to the other.
- The link, the author and the page's other properties come along, and they describe the page's recipe, not the changed one: nutrition and times are the page's, and "By" still names its author until someone clears it. Re-fetch recipe on the new dish puts the page's recipe back over the household's (6.6), with Undo.
- Dinners cooked the new way under the old name before this existed stay with the old dish.
- Nothing shows what was changed between the two.

**Usage.** "Dish created" says whether the dish was made from another (**Usage log**). Which tag suggestions were shown or taken is not recorded.

**Contract and schema.** One new column, `dish.based_on_dish_id`, which needs Paula's OK before the build. To the contract frozen on 2026-11-10 it would add: the dish it is based on, on the input that adds a dish, with the server copying that dish's own photo unless the form sent another or removed it; on a dish as its page reads it, the dish it is based on and its variations (id, name, whether archived); and one key in the usage log's details for a dish created. A dish's `siteIcon` keeps its shape and carries the app's logo's address. Suggested tag changes need nothing: they are worked out on the page with the shared rules, and the form sends the dish's tags as it does today.

### Site icons

Added 2026-11-15. Recipes come from a handful of websites, so a site's icon (its favicon) is stored once per site in the `site` table, not with each dish. A dish's **site icon** is the icon of the site its link points to (matched by host, so `www.seriouseats.com` and `seriouseats.com` are one site); a dish with no link, or whose site has no icon, has none and shows nothing extra.

- The server looks for a site's icon when a dish with a link to a site it has not seen is saved, and at startup for any dish link whose site has no row yet (dishes saved before this change, or while the server could not reach the site). A site whose icon could not be found is looked for again when a dish from it is saved, at most once a week. An icon that was found is kept; it is not refreshed.
- A dish is saved whether or not its site's icon can be found; looking adds at most a few seconds, once per site, to that save.
- How it is found and stored is in section 9, **Site icons**.
- **A dish made from another shows the app's own logo** as its site icon, whatever its link (Paula, 2027-01-01; **A dish made from another**; not yet built). The logo is the app's favicon (section 8), so nothing is fetched or stored for it. It says the recipe is the household's own now, where a site's icon says whose recipe it is. On the dish's page the logo stands before "Based on", and the link it carried keeps its own site's icon (6.5). A recipe changed and saved as the same dish keeps its site's icon.

### Discover

Removed 2026-12-22 at Paula's request. From 2026-11-15 it was a fifth Ideas shelf of recipes that a fixed list of trusted sites had just published, read by the server from their feeds every 6 hours. The app no longer suggests recipes from other sites, and the server reads no site on its own schedule: it reads a page only because someone gave the app its link (the dish form, 6.6, and that site's icon, **Site icons**) or ran a command by hand (**Reading old links again**). What prompted it: NYT Cooking, one of the sources, began refusing the server's requests for recipe pages (section 9, **Sites that refuse the server**).

Dishes saved from Discover are ordinary dishes and stay as they are. The full design, with the feeds and the sites considered, is in this document's history before that date.

### Calendar feed

Added 2026-11-30 at Paula's request, moving it in from section 11. The plan as a calendar to subscribe to, so the household sees what is for dinner beside the rest of their week without opening the app. It is for seeing, not reminding: no times and no alerts.

- One **all-day event per day** that has a dish or a day note, for every such day the household has, past and future. All history is kept, so scrolling back in a calendar shows what was eaten; a year of dinners is a few hundred events, well within what calendar apps take.
- The event's **title** is the day note, if any, then the day's dishes in the day's order: "Lasagna, Green salad"; "Grandma visiting · Lasagna"; "Dining out: Thai place". The note comes first, as on the Plan (6.1).
- Its **description** has the note, then each dish's name with a link to its dish page (6.5), which opens behind Cloudflare Access as usual.
- Its **location** is a link to the dish page of the day's first dish that has a stored recipe, at that day's cook (`/dishes/<dish id>?cook=<cook id>`, 6.5), so a recipe is one tap from the event; the day's other dishes are in the description. A day none of whose dishes has a stored recipe, or with only a note, has no location. (Added 2026-11-30 at Paula's request as a link to the day's cooking view, `/days/<date>/cook`. Changed 2026-12-01 when that view went, 6.12; the old address still works and leads to the same page.)
- Nothing else goes in: no ratings, comments, photos, recipes or people's notes. A past dish with no feedback is still on its day, and archived dishes stay on their past days, as on the Plan.
- Each day's event keeps the same id (its date), so a move, an edit or a reorder changes the events in place when the calendar app next reads the feed, and a day left with nothing on it leaves the calendar. Events are marked free, so they never make anyone look busy.
- How often a calendar reads the feed is up to the app: the feed asks for hourly, Apple Calendar lets you choose, and Google Calendar can take up to a day. A change in the app is therefore not in calendars at once.
- The feed is at `/calendar/<token>.ics` (section 9, **Access**). Anyone with the address can read it, so it is shared only within the household. **Make a new link** on the Household page (6.7) replaces the token; the old address then answers "not found" and its subscribers must subscribe again.
- The fake Api (the mockup) makes and replaces links like the server, but its feed address does not answer, since there is no server.

### Derived values

| Value | Definition |
| --- | --- |
| Cook average | Mean of the stars on that cook, one decimal, shown with the number of ratings: "4.3 (3)". |
| Made by | Names of everyone with `made_it` on that cook. More than one is fine. |
| Dish average | Mean of every star rating across all the dish's cooks, one decimal. This is the headline number everywhere a dish appears. |
| Times cooked | Number of counted cooks. |
| Last cooked | Latest date among counted cooks. |
| Per-person average | For each person with at least one rating of the dish, the mean of their stars. Shown on the dish page only, so a split (5, 5, 2) is visible at a glance. |
| Dish cover photo | The dish's own photo; else its most recent cook photo; else a placeholder tile (section 8). |
| Site icon | For a dish made from another, the app's logo (designed 2027-01-01, not yet built). Otherwise the icon of the `site` row whose host is the dish link's host, if it has one; else none (see **Site icons**, above). |

Summaries say "3 ratings", never "3 of 4": there is no attendance tracking, so a blank row can mean "was not there" or "did not rate".

### Recipes

A dish's recipe is stored as JSON-LD, a schema.org `Recipe`. The app shows and edits three of its properties:

| Property | Holds |
| --- | --- |
| `recipeYield` | The yield line as shown: "Serves 4", "Makes 1 10-inch cheesecake". Optional. |
| `recipeIngredient` | The ingredients, one string each. Optional. |
| `recipeInstructions` | Either the steps, as `HowToStep`s (`text`) and `HowToSection`s (`name` plus their `HowToStep`s), or one block of free text. |

```json
{
  "@context": "https://schema.org",
  "@type": "Recipe",
  "recipeYield": "Serves 4",
  "recipeIngredient": ["6 cups chicken stock", "2 tablespoons butter"],
  "recipeInstructions": [
    { "@type": "HowToStep", "text": "Warm the stock." },
    { "@type": "HowToSection", "name": "Finish", "itemListElement": [
      { "@type": "HowToStep", "text": "Stir in the butter." }
    ] }
  ],
  "name": "Classic Risotto",
  "prepTime": "PT10M",
  "cookTime": "PT30M",
  "nutrition": { "@type": "NutritionInformation", "calories": "520 kcal" }
}
```

**Other properties.** Added 2026-11-16 at Paula's request. A recipe imported from a page (6.6, 6.9) also keeps every other property of the page's Recipe data, as the page gives it: its name, times (`prepTime`, `cookTime`, `totalTime`), `nutrition`, `author`, `description`, `image`, `recipeCategory`, `recipeCuisine`, `keywords`, `video`, the site's own `aggregateRating`, and anything else it has. They are kept so that later features (section 11, **Recipe manager features**) can use them without reading the pages again. They are stored, not shown or edited: the dish page and the form show only the three properties above, so nothing on screen changes. (Since 2026-12-07 eight of them are to be shown and edited as dish details, and follow that section's rules where they differ from the ones here: **Dish details**, below.)

- Left out: `review` and `comment` (other people's names and words, often hundreds of KB a page), and `@context` and `@type`, which the app sets. The page's own yield, ingredients and instructions (and their older names `yield` and `ingredients`) are replaced by the tidied versions in the table.
- In JSON-LD, a property that points by `@id` to another node of the same page (an author or image described elsewhere in its `@graph`) is replaced by that node, one level deep: references inside that node are kept as they are.
- Microdata is kept the same way, since its property names are schema.org's. From h-recipe only its name is added, since its other class names are not schema.org properties.
- At most 64 KB of other properties per recipe (as JSON). If a page gives more, the largest are dropped until the rest fit.
- They belong to the recipe they came with. Editing the recipe text keeps them, even though nutrition and times are then the page's figures, not the edited recipe's. A new link whose recipe replaces the text replaces them with that page's; when an earlier link's recipe is cleared, or the recipe text is emptied, they go too.
- A recipe typed by hand has none. Recipes saved before this change have none. (Their pages were not read again until 2026-12-09: **Dish details**, **Reading old links again**.)

Until 2026-11-16 nothing else from a recipe page was stored, so what was stored always matched what the dish page showed. People never see the JSON: they read and edit the recipe as text in the layout of section 6.6, and the app converts between the two. Text that does not follow that layout is stored whole as the free-text instructions and shown exactly as written, so nothing typed is ever lost or rearranged. Recipe text stored before recipes were JSON-LD becomes free-text instructions. (Since 2026-12-14 text pasted into the form is first read into the layout in the recipe box, where it is seen before anything is saved and can be undone: **Pasted recipe text**, below.)

**Parts of a recipe.** Added 2026-12-25 at Paula's request. A recipe made in parts (cinnamon rolls: tangzhong, dough, filling, icing) is easier to follow with its parts named. schema.org has `HowToSection` for steps and nothing for ingredients: `recipeIngredient` is one flat list, so sites that show headings among their ingredients lose them in their recipe data. An import puts both back, and only adds headings:

- **Stored** as before, with no change to the contract. An ingredient heading is a line of `recipeIngredient` ending in a colon ("Dough:"), as in pasted text. The dish page sets it apart, and it is never bought, multiplied or counted as an ingredient.
- **Ingredient headings** are read from the page's text, around the ingredients the recipe data already gave. The data's ingredients are found in the page, in order and close together; the short line directly above a group of them is that group's heading. The ingredients themselves always come from the data, never from the page's text.
- **All or nothing.** If any ingredient is not found in its place, the list stays flat. So does a list whose data already has headings.
- **What is not a heading:** a line over 60 characters, one that starts with a digit, a bracket or an asterisk, one that ends as a sentence, and the words pages put around a list ("Ingredients", "US Customary", "Metric", "Cook Mode", "Advertisement"). A line above the first ingredient counts only when the page marks it up like a heading further down, since most pages have something above the list.
- **Step sections.** When the data has no sections of its own, and two or more steps open by naming a part ("To make the dough: Weigh your flour…", "For the icing: …"), those words become the section's heading, without the colon, and the rest stays as the step, starting with a capital. With only one such step nothing changes. A section runs to the next one, so steps after the last part (storing, tips) sit under it.
- **Where it goes wrong.** A page that words an ingredient differently from its own data gives no headings. A short line of another kind between two ingredients (a shop link, say) can be read as a heading; it is seen in the form before anything is saved.

### Dish details

Added 2026-12-07 at Paula's request, and built the same day. A dish's details say what it is and how long it takes. The first use is telling a dinner from a dessert or baking, which suggestions cannot do today (**Suggestions**, "Dinner or not"); narrowing a choice by them came with tags (**Tags**, below).

Decided by Paula the same day: whatever schema.org's `Recipe` has a property for is a **detail**, kept in the dish's recipe JSON-LD under that property. What it has no property for waits for tags. That gives eight details:

| Detail | Property | Holds | Worked out when nothing is stored |
| --- | --- | --- | --- |
| Course | `recipeCategory` | One of Main, Side, Breakfast, Bread, Dessert, Snack or starter, Sauce or condiment, Drink. | Yes, from the name and ingredients. |
| Cuisine | `recipeCuisine` | Any number of Italian, Mexican, Indian, East Asian, Middle Eastern, French, or another typed by the household or given by the page ("Turkish"). | Yes, from the name. |
| Method | `cookingMethod` | Any number of Sheet pan, Slow cooker, Grill, One pot, Pressure cooker, Sous vide, Bread machine, or another typed or given by the page. | Yes, from the name. |
| Total time | `totalTime` | From starting to the table, stored as a duration (`PT1H30M`) and shown as "1 hr 30 min". | No. |
| Hands-on time | `prepTime` | The time someone is working. schema.org calls it preparation time, the nearest property it has. | No. |
| Author | `author` | The name of whoever wrote the recipe. | No. |
| Description | `description` | A sentence or two about the dish: the page's own, or the household's. | No. |

Servings is not a ninth: it is the yield line a recipe already has (`recipeYield`, **Recipes**). Reading it as a number is for scaling to any number of servings, which stays in section 11.

**Where a value comes from.** A detail the dish has stored is shown as it is. It was stored either by an import, as the page gave it, or by someone on the dish form, as they chose it; the stored recipe does not say which, and does not need to. For course, cuisine and method, a dish with nothing stored shows what the app works out (below). The other five are simply empty until a page or a person gives them.

**Reading what a page gave.** Pages write these loosely, and the page's words are kept as given (**Recipes**, **Other properties**), so they are read each time they are shown:

- Course is the first of the eight courses the page's category names: "Cake, Dessert" is Dessert, and "Dinner", "Entree" and "Main Course" are Main. A category that names none ("Weeknight") is as if the page gave none, so the course is worked out.
- Cuisine and method are the page's own words, in the list's spelling where they match one on it.
- A page's diets (`suitableForDiet`) are kept with the recipe and are not a detail. Where it lists vegan, vegetarian or gluten-free, the dish gets that tag when it is added (**Tags**, Diet); its other diets (low fat, kosher) are not shown.
- Total time is the page's, or its preparation and cooking times added up when it gives no total. Hands-on time is its preparation time. The page's cooking time (`cookTime`) is kept with the details for that sum, and goes when someone clears the total.
- Author is the name of the first author the page gives. Description is the page's, as plain text.

**Worked out.** Course, cuisine and method are worked out by fixed lists of words in the shared rules, whenever they are shown, and are not stored. So a better word list reaches every dish at once, and never undoes what someone chose. This is the grocery list's way (**Grocery list**), and like its shop sections the lists are expected to grow.

- **Course** is the first of these that fits, reading the name up to " with " (in "Lasagna with Tomato-Meat Sauce" the dish is the lasagna): a sauce word ending the name; a breakfast word (oats, pancakes, scones); a dessert word (cake, cookies, pie, but not a pot pie or a pizza); a bread word; a snack word (platter, dip); a side word (mashed, salad, gratin, roasted squash, baked or green beans) when the name has no meat, fish or kind of dinner (a roasted vegetable lasagna is a Main); Main when the name has a meat, a fish, beans, or a kind of dinner (soup, pasta, tacos, risotto, pizza, sandwiches), or the ingredient list has meat or fish; and last, Dessert when the ingredient list has flour and sugar with butter, eggs or oil, and no meat. A dish none of these fits has no course.
- **Cuisine** is from words in the name that belong to one ("risotto" and "lasagna" are Italian, "tikka" and "makhani" Indian). Only words that name a dish count, not an ingredient, so a tahini cake is not Middle Eastern. Most names have none, and the dish then has no cuisine.
- **Method** is from the name only ("Sheet-pan gnocchi", "Slow-Cooker Beef and Barley Soup"). The steps are not read: a soufflé whose steps mention a sheet pan came out Sheet pan.
- **Diets are tags, not details**, since 2026-12-22 at Paula's request (**Tags**, Diet). Until then Vegetarian, Vegan and Gluten-free were a detail that the app never worked out: in the trial below, one of 20 dishes marked vegetarian from its ingredients was a lasagna whose meat was written "meatloaf mix". The rules that give a diet now read every line of the ingredient list and give nothing when in doubt.

**How it was tried.** On 2026-12-07, as a script on a copy of the household's 65 dishes (`docs/design-iterations/2026-12-07-tags/`). Every dish got a course, with two seen to be wrong: "Baked beans (from a can)" came out Main, and "Holiday Dressing Muffins" Bread. 25 got a cuisine, with a tahini cake down as Middle Eastern and, for its sesame, East Asian. 7 got a method from their names. Only 2 of the 65 carried a page's own details (**Recipes**, **Other properties**), so until old links are read again (**Reading old links again**, below) times, authors and descriptions are nearly all empty, and almost every course is a worked-out one. The rules as built were run on the same 65 afterwards: every dish has a course, the baked beans now a Side and the dressing muffins still Bread; 21 have a cuisine, the tahini cake none; 7 have a method from their names.

**Changing them.** On the dish form (6.6). A worked-out value is offered there as the app's suggestion and is stored only if the person changes it; left alone, it stays worked out. Choosing "none" for a course, a cuisine or a method stores it as empty, so that the app stops working it out for that dish.

**A dish without recipe text** can have details. Its `recipe` then holds only them. So wherever the app asks whether a dish has a stored recipe (Try something new in 6.9, the Plan's Cook button, the calendar event's location, Keep screen on and the multiple in 6.5), that means ingredients or instructions, never details alone.

**When the recipe changes.** Details follow the dish form's rule for the name and photo (6.6): what the dish already had, and what the person set, is kept when a link is pasted; details that came from a link pasted earlier in the same form are replaced by the new link's, or cleared when it has none. Unlike a recipe's other properties, they stay when the recipe text is emptied, since the person can see them and clear them.

**Reading old links again.** Added 2026-12-09 at Paula's request. Dishes saved before 2026-11-16 kept nothing of their page but the recipe text, so they have no times, author, description or category of the page's own. One command, run by hand on the home machine, reads each such dish's page once more: `pnpm db:reread-links` (`deploy/README.md`). It is not part of the app, and nothing runs it on a schedule.

- **Which dishes.** Those with a link whose stored recipe holds none of a page's other properties (**Recipes**, **Other properties**), archived ones included. A dish imported since 2026-11-16 already has them and is left alone.
- **What it takes.** The page's details, for each detail the dish does not have stored: what the household set, or an earlier page gave, is never replaced. A dish that has recipe text also gets the page's other properties, as an import since 2026-11-16 would have kept them. Nothing else is touched: not the name, the photo, the link, the notes, or the yield, ingredients and steps, which the household may have changed since. A dish with a link and no recipe text gets the details alone and still no recipe text, since some were saved that way on purpose (from Discover, before it was removed).
- **Going gently.** Paula asked that it trip no site's limits and be no burden. So:
  - It reads each site's `robots.txt` first and leaves alone any page the site asks robots not to read: the rules for the server's user agent, else those for every robot. A site with no such file allows everything; one whose file cannot be read is left alone for that run.
  - One request at a time, never two at once.
  - At least 20 seconds between two requests to the same site, and up to 10 more at random, so the requests do not arrive on a beat. The sites take turns, which is what keeps the whole run short: about 8 minutes for the 37 dishes it applies to on the household's data of 2026-12-07, 16 of them on one site.
  - Nothing is tried twice in a run. A site that says to slow down or go away (a 429 or 503 answer, or a 401 or 403), or that fails twice running, gets no more requests in that run.
  - Each page is read once, ever. The command keeps a note of what it has tried beside the database (`reread-links.json` in the data directory), so a second run reads only what is left: the pages a site turned away, and the ones never reached. A page that was read and had nothing to give is not read again. `--retry` tries again those that failed for other reasons.
  - It is the same request as pasting the link on the dish form (section 9, **Link preview**): the same guarded fetch, the same limits on size and time, the same name for itself.
- **Looking first.** Without `--write` it reads nothing and changes nothing: it lists the dishes it would read, by site, and how long that would take. `--limit 5` and `--site smittenkitchen.com` read a few first.
- **Safe to run.** It takes a snapshot before the first change (section 9, **Backups**), and can run while the app is in use: each dish is read from the database again just before it is written, in one step.
- **What it says.** A line for each dish (what it gained, or why not), then how many were filled, had nothing to give, were kept out by `robots.txt`, or are left for another run.
- **How it was tried.** On 2026-12-09, on a copy of the household's data of 2026-12-07. The listing named 37 dishes on 8 sites. Then three pages were read for real, one each from NYT Cooking, Smitten Kitchen and Food Network: 27 seconds, no site asked twice within 20, all three filled. NYT gave every detail; Smitten Kitchen's page has none, only other properties. Food Network's description is an advertisement for the recipe ("Get the full recipe now."), and the dish page shows a description under the name (6.5): one like that is cleared on the form.

**Contract and schema.** No change to the schema: the `recipe` column already holds them. To the contract frozen on 2026-11-10 it adds `details` to the dish's views (the eight values, and which of course, cuisine and method were worked out), and lets a `Recipe` hold details with no ingredients or steps. The dish form's input and the link preview's result need nothing new: they carry the details inside `recipe`, in the page's own words. The rules that read and work them out are in the shared code (`src/shared/details.ts`), so the fake Api and the server cannot disagree.

### Tags

Added 2026-12-10 at Paula's request. A tag is a word on a dish for what its details (**Dish details**) cannot say, because schema.org's `Recipe` has no property for it: the main ingredient, the kind of dish, the effort, the occasion, and whatever the household wants to mark for itself. Since 2026-12-22 a dish's diets are tags too, though schema.org has a property for some of them (**Diet**, below). First asked for on 2026-12-07 as a list the household sees and can edit, filled in by the app by default from what a dish already stores, with no outside service.

**What they are for.** Ten possible jobs were put to Paula, and on 2026-12-10 she took all but the ninth (finding a dish half remembered, "that sheet-pan thing with gnocchi", which is search by ingredient, in the MVP since 2027-01-01: **Search by ingredient**, below). Tags and details serve the nine together:

| Job | Served by | Built |
| --- | --- | --- |
| 1. Narrow the choice: "a chicken thing", "pasta night", "something Indian" | Main ingredient and Kind of dish; cuisine | Step one |
| 2. Complete a dinner: there is a main, what goes with it? | Course | Finding sides, step one; offering them, step two |
| 3. Keep bakes, desserts and breakfasts out of dinner suggestions | Course | Step two |
| 4. Fit the night: quick, hands-off, a slow cooker day | Effort; method and times | Step one |
| 5. Fit the people: no dairy, no gluten, a vegetarian at the table | Diet | Step one, marked by hand; filled in by the app since 2026-12-22 |
| 6. Fit the occasion or season | Occasion | Step one |
| 7. Variety in the week: chicken three nights running | Main ingredient and Kind of dish | Step three |
| 8. Learn what the household likes: "our soups average 3.1" | Every group | Step four |
| 10. The household's own marks: "kids' pick", "freezes well" | Ours | Step one |

Step one, built 2026-12-10, is tags on dishes, the household's list, and finding dishes by tag and by detail. Steps two to four are not built (section 13).

**Groups and the starter list.** Six groups, fixed in code. Course, cuisine, method and times stay details and are not repeated as tags. Diets were a detail until 2026-12-22 and are the Diet group since.

| Group | Starter tags | Given by |
| --- | --- | --- |
| Main ingredient | Chicken, Turkey, Beef, Pork, Lamb, Fish and seafood, Eggs, Beans and lentils, Tofu, Vegetables | The app, from the name, then the ingredients |
| Kind of dish | Soup or stew, Pasta and noodles, Rice and grains, Salad, Sandwiches and burgers, Pizza and flatbread, Tacos, Curry, Casserole | The app, from the name |
| Effort | Quick, Hands-off, Project, Start the day before | The app, from the dish's times; Start the day before when the name says "overnight", otherwise by hand |
| Diet ("Free of" until 2026-12-22) | Vegan, Vegetarian, Pescatarian, Dairy-free, Gluten-free | The app, from the ingredient list, and from what the recipe's page says |
| Occasion | Thanksgiving, Christmas, Party, Summer | The app when the name says so, otherwise by hand |
| Ours | Kids' pick, Company-worthy, Freezes well, Make-ahead, Sick-day food | By hand only |

"Want to try" is not a tag: suggestions already know which dishes have never been had (**Suggestions**).

**The household's list.** The household has its own list of tags, which starts as the starter list and is changed on the Household page (6.7).

- A tag can be renamed, a new one added to any group, and one removed.
- A name is 1 to 30 characters and unique across the whole list, ignoring case and surrounding spaces, so that a word typed in search means one tag.
- A renamed starter tag is still the app's to give: "Chicken" renamed "Poultry" goes on the same dishes.
- A tag the household adds is given by hand only.
- Removing a tag takes it off every dish, after a confirmation that says how many, and the app stops giving it. Adding a tag with a starter tag's name, in that tag's group, brings the app's giving back.
- Groups are not added, renamed or removed, and a tag stays in its group. A dish can have any number of tags from a group (chicken and pork).

**Given when a dish is added, then the household's.** Decided by Paula on 2026-12-10, in place of a first proposal that worked tags out each time they were shown, as a course is.

- A dish gets its tags once, at the moment it is added, by whichever route: the dish form, or `Add "…" as a new dish` on the Plan. They are stored (`dish_tag`), and the dish keeps when (`tags_assigned_at`).
- On the new-dish form the tags the app would give show as the name, the recipe and the times are filled in, and can be changed before saving. What shows at Save is what is stored.
- After that they are the household's. The app never adds or takes off a tag again: not when the dish is renamed, its recipe changed or its times filled in later, and not when a rule gets better. That is this choice's cost, taken knowingly: such a dish is changed by hand on the dish form (6.6). (Since 2027-01-01 the form suggests the changes an edit calls for, and the person takes or leaves them; a dish's diets it changes itself, in sight, before Save: **Suggested changes**, next. A better rule still reaches no dish by itself.)

**Suggested changes.** Added 2027-01-01 at Paula's request, with a dish made from another (**A dish made from another**). Designed that day and not yet built. A recipe edited on the form can stop matching its tags: beef in place of lamb leaves the dish tagged Lamb, and mozzarella added to a dish tagged Dairy-free leaves a promise that is no longer true. So the Edit form suggests tag changes, and the person confirms them (Paula). Diets are the exception: the form changes those itself. Nothing is changed when a dish is shown, and nothing outside the form changes a tag.

- **What is suggested is what the edit changed.** The rules (**How the app picks**, below) are run twice: on the dish as it was when the form opened, and on the form as it stands, with its name, recipe and times. A tag they give now and did not give before is suggested to add, if the dish does not have it. A tag they gave before and do not give now is suggested to take off, if the dish has it. Lamb changed to beef suggests taking off Lamb and adding Beef.
- **What the edit did not change is not raised.** A tag the rules give both times, or neither time, is left alone whatever the dish has. So a tag the household took off by hand is not offered again, and a tag it put on by hand is not questioned, unless this edit is what changes the rules' answer.
- **Only tags on the household's list**, and never one from Ours, which the app does not give.
- **They follow the form.** They are worked out again as the name, the recipe and the times are typed, pasted or re-fetched. Undoing the edit takes them away. A tag whose switch the person has pressed in this form stays as they left it and is no longer suggested.
- **A suggestion is off until it is pressed.** Pressing it sets that tag's switch; what the switches show at Save is what is stored, as always.
- **Diets are not suggested: they are kept in step with the recipe** (Paula, 2027-01-01). A diet is a fact about the ingredient list, and a promise about what is not in the dish (**Diet**, below), so it should not wait for a press. By the same comparison, a diet the rules give now and did not give before is switched on in the form, and one they gave before and do not give now is switched off. The form says what it changed, and each switch can be put back before saving. Save stores what the switches show.
  - A dish typed on the Plan by name has no diet. When its recipe is added later, on the form or by the bookmark, it gets the diets its ingredients give: until now it never did.
  - A dish that loses Vegan for its sour cream becomes Vegetarian in the same step.
  - An edit that does not change the rules' answer changes no diet, so a diet taken off or put on by hand stays through it.
  - A diet switch the person has pressed in this form stays as they left it.
- **How that was chosen.** Three ways were put to Paula the same day. Suggesting diets like other tags, with only a removal made by default, was her first choice, earlier that day; it left a recipe finished later waiting for a press. Working diets out whenever they are shown, as a course is, with a hand answer stored to override them, was the recommendation: always in step, and a better rule reaching every dish at once. It reverses "given once" for the Diet group and needs a place to store a hand "no". She chose keeping them in step at each save, which needs no change to the schema.
- **Save as a new dish** shows the same suggestions and makes the same changes to diets, measured from the dish the form was opened on.
- **A new dish's form is unchanged**: its switches start as the app would set them and follow the form (above).
- **Where it falls short.** Diets follow the recipe only on the form, and only when an edit changes the rules' answer. So a better rule reaches a dish when its recipe is next changed, or when the command is run (**Dishes added before tags**, below); and a command that changes a recipe outside the form (**Reading old links again**) changes no diet. A diet the household gave by hand, which the rules never gave (a dish with two ingredient lines, or a tamari someone knows is gluten-free), is not taken off or raised when a food that breaks it is added: the rules' answer was "nothing" both times. A changed step is not read, so "grilled" changed to "broiled" in the steps suggests nothing, and a stored method of Grill stays until it is changed on the form's Details. And the rules can be wrong in what they suggest, as in what they give.

**How the app picks.** By fixed lists of words in the shared rules (`src/shared/tags.ts`), like a course, so the fake Api and the server cannot disagree. Only tags still on the household's list are given.

- **Main ingredient** is read from the dish's name: first the part up to " with " (in "Chicken with broccoli" the dish is the chicken), then the whole name.
  - A word for a meat, a fish, eggs, beans or tofu gives that tag ("carnitas" is Pork, "dal" and "hummus" Beans and lentils, short ribs Beef). Green beans and string beans are vegetables, not beans.
  - A shape that is usually one meat gives it when the name names no other: meatballs, meatloaf and burgers are Beef, sausages Pork. So "Chicken sausages" is Chicken, "Turkey meatballs" Turkey and "Veggie burgers" Vegetables.
  - Eggs is dropped when the name also has a meat ("Sausage and egg bake" is Pork).
  - Vegetables is given only when the name has none of those, the dish itself is a vegetable ("Roast delicata squash", "Cauliflower gratin"; in "Lasagna with tomato sauce" the tomato only comes with it), and its course is Main, Side, Snack or starter, or none (pumpkin oats are not Vegetables).
  - When the name gives nothing and the dish has an ingredient list, the list is read: its foods from the Meat and seafood section (**Shop sections**), a meat written another way ("meatloaf mix", "ground chuck"), and its beans, lentils, chickpeas and tofu. A meat that usually seasons a dish (bacon, pancetta, prosciutto, anchovies) does not count there.
- **Kind of dish** is from words in the name, read the same way ("ramen" is Soup or stew, "lasagna" Pasta and noodles, "tikka masala" Curry). A soup is not also Pasta and noodles or Rice and grains for the noodles or barley in it.
- A dish whose course (**Dish details**) is Dessert, Bread, Drink, or Sauce or condiment gets no main ingredient and no kind of dish: a rice pudding is not Rice and grains.
- **Effort** is from the dish's times. Quick: 30 minutes or less in total. Hands-off: an hour or more in total with 20 minutes or less hands-on. Project: more than an hour hands-on. A dish without the time a tag needs does not get it, and a dish can be marked by hand whatever its times. Start the day before is given when the name says "overnight"; the steps are not read (reading them gave false hits in the trial of 2026-12-07).
- **Occasion** is given when the name says so ("Thanksgiving stuffing", "Cranberry sauce", "Party platter"). Christmas likewise; Summer is by hand.
- **Diet** has rules of its own, below. **Ours** is never given by the app.

**Diet.** Until 2026-12-22 the group was "Free of", with Dairy-free alone and by hand, and Vegetarian, Vegan and Gluten-free were a dish detail. That day Paula asked for the group to be Diet and for the app to fill in Vegan, Vegetarian, Pescatarian, Dairy-free and Gluten-free. A diet is now a tag and nothing else, so that one thing is said in one place and the household's list can hold diets schema.org has no word for (pescatarian, dairy-free).

- **A diet tag is a promise about what is not in the dish**, and a wrong one tells someone a dish is safe for them when it is not. So the rules give nothing when in doubt. A dish without a diet tag is unknown, not unsuitable, and no screen says otherwise.
- **Only from an ingredient list** of three lines or more, never from the name. A line rules a diet out when anything it names could be what the diet leaves out: "chicken or vegetable broth" rules out Vegetarian, "oil or melted butter" rules out Dairy-free, and a stock or broth that does not say it is vegetable counts as meat. Foods that often hide an animal product do the same (Worcestershire sauce and fish sauce are fish; kimchi and curry paste may be).
- **Vegan**: no line names meat, fish, dairy, eggs or honey. **Vegetarian**: no meat and no fish. **Pescatarian**: no meat, and a line that is fish or seafood for certain ("vegetarian stir-fry sauce or oyster sauce" is not certain). **Dairy-free**: no dairy. **Gluten-free**: no gluten, as the next rule has it.
- **A dish gets the strictest one that fits**, of Vegan, Vegetarian and Pescatarian, with Dairy-free beside it unless it is Vegan, which says so already. Gluten-free stands beside any of them.
- **Gluten-free is read from the ingredients too**, since 2026-12-26 at Paula's request. Until then it came only from the recipe's page or by hand, because whether a soy sauce, a miso, a stock or a sausage has gluten depends on the brand. So that it still gives nothing when in doubt, two kinds of line rule it out. One names wheat, barley or rye or what is made of them: flour, bread, pasta, noodles, couscous, pastry, beer. The other names a food that has gluten in some brands and not in others: soy sauce and tamari, miso, a stock or broth, oats, a sausage, sauces such as hoisin, teriyaki and Worcestershire. What says it is gluten-free, or is made of something else, is not counted: "gluten-free tamari", rice noodles, corn tortillas, almond flour. A dish kept from the tag by a brand alone gets it by hand, from someone who knows the brand. The list is all the rule goes by: what the dish is served with counts only if the list names it.
- **Kept in step with the recipe**, since 2027-01-01 at Paula's request (designed, not yet built). Other tags are given once and then only suggested; a dish's diets follow its recipe whenever a save on the dish form changes what these rules give (**Suggested changes**, above). So a dish added by name gets its diets when its recipe arrives, and a changed ingredient list changes them.
- **What the page says counts.** A page that lists its recipe as vegan, vegetarian or gluten-free (`suitableForDiet`, which the recipe keeps) gives that tag, with or without an ingredient list.
- **A stricter diet answers for a looser one** when dishes are looked for (**Finding dishes by them**, below): Vegetarian finds Vegan dishes too, Pescatarian finds Vegetarian and Vegan ones, and Dairy-free finds Vegan ones. This goes by the starter tags, whatever they have been renamed; a diet the household adds answers only for itself.
- **How it was tried.** On 2026-12-22, on the household's 65 dishes of 2026-12-07 (`docs/design-iterations/2026-12-22-diets/`), of which 28 have an ingredient list. A first pass got Vegetarian right 15 times of 15, Vegan 3 of 3 and Dairy-free 6 of 6. Its one Pescatarian was wrong, an oyster sauce offered as an alternative, which gave the rule about certainty. Of 8 it called Gluten-free, two depended on the brand (white miso, Italian sausage), which is why that one was not read at first. Missed, harmlessly: a risotto and a rice bake with "chicken or vegetable broth", and oats with "milk of choice". As built, the command (**Dishes added before tags**) on a copy of the same data gives a diet to 20 of the 65: Vegetarian to 15, Vegan to 3, and Dairy-free to 3 more (one of them also Vegetarian); no Pescatarian, the chow mein now getting Dairy-free alone; and no Gluten-free, since no page said so. The other 45 are the 37 with no ingredient list and 8 with both meat and dairy. On 2026-12-26 Gluten-free was tried the same way on the same dishes (`docs/design-iterations/2026-12-26-gluten-free/`): it goes to 6 of the 28 with an ingredient list (a black bean soup, a potato gratin, a chocolate soufflé, a cranberry sauce, a butter chicken, and peanut butter cookies made without flour), each read through and found right, and the two the first pass had wrong are ruled out by their miso and their sausage. Of the other 22, 17 name flour, bread, pasta, noodles, gnocchi or barley, and 5 are kept from it by a brand alone (a broth, a stock, oats, a miso, a sausage).
- Other things a dish is free of (nuts) wait for allergy matching (section 11, **Preferences and allergies linked to recipes**), which needs to know which foods fall under which allergy.

**Dishes added before tags.** They have none until one command is run on the home machine: `pnpm db:assign-tags` (`deploy/README.md`). Without `--write` it changes nothing and lists each dish with the tags it would get. With `--write` it gives every dish that has never been given tags (`tags_assigned_at` is null) its tags by the rules above, archived dishes included, after taking a snapshot (section 9, **Backups**). A tag someone gave such a dish by hand in the meantime is kept, with the app's added to it. A dish it has done is not done again, so a second run touches only dishes it has not seen. It is best run after the old links have been read again (**Dish details**, **Reading old links again**), so that Effort has times to read. Since 2026-12-22 the same command also gives diets to dishes that got their tags before there were diets to give (given before the household's list gained them): it lists them with the diets each would get, adds those with `--write`, and does not do such a dish twice. Since 2026-12-26 it does the same for Gluten-free: a dish given its tags before the app read Gluten-free from the ingredients is listed, gets that one tag with `--write` if the rules give it, keeps every tag it has, and is not done twice.

**Dishes whose recipe came after they were added.** Designed 2027-01-01, not yet built. A dish typed on the Plan by name was given its tags with no ingredient list to read, so it has no diet, and until diets are kept in step (**Suggested changes**) a recipe added later gave it none. Once that is built, a later change to such a dish's recipe gives it its diets, but a recipe already in place changes nothing by being there. So the same command gains one more pass: it lists every dish that has no diet tag at all and whose recipe gives one now, with what each would get, and gives them with `--write`. It cannot tell a dish that never had a diet from one whose diet someone took off by hand, which is why it lists first; a dish with any diet tag is left alone.

**Finding dishes by them.** The use step one is for (jobs 1, 2, 4, 5, 6 and 10).

- **Search**, on the Dishes list (6.4) and wherever the Plan searches (6.1), finds a dish by its tags and details as well as its name. A dish is found when its name contains the text, as before, or when every word typed is in its name or begins a word of one of its tags or of its course, cuisines or methods: "chicken", "quick chicken", "italian side". A diet's name also finds the dishes with a stricter one: "vegetarian" finds vegan dishes. Where results are in order of relevance (the Plan's search), dishes found by name come first, as before, and those found only by a tag or detail follow, most recently cooked first. On the Dishes list the chosen sort orders them all together. Since 2027-01-01 a word typed may also be found in the dish's ingredients (**Search by ingredient**, below).
- **Filter**, on the Dishes list: any number of a dish's words at once, where a word is one of its tags or its course, cuisines or methods. To the household these are all tags, wherever the app keeps them: "Vegan" is a tag and "Italian" a detail, and they are picked together like any two tags. Within Course, within Cuisine, within Method and within a group of tags a dish needs any one of those switched on; across them it needs all. Diet is the exception: a dish needs every one switched on, since they are about who can eat it, and a stricter diet answers for a looser one (**Diet**, above). So Vegan with Italian finds the dishes that are both, and Chicken with Beef the dishes that are either. A cuisine or a method is matched ignoring case. The choice is kept in the address, so a filtered list can be bookmarked and survives going to a dish and back. There are three ways to choose (6.4):
  - **By typing** (added 2026-12-15). As text is typed in the Dishes list's search field, the tags it could mean are offered under the field. One is offered when every word typed begins one of its words ("veg" offers Vegetarian, Vegan and Vegetables; "sheet" offers Sheet pan), at most eight, in the order course, cuisine, method, the groups' tags, diets, leaving out those already on and tags no dish has. Picking one switches it on and empties the field, ready for the next. Text left in the field searches as before.
  - **From the whole list**: one line, "Filter", that opens to the courses, cuisines, methods and the six groups' tags, each to switch on or off. A tag that would find no dish is left out. Cuisine and Method list the app's own (**Dish details**), and any other that is switched on.
  - **From a dish** (added 2026-12-15): each tag on a dish's page, and each word of what the dish is, is a link to the Dishes list with that one switched on (6.5). A cuisine or method that is not on the app's lists ("Korean") is picked this way.
- The Plan's search has no list of tags to pick from: typing the tag's name is the way there.

**How it was tried.** On 2026-12-10, on a copy of the household's 65 dishes of 2026-12-07 (`docs/design-iterations/2026-12-07-tags/`, `results-tags-as-built.txt`). 48 got at least one tag. The 17 with none are all bakes, desserts and breakfasts, which get no main ingredient or kind of dish by rule. 33 got a main ingredient (the first trial's name-only rules gave 26) and 26 a kind of dish. 5 got an occasion. Only 3 got an effort tag, since few dishes have times until old links are read again, and two of those are a cake and a bread-machine loaf marked Hands-off, which is true of them and not much use. Seen wrong on the way and fixed: "Chicken sausages" was also Pork, a lasagna "with Tomato-Meat Sauce" was Vegetables for its tomato, and pumpkin oats were Vegetables. Still imperfect: "Turkish pide", "Gnocchi Parisienne", "Classic risotto" and a plain salad have a kind of dish and no main ingredient, which is fair to what their names say. Then the command itself was run on that copy: it listed the 65, gave them 67 tags in all, and a second run found nothing left to do.

**Usage.** Adding, renaming and removing a tag are recorded as changes; a filtered Dishes list is reported by the page (**Usage log**). Never a tag's name.

**Contract and schema.** Two new tables (`tag`, `dish_tag`) and one column (`dish.tags_assigned_at`), agreed by Paula on 2026-12-10. To the contract frozen on 2026-11-10 it adds: `tags` on a dish's views (id, group and name, in the groups' order); `tagIds` on the dish form's input (left out when a dish is added, the app gives the tags; sent, they are stored as they are); `tags`, `courses` and `diets` on the Dishes list's query; and the tag list's view and inputs (`GET /api/tags`, `POST /api/tags`, `PATCH` and `DELETE /api/tags/:id`). On 2026-12-22 `diets` left the dish's details and the Dishes list's query, and a tag's view gained how many dishes it finds (`foundCount`: for a diet, the dishes with a stricter one too). No change to the schema: the group keeps its stored name, `free`, and a migration gives every household the four new starter tags. On 2026-12-15 the Dishes list's query gained `cuisines` and `methods`, so that every word on a dish can be filtered by.

### Search by ingredient

Added 2027-01-01 at Paula's request, from section 11. Search finds a dish by what is in it, as well as by its name, tags and details, wherever dishes are searched for: the Plan's add dialog and recipe box (6.1) and the Dishes list (6.4).

**Decided by Paula on 2027-01-01.**

- **What it is for: two needs alike.** Using up a food ("what can I make with chicken thighs", the rest of a bunch of celery), and finding a dish half remembered ("that sheet-pan thing with gnocchi", the one job tags were not given: **Tags**, What they are for). One rule serves both, over a search made for either one.
- **Every word typed must be found,** as search already asks of tags: "chicken spinach" finds the dishes with both, over those with either. "Quick celery" finds the dishes tagged Quick that have celery in them.
- **A result says why it came up.** A dish found by an ingredient shows that ingredient in the recipe's own words, with its amount ("2 ribs celery"), over results that look as they did. A dish built on the food can then be told from one with a pinch of it, without opening it.

**The rule.** A dish is found when its name contains the text, as before, or when every word typed is in its name, or begins a word of one of its tags or details (**Tags**, Finding dishes), or begins a word of a food in its ingredient list.

- The foods are read from the ingredient lines as the grocery list reads them (**Grocery list**): a line's food, without its amount, unit, size or preparation. So "chopped", "cup" and "2" find nothing.
- Singular and plural are one: "tomatoes" finds "1 tomato", and "thigh" finds "chicken thighs". Case and accents are ignored.
- A word typed need only begin a word of the food, so results come while it is typed ("gnoc"). That also means "chicken" finds a dish whose only chicken is its stock, and "butter" one with peanut butter or butternut squash. The ingredient shown says which, and such a dish comes after those found by name or tag (**Order**).
- A heading among the ingredients ("For the crust:") is not a food, and neither is water, which the grocery list leaves out.
- No food is left out for being common: "salt" and "oil" find what has them.

**Which dishes can be found.** Those with an ingredient list: read from a link, read from pasted text, or typed as a list. A dish with no recipe, or with a recipe kept as plain text (**Recipes**), has no ingredient lines to look in, and is found by its name, tags and details only. Search does not say how many dishes those are; the Dishes list's Needs details view lists the ones with no recipe text at all (**Dishes that need details**).

**The ingredient shown.** For each word typed that neither the dish's name nor a tag or detail accounts for, the first line of its ingredient list with a food the word is found in; a line is shown once, in the recipe's order. Each is shown as written up to the end of its food, without the preparation after it ("1 large onion", not "1 large onion, chopped"), with the food picked out. When the reader has taken words out of the middle of the food, so that it is not in the line as one piece, the food is shown alone. A dish found by its name, or by its tags and details alone, shows no ingredient, even when an ingredient has the word too: its name or its tag already says why.

**Order.** Where results are in order of relevance (the Plan's search): dishes found by name, then those found by a tag or detail, then those found by an ingredient, each group most recently cooked first, and archived dishes after all the others, as before. On the Dishes list the chosen sort orders them all together.

**Kinds of food.** Added 2027-01-01, the same day, at Paula's request. She asked whether "beans" finds a chickpea dish and "cheese" a dish that lists only cheddar; neither did. A word typed that names a kind of food also finds the foods of that kind: "cheese" finds "12 ounces cheddar", "beans" finds chickpeas and lentils, "squash" finds "2 zucchini".

- **A fixed list in the shared rules** (`src/shared/food-kinds.ts`), like the words for tags and for shop sections. It is written wide, several hundred foods, since a wrong match costs little: the result names the real ingredient. Chosen by Paula on 2027-01-01, with the command below, over a list taken from a food database, which would be wider and would need cleaning by hand anyway. No model.
- **Only for foods that do not say their kind.** "Kabocha squash", "wild rice" and "goat cheese" have the word and were found already. The list is for "1 butternut", "arborio" and "cheddar".
- **One way.** "Cheese" finds cheddar. "Cheddar" finds cheddar and nothing else.
- **Two names for one food** find each other: scallions, green onions and spring onions; zucchini and courgette; eggplant and aubergine; arugula and rocket; chickpeas and garbanzos; shrimp and prawns; cilantro and fresh coriander; stock and broth; and the like.
- **The kinds:** cheese, beans, pasta, noodles, fish, shellfish, seafood, poultry, meat, pork, beef, sausage, nuts, herbs, spices, greens, lettuce, onions, chiles (also "peppers"), squash, mushrooms, potatoes, tomatoes, citrus, berries, fruit, rice, grains, bread, vinegar, wine, alcohol and stock. A kind may take in another: seafood is fish and shellfish, and meat takes in poultry. Not kinds: vegetables, which is most of a kitchen, and dairy, where "peanut butter" and "coconut milk" would need rules of their own (**Tags**, Diet, has them); oils and sugars say their kind already.
- **Only for the one word left.** A kind is used when it is the one word typed that the ingredients have to account for, or when the words left are together one name the list knows ("green onions"). So "quick beans" and "italian cheese" use it. With two or more words left, each is looked for as written, since "black beans", "fish sauce" and "rice noodles" are foods of their own, and "black beans" must not find a lentil dish by its black pepper. So "cheese spinach" finds only dishes with a food that says cheese. Made while building (section 13).
- A dish that has the word itself shows that ingredient before one found by kind: a dish with cream cheese and cheddar shows the cream cheese for "cheese".
- **Finding its gaps.** `pnpm db:food-kinds`, on the home machine, reads the household's own ingredient lists and prints the foods each kind finds there and the foods in no kind, most used first. A missing food ("cotija") or a wrong one shows there, and the list is then changed in code. It changes nothing in the data.

**With the filter.** On the Dishes list the text in the field searches ingredients too, among the dishes the tags switched on leave. A food is not a tag: it is offered as a switch only when a tag or detail has that name ("Chicken").

**Usage.** A search is reported as before, with how many of the dishes found were found by an ingredient (**Usage log**). Never the words.

**Contract and schema.** No change to the schema, and no new route. To the contract frozen on 2026-11-10 it adds `foundIn` on a row of the dish list: the ingredients the search found the dish by, each as the words before the food and the food, empty when there is no search and for a dish found another way. The Ideas shelves and the suggested dishes are such rows too, and carry it empty. Paula's third choice needs it; it was added on 2027-01-01 and reported to her with the build. The usage log's search event gains one optional count.

### Easy modifications

Added 2027-01-01 at Paula's request. Designed that day and not yet built. Her example: a vegetarian recipe whose only dairy is butter can usually be made with margarine, and is then vegan. A diet tag (**Tags**, Diet) says what a dish is. This says what it can be, with a small change the app can name.

**What it is for.** Fitting the people at the table (**Tags**, job 5), most often a guest, sometimes someone who eats with the household most nights. It does two things, both asked for by Paula: when planning, it finds the dishes that would work with an easy change; and on the night, it reminds the cook and the shopper that this dinner is being made differently.

**A modification is an instruction, not a promise.** "Can be vegan" on its own reads like a diet tag and is not one. So the label always says what to change ("Can be vegan: use margarine for the butter"), a dish that can be a diet is never counted as having it, and it is found only when asked for. A swap made every time belongs in the recipe itself, where the dish's diets then follow it (**Tags**, Suggested changes, and **A dish made from another**); this is for the swap made some nights.

Decided by Paula on 2027-01-01, from the choices put to her:

- **The filter asks for them.** The Dishes list's filter has a check, "Include easy modifications". Without it a diet finds what it always found.
- **Baking counts.** An easy change is easy in a cake too, and a brownie's optional nuts can be left off. Not chosen: leaving desserts and breads out.
- **Planning and cooking both.** It shows where dishes are chosen and on the dish's page.
- **"Make it vegan", chosen for one dinner on the dish's page.** Not chosen: the label alone, which is there every night and so reminds nobody.
- **The grocery list buys the substitute** when the dinner is known to be made that way.
- **The dinner says afterwards that it was made vegan.**
- **Nut-free is left for later.** There is no such diet yet, so the brownie's nuts give no label for now (section 11, **Preferences and allergies linked to recipes**).

From the last three it follows that the choice is kept on the dinner, for the whole household, and not on the device as a multiple is: a phone in the shop has to know, and so does the dish's history.

**Which diets.** Vegan, Vegetarian, Dairy-free and Gluten-free. Not Pescatarian: nothing easy turns a meat dish into a fish one.

**When a dish can be a diet.** Worked out by the shared rules from the dish's current recipe, whenever it is shown, as a course is (**Dish details**). Nothing is stored.

- The dish does not have that diet's tag, or a stricter one that answers for it, and has an ingredient list of three lines or more.
- Every line that stands in the way of the diet, by the diet rules' own reading (**Tags**, Diet), has an easy change, below. One line with none and the dish cannot be that diet: a brownie's eggs keep it from Vegan whatever is done about its butter.
- The changes come to two foods at most. Butter in three lines is one change; butter, milk and honey are three, and that is no longer easy. (The two is a suggestion Paula has not confirmed: section 13.)
- Like a diet, it gives nothing when in doubt, and it reads the ingredient list only.

**The four kinds of easy change**, the first that fits a line:

| Kind | The line | What the label says |
| --- | --- | --- |
| The recipe offers another | Names a choice, one of which fits: "chicken or vegetable broth", "oil or melted butter" | "use the vegetable broth" |
| It is optional | Says "optional", "if desired", "for serving", "to serve" or "for garnish": "Parmesan, for serving" | "leave out the Parmesan" |
| It depends on the brand | Names a food that has it in some brands only, by the diet rules' own lists: soy sauce, stock or oats for Gluten-free; kimchi or curry paste for Vegetarian | "check the soy sauce is gluten-free" |
| A known swap | Names a food on the list below, and nothing else in the way | "use margarine for the butter" |

**Known swaps.** A short list fixed in the shared rules, expected to grow as the word lists do. A swap is on it only when it uses **the same amount at the same step**: that is what "easy" means here, and it is what lets the grocery list change the food and keep the number.

| In the recipe | Use | For |
| --- | --- | --- |
| Butter | Dairy-free margarine | Vegan, Dairy-free |
| Milk | Plant milk | Vegan, Dairy-free |
| Honey | Maple syrup | Vegan |
| Chicken, beef or unnamed stock or broth | Vegetable stock | Vegetarian, Vegan |

Not on it, because the amount or the result changes: cream, cheese, yogurt, eggs, meat and fish. Gluten-free pasta for pasta and a starch for a spoonful of flour are candidates, not yet put to Paula (section 13).

**The label.** "Can be" and the diet, then what to do, up to two changes joined by "and": "Can be vegan: use margarine for the butter and plant milk for the milk." A food is named as the recipe's line names it.

**Where the label shows.**

- **On the dish's page**, with its tags, one line for each diet it can be (6.5).
- **On the Dishes list**, when the filter has a diet switched on and "Include easy modifications" checked (6.4). A dish then passes that diet when it has it, when a stricter one answers for it, or when it can be it; one that passes only by a modification says so under its name, with what to change. The check is kept in the address with the rest of the filter. A tag's count of dishes does not include them.
- Nowhere else: not in search, the Plan's search, the recipe box, Ideas or suggestions.

**Made to fit a diet for one dinner.** "Make it vegan."

- **Where it is chosen.** On the dish's page opened at a dinner, on any day (6.5): one choice for each diet the dish can be. A dish that already has the diet offers nothing, since it is vegan every night. More than one can be chosen for the same dinner.
- **Kept on the dinner** (`cook.made_as`: the diets it is made to fit, by their keys), so every device shows it. It goes with the dinner when it is moved, and with it when it is removed.
- **What it changes is worked out when shown**, from the recipe as it is then. If the recipe has since come to fit the diet, there is nothing to change and the dinner still says Vegan. If it can no longer be made to fit, the page says the dinner was to be vegan and that the app knows no easy way now, and the grocery list buys the recipe as written.
- **On the dish's page at that dinner**, each line involved keeps the recipe's own words and says the change beside it: "use dairy-free margarine", "leave out", "check it is gluten-free". A multiple applies to the line as before. Steps are not rewritten: a line under the heading says the steps are the recipe's and may still name the food that was swapped, as it does for a multiple (**Cooking amounts**).
- **On the grocery list**, for that dinner's dish only (**Grocery list**): a swapped line is read with the substitute as its food and the recipe's amount; a line left out is not bought; a line offering a choice buys the one that fits; and a food to be checked is listed with the condition in its name ("gluten-free soy sauce"), as a line of its own. The list of dishes names the diet beside the dish.
- **On the Plan**, that day's dish shows the diet beside its name ("Vegan"), on every day, so the household sees it before opening anything (6.1).
- **Afterwards** the dinner says "Made vegan" wherever the dish's page shows it: This cook, Last time and Earlier (6.5). Its stars and comments are then read in that light. They count towards the dish's average like any other dinner's.

**Where it falls short.**

- The rules can be wrong about what is easy. The label names the change so that the cook is the judge.
- The substitute is the cook's to check: a margarine can hold whey. The words say "dairy-free margarine" for that reason.
- It is about the ingredient list. Traces, a shared factory and what the dish is served with are not known.
- The app does not know who is coming. Someone has to choose "Make it vegan" for the dinner.
- Choosing it takes a step after planning: the dish is put on a day, and then opened at that dinner.
- A modification the rules do not know (beef for lamb) is a note, or a new dish.
- The lists were written from Paula's examples and the diet rules' word lists. They have not been tried on the household's recipes, as the diet rules were; that comes before the build (section 13).

**Usage.** A dinner made to fit a diet, or put back, is a change and is recorded with its cook and the diets as fixed words (**Usage log**). The filter's report says whether the check was on.

**Contract and schema.** One new column, `cook.made_as`, which needs Paula's OK before the build. To the contract frozen on 2026-11-10 it would add: on a dish as its page and the Dishes list give it, the diets it can be, each with its changes as facts (the kind, the line, the food and the substitute), so the page writes the words; the check on the Dishes list's query; the diets a dinner is made to fit, on the change to a cook and wherever a cook is given (the Plan, the dish's page, Groceries); and the usage log's details for both. The label and the filter need no schema change and can be built first; the dinner's choice is the second step. The rules are in the shared code, beside the diet rules, so the fake Api and the server cannot disagree.

### Pasted recipe text

Added 2026-12-14 at Paula's request. A recipe with no link, or whose page gives no recipe data (a blog that marks up nothing, a family recipe in an email or a note, a cookbook recipe typed up elsewhere), comes in by pasting its text into the dish form's recipe box. Until now that text was stored whole as free text (**Recipes**), so it had none of what needs a recipe's parts: the multiple and the amounts in bold on the dish page (6.5), the grocery list, shared foods in suggestions, and the yield, times and author among the details. Of the household's 36 recipes on 2026-12-07, 7 were free text, most of them copied from a page.

**No model.** Pasted text is read by fixed rules in the shared code, like the grocery list's (**Grocery list**), with no AI model, online or on the home machine. An online model was ruled out by Paula for its usage costs. A model on the home machine was weighed and not chosen: another container beside the app, a download of several GB, tens of seconds a recipe on the Pi, a reading that can differ from one run to the next, and a model can reword or invent a line, which the app promises never to do with what is typed (and which section 11, **Recipe content and publishers**, flags as a risk for publishers' steps). It is to be weighed again only if the rules fail on real pastes.

**What it reads.** Pasted recipes nearly always come in one order: a title and some lines about the dish, then the ingredients as short lines, most starting with an amount, then the steps as sentences or paragraphs, sometimes with notes after. So:

- **Label lines**, one or several to a line ("Servings: 4  Time: 40 minutes  Source: Smitten Kitchen"), wherever they are. "Servings", "Serves", "Yield" or "Makes" is the yield. "Total time" or "Time" is the total time, "Prep time", "Active time" or "Hands-on time" the hands-on time, and a preparation and a cooking time with no total add up to the total, as on a page (**Dish details**). "By", "Author" or "Recipe by" is the author. "Source" and "Adapted from" name a site or a book, not an author, and are left out. A line starting "Serves", "Makes" or "Yield" with no colon is the yield too.
- **Headings**, when the text has them, mark the parts: "Ingredients" (or "You'll need") and "Steps", "Method", "Instructions", "Directions" or "Preparation", in any case, with or without a colon.
- **Ingredients.** Without an ingredients heading, the ingredients are the longest run of short lines in which at least two start with an amount the grocery list reads (**Grocery list**). Short lines without an amount inside the run or at its end belong to it ("Salt", "Coarse sea salt, for sprinkling"), and so do headings within it ("For the crust:"). The run starts at its first line with an amount, a heading, or a line that says how much ("Olive oil, as needed", "to taste", "(optional)"), so a title or a byline above it is not an ingredient. After an amount a full stop is an abbreviation, not the end of a sentence ("¼ tsp. Diamond Crystal salt"). A line naming what goes on the table, just after the ingredients, is one of them however long it is: "To serve:", "For serving:", "Garnish:" or "Toppings:" and what follows ("To serve: Lime wedges, sour cream, diced white onion, cilantro…"). (Added 2026-12-15, from Smitten Kitchen's three-bean chili.)
- **Steps.** After the ingredients, each line or paragraph is one step, without its number or bullet. A short line with no full stop among them is a section heading ("Make the dough", "Filling:").
- **Left out.** What comes before the ingredients and is not a label line (the title, an introduction, a note in brackets). After the steps, a line starting "Note", and a heading "Notes", "Tips" or "Cook's notes" with everything after it: the recipe ends there. (The heading was added 2026-12-15, from the same chili.)
- **Not read at all.** Text with no ingredients heading and fewer than two ingredient lines with an amount is not a recipe to the rules: a few lines of method with the amounts inside them ("Marinate 2 lb thighs in olive oil, lemon…") read better as written. It stays as pasted and is stored as free text, as before.

**What it gives.** The reading is written into the recipe box in the layout of 6.6, and from there is stored like any text in that layout (**Recipes**). So it can be seen and corrected as text before saving, and nothing is stored until Save. Each line keeps its own words: lines are placed in a part and lose a leading number or bullet, but are never reworded, joined, split or reordered. The times and the author fill the dish's details where they are empty (**Dish details**), and the title can become the dish's name (6.6).

**Where it goes wrong.** Unless the text says "Notes", nothing in it marks where a recipe ends, so notes after the steps read as more steps: Smitten Kitchen's "A few questions, pre-answered", or a cookie recipe's note on how long they keep. A step written as a short line with no full stop can be read as a section heading. An ingredient list with no amounts at all ("salt, pepper, oil") is found only under an Ingredients heading. A "To serve:" line is kept whole as one ingredient, since lines are never split, so the grocery list reads it as one food it does not know, "To serve: Lime wedges", in Pantry; a recipe imported from a page with such a line does the same today. Each of these is in the box before anything is saved, to be fixed there or undone.

**Photos of recipes.** A photo of a recipe card or a cookbook page is not read by the app. On an iPhone, iPad or Mac the photo's text can be selected and copied (Live Text) and pasted into the box like any other.

**How it was tried.** On 2026-12-14, as a script on the household's data of 2026-12-07 (`docs/design-iterations/2026-12-14-pasted-recipes/`), with the rules above except "Not read at all", which was added afterwards for the grilled chicken thighs below.

- The 7 recipes stored as free text: all 7 were read into the layout. Two had notes after the steps read as steps (the hash browns and the sablés). One, the grilled chicken thighs, is three lines of method with no ingredient list, and reads better left as it is.
- The 29 recipes stored with their parts, each written out as a page copies it (title, a line of introduction, "Servings: …", ingredients with no heading or bullets, steps as paragraphs with no heading or numbers) and read back. The first rules got 22 ingredient lists exactly right; after two rounds, for lines with no amount and for abbreviations, all 29 ingredient lists, steps and yields came back exactly.
- On 2026-12-15, Smitten Kitchen's three-bean chili of 2014, whose page has no recipe data, so its link imports none (section 9, **Link preview**), pasted as Paula would copy it from the page. The name, the yield, all 12 ingredients and the 5 steps were read right, but "To serve: …" was read as the first step and the 7 notes under "Notes:" as more steps. The two rules marked 2026-12-15 above were added for it, and the chili is then read exactly. On the household's recipes again, nothing else changed except Pumpkin Bread, whose page's own recipe data had "Notes:" and five notes as steps: the rule now leaves them out, which the import should have done too.
- The rules were made on these same recipes, and the written-out text is tidier than a real page's, so that overstates how well they do. Before they are built they are tried on recipes pasted for real (section 13).

**Contract and schema.** No change. The reading happens on the page with the shared rules (`src/shared/pasted.ts`), and what is saved is the dish form's input as before, so the server and the fake Api need nothing. Recording what the reader does, to make it more accurate from use, is section 11's (**Learning from pasted recipes**).

### Grocery list

Added 2026-11-23 with Paula's OK (6.11). The grocery list is worked out from the plan whenever it is shown, never stored: nothing about it is in the database, and the choices it depends on (days, multipliers, ticks) are kept on the device. It reads the `recipeIngredient` lines of the dishes on the chosen days; recipes stay as they are stored (**Recipes**, above).

Each ingredient line is read into an **amount**, a **unit** and a **food**:

- **Amount**: the number the line starts with: a whole number, a decimal, a fraction ("1/2", "½"), a mixed number ("1 1/2", "1½"), or a range ("2-3", "2 to 3"), of which the larger is used, so the list never comes up short. A line with no number has no amount.
- **Unit**: the measure after the amount, in any of its usual spellings and abbreviations: teaspoon, tablespoon, cup, fluid ounce, pint, quart and gallon; millilitre and litre; ounce and pound; gram and kilogram; and units that are counted, such as clove, can, jar, package, bunch, head, stick, slice, sprig, stalk, pinch and handful. A size in brackets before a counted unit belongs to it: "1 (14-ounce) can tomatoes" is one "14-ounce can".
- **Food**: the rest of the line up to its first comma, without a leading "of", size words (large, medium, small), preparation words before it (chopped, diced, minced, sliced, grated, melted, softened…), or a closing "to taste", "for serving" or "(optional)". "1 large onion, chopped" is 1 of food "onion". Words that change what is bought (fresh, dried, red, unsalted, extra-virgin) are kept.

Lines for the same food are one line on the list. Two foods are the same when their words match, ignoring case and plurals ("onions", "onion"); "onion" and "red onion" are different foods. Their amounts are added where the units allow it:

- Units that measure the same way add up: US volume with US volume (3 teaspoons = 1 tablespoon, 16 tablespoons = 1 cup), metric volume with metric volume, ounces with pounds, grams with kilograms, and a counted unit (or no unit) with itself.
- Amounts that cannot be added are shown side by side, joined by "+": "1 lb + 2 chicken thighs". US and metric measures are not converted into each other.
- Each dish's amounts are multiplied by its multiplier (6.11) before they are added. A size in brackets is not multiplied.
- A total is shown in the largest unit that keeps it readable: cups from ¼ cup up, else tablespoons, else teaspoons; pounds from 1 lb up, else ounces; kilograms and litres from 1,000 up. US measures and counts are shown as whole numbers and eighths or thirds (⅛, ¼, ⅓, ⅜, ½, ⅝, ⅔, ¾, ⅞), rounded to the nearest but never to nothing; metric measures as whole numbers, kilograms and litres to one decimal. A stick of butter counts as 8 tablespoons. A pinch, dash or splash counts as no amount.
- A line with no amount ("Kosher salt", "olive oil for drizzling") joins a line of the same food and adds nothing to its amount; on its own it is shown as the food alone.
- A can or jar is kept apart from the loose food ("1 28-ounce can crushed tomatoes" is not added to "3 tomatoes"), and its contents are on the Pantry shelf.
- Lines that are not something to buy are left out: headings within the list ("For the crust:", any line ending in a colon), a line that starts with a bracket (the end of the line before, which some sites split in two), and water ("water", "1 cup warm water", "ice water").
- What only describes the food is dropped too: a note in brackets ("(about 1 cup)"), the same amount in other units ("½ cup/120 ml" is ½ cup), descriptions before the food even past a comma ("bone-in, skin-on chicken thighs"), and words after it that offer another food or say how it is used ("or 1 teaspoon fine salt", "such as Diamond Crystal", "for serving", "plus more for the pan"). "¼ cup plus 2 tablespoons" is added up.
- A line that cannot be read keeps its whole text as its food, so nothing on a recipe is ever dropped from the list.

Every line on the list names the dishes it comes from, in the order of the dishes on the page (6.11), each once, with how much of the food that dish needs after its multiplier, in brackets and in the same readable units as the total: "Black bean soup (2) · Hamburgers (1)", "Classic risotto (2 tbsp) · Cheesecake (½ cup)". A dish whose line has no amount ("Kosher salt") is named alone. A dish on two of the chosen days is two dishes on the list (it is cooked twice) but is named once, its two amounts added up. (Amounts per dish were added on 2026-11-23 at Paula's request.)

**Items added by hand.** Added 2026-11-23 at Paula's request. Things to buy that are in no recipe ("milk", "2 lb apples", "paper towels") are typed onto the list (6.11). Each is read like an ingredient line: into amount, unit and food, put in its shop section ("paper towels" is Other), and joined to a line of the same food from a recipe, its amount added (a hand-added "2 onions" and the recipes' 2 onions are "4 onions"). It is never multiplied, and nothing typed is left out: "water" or a line ending in a colon stays on the list as typed. A line with an item added by hand names "Added" after its dishes, with its amount in brackets like a dish ("Added (2)"). Items added by hand are kept on the device, like the ticks, and do not depend on the days chosen: they stay until removed.

**Negative amounts.** Added 2026-11-23 at Paula's request, as the way to say what is already in the house until there is a pantry (section 11). An item added by hand whose amount starts with a minus sign ("-1 onion", "−2 cups milk") takes that amount away from its line instead of adding it: the recipes' "2 onions" and a hand-added "-1 onion" are "1 onion". It takes away only from amounts measured the same way, like adding up does (a "-250 ml milk" takes nothing off "1 cup milk"); a measure whose total comes to nothing or less is left out of the line's amount. A line with a negative item and nothing left to buy stays on the list so its item can be removed, reading "Onions: none needed", shown as done and not counted among the lines to buy; it cannot be ticked. A minus sign counts only before a number: "-milk" is milk. Under the line, the item shows with its sign: "Black bean soup (1) · Hamburgers (1) · Added (−1)".

**Shop sections.** Each food is put in one section of the shop, from a fixed list of words in code, matched on the food's words from its last word back (the main word usually comes last) and longer phrases first, so "chicken stock" is Pantry rather than Meat, "red wine vinegar" is not wine, "cream cheese" is Dairy, and "eggplant" is not eggs. Dried produce is Pantry, and dried herbs are Spices. The sections, in the order the list shows them: **Produce**, **Meat and seafood**, **Dairy and eggs**, **Bakery**, **Pantry** (grains, pasta, beans, canned and jarred food, baking, oils, vinegars and sauces), **Spices and seasonings** (salt and pepper too), **Frozen**, **Drinks** (wine and beer included), and **Other** for any food the list does not know. Within a section, lines are in alphabetical order by food. The word list is expected to grow; a wrong section is fixed in code for everyone, and in the meantime a food dragged to another section on the Groceries tab (6.11) is in that section on that device from then on.

### Cooking amounts

Added 2026-11-25 with Paula's OK, for the cooking view. Since 2026-12-01 it is the dish page that shows a recipe at a multiple (6.5, 6.12). Like the grocery list, what it shows is worked out from the recipe whenever it is shown: nothing about it is stored, and recipes stay as they are (**Recipes**, above). The rules do two things with a recipe: they multiply the amounts, and they find which ingredients each step names. (The second is not shown since 2026-12-01: **Which ingredients a step names**, below.) Both were tried first on the household's own recipes (`docs/design-iterations/2026-11-24-cooking-view/`). Both are helps that can be wrong, so the page always keeps the recipe's own words, with the whole ingredient list beside them.

**Multiplying a line.** At ×1 a line is shown exactly as written. At any other multiple:

- The amount the line starts with is multiplied (after a leading word such as "about" or "scant"), and so is every later number followed by a measure, so both measures of a line follow: "½ cup/115 grams unsalted butter" doubled is "1 cup/230 grams unsalted butter", and "1 15-ounce can (1 3/4 cups) pumpkin puree" is "2 15-ounce can (3½ cups) pumpkin puree". Numbers and measures are read as the grocery list reads them (**Grocery list**). Both ends of a range are multiplied, and so is another amount offered after "or" ("1 shallot or 3 scallions" is "2 shallot or 6 scallions").
- A size is left alone: a number joined to its measure by a hyphen ("15-ounce", "½-inch pieces"), a number of inches, and a size that belongs to a can, jar, package, bottle, box or bag, however it is written ("(14 ounce) can", "28 ounce can", "1 can (28 ounces)"). So is a bracket straight after the line's count, which is the size of each ("2 (6 ounce) fillets"), and a temperature, a time or a percentage ("61 percent chocolate").
- US measures and counts are shown as whole numbers and eighths or thirds, rounded to the nearest but never to nothing, as on the grocery list; metric measures as whole numbers, with one decimal under 10. A measure's word follows its number ("1 cup" doubled is "2 cups"; an abbreviation stays as it is, "2 tbsp"). A measure is not changed into a larger one ("3 teaspoons" stays teaspoons), so the line is still recognisably the recipe's.
- The rest of the line is the recipe's own words. A counted food keeps the recipe's spelling, so "1 cinnamon stick" doubled reads "2 cinnamon stick". Accepted for now.
- A line is never half multiplied: a later number follows the multiple only when the amount the line starts with does. A line whose amount none of this reaches ("Finely grated zest from 4 large oranges", "Half of one 8-ounce onion", "Juice of 1 lemon (about 2 tablespoons)") is shown whole as the recipe gives it, and marked "as written". (The last sentence of this rule and the amount after "or" were added on 2026-11-25 while building, from the household's recipes.)
- **The amount of a line** is the number it starts with, or the range, together with its measure when one follows: "3¾ cups", "2 to 3 tablespoons", "1 can", and just "6" in "6 large eggs". A word before it ("about") is not part of it, and nor is a second measure ("1 cup" in "1 cup/230 grams butter"). It is what the dish page sets in bold in the ingredient list (6.5); the cooking view also set it in bold under a step. A line that starts with a size, or with no number, has none, and is shown plain. (Added 2026-11-26.)
- In the yield line every number is multiplied except a size: "Serves 6 to 8" doubled is "Serves 12 to 16", and "Makes 1 10-inch cheesecake" is "Makes 2 10-inch cheesecake". A yield with no number to multiply ("Makes one 9-inch pie") is marked "as written" like a line.

**Which ingredients a step names.** Not shown since 2026-12-01: "Amounts in steps" went with the cooking view (6.12), and the dish page shows the ingredient list only. Of what follows, only the mark on a step with an amount in its own words is still shown. The rest is kept in case steps show their amounts again. Each ingredient line is read for its food as the grocery list reads it, water included, since it is cooked with even though it is not bought. A food's **main word** is its last. For a food ending in a word that steps usually drop (leaves, extract, puree, cheese, powder, flakes, granules, and cuts of meat such as thighs, breasts, fillets and chops) the word before it counts too, so "thyme leaves" is found by "the thyme" and "chicken thighs" by "the chicken"; not when that word is no name for the food ("baking powder" is not found by "baking sheet"). Of a choice, either food is looked for: "cherry or grape tomatoes" is found by "the tomatoes", "milk or buttermilk" by either. Words match ignoring case and plurals.

- A step names an ingredient when it has the ingredient's main word. The ingredient's line is shown under the **first** step that names it, since that is when it is measured, and under every step that names it when its line says "divided".
- When several ingredients share a main word, the one more of whose words the step has is shown ("the bell pepper" is the bell pepper, not the black pepper); when that is a tie, the ones it names in full ("the celery" is the celery, not the celery leaves); and if it names none in full, all of them.
- The same food listed twice (butter for the crust and butter for the topping) is taken in the order of the list: the first not yet named.
- "The remaining butter", or "the rest of the butter", is not a new mention. Nor is a food's word used for something done: "butter and flour a pan", "cream the butter", "lightly oil the grates".
- Only a line with an amount is shown at a step: "Kosher salt and black pepper" never is. A line without an amount still takes its turn in the choosing, so "Olive oil, as needed" answers a step's "olive oil" and the sesame oil is not shown for it. A heading in the ingredient list is not an ingredient.
- An ingredient no step names is in the ingredient list only. On the household's 29 recipes with both ingredients and steps (2026-11-25, as built), steps named 294 of the 316 ingredient lines that have an amount, about 93%; the prototype of 2026-11-24 named about 88%.
- Where it goes wrong: a recipe that lists the same foods for several parts without headings (a pie's crust, topping and filling) can have an ingredient shown at an earlier step than the one that uses it. That is why the lines are shown under the step, where a wrong one is an extra line, and never written into the step's sentence, where it would read as fact (6.12).
- A step whose own words include an amount ("1 tablespoon of the butter") is marked when the dish is multiplied, since that amount is still the recipe's.
- These rules were tightened while building (2026-11-25) on the household's recipes, where the prototype's went wrong: either food of a choice (it had looked for the first only, and missed "cherry or grape tomatoes"), more words before whole foods (a one-word "pepper" had beaten "red bell pepper"), lines without an amount taking a turn, words used for something done, cuts of meat, and water.

### Suggestions

Added 2026-12-07 with Paula's OK. The desktop Plan's recipe box (6.1) puts first the dishes the household is most likely to cook next. Like the grocery list, they are worked out from the rows whenever they are shown and never stored: there is no new table or column.

**What they are for.** The sit-down that decides the next 3 to 7 dinners (6.1). So they answer "what could go on this week?", not "what goes on the day I picked?". They are one ranked list, not shelves (Paula): every dish gets one score, made of several kinds of reason added together, and a suggested dish shows the reason that counted most. A list in which the kinds took turns, as Discover's sources do (6.9), was offered and not chosen.

**Had.** Suggestions count a dish as **had** on every day before today that it was on the Plan, whether or not anyone rated it (Paula, 2026-12-07). **Last had** is the latest such day, and a dish with none was **never had**. Since 2026-12-22 times cooked and last cooked count those days too (**Derived values**); until then this was for suggestions only. One difference is left: a dish rated today is already cooked, while had looks only at days before today. The reason is that a dinner nobody rated was usually still eaten. On the household's data the Thanksgiving turkey, on the Plan and unrated, otherwise scored as a dish never made, and a risotto had 12 days earlier read "last made 6 weeks ago".

**The score.** A dish's score is the sum of three parts.

| Part | Points | Rule |
| --- | --- | --- |
| Never had | Up to 3 | 3 on the day the dish is added, halving every 14 days after (1.5 at two weeks, 0.75 at four). Nothing once the dish has been had. |
| Shares a food with the plan | Up to 5 | The dish and a dish planned on today or any of the next 13 days (the days Groceries can shop for, 6.11) both use a food worth matching (**Shared foods**, below). |
| Liked and rested | Up to 3 | For a dish that has been had: nothing until 14 days after it was last had, rising evenly to full at 42 days, multiplied by how well it is liked. A dish average of 3.0 or less is nothing and 5.0 is full, evenly between (4.0 is half). A dish that was had and never rated counts as 4.0. |

- Never had is the same for every dish, whether it has a recipe, a link, a cookbook page or only a name. A penalty for a dish with nothing to cook from was drafted and taken out (Paula): a dish typed in by name is one the household knows how to make, and is if anything more likely to be made than one found on a site. Holding such dishes at a steady score, instead of letting them fade, was tried too and not chosen (Paula): on the household's data they took 10 of the first 12 places, all tied.
- The numbers are a first pass, fixed in code in the shared rules. There was no history to fit them to (**How it was tried**, below).
- A shared food was worth up to 2 points until 2026-12-09, when Paula raised it to 5: fresh food that is already being bought counts for more than a dish being new or well liked. A dish with the whole of the 5 points is ahead of any dish without a shared food, whose most is 3. And one food that ten dishes use is now enough to suggest a dish with nothing else going for it (5 × 2/10 is 1.0), where at 2 points it had to be a food that four or fewer use.

**Shared foods.** A dish's ingredient lines are read for their foods as the grocery list reads them, and two foods are the same by its rule: their words match, ignoring case and plurals (**Grocery list**). A dish with no ingredient list shares nothing.

- Only foods in the Produce, Meat and seafood, and Dairy and eggs sections count (**Shop sections**): fresh food, which is bought in amounts a recipe often does not use up.
- A food that most of the household cooks with anyway is not counted: one used by more than a fifth of the household's dishes that have an ingredient list (archived ones left out), and by at least five of them. On 2026-12-07 that left out garlic, unsalted butter and eggs. So there is no list of staples to keep. (The "at least five" is there for a small collection: only four of the sample data's dishes have an ingredient list, so without it every food they use would be left out.)
- A shared food counts for more the fewer dishes use it: 2 divided by the number of those dishes that use it, so 1 when only these two do and ½ when four do. A dish's shared foods are added up, to at most 1, and that is its share of the 5 points. (Before this any match gave more than the best of the other two parts, and shared foods took 8 of the first 12 places, a chocolate cake among them for the cream it shares with a lasagna. At 5 points a food that few dishes use gives more than the best of the other two parts again, by Paula's choice; a food that many use still gives little.)
- Known to go wrong: "onion" and "red onion" are different foods, so onion is not left out as garlic is and still shows as a reason; and a shared food says nothing of how much of it is left over. Matching on a food's main word (**Cooking amounts**) was to be tried on the household's recipes when this was built, and not assumed, since it would also join "heavy cream" to "sour cream". Tried 2026-12-07 and not adopted: it does join those, and lemon, lime and orange juice, and it makes onion, cream and parmesan staples, which takes more reasons away than it mends (implementation plan section 19, **As built**).

**Which dishes are suggested.**

- Never: an archived dish; a dish on the Plan today or later (the recipe box still lists it, dimmed, with its day, 6.1); a dish had on any of the seven days before today.
- Of the rest, the dishes scoring 1.0 or more, highest first, at most 12. With equal scores, the dish added more recently is first, then by name.
- On the household's data of 2026-12-07 that was 9 dishes with nothing planned, and 16 (so the first 12) with two dishes on the week.

**The reason.** Each suggested dish shows one line, for the part that gave it the most points:

| Part | Line |
| --- | --- |
| Never had | "Added 3 days ago" ("Added today", "Added yesterday"); from 14 days on, in weeks: "Added 4 weeks ago". |
| Shares a food with the plan | "Uses fresh basil, like tonight's dinner": up to two shared foods, the one fewest dishes use first, each picked out in a heavier weight, and the day of the planned dish that shares the first of them. That day is "tonight's dinner" for today, "Wednesday's dinner" for one of the next six days, and "the dinner on Dec 16" for a later one. |
| Liked and rested | "★ 4.3 · last had 5 weeks ago", or "Last had 5 weeks ago" for a dish never rated. Under 14 days, in days. |

The line says what is true of the dish. It never shows the score or the word "recommended". It takes the place of the dish's usual line in the recipe box (its average and when it was last cooked, or "Never made"), which two of the three reasons already say.

A shared food first named the planned dish ("like Simple Lasagna"). On the household's dishes that read "Uses parmesan cheese and onion, like Simple Lasagna with Hearty Tomato-Meat Sauce", too long for one line of the box, so it names the day, which is in sight beside it (Paula, 2026-12-07, from the mockups).

**Following the plan.** Suggestions are worked out again whenever the plan changes: a dish put on a day is no longer suggested, and what the others share with it can change their order and their reasons. Picking a day in the recipe box changes nothing, since they are for the whole week.

A suggested dish that has just been put on a day holds its place in the list, so that the row under the pointer does not vanish (Paula, 2026-12-07, from the mockups). It is dimmed, its line says the day ("On Thu, Dec 10"), and its button says "Added", as any dish in the recipe box does (6.1). The others are worked out again around it straight away, and it takes one of the places shown. It leaves when the picked day is done with (Done, Escape or another day picked) or the Plan is next opened. A dish dragged onto a day while none is picked holds its place the same way, until a day is picked or the Plan is next opened. On the mocked week, adding a dish left the other eleven in the same order with the same reasons.

**What they do not know.**

- **Dinner or not.** Nothing stored says whether a dish is a dinner, a dessert or baking, so all are suggested alike: with nothing planned, three of the first eight on the household's data were a cake, overnight oats and a pie. Paula is taking how a dish is marked to a design of its own (2026-12-07); once there is a mark, it becomes one more multiplier on the score. A guess from ingredients and names was tried the same day (of 65 dishes: 18 not dinner, 16 dinner, 31 it could not tell, two wrong) and set aside for that. The page's own category is no help: one of the 36 stored recipes had one (**Recipes**, **Other properties**).
- A dish's own rhythm, what goes with what, and what suits the day: section 11.

**How it was tried.** On 2026-12-07, as a script on a copy of the household's data up to 2026-11-26: 53 dishes of its own and 17 planned dinners since 2026-11-10, beside 12 dishes and 5 rated dinners left from the sample data.

- 14 of the 17 dinners were dishes typed in at the moment of planning, and 3 were picked from the recipe box. So there was no history of choosing to fit the weights to, and whether suggestions help has to be read from use (**Checking them**, below).
- Never had and shared foods were tried on the household's own dishes. Liked and rested was not: every dish it suggested was a sample one, since none of the household's own rated dinners had rested long enough. It should be tried again on the home machine's data (section 13).
- On 2026-12-09, when a shared food went from 2 points to 5, the same copy was scored both ways on the week made up for 6.1's mockups (lasagna and salad tonight, Miso Chicken on Wednesday, the pide on Friday). The same 15 dishes scored 1.0 or more and the same 12 were suggested, the first three in the same order. Among the six that show, Crispy Chicken Thighs came up from tenth to fourth, and the ravioli (5.0, last had five weeks ago) went from fourth to eighth, behind "6 more suggested". So all six show a shared food as their reason, where at 2 points one showed when it was added and one that it was liked and rested. Heavy cream is the reason for two of the six, the orange chocolate cake among them, and Gnocchi Parisienne's line changed from "Added 3 weeks ago" to the cream.

**Checking them.** The usage log's "A dish put on a day" event (**Usage log**, below) should say when the card was a suggested one and which part gave its reason, so that how often suggestions are taken, and for which reason, can be counted and the weights set from it. Added to that event's details with suggestions (Paula's OK, 2026-12-07). How many suggested dishes were shown, and "more suggested" being pressed, are not recorded.

**Contract.** A new view, `GET /api/suggestions`, added to the contract frozen on 2026-11-10 with Paula's OK (2026-12-07). It is built with the shared rules, so the fake Api and the server cannot disagree. No schema change.

- It gives the household's date and the suggested dishes in order, at most 12. The page shows the first six and holds the rest (6.1).
- Each is the dish as the Dishes list gives it (name, cover, site icon, stats) and its reason as facts, not words: which of the three parts; for never had, the day the dish was added; for a shared food, the one or two foods and the day of the planned dish; for liked and rested, the day it was last had. The page writes the line from these, so the words can change without the contract changing.
- The score is not in it.
- The usage log's "A dish put on a day" gains which part gave a suggested dish its reason (**Checking them**, above).

### Usage log

Added 2026-12-07 at Paula's request. The household's own record of how the app is used, so that what is built next rests on what gets used, what does not, and how the main journeys go. Decided with it by Paula the same day: it is for this household, not for a wider launch; it stays on the home machine, with no outside analytics service and nothing sent anywhere (the content policy of section 9 forbids that already); it records who entered a change and on which device; and none of it is shown on the household's screens. (Since 2026-12-09 it is read on an internal page, 6.13, which is not one of them.)

**What it is for.** The questions it has to answer:

- **Rating tonight:** from opening the app to the day's dishes being rated, how long it takes, on what, and who enters whose stars.
- **Planning:** where the dishes put on days come from (the Plan's recipe box, a search, Ideas, a new dish).
- **Getting a recipe in:** by the form, a pasted link or the share sheet, and how often a link gives a recipe.
- **Shopping and cooking:** whether Groceries and the dish page are used on the day, and which of their controls.
- **Phone or computer:** which of the two each of these happens on.

**Who.** Every request the app's pages make names the person picked in "who are you?" on that device, or no one before a choice. The log keeps that person's id beside each event: this is the "entered by" record section 4 did without until now. It means "the name showing on that device", not proof, since anyone can still be anyone. A rating's event carries both people, whose row it is and who entered it. Entered-by is kept in the log only, not as a column on `feedback` or any other row: the log then has every change, not only the last, and no response the app reads changes shape.

**Device.** A device is one browser on one machine.

- **Its id.** The server gives a browser an id the first time it asks for `GET /api/bootstrap` without one, which every page load does before anything else. Only the app's own pages are given one: a request without the app's headers is not a device, or the container's health check, which asks for the same address every 30 seconds, would become thousands of them a day. The id is random and held in a cookie that the page's scripts cannot read (`HttpOnly`, `SameSite=Lax`, `Secure` over `https`), kept for 400 days and renewed on each visit. The browser sends it with every request after that, so the client's code has no part in it. A cookie set by the server was chosen over an id in `localStorage` beside the "who are you?" choice: Safari can clear what a site's scripts stored once the site goes unused for a week, which would turn a returning device into a new one.
- **Not named, not shown.** No household screen shows a device or its id and there is no field to name one (Paula, 2026-12-07). Whoever reads the log tells devices apart by what was seen: what the browser says it is, when it first appeared, and the names picked on it ("iPhone, Safari, since 3 Dec, mostly Theo").
- **Where it falls short.** The same phone's browser and its home-screen icon are two devices. Another browser, a private window, or a browser whose cookies were cleared is a new one, and the log cannot join it to the old. A browser that refuses the cookie is recorded with no device.
- **Shared devices.** Some of the household's devices are shared (Paula, 2026-12-07), and on those "entered by" is whoever picked last. Each change of name on a device is itself an event, so a device on which more than one name has been picked can be read as shared and its "entered by" trusted less.
- **Phone or computer.** Every request also says which of the app's two layouts was showing, phone or desktop. That is the layout, not the machine: a narrow window on a laptop counts as phone. What the machine is comes from what the browser says it is.

**Screen.** Every request also names the screen it was made from, as the route's pattern (`/`, `/ideas`, `/dishes/:id`), so a change is recorded with where it was made: a dish put on a day from Ideas, or from the Plan.

**What is recorded.** Two kinds of event, in one table (`usage_event`), each row saying which kind it is (`source`).

_Changes_ are recorded by the server when a request that changes something succeeds, so the log cannot disagree with the data. A change the server refuses is recorded too, as an event of its own:

| Event | What it carries |
| --- | --- |
| Dish created, edited, archived, restored or deleted; its photo set or removed | The dish. When created: whether it has a link and a recipe, and how many tags it was saved with (**Tags**; since 2026-12-10); and whether it was made from another dish (**A dish made from another**; designed 2027-01-01, not yet built). |
| Cook added, moved, reordered or removed | The cook, its dish and its date; for a move, both dates. |
| Cook made to fit a diet, or put back (designed 2027-01-01, not yet built) | The cook, its dish and its date, and the diets as fixed words (**Easy modifications**). |
| Feedback set | The cook, its dish, whose row it is, which of stars, comment and "I made it" changed, and the new stars. Never the comment's words. |
| Cook photo added or removed | The cook. |
| Day note set, moved or removed | The date, and which of the three kinds of note it is as its icon reads it (6.1). Never its words. |
| Person added, edited or removed | The person. |
| Tag added, renamed or removed (added 2026-12-10) | Its group, and whether it began as a starter tag. For a removal, how many dishes it came off. Never its name. |
| Calendar link made | Nothing more. |
| Link preview asked for | The link's host, and what came back: a recipe, a name only, or nothing. (It changes nothing, but it is how a recipe gets in.) |
| A change refused | Which change was asked for, what it was about, and the contract's error code (`not_found`, `invalid`, `conflict` or `rule`), which with the change asked for says what got in the way: `conflict` on a move is a dish already on that day. Kept so that where the app gets in the way shows, not only what worked. |

_What happens on the device_ is reported by the page to `POST /api/usage`, because the server cannot see it:

| Event | What it carries |
| --- | --- |
| A screen opened | The route's pattern and the dish, cook or date it shows. For the dish form, whether it was opened with a link in its address (the share sheet, 6.6), and whether that was the browser bookmark (since 2026-12-22). For Ideas, how many cards each shelf showed. For Groceries, how many lines the list had and how many were ticked. For the Plan, how many dinners Still to rate showed (since 2026-12-28; **Still to rate**). |
| The app shown again | That the page came back into view after a minute or more out of sight (the phone unlocked, the tab switched back to), and the screen it was on. Without it, reopening the app where it was left would leave no trace. |
| "Who are you?" picked | The person. |
| Dishes searched for, on the Plan or the Dishes list | How many were found, and since 2027-01-01 how many of those by an ingredient (**Search by ingredient**). Never the words. |
| The Dishes list filtered (added 2026-12-10) | How many courses, cuisines, methods and tags are switched on, and how many dishes were found. Never which. (Cuisines and methods since 2026-12-15. Diets were counted apart until 2026-12-22; they are tags.) |
| Cook pressed on the Plan | How many recipes it opened. |
| A dinner pressed in Still to rate (added 2026-12-28) | Its day. |
| A dish put on a day | The control that did it: a recipe box card (tapped or dragged), a search result, "Add as a new dish", or an Ideas card and its shelf. For a recipe box card that was a suggested dish, also which of the three parts gave its reason (**Suggestions**; added 2026-12-07). It carries the same action id as the cook the server then adds (**Action id**, below). |
| Groceries: days changed; a dish's multiplier changed; a line ticked or unticked; an item added by hand; a line moved to another section; ticks cleared | The multiplier and its cook. For a tick, how many lines the list has and how many are now ticked. For the rest, only that it happened: never the food or what was typed. |
| Dish page: Keep screen on switched; the multiple changed; the recipe's link opened | The dish, and the switch's or the multiple's new value. |
| Household: holidays or food days switched | Which, and on or off. |

The page sends these a few at a time, each with how long ago it happened. If sending fails they are dropped. The log never shows an error, holds up a screen or stops a change.

Events recorded before Discover was removed (2026-12-22) stay in the log as they were: new recipes hidden or shown, Discover cards opened, the Discover shelf's count, and whether a new dish's link was a Discover item's.

**Action id.** When something done on the page leads to a change (a dish put on a day from an Ideas card), the page makes a random id for it and sends it twice: with its own report, and with the request that makes the change. Both events keep it (`action_id`), so what was pressed and what it changed are joined exactly, not guessed from their times. An event with no counterpart has none.

**Version.** Every event keeps the build that recorded it (`app_version`): the page's for what the page reported, the server's for a change. It is the git commit the build was made from, set when the app is built, and `dev` when the app runs unbuilt. So use before and after a change to a screen can be compared without a list of when each change went out. (The two can differ for a while: a page left open while the server is replaced is the old build talking to the new one.)

**Time.** An event's time (`event_time`) is a whole number of microseconds since the start of 1970, UTC (Paula, 2026-12-07; the other tables keep their times as text). It is always by the server's clock: the device's is not used, as with "today".

- For a change, it is the moment the server recorded it. The server never gives two of its own events the same time (a later one is at least a microsecond on), so their order is certain.
- For what the page reported, it is the moment the batch arrived, less how long ago the page said each thing happened. The order within a batch holds, but the time is only as good as the browser's timer and the trip to the server: tens of milliseconds or more on a phone network, not microseconds.

Both dates on an event are the household's, and named so (`event_dt_local`, `plan_dt_local`; Paula, 2026-12-07). `event_dt_local` is the "today" the app was showing when the event happened, worked out from the household's time zone as it was then, so the days between it and `plan_dt_local` can be counted directly: 0 is on the day. A UTC date was considered and not stored: in the household's evening it is already tomorrow in UTC, so a dinner rated at the table would read as rated a day late, and `event_time` gives the UTC date whenever it is wanted. A rating entered after midnight counts as the next day, as it does in the app.

Each event also keeps the household's offset from UTC at that moment, in minutes (`event_utc_offset_min`; Paula, 2026-12-07). A date cannot say what time of day people rate or plan, and the database has no time zone rules to work it out afterwards; with the offset, the household's local time is `event_time` plus that many minutes, which is plain arithmetic. It is the household's offset, not the device's: someone using the app while away is still on the household's clock, as the Plan is.

**Details.** What an event may carry in `detail` is a fixed list of keys for that event and what each may hold: a number, yes or no, an id, or one of a few fixed words. (The one piece of text from outside is a link's host.) The list is part of the shared contract and is checked when an event is recorded, and a reported event carrying anything else is dropped. So "never typed text" is a rule the server enforces, not a habit.

**What is never recorded.** Anything typed: comments, notes, searches, grocery items, a dish's name or recipe (the dish row has those). Which grocery lines were ticked. The identity Cloudflare Access provides (section 9): it names an account, not a person. Reads of the calendar feed: a calendar app is not a device, and it asks many times a day.

**Keeping it.** Forever (Paula, 2026-12-07): a household makes a few thousand events a week at most, which SQLite holds for years without notice. The log is in `app.db`, so it is in every snapshot and comes back with a restore (section 9, **Backups**). A daily snapshot is taken when any row has changed, so a day on which the app was only looked at now gets one too. `pnpm db:seed --reset` wipes the log with everything else, and the seed creates none. The fake Api records nothing.

**Reading it.** On the internal usage dashboards, `/internal/dash` (6.13; Paula, 2026-12-09), which are not one of the household's screens.

**Contract and schema.** Two new tables (`device`, `usage_event`). To the contract frozen on 2026-11-10 it adds the input of `POST /api/usage`, each event's name and allowed details, and four request headers (the picked person, the layout, the screen, the action id); no view changes. The build needs one new thing: the commit it is made from, handed to it when the app is built (`deploy/README.md`). A request without the headers (the tests, a script) is recorded with none.

## 6. Screens

Five destinations: **Plan**, **Dishes**, **Ideas**, **Groceries**, **Household**, in that order. (Ideas was added on 2026-11-15, Groceries on 2026-11-23.) On desktop they are links in a top bar with the name chip on the right. On a phone they are a bottom tab bar, with the name chip in the header. Plan is the home screen at every width.

### 6.1 Plan (`/`)

Shows days starting from today. Each day is in one of three states. The table describes the phone's dish cards; the desktop draws a day's dishes as rows in one meal card (**The days**, below), with the same actions.

| Day | What each dish card shows | Actions |
| --- | --- | --- |
| Future | Thumbnail and name; "Needs details" when the dish needs them (**Needs details**, below). | "+" in the day header. Card menu: Move to another day, Remove. Clicking the card opens the dish page (6.5) at that cook. |
| Today | Thumbnail and name; the cook average once there is one, and until then "Needs details" when the dish needs them. | One **Rate** button for the day, shown when the day has at least one dish; it opens the day rating sheet directly. On desktop a **Cook** button beside it, shown when at least one of the day's dishes has a stored recipe, opens each of those dishes in its own browser tab (6.12; from 2026-11-25 to 2026-12-01 it opened the cooking view, on a phone too). "+" in the day header. Card menu as above. Clicking a card opens the dish page at that cook. |
| Past | Thumbnail, name, cook average and rating count, made by. A cook with no activity is greyed with "No feedback". | Clicking a card opens the dish page at that cook. "+" is still in the header (to log something unplanned). Card menu as above. |

There is no day-level Rate button on past days; they are for reviewing. Late ratings go through **Still to rate** (below) for the last seven days, and through the cook on its dish page (6.5) for any day.

**Still to rate.** Added 2026-12-28 (section 5, **Still to rate**); in this form since 2026-12-29. When the person picked on the device has dinners still to rate, the Plan's header has one small button beside the word "Plan", over the title, with a star and the number: "3 to rate". It is drawn short and sits in a line the header already has, so it adds no height and tonight's dinner stays where it is, on a phone and on desktop. (Beside "Earlier" there is no room on a phone: the two buttons drop to a line of their own and move the days down.) With none there is no button, and the Plan is as it was.

- **With several dinners, the button opens a short list over the page**, under the button, as a card's menu opens. One line per dinner, newest first: the day ("Yesterday", otherwise the weekday and date, "Saturday, Dec 26"), and under it the names of its dishes in the day's order (the first three, then "and 2 more"). Pressing a dinner opens that day's rating sheet (6.2), as today's Rate does: over the Plan on desktop, full-screen on a phone. There are seven at most, so all are listed. A press anywhere else, or Escape, closes the list.
- **With one dinner, the button opens that day's sheet at once.** A list of one would be a press for nothing, and one is the usual number: last night's.
- **The number falls as dinners are rated.** Coming back from the sheet with stars on any of that day's dishes, that dinner is no longer counted, and the button goes with the last one; a day rated on another device goes when the Plan is next shown. Nothing dismisses a dinner: it goes on its own once the day is more than seven days back.
- The button is the plain kind. Today's Rate stays the page's one main button.
- It is hidden in Reorder mode on a phone, with the other controls.
- It is about the picked person only. Picking another name in "who are you?" shows theirs.
- Until 2026-12-29 it was a list above the days: the heading "Still to rate" over one row per dinner, each with its own Rate button, three rows and then "N more". Paula, on seeing it: it takes too much space there. What she chose in its place is in section 5 (**Still to rate**). This form was built without a mockup too (section 13).

**Made to fit a diet.** Designed 2027-01-01, not yet built (section 5, **Easy modifications**). A dish on a day whose dinner is being made to fit a diet shows the diet beside its name, as a small label ("Vegan"), on a phone's card and on a desktop row, on past days, today and later days alike. It is not a control: the choice is made on the dish's page at that dinner (6.5).

**Needs details.** Added 2026-12-28 (section 5, **Dishes that need details**). On today and later days, a dish with no recipe text that nobody has said needs none shows "Needs details" under its name, in the quiet style of a dish's line, on a phone's card and on a desktop row. On today it gives way to the cook average once there is one. Past days never show it. It is not a control: the dish opens its page as always, which says the same and leads to the form (6.5). A dish typed on the Plan with `Add "…" as a new dish` shows it from the moment it is added.

**Day note.** A day with a note shows it first, at the top of the day above its dish cards, because it is usually the first thing to know about that day. It looks like a dish on that day (the same dark text and name size) without the photo, stars or "No feedback", so a day with only a note still reads as planned. (Until 2026-11-15 it was a muted, dashed line. Until 2026-12-08 a dish and a note were both white cards; section 8.) Its menu has Move to another day, Edit and Remove; Remove needs no confirmation. A note shows an icon before its text, so it does not look empty: a lidded food container when the note contains "leftover", a knife and fork when it says the household is dining out ("Dining out: Thai place", "Out: Thai place", "Dinner out", and the older "Eating out"; takeaway or takeout; a restaurant), and a written page for any other note ("Grandma visiting"). The icon is decoration, so screen readers skip it. (Added 2026-11-16.) A note does not count as a dish: today's Rate button still needs at least one dish. (Until 2026-11-15 the note sat under the dish cards and could not move.)

**Holidays.** Unless turned off on the Household page (6.7), every day header (and each day in the dish page's Schedule list, 6.5) names the US holiday on that date, if any: the federal holidays (New Year's Day, MLK Day, Presidents' Day, Memorial Day, Juneteenth, Independence Day, Labor Day, Columbus Day, Veterans Day, Thanksgiving, Christmas) plus days that usually change dinner (Valentine's Day, Easter, Mother's Day, Father's Day, Halloween, Christmas Eve, New Year's Eve). Each is marked on its actual date, not a weekday it is observed on. Dates are computed, so no data needs maintaining.

**Food days.** Unless turned off on the Household page (6.7), the same places also name a short, fixed list of food days, each with an emoji: 🍝 Spaghetti Day (Jan 4), 🫘 Bean Day (Jan 6), 🧀 Cheese Lover's Day (Jan 20), 🥧 Pie Day (Jan 23), 🥃 Burns Night (Jan 25), 🍕 Pizza Day (Feb 9), 🥞 Pancake Day (Shrove Tuesday, 47 days before Easter), 🍹 Margarita Day (Feb 22), 🌶️ Chili Day (4th Thursday of February), 🥧 Pi Day (Mar 14), ☘️ St. Patrick's Day (Mar 17), 🥜 PB&J Day (Apr 2), 🍺 Beer Day (Apr 7), 🥪 Grilled Cheese Day (Apr 12), 🪅 Cinco de Mayo (May 5), 🍔 Hamburger Day (May 28), 🍩 Donut Day (1st Friday of June), 🧀 Cheese Day (Jun 4), 🍣 Sushi Day (Jun 18), 🍗 Fried Chicken Day (Jul 6), 🍟 French Fry Day (Jul 13), 🥖 Bastille Day (Jul 14), 🍦 Ice Cream Day (3rd Sunday of July), 🍻 International Beer Day (1st Friday of August), 🍪 Chocolate Chip Cookie Day (Aug 4), 🍔 Cheeseburger Day (Sep 18), ☕ Coffee Day (Sep 29), 🥦 World Vegetarian Day (Oct 1), 🌮 Taco Day (Oct 4), 🌍 World Food Day (Oct 16), 🍝 Pasta Day (Oct 17), 🍝 World Pasta Day (Oct 25), 🥪 Sandwich Day (Nov 3), 🍞 Homemade Bread Day (Nov 17), 🍪 Cookie Day (Dec 4), 🍫 Brownie Day (Dec 8), 🍲 Bouillabaisse Day (Dec 14). "National" is left off the names to keep day headers short. A date can have more than one (Hamburger Day on Memorial Day in 2029, Pizza Day and Pancake Day in 2027): they are all shown, holiday first, joined by " · ". The emoji is decoration and is not read out by screen readers. The list is fixed in code, computed like the holidays, and not editable in the app.

**Desktop (wide) layout: the worktop.** The Plan is two columns: the days on the left and the **recipe box** on the right. (Until 2026-11-24 it was a grid of two Monday-to-Sunday weeks, each day a fixed-height tile: at first a column of photo cards, then from 2026-11-15 a photo mosaic over one line per dish, the "day collage". The fixed tile gave the photo first claim on the space, so on a busy day names were cut to one line and the dish menu was cut off inside the tile. What the page is for, and the three layouts mocked from that, are kept in `docs/design-iterations/2026-11-24-plan-worktop/`; the earlier tile layouts are in `docs/design-iterations/2026-11-15-plan-desktop/`.)

What the desktop Plan is for, agreed 2026-11-24. The layout follows from it:

- One person plans at a desktop; everyone else looks on a phone. So the desktop is a place to work, and the phone list is the household's "what's coming up".
- The main use is a sit-down to decide the next 3 to 7 dinners, on whatever day of the week that happens. The dishes are chosen at the page, by looking at which days are open, what is on the days either side and what was eaten in the last few days.
- The week is scanned by photo and a dish is acted on by its name, so every dish shows both, together.
- A day is usually one main dish and what goes with it, but the page does not mark which is which (**Order within a day**, below).
- On the day, tonight's dishes are opened from here to cook from (the dish page, 6.5).

**The days.** One row per day, oldest at the top: yesterday, today, and the next seven days. (One day back is enough to see what was just eaten; anything older is behind "Earlier".) "Earlier" above the rows adds the seven days before; "Show more" below adds the seven days after. The page heading gives the span ("Nov 23 – Dec 1"). The span starts from today, not from Monday, because planning happens on any day of the week; it is defined in one place, so that another pattern (calendar weeks, say) could replace it.

A row has the day on the left (weekday, date, the "Today" badge, and its holiday or food day on a line under the date), the day's contents in the middle, and "+" on the right. A row is as tall as its contents: a busy day makes only itself taller, and nothing scrolls inside a day. The day and its "+" sit at the top of the row, level with the day's first dish (or its note), and a hairline runs above every day, past days included, so that on a day with many dishes it is plain where the day starts and which dishes are its own. (Until 2026-12-26 the day and "+" were centred against the whole of the day's contents, and past days had no line between them: on a day with seven dishes the date sat beside the fourth, and Paula could not tell which dishes belonged to which day.)

- **Every day**, past, today or future, shows the day note, if any, as a line (its icon, its text, its menu), then its dishes as one **meal card**. Every dish is the same row, one under another across the card's full width, in the day's order. (Until 2026-12-08 the rows were two across, and one across only in a narrow card; Paula asked for full width.) A row has:
  - its photo (about 56×42), or its tinted initial tile when it has none, with its site badge on the corner if it has one (section 8);
  - its name in full, wrapping as needed;
  - under the name, on today and past days, the cook average, or greyed "No feedback" for a past cook with no activity;
  - its menu (Move to another day, Remove), always shown, not only when pointed at. It opens over the page, so it is never cut off by the card.
- **The menus line up.** Every dish's menu and every day note's menu, on every day, sits in one column just left of the "+" column, so the ⋯ read as one straight line down the page. Nothing goes between a menu and "+": today's Cook and Rate come before the last dish's menu, not after it. (Until 2026-12-14 today's buttons came after it, which pulled that menu about 200px left, and a note's menu sat 8px left of the dishes'.)
- Clicking a dish's photo or name opens the dish page at that cook. Rating count and "made by" are left to the dish page.
- **Today** is set off from the other days: on a white ground between two heavy rules, with its weekday and its "Today" badge in the accent colour (on a phone, where a day is a panel, the panel is outlined in the accent colour). (Until 2026-12-08 the desktop row was outlined in the accent colour too; section 8.) Its Cook and Rate buttons are at the end of its meal card, beside the last dish and before that dish's menu: side by side, or Cook above Rate where the card is narrow (under about 445px, in a window under about 1020px), so that the last dish's name keeps its room.
- **Past days** are drawn the same way, a little quieter, with the same menus and "+" (to log something unplanned).
- **A day with only a note** shows the note line. **A day with nothing** shows a dashed "Nothing planned" line; clicking it picks the day, like "+".

No dish is drawn larger than another. (A larger first dish, the day's "main", with the others as small rows under it, was mocked beside this on 2026-11-24 and left out: it needed two kinds of row and a rule about which dish is first, made ordinary one- and two-dish days taller, and shrank the other dishes' photos until they were hard to recognise. In the same mockups past days were one line each, and the span went three days back.)

**The recipe box.** The right-hand column: the dishes that could go on a day, so that choosing happens with the days in view. It stays in place while the days scroll, and scrolls inside itself. It is headed "Recipe box", with a search field under the heading.

- **Suggested dishes, first.** Added 2026-12-07. The dishes the household is most likely to cook next lead the recipe box, highest score first, at most 12 (section 5, **Suggestions**). They are for the whole sit-down, so picking a day does not change them; they change when the plan does. When no dish scores high enough there are none, and the box is as it was, under its heading "All dishes". The phone's add dialog has none: it is still a search (**Add from the day**, below). How they look was chosen by Paula on 2026-12-07 from three mocked forms (below):
  - **A ranked list of rows.** Each suggested dish is one dish row, one to a line, most likely first: the row the box uses for every dish in a narrower window (a small photo, the name in full, one line under it, and Add at the end of the row while a day is picked). The dishes after them stay cards. The form is what sets them apart, with their heading.
  - **The reason is the row's line**, in place of the dish's average and last cooked or "Never made": "Added 3 days ago", "Uses fresh basil, like tonight's dinner", "★ 4.3 · last had 5 weeks ago" (section 5, **The reason**).
  - **Six show**, then one quiet control, "6 more suggested" (with the number left), which shows the rest; they stay shown until the Plan is left. With six or fewer there is no control. Twelve rows filled the box in a 1440×900 window and put every other dish below its fold; with six the first cards are in sight, and on the mocked week the six held back were the weakest.
  - **Headings.** "Suggested", with "For the week ahead" beside it; then "Other dishes", with "Newest first".
  - **A dish just added holds its place**, dimmed, with its day and "Added" (section 5, **Following the plan**).
  - **Left out:** the same cards four across with the reason as their line (a shared-food reason ran four to six lines in a card's 104px, and only a heading told them from the rest), and rows two across (all twelve fit, but with a day picked the Add button left about 70px for a name).
  - **In a narrower window** (under about 1200px, where every dish in the box is a row already): the suggested dishes are the same rows, first under their heading, six and then "N more suggested", so they differ from the rest only by their heading and their line. While browsing, a reason wraps as it needs. **With a day picked, a suggested row's reason is kept to one line and cut short with an ellipsis** ("Uses fresh basil, li…"). Decided by Paula on 2026-12-08 from the built screen at 1024×768: Add at the end of the row leaves the words about 110px, so a reason ran to three lines there and three rows filled the box. The whole reason is still in the page for a screen reader. Nothing else changes: the name wraps as it did, browsing at this width keeps the wrapping reason, and from 1200px a reason is never cut. This form was built without a mockup; its pictures are `built-1024-*.png` in `docs/design-iterations/2026-12-07-suggested-dishes-built/`.
  - Mockups, on the household's dishes with a made-up week: `docs/design-iterations/2026-12-07-suggested-dishes/` (`b-rows-six-day-words.jpg` is the chosen form, `b-rows-added.jpg` a dish just added).
- **Other dishes.** After the suggested dishes, under the heading "Other dishes" ("All dishes" when none are suggested), every other dish that is not archived, newest added first (the Dishes list's default order, 6.4): a dish added lately is usually one meant to be cooked soon. (Until 2026-12-07 this was the whole list.) A dish already on a day from today onward says which ("On Thu, Nov 26") and is dimmed; it can still go on another day.
- **Cards, in a wide window.** From about 1200px wide, each dish is the kit dish card: cover photo or placeholder tile, the name in full, and a line with its dish average and last cooked, or "Never made". Four across in a 1440px window.
- **A list, in a narrower window.** Between the switch from the phone layout (about 900px) and about 1200px, the recipe box is narrower (about a third of the window) and each dish is one row, like the rows on the days: a small photo (about 56×42), the name in full, the same line under it, and, while a day is picked, Add at the end of the row. About eight dishes show at once in a 1024×768 window, against four or five as cards. The days are narrower too; their dishes are one across as at every width, so each name has the card's width, and today's buttons stay at the end of the last row. (Until 2026-12-08 the dishes were two across here. In the narrowest desktop windows, under about 1020px, where a meal card is narrower than about 445px, that left a name 50 to 100px and broke words in the middle, "Mashe / d potato / es", so from 2026-11-25 they were one across there alone.) (Cards two across, and a drawer opening over the days, were mocked beside the list on 2026-11-24 and left out: the cards showed half as many dishes, and the drawer covered half the days while choosing.) Mockup: `n1024-list.jpg`.
- **No shelves to start with.** The mockups drew the Ideas shelves (6.9) above the list; they were left out on 2026-11-24 because they are still thin, with too few dishes and ratings behind them. They can be added above the list once they have more on them. (Since 2026-12-07 the suggested dishes, above, do that job as one ranked list, which Paula chose over shelves here. The Ideas shelves stay on the Ideas tab as they are.)
- **Clicking a card opens its dish page** (6.5), always. No click on a card changes the plan.
- **Search** replaces the list, suggested dishes included, with results, by the rules of **Add from the day**, below: names containing the text, those starting with it first, then most recently cooked; archived dishes last, marked "Archived". A dish found by an ingredient has that ingredient as its line, in place of its average and when it was last made; one already planned shows the day it is on, then the ingredient.

**Picking a day.** Nothing is being added to until a day is picked. "+" on a day picks it: the day is outlined, and the recipe box's heading becomes "Adding to Saturday, Nov 28" with a **Done** button. While a day is picked the recipe box does what the phone's add dialog does (**Add from the day**, below), in place, with the days still in view:

- Each card gets an **Add** button, which puts the dish last on the picked day. The button then reads **Added** with a check mark, filled in the accent colour like Scheduled on Ideas, and does nothing more; a dish comes off a day from its menu on the day. A dish that was already on the day shows Added too. Adding an archived dish restores it.
- Under the search field are "On this day" and the "Not cooking?" row, exactly as in the dialog. In search results the last row is `+ Add "<text>" as a new dish`, and Enter adds the first result and clears the field.
- The day stays picked after adding, for the next dish. Done or Escape ends it; "+" on another day moves it there. Opening a dish page and coming back leaves the day picked.

On desktop this replaces the add dialog; the phone keeps it. A day note's Edit picks its day with the note field open.

**Dragging from the recipe box.** A card can be dragged onto any day at any time, whether or not a day is picked. It lands where the line shows, by the rules of **Drag to move and reorder (desktop)**, below.

Agreed layout. The mockups are `a-worktop.jpg` (nothing picked) and `a-worktop-picked.jpg` (Saturday picked) in `docs/design-iterations/2026-11-24-plan-worktop/`.

```
 Plan | Dishes | Ideas | Groceries | Household                            (Paula)
 PLAN                                             +- RECIPE BOX ---------------+
 Nov 23 - Dec 1                       < Earlier   | [ Search your dishes     ] |
 Mon 23  +-----------------------------------+    |                            |
         |[] Bean soup    : [] Sausages     :| +  | All dishes   Newest first  |
         +-----------------------------------+    |  +------+ +------+ +------+|
 Tue 24  +-----------------------------------+    |  |photo | |photo | |photo ||
 TODAY   |[] Tuna melts   :            [Rate]| +  |  +------+ +------+ +------+|
         +-----------------------------------+    |  Tahini   Sour-    Cucumber|
 Wed 25  (out) Dining out: order pizza     :  +   |  cake     dough    salad   |
 Thu 26  +-----------------------------------+    |  Never    Made 1x  * 4.0   |
 Thanks- |[] Roast turkey : [] Cranberry    :| +  |  made     Nov 17   Nov 16  |
 giving  |[] Dressing     : [] Gratin       :|    |                            |
         |[] Apple pie    :                  |    |  +------+ +------+ +------+|
         +-----------------------------------+    |  |photo | |photo | |photo ||
 Fri 27  +-----------------------------------+    |  +------+ +------+ +------+|
         |[] Lamb Pide    : [] Pumpkin Bread:| +  |  Chicken  Bean     Apple   |
         +-----------------------------------+    |  and rice Rice     pie     |
 Sat 28  - - - - Nothing planned - - - - -    +   |  * 3.0    Never    On Thu, |
 Sun 29  (out) Dining out: empanadas       :  +   |  Nov 16   made     Nov 26  |
 Mon 30  - - - - Nothing planned - - - - -    +   |  ...                       |
                    Show more >                   +----------------------------+

 ([] is a small photo, : is a dish's menu)

 After "+" on Sat 28, the recipe box becomes:
   +- ADDING TO ----------------------+
   | Saturday, Nov 28          [Done] |
   | [ Search your dishes           ] |
   | On this day: Bean Rice           |
   | Not cooking?  [Leftovers]        |
   |   [Dining out]  [Add a note]     |
   |  +------+  +------+  +------+    |
   |  |photo |  |photo |  |photo |    |
   |  +------+  +------+  +------+    |
   |  Tahini    Sour-     Bean        |
   |  cake      dough     Rice        |
   |  [+ Add]   [+ Add]   [Added]     |
   +----------------------------------+
```

The wireframe is the wide window. In a narrower one the recipe box is a list (**The recipe box**, above). It was drawn before the suggested dishes (2026-12-07), which come first as a list of rows, with the other dishes as cards after them.

**Phone (narrow) layout**: the days as a vertical list, today first, each with its cards and the "+" in its header. "Earlier" is at the top, "Show more" at the bottom. This is also where the rest of the household sees what is coming up.

The switch between layouts starts at about 900px wide and is tuned in the mockups.

**Add from the day.** Every day has a "+" button (in its header on a phone, after the "Today" badge on today; at the end of its row on desktop). On desktop it picks the day for the recipe box (**Picking a day**, above), which then follows the rules below. On a phone, tapping it opens a search dialog for that day, titled with the day, so the list does not shift and there is room for more results. The dialog sits near the top of the screen at every width, so the field stays still as results appear. Under the results it lists what is already on that day ("On this day: Burgers", or "Nothing planned yet"). (Until 2026-11-11 the search opened inline under the day's header; it moved to a dialog because the days jumped around and few results fit in a column.)

- Results are dishes whose name contains the text, ignoring case. Names starting with the text come first, then most recently cooked. Since 2026-12-10 a dish is also found by its tags and details (section 5, **Tags**, Finding dishes): "chicken" finds a dish tagged Chicken whatever it is called. Those come after the dishes found by name. Since 2027-01-01 a dish is found by its ingredients too (section 5, **Search by ingredient**): "cheddar" finds Mac and cheese. Those come after the dishes found by a tag or detail.
- Each result shows thumbnail, name, dish average and last cooked ("4.6 · 3 weeks ago", or "never cooked"). A dish found by an ingredient shows that ingredient instead, with the food picked out ("12 ounces **cheddar**"; two as "1 pound **chicken thighs**, 5 ounces **spinach**"), so the line says why a dish whose name does not have the word came up. An archived one keeps "Archived" before it, and a dish already on the day says so, as before.
- Archived dishes (section 5) come after all the others, with "Archived" on their line. Picking one restores it and adds it to the day.
- The last row is `+ Add "<text>" as a new dish`, hidden when a dish with exactly that name exists. It creates the dish with only a name and adds it to the day; details are filled in later on the dish page.
- A dish already on that day is listed but disabled ("already on this day").
- Enter picks the first result. After adding, the dialog stays open with the field cleared for another dish, and the new dish joins "On this day". Done, Escape or a tap outside the dialog closes it.
- Under "On this day" is a **Not cooking?** row with two quick picks, "Leftovers" and "Dining out", and "Add a note" for anything else (a special day too). A quick pick sets the day's note to that text at once, then offers an optional detail in a field under it: "Leftovers of what?" (for example "Lasagna") or "Where?" (for example "Thai place"), with an Add button. Adding one makes the note "Leftovers: Lasagna" or "Dining out: Thai place"; leaving the field empty keeps the note as picked. The field is offered only right after the quick pick; later, the note's Edit changes the whole text. (The detail was added, and "Eating out" renamed "Dining out", on 2026-11-17.) "Add a note" opens a single text field in the dialog (prefilled with the current note, if any) with Save and Cancel. When the day already has a note, the row shows it with Edit and Remove instead of the quick picks, and "On this day" lists it after the dishes. A day note's Edit (on the Plan) opens this dialog with the note field already open.

```
   +- Add a dish to Friday, Nov 13 ----+
   | [                               ] |
   |  ...results...                    |
   | On this day: Nothing planned yet  |
   | Not cooking?  [Leftovers]         |
   |   [Dining out]  [Add a note]      |
   |                            [Done] |
   +-----------------------------------+

 after tapping [Leftovers]:
   | Not cooking?                      |
   | Leftovers          [Edit][Remove] |
   | Leftovers of what? (optional)     |
   | [ Lasagna                ] [Add]  |
```

**Order within a day.** A day's dishes are in an order the household chooses. By default it is the order they were added, the first added at the top, so a new dish joins at the bottom. The same order is used everywhere the day's dishes are listed: the Plan, "On this day" in the add dialog, the dish page's Schedule list and the day rating sheet. The day note is not part of the order; it is always first. A day is usually one main dish and what goes with it. Putting the main first keeps each day's first photo the one to scan the week by, but that is a habit, not a rule: nothing is stored about it and no dish is drawn differently. (A larger "main" was mocked and left out on 2026-11-24; **The days**, above.)

**Drag to move and reorder (desktop).** A dish is dragged by its row in the meal card: within its day to reorder it, or onto another day to move it there. While dragging, a line shows where it will land, in its own day or another one; dropped on a day but not between its dishes, it goes last. Days it can go to are outlined and days it can't are dimmed: the dish is already there, or it has feedback and the day is in the future. Dropping moves it at once to the place shown; if the move is refused, the dish goes back and the reason is shown above the days. Reordering within a day is never refused. A day note can be dragged onto another day too (dimmed when that day already has a note) and stays first there. A card dragged from the recipe box lands the same way. Dishes move one at a time. There is no moving a whole day's dinner at once, and nothing is swapped or bumped, so a drop only ever does what the line shows. (Moving a meal as one, by swapping the two days or by setting the bumped meal aside, was considered on 2026-11-24 and left out: a change of plan is often a chain of moves, and both were harder to predict than a few more drags. Until 2026-11-15 dishes were always in the order added; from then until 2026-11-24 they were dragged by their line in the day tile.)

**Press and hold to move and reorder (phone).** In the day list, pressing and holding a dish card for about half a second lifts it: it follows the finger and can be dragged within its day or onto another day in the same touch, with the same line, outlines, dimming and rules as on desktop. Holding it near the top or bottom of the screen scrolls the list. A finger that moves before the card lifts is scrolling, and a quick tap still opens the dish. Letting go leaves the Plan in **Reorder mode**:

- Each card shows a ≡ handle in place of its menu; dragging the handle moves the card at once, and the rest of the card scrolls the page.
- Tapping a card opens nothing. The cards hide their meta line, and "+", Rate, "Earlier" and "Show more" are hidden.
- A bar over the bottom tabs says "Reordering" with **Done**, the way out of the mode.

Day notes are not dragged on a phone; they move with "Move to another day" in their menu. Outside Reorder mode moving stays in the menu too ("Move to another day" opens a date picker, for a dish or a note).

**Move and remove.** "Move to another day" opens a date picker; the dish goes last on that day. A cook with activity cannot be moved to a future date. A move is refused if the dish is already on the target day. Remove follows section 7.

### 6.2 Day rating sheet (`/days/:date/rate`)

The only place ratings are edited. Available for today and past dates. One scrolling page with a section per dish on that day, in the day's order (6.1):

```
Tonight - Tue Nov 10          [Done]
------------------------------------
BLACK BEAN SOUP           [+ photo]
 Penny (you)   * * * * .   [x] made it
  [ add a comment...             ]
 Theo          * * * * *
 Hana          . . . . .
------------------------------------
TOMATO GALETTE            [+ photo]
 Penny (you)   . . . . .   [ ] made it
  [ add a comment...             ]
 Theo          . . . . .
 Hana          . . . . .
------------------------------------
CHEESECAKE                [+ photo]
 ...
```

- Every household member has a row in every section. The person chosen in "who are you?" is first and expanded, showing the comment field and "I made it".
- Other rows show name and stars. Tapping a name expands that row to the same comment field and "I made it", so a parent can enter everything for a child.
- Tapping a star sets the rating and saves immediately. Tapping the current star again clears it.
- Comments save when the field loses focus or after a short pause in typing. "I made it" saves on tap. A small "Saved" mark confirms each save. There is no Save button and no unsaved state.
- "+ photo" opens the camera or photo library; added photos appear as thumbnails in the section, each removable.
- "Done" returns to wherever the sheet was opened from.
- Opened from Still to rate (6.1), it is that past day's sheet like any other, and Done returns to the Plan, where that dinner is no longer counted if the person now has stars on that day.
- For a past date the header shows the date instead of "Tonight".
- On desktop the sheet opens as a large modal over the page it was opened from (the Plan or a dish page): the same single column at a comfortable reading width, scrolling inside the modal with its header (title, "Saved", Done) kept at the top. Done, Escape or a click outside closes it, back to that page as it was. The address is still `/days/:date/rate`; opened directly (a fresh tab or a shared link) it is a page of its own. (Until 2026-11-11 it was always a page of its own.)
- On a phone it is full-screen, a page of its own.
- Stars are large enough for a child's thumb (about 40px each on a phone).

### 6.3 Cook summary (merged into the dish page)

Until 2026-11-14 each cook had a read-only page of its own at `/cooks/:id`, and today's and past Plan cards opened it. It was merged into the dish page (6.5): a card on the Plan should be one click from the recipe, and tonight's cook, before anyone has rated it, was an empty page. `/cooks/:id` still works and redirects to the dish page at that cook.

What the summary held now lives on the dish page: the cook's date, photos, average and number of ratings, made by, one line per person who left feedback, the **Rate** / **Edit ratings** button and the Move / Remove menu.

### 6.4 Dishes (`/dishes`)

A searchable list of all dishes: cover photo, name, dish average, times cooked, last cooked. Search is by name and, since 2026-12-10, by tag and detail (section 5, **Tags**, Finding dishes). Since 2027-01-01 it is by ingredient too (section 5, **Search by ingredient**): a dish found by an ingredient keeps its average, times cooked and last cooked, and shows the ingredient after them, with the food picked out. Sort by most recently added (newest dish first, the default), name, highest average, or most recently cooked. A "New dish" button.

**Filter** (added 2026-12-10). On 2026-12-15, at Paula's request, it gained picking by typing, the row of what is on, and cuisines and methods, so that several tags can be picked together ("Vegan" with "Italian"). What counts as a tag here, and how they combine, is in section 5 (**Tags**, Finding dishes). Under the search field and the sort:

- **Offered while typing.** When the text in the search field could mean a tag, a row named "Tags" appears under the field with those it could mean, each a switch. Pressing one switches it on and empties the search field, ready for the next. Meanwhile the list goes on searching by the text, as before.
- **What is on.** A row named "Showing only" with the tags switched on, each a switch that turns it off, and Clear. It shows only when something is on.
- **The whole list.** One line, "Filter", which says how many are on ("Filter  2 on"). It opens to Course, Cuisine, Method, then the six groups of tags, each a row of switches. A tag shows how many dishes it finds, and one that would find none is left out. (Diets were a row of their own until 2026-12-22; they are the Diet group.)

**Include easy modifications** (designed 2027-01-01, not yet built; section 5, **Easy modifications**). When a diet is switched on, the filter has a check, "Include easy modifications", off to start. Checked, the list also shows the dishes that an easy change would make fit, each saying so under its name: "Can be vegan: use margarine for the butter". It is kept in the address with the rest. With no diet on, it is not shown.

Search, sort and filter work together, and all three are kept in the address. A filter that finds nothing says so and offers Clear. The Archived view has no filter.

**Needs details** (added 2026-12-28; section 5, **Dishes that need details**). When any dish needs details, the line that counts the list says so, as a link: "65 dishes · 7 need details". It opens the same list showing only those dishes (`/dishes?needs=details`), titled "Needs details", with a line under the title saying what they are and what to do ("Dishes with no recipe yet. Add one from a dish's Edit, or say there that it needs none."), the same search and sort, no filter, and a link back to all dishes. Each dish opens its page as usual. The count is of every unarchived dish that needs details, whatever is searched for or filtered. When none is left the view says so. This form was built without a mockup (section 13).

Archived dishes (section 5) are not in the list. When there are any, a link under the list, "Archived dishes (3)", opens the same list showing only them (`/dishes?archived=1`), with the same search and sort and a link back to all dishes.

### 6.5 Dish page (`/dishes/:id`)

Read-only. Since 2026-12-01 it is also where a dish is cooked from (6.12), so it is the one place a recipe is read: when choosing, when getting ahead, and at the stove.

- Name. It is also the browser tab's title, so that a row of tabs reads as the dinner (6.12).
- Cover photo.
- Notes, shown as written (line breaks kept), above the recipe.
- **Recipe**, set out for reading while cooking, in the sizes the cooking view had: the yield line; then "Ingredients" as a list with one ingredient per ruled line (two columns where there is room), in 18px with each line's amount in bold ("**3¾ cups** chopped yellow onion"; section 5, **Cooking amounts**); then "Steps" numbered straight through, in 20px on desktop and 18px on a phone, with space between steps and step sections ("Crust", "Filling") as small headings. The content and order are those of the text layout in section 6.6. A free-text recipe is shown exactly as written. (Until 2026-11-12 a structured recipe was shown as that plain text; until 2026-12-01 the recipe was in the page's ordinary text size, with no amount in bold.)
- **A multiple**, when the recipe has an ingredient list: the − / + control of the Groceries list without Skip (×½, ×1, ×1½, ×2, ×3, ×4). It sits on the yield line, after the yield, since the yield is the first thing it changes ("Serves 9 to 12  − ×1½ +"). A recipe with no yield line has the word "Amounts" there in its place, with the control after it, so the multiple is in the same spot on every recipe. (Chosen by Paula on 2026-12-01 over the Ingredients heading for a recipe without a yield. All 29 of the household's recipes with an ingredient list had a yield that day.) Every ingredient line and the yield line follow it by the rules of section 5, **Cooking amounts** ("Serves 6" is "Serves 12" at ×2); at ×1 everything is exactly as written. Whenever the dish is multiplied, a line under the heading says what a multiple does not change (numbers written into a step's own words, pan sizes, temperatures and times), and a step with an amount in its own words is marked. Which multiple it is, and where it is kept, is in 6.12. A free-text recipe has no multiple.
- **Keep screen on:** a switch among the page's buttons, first in their row, on a page with a stored recipe. It starts off, so looking a dish over does not keep the screen lit; pressed, the screen stays on while the page is in front (6.12).
- **This cook**, when the page was opened from a cook (a Plan card, the Plan's Cook button, another cook's date on this page, or an old `/cooks/:id` link; the address is `/dishes/:id?cook=<cook id>`).
  - Today or past: the date ("Tonight · Saturday, Nov 14, 2026" for today), the cook average and number of ratings ("No ratings yet" if there is other activity but no stars, "No feedback yet" with none), made by, one line per person who left feedback (name, stars, "made it", comment), photo thumbnails that open full size, a prominent **Rate** button if the current person has no stars on this cook, otherwise **Edit ratings**, opening the day rating sheet scrolled to this dish, and a menu: Move to another day, Remove.
  - Future: "Planned" with the date and the same menu. Nothing to rate yet.
  - Removing the cook leaves the dish page without it. A cook that no longer exists shows nothing.
- **Last time:** the most recent counted cook other than the one the page was opened from, in full: its date (which opens the page at that cook), cook average, made by, one line per person who left feedback with the whole comment, photo thumbnails, and its own Rate / Edit ratings button and Move / Remove menu. This is where "came out dry" and "Made 1.5x in the large white dish" are read before the next attempt, so it comes before the recipe. When there is no such cook, a page opened from a cook that has no feedback yet (tonight's, or one to come) says "First time making this" in its place; one opened from a cook that has feedback shows nothing here, since that cook is the first time.
- **Which of the two comes first.** This cook, when it has any feedback (a past day, or today once someone has rated). When it has none (a future day, or today before anyone has rated), Last time comes first and This cook is one line under it: the date, "No feedback yet" or "Planned", the Rate button on today, and the menu.
- Headline: dish average, "cooked 6×", "last cooked Oct 20, 2026". A never-cooked dish says so.
- Per-person averages: "Penny 4.5 · Theo 5.0 · Hana 2.3".
- Source: link (opens in a new tab), cookbook title and page. A link whose site has an icon (section 5, **Site icons**) shows that icon in place of the generic link icon in front of it.
- **Based on and Variations** (designed 2027-01-01, not yet built; section 5, **A dish made from another**). A dish made from another says so first in Source: the app's logo, then "Based on" and that dish's name, which opens its page. The link and cookbook it carried follow as usual, the link with its own site's icon. A dish that others were made from has a line after Source, "Variations", with their names, each opening its page. An archived dish in either line is marked "Archived". Both are read-only, like the rest of the page.
- **Details** (added 2026-12-07; placed 2026-12-09): the dish's details that have a value, stored or worked out (section 5, **Dish details**). A detail with no value shows nothing. Read-only here, like the rest of the page. Each sits where it is used:
  - **What the dish is**, in small capitals above its name, as the page's other labels are: course, then cuisines and methods ("MAIN · ITALIAN · SHEET PAN"). It is the first thing to know when choosing. (A diet was here until 2026-12-22; it is among the dish's tags, below.) Each word is a link to the Dishes list showing the dishes that share it (added 2026-12-15; section 5, **Tags**, Finding dishes).
  - **The description**, under the name and above the notes and the recipe, as the line that introduces the dish.
  - **The times**, on the recipe's yield line after the multiple ("Serves 4  − ×1 +  40 min · 10 min hands-on"), since servings and time are read together when deciding whether tonight is the night. A multiple does not change them. A recipe with no yield line shows them in its place; a dish with times and no recipe text shows them as a line of their own above the notes.
  - **The author**, in Source, after the link and the cookbook ("By A. Cook").
  - So there is no Details section. (From 2026-12-07 to 2026-12-09 there was one, after the numbers: a first placement. Paula asked for sensible places on 2026-12-09 and left the choice open; these are that choice, made without mockups.)
- **Can be, and Make it** (designed 2027-01-01, not yet built; section 5, **Easy modifications**).
  - Under the tags, one line for each diet an easy change would make the dish fit: "Can be vegan: use margarine for the butter". Read-only, and always there while the recipe allows it.
  - On a page opened at a dinner, This cook offers that choice for the dinner: **Make it vegan**, one for each diet the dish can be. Chosen, it reads "Making it vegan" (or "Made vegan" on a past day) with a way to put it back, and each ingredient line involved says the change beside the recipe's own words: "use dairy-free margarine", "leave out", "check it is gluten-free". A line under the Ingredients heading says the steps are the recipe's own and may still name the food that was swapped.
  - Last time and Earlier say "Made vegan" beside the date of a dinner that was.
  - A page not opened at a dinner shows the line only: there is no dinner to make differently.
- **Tags** (added 2026-12-10): the dish's tags, in the groups' order, as a row of small labels under the description, above the notes and the recipe (section 5, **Tags**). They are read with what the dish is when choosing. Each is a link to the Dishes list showing the dishes with that tag (added 2026-12-15); a dish's tags are changed only on the form. A dish with none shows nothing.
- **Earlier:** the other counted cooks, newest first, without This cook and Last time. Each shows date, cook average ("No feedback yet" for one nobody rated, here and in Last time), made by, one line per person who left feedback, and photo thumbnails, with its own Rate / Edit ratings button and Move / Remove menu; its date opens the page at that cook. A dish that has never been cooked says here that each time it is cooked and rated, what everyone thought will show up. (Until 2026-12-01 this was "History" and held every counted cook, the most recent included.)
- **Layout.** On desktop a dish with a recipe gives the recipe the wider, left column, under the notes. The right column holds the photo, then This cook and Last time, and stays in view while the recipe scrolls, so that what was said last time can be read beside any step. The headline, the per-person averages, the source and Earlier follow under both columns. A dish without a recipe keeps the photo on the left, with the rest on the right in the same order. On a phone the order is photo, This cook and Last time, notes and recipe, headline and per-person averages, source, Earlier. (Until 2026-12-01 the headline, the averages, the source and the whole history were in the right column, and on a phone the headline and averages came before the recipe and the history after it. They moved below the recipe to bring Last time up beside it. That the numbers are now a long way down a phone's page is one of the things this form leaves unsolved: 6.12, **Standing**.)
- **Needs details** (added 2026-12-28; section 5, **Dishes that need details**): a dish that needs details says so where its recipe would be, after the notes: "No recipe yet", with one line on what a recipe gives (a grocery list, diets, amounts to cook from) and an **Add details** button that opens the dish's form. The line also says that a dish that needs no recipe can be marked so there. A dish marked No recipe needed, and an archived one, show nothing.
- An archived dish (section 5) says "Archived" under its name, with a **Restore** button; there is no Schedule button until it is restored. Restore needs no confirmation.
- An **Edit** button.
- A **New dish** button, so the next dish can be added without going back to the Dishes list.
- A **Schedule** button to put the dish on an upcoming day without going to the Plan. It opens a list of the next 14 days (today first), each showing what is already planned, including its day note ("Dining out"), so a dish is not scheduled on a night out by mistake. Tapping a day adds the dish there; days that already have it are shown but not tappable. "Pick another date" offers a date field for anything further out. After adding, the page confirms the day ("Added to Thu, Nov 12") with a link to the Plan. The same rules as adding from the Plan apply (section 7).
- There is no Cook button: the page is where cooking happens. (From 2026-11-25 to 2026-12-01 a Cook button here opened the cooking view.)
- **Where the controls are.** The page's buttons are one row: Keep screen on, Schedule, Edit, New dish. They are beside the title where there is room and under it otherwise. The Recipe heading has no controls; the multiple is on the yield line under it. So each control is by what it changes: the screen and the dish by the title, the amounts by the yield. (Chosen by Paula on 2026-12-01 from three placements, after the first drawing had the page's buttons in one row and the multiple and Keep screen on in a second, on the Recipe heading. Boards H1, H2 and H3 in `docs/design-iterations/2026-11-30-dish-page-cooking/`; this is H3. On a phone the four buttons wrap to two rows.)
- Nothing on the page is for the day's other dishes. They are the browser's other tabs on a laptop, and behind the Plan tab on a phone (6.12).

### 6.6 Dish form (`/dishes/new`, `/dishes/:id/edit`)

Fields: name (required), link, cookbook title, page, recipe, notes, photo (upload, replace, remove). Save and Cancel.

**Details.** Added 2026-12-07; placed 2026-12-09. The form also has the dish's seven details (section 5, **Dish details**), all optional. A pasted link fills them from the page like the name, photo and recipe, by the same keep-what-you-chose rule. Course, cuisine and method show what the app works out as a suggestion, which is stored only if the person changes it. They are under one line, "Details", so that a dish typed in by name is still a short form. The line comes after the cookbook and before the photo: with the rest of what says what the dish is and where it came from, and close enough to the name that what the app worked out shows as the name is typed ("Details  Side"). It shows them in brief ("Side · Italian · 40 min") and opens to the fields, in the order the dish page shows them: course, a list with None; cuisine and method, text, several divided by commas; description; the two times, text ("45 min", "1 hr 30 min", "1:30", or a number of minutes), and one that cannot be read is refused at its field when the dish is saved; then author. The line under the link says when a page gave details ("Imported the title, photo, recipe and details"). (Until 2026-12-09 the line was last, after Notes. Until 2026-12-22 it also had three switches for diets, which are now among the Tags line's switches.)

**Tags.** Added 2026-12-10 (section 5, **Tags**). One line, "Tags", under the Details line and before the photo, which shows the dish's tags in brief ("Tags  Chicken · Soup or stew · Quick") and opens to the six groups, each a row of switches for the household's tags in that group. On a new dish the switches start as the app would set them and follow the name, the recipe and the times as they are filled in; a switch the person has pressed stays as they left it. On a dish being edited they show what the dish has, and nothing changes them but the person. **Save and add another** starts the next dish's tags afresh.

**Suggested tag changes.** Designed 2027-01-01, not yet built (section 5, **Tags**, Suggested changes). On a dish being edited, when the name, recipe or times in the form would change what the app tags the dish with, a line under the Tags line lists the changes, in sight without opening Tags: "Suggested: add Beef · take off Lamb". Each is a switch, off until pressed, and pressing it sets that tag's switch among the groups. A diet is not a suggestion: the form sets the dish's diet switches to match the recipe and says so in the same line, "Diets changed to match the recipe: Vegan taken off, Vegetarian added", each with a way to put it back. The Tags line's brief shows the tags as they will be saved. The line goes when there is nothing to suggest. (Where it sits and its words were written without a drawing: section 13.)

**Save as a new dish.** Designed 2027-01-01, not yet built (section 5, **A dish made from another**). The Edit form of a saved dish has a second way to save, beside Save: **Save as a new dish**. It saves what the form holds as a new dish and opens that dish's page; the dish that was being edited is unchanged. The name has to be changed first: left as it was, the save is refused at the name field, which says a new dish needs a name of its own. Under the button, one line says what it does: "Keeps this dish as it was. The new dish starts with no ratings." A new dish's form has no such button.

**Adding several dishes.** A new dish's form also has **Save and add another**, for entering a batch (a run of links, or dishes from one cookbook). It saves the dish like Save, then shows an empty form for the next one instead of the dish page: the cookbook title is kept, everything else is cleared, and a note names the dish just added with a link to its page. Cancel leaves the form as usual; dishes already added stay added. Editing a dish has no such button.

When a link is pasted (or typed and the field left), the app immediately asks the server for the page's preview (see "Link preview" in section 9) and imports it without asking: the dish's name on the page becomes the name, the page image becomes the photo, and the page's recipe, when it has one, becomes the recipe text. All three stay editable: the name and recipe can be changed and the photo removed or replaced before saving. The import never overwrites what the person chose: a name they typed, recipe text they typed (or the dish's existing recipe text), a photo they uploaded, or the dish's existing photo are kept. A name, photo or recipe that came from an earlier link is replaced by the new link's; if the new link has no recipe, recipe text from the earlier link is cleared. While the lookup runs, the link field says so. A failed fetch is silent, and a page without a recipe simply leaves the field alone. The page's other recipe properties (section 5, **Recipes**) travel with its recipe text: kept, replaced or cleared whenever it is.

**Re-fetch recipe.** Added 2026-12-25 at Paula's request. When a dish that is already saved is edited and its link is a web address, a button beside the link, **Re-fetch recipe**, reads the page again and puts its recipe in the recipe box, over what is there. It is for a recipe whose page has changed, one that was edited and is wanted back, and dishes saved before an import could read as much as it does now (their headings, section 5, **Parts of a recipe**).

- It is the one import that replaces recipe text the dish already has, so it happens only when the button is pressed. What it puts in the box is then the dish's own text, so changing the link afterwards does not replace or clear it. Nothing is stored until Save, and a line under the link says what happened, with **Undo**, which puts back the recipe as it was.
- The page's other recipe properties come with it, as with any import. Its details fill only those the dish lacks. The name, photo, tags, notes and ratings are left alone.
- When the page cannot be read, gives no recipe, or gives the recipe already in the box, the line says so and nothing changes. A site that refuses the server (section 9) refuses this too. The browser bookmark fills in only what a dish lacks, so there the way is to empty the recipe box, save, and press the bookmark on the page.
- A new dish has no such button: its link was read when it was pasted.

The recipe is one text box. A recipe is shown, and edited, as text in this layout:

```
Serves 4

Ingredients
- 1 pound dried black beans
- 2 tablespoons olive oil

Steps
1. Soak the beans overnight.
2. Toast the cumin seeds in a dry pan.
```

The first line is the yield, when there is one: "Serves 4" for a number of servings, otherwise "Makes 1 10-inch cheesecake". Step sections (for example "Crust" and "Filling") are headings, with the steps numbered straight through. On Save, text in this layout is stored as structured JSON-LD (section 5, **Recipes**): an optional first line starting "Serves", "Makes" or "Yield", then an "Ingredients" line followed by one ingredient per line (a leading "- " is optional), and a "Steps" line followed by numbered steps and section headings; either part may be left out, and blank lines do not matter. Any other text is stored whole as free text and shown exactly as typed. Steps are renumbered when shown, so typing a step in the middle needs no renumbering by hand. A page whose recipe data has neither ingredients nor steps imports no recipe.

**Pasted recipe text.** Added 2026-12-14 (section 5, **Pasted recipe text**). Text pasted into the recipe box when it is empty, or pasted over all of its text, is read at once, without asking, as a pasted link is imported: the box then holds the reading, in the layout above. A line under the box says what was read and what was left out, with **Undo**: "Read as a recipe: 12 ingredients, 6 steps, total time. Left out: “Inspired by Balthazar, adapted quite a bit…” and 1 more line. Undo". The left-out lines are shown in full when that line is opened, so nothing pasted goes unseen. Undo puts back the text exactly as pasted, to be saved as free text as before, and takes back the name and details the reading filled. Text that is not read (section 5, "Not read at all") stays as pasted, with no line.

- Pasting into a recipe that is already there (a line, a step) is editing, and is never read.
- **The name.** When the name field is empty, the reading's first left-out line becomes the name, if it comes before everything else and is short, with no full stop: the title a page's text starts with. It is trimmed like a page's title (section 9, **Link preview**). A name the person typed is never replaced.
- **Details.** The times and the author fill the Details fields that are empty, and the Details line shows them as it does a page's; the line under the box names them. They are then the person's: kept like anything they set.
- **A link pasted afterwards** keeps the read recipe text, as it keeps text the person typed. Text pasted over all of a recipe a link imported replaces that recipe, and the page's other properties (section 5, **Recipes**) go with it, as when the recipe text is emptied; the details stay, by their own rule.
- **Recipes already stored as free text.** When the form opens on a recipe stored as free text that the rules would read, a line under the box offers **Read as a recipe**. Pressing it reads the text as if it had just been pasted, with the same line and Undo. Nothing changes until Save. This is how the household's free-text recipes get their parts; nothing converts them on its own.

**No recipe needed.** Added 2026-12-28 (section 5, **Dishes that need details**). Under the recipe box, while it is empty, a switch: "No recipe needed", with a line under it, "For a dish you know by heart or cook from a book. The app stops saying it needs details." It is off unless someone turns it on, and is stored with the dish on Save like any field. It is on a new dish's form too, so "Hamburgers" can be saved that way at once; **Save and add another** starts the next dish with it off. When the recipe box has text the switch is not shown, since a dish with a recipe needs no details whatever it says; it keeps its value and is there again if the box is emptied. An import, a paste or the bookmark never changes it.

**From the share sheet.** Added 2026-11-23 with Paula's OK. On an iPhone or iPad, a recipe page open in Safari (or any app that shares a link) can be sent to the app from the share sheet. The phone's web browser cannot put a web app in the share sheet, so this is an Apple Shortcut, set up once per phone (`docs/share-shortcut.md`): it takes the shared link and opens `/dishes/new?link=<the link>`. The new-dish form opens with that link in the link field and imports it at once, exactly as if it had been pasted: the same lookup, the same "looking" line, the same rules for name, photo and recipe. Nothing is saved until Save, so the person checks the import first, and Cancel leaves without a dish. If the shared text is not just a link (some apps share "Look at this: https://…"), the first `http` or `https` address in it is used; with none, the form opens empty. **Save and add another** clears the shared link like everything else. The app needs no new route on the server and no change to the contract.

**From the browser bookmark.** Added 2026-12-22 (section 11, **Recipe content and publishers**, stage 2). Some sites refuse the server but open normally for a person (section 9, **Sites that refuse the server**). On a computer, a bookmark called **Add to Crowd Pleasers**, set up once per browser from the Household page (6.7), adds the recipe on the page the person has open.

- **What it does.** Pressed on a recipe page, it reads that page in the person's own browser: the page's address, its name, its image's address and its recipe data in JSON-LD, without readers' reviews and comments, and the lines of the page's ingredient list, for its headings (added 2026-12-25; section 5, **Parts of a recipe**; a bookmark dragged before then does not send them, and has to be dragged again). It opens `/dishes/new` in a new tab with them. It asks the recipe site for nothing, and reads only the page it is pressed on, only when it is pressed. A page shows the bookmark what it shows the person, so a site that needs signing in needs the person signed in.
- **How it gets there.** The address goes in the link, as from the share sheet (`?link=…&from=page`), and the rest after the `#`, a part of an address that browsers do not send to any server. The form reads it, then takes it out of the address bar.
- **What the form does.** The same as for a pasted link: the same rules for name, photo, recipe, details and tags, and nothing saved until Save. The recipe is read by the same shared rules, in the page. When the page had no JSON-LD recipe, the form looks the link up on the server as it does any link, and falls back to the name and image the bookmark sent.
- **A dish saved earlier with that link.** Added 2026-12-22 at Paula's request. A recipe found on a phone, often in a site's own app, can usually be shared only as a link, so the dish is saved with its name and link and finished later on a computer: open the link from the dish page and press the bookmark. When a dish already has the page's link, the bookmark opens that dish's Edit form instead of a new dish, and fills in only what the dish lacks: its recipe, photo and details. The name, link, tags and everything else stay as they are, and nothing is saved until Save. The line under the link says what was filled in; when the dish already has all the page gives, it says so and changes nothing. Two links are the same page when the site (without `www.`), the path (without a last `/`) and the rest of the query match, once the parts that sharing adds are dropped (`utm_…`, `smid`, `unlocked_article_code` and the like). If several dishes have the link, one without a recipe comes first, then one that is not archived, then one that was not made from another dish (which carries its original's link: section 5, **A dish made from another**). A shortened link, or a dish saved without its link, is not matched, and opens as a new dish.
- **Shared from a phone and not readable.** When the server cannot read a link sent from the share sheet, the line under the link says what to do: "This page could not be read. Name the dish and save it with its link, then add the recipe on a computer with the bookmark on the Household page."
- **When nothing came.** If the person was signed out of the app, signing in loses what came after the `#`. When the server cannot read the page either, the line under the link says so: "The recipe did not come along. Go back to the recipe page and press the bookmark again."
- **The photo** is still downloaded by the server from the image's address when the dish is saved. NYT Cooking's image host allowed this on 2026-12-22.
- **Limits.** It is for computers, where Paula reads these recipes; the share sheet shortcut still sends only a link. Recipe data over about 1.5 million characters is not sent (browsers limit how long an address can be), and the form then has only the page's name and image, as for a page without recipe data.
- Anyone can make a link that opens the form filled in, as they could with `?link=`. What arrives is checked for its shape and shown as plain text, and only the person's Save stores it.

Delete appears only for a dish that has never been cooked (section 7). A dish that has been cooked has **Archive** in its place, unless it is already archived (section 5).

### 6.7 Household (`/household`)

A read-only list of people with their notes. Each has an Edit button (name and notes). "Add person" needs only a name. A person with no feedback can be removed; one with feedback cannot.

Under the people, a **Tags** section (added 2026-12-10, section 5 **Tags**) shows the household's list: the six groups, each with its tags, read-only. A tag the app gives by itself is told from one given by hand in a line under the section's title. Each tag opens a small dialog to rename it or remove it; removing asks first and says how many dishes have it. When any dish has the tag, the dialog also links to the Dishes list showing them (added 2026-12-15). Each group has an Add button, which asks only for a name. A name already on the list is refused, in any group.

Under that, a **Calendar** section (added 2026-11-30, section 5 **Calendar feed**) is for the whole household. Before a link has been made it says what the feed is and has one button, **Make a calendar link**. After, it shows the link in full in a read-only field, says that anyone with the link can see the household's meals, so it is for the household only, and has **Copy link** (the button says "Copied" for a moment after), **Add to Apple Calendar** (the same address as `webcal://`, which an iPhone or Mac opens as a subscription) and **Make a new link**. Under them, how to subscribe in Google Calendar (on a computer: Other calendars, +, From URL) and that calendars pick up changes on their own schedule. Make a new link asks first: the old link stops working, and anyone subscribed to it has to subscribe again with the new one.

Under that, on the wide layout only, an **Add from your browser** section (added 2026-12-22) has the bookmark of 6.6 as a button to drag to the browser's bookmarks bar, with how to use it. Pressing it here only says to drag it. The bookmark opens the app at the address it was dragged from.

Under that, an **On this device** section holds settings stored on the device (`localStorage`, like the "who are you?" choice), so each person can choose for their own phone or computer. For now it has two toggles, both on by default, for what the Plan and Schedule name on a day (6.1): **Show holidays** and **Show food days**. Each works on its own (food days can be shown with holidays off). They take effect at once, with no Save. (Show holidays was added 2026-11-21.) This page is expected to grow into the app's settings page.

### 6.8 Who are you?

Full-screen list of household members as large buttons. Shown on first visit, when the stored person no longer exists, and when the header chip is tapped. On an empty database it offers "Add yourself".

### 6.9 Ideas (`/ideas`)

Read-only. A page of dishes worth putting on the plan next, drawn from what the household has already cooked and rated. It answers "what should we have?" and then gets the answer onto a day.

The page is four **shelves** of the household's dishes, always in this order. Each shelf has a heading, one short line saying what is on it, and a row of up to 12 cards.

| Shelf | Line under the heading | Which dishes | Order | Card's reason line |
| --- | --- | --- | --- | --- |
| **Most-loved** | Your best-rated dishes | Dish average 4.0 or more, from at least 3 ratings | Highest average; then more ratings; then name | The score: "★ 4.8 (9)" |
| **Try something new** | Never made, recipe ready | Never cooked (no counted cooks) and has a recipe: stored recipe text, a link, or a cookbook title | Newest dish first | "Never made" |
| **Bring it back** | Liked, but not lately | Dish average over 3.0, last cooked more than 30 days before today | Longest since last cooked first | The score and "Last made 6 weeks ago" |
| **Your heavy rotation** | The ones you keep coming back to | Cooked 3 or more times, dish average 3.0 or more (a dish with no ratings does not qualify) | Most times cooked; then highest average; then name | "Made 11×" and the score |

- All numbers are the derived values of section 5: dish average, times cooked and last cooked count every cook before today, rated or not, and today's once it has activity. "Today" is the household's date from the server.
- **A dish already planned is left off every shelf.** A dish with any cook on today or a later date, with or without activity, is not shown, so the page only offers dishes that could be added. Once its planned day has passed it can come back. The exception is a dish scheduled from this page: it stays where it was until you leave the page or reload (see **Cards**).
- An archived dish (section 5) is never on a shelf.
- A dish can sit on more than one shelf (a Most-loved dish is often in Your heavy rotation too). Shelves are not de-duplicated.
- A shelf with no dishes is hidden. If every shelf is empty, the page says "Ideas show up here once you've cooked and rated a few dinners" with a link to Dishes.
- No search, sort, filter or shuffle. The shelves and their rules are fixed in code.

**Cards.** Each card shows the dish cover photo (or its placeholder tile, section 8), the name, and the shelf's reason line. Tapping the card opens the dish page (6.5). Each card also has a **Schedule** button that opens the same Schedule list as the dish page: the next 14 days with what is already planned and each day's note, "Pick another date", the same rules (section 7). After adding, a line at the top of the page confirms it ("Added Ravioli to Thu, Nov 19") with a link to the Plan. The card stays where it is, on every shelf it was on, and its button becomes **Scheduled** with a check mark in place of the calendar, filled in the accent colour (tomato, like a primary button). It still opens the Schedule list, to add the dish to another day too. This lasts until you leave the page or reload; after that the dish is planned and left off the shelves like any other. (Until 2026-11-15, during review, a scheduled dish left the shelves at once.)

(Until 2026-12-22 a fifth shelf, Discover, came last: section 5, **Discover**.)

**Layout.** On a phone each shelf's row scrolls sideways, cards snapping into place, with the next card peeking in at the edge so it is clear the row scrolls. On desktop the row shows as many cards as fit, with previous and next buttons at the ends of a row that has more. A card is the same size on every shelf. Shelf rows and dish cards come from the UI kit (section 8), not from this screen.

```
 Plan | Dishes | Ideas | Household     (Paula)
 Most-loved
 Your best-rated dishes
 +--------+ +--------+ +--------+ +--------+  >
 | photo  | | photo  | | photo  | | photo  |
 | Ravioli| | Black  | | Burgers| | Risotto|
 |*4.8 (9)| | bean.. | |*4.4 (7)| |*4.2 (5)|
 |[Sched.]| |[Sched.]| |[Sched.]| |[Sched.]|
 +--------+ +--------+ +--------+ +--------+
 Try something new
 Never made, recipe ready
 +--------+ +--------+
 ...
```

### 6.11 Groceries (`/groceries`)

Added 2026-11-23 with Paula's OK. A shopping list for the coming days: pick the days you are shopping for, choose how much of each dish to make, and the page lists everything to buy, grouped by shop section, to tick off in the shop. It is worked out from the plan each time (section 5, **Grocery list**); nothing on it is saved to the server.

The page has three parts. On desktop the first two are a column on the left and the list fills the right. On a phone the first two are folded under one line at the top ("Shopping for Mon 23 – Sun 29", and under it "9 dishes · 1 scaled · 1 skipped · 2 without a list"), opened by tapping it, so the list is what shows in the shop.

**Shopping for.** The next 14 days, today first, as chips ("Mon 23", "Tue 24"), each on or off, with "Today" on today's. At first the next 7 days, today included, are on. The choice is kept on the device (`localStorage`, like the "who are you?" choice); days that have passed drop out of it, and if none are left it starts again from the next 7 days. There are no past days: what was cooked is already bought.

**A dinner made to fit a diet.** Designed 2027-01-01, not yet built (section 5, **Easy modifications**). A dish whose dinner is being made vegan, say, names the diet beside it in the list of dishes, and the list buys for it what that dinner needs: the substitute in place of the food swapped, at the recipe's amount; nothing for a line left out; and a food to be checked under its own name ("gluten-free soy sauce"). Nothing on this page changes the choice.

**Dishes.** The chosen days' dishes, under their days in date order and each day's dishes in the day's order (6.1). A day's note is shown with it ("Dining out: Thai place"), so a night out is not shopped for by mistake; a chosen day with nothing planned says "Nothing planned". Each dish shows its name (opening the dish page), its yield line when it has one ("Serves 4"), and a **multiplier**: a − / + control stepping through Skip, ×½, ×1, ×1½, ×2, ×3 and ×4, starting at ×1. Skip leaves the dish off the list (its ingredients are already in the house, or it is someone else's to bring); its line stays, dimmed, to be turned back on. Multipliers are kept on the device for each cook, so a dish doubled once stays doubled. The dish page shows and changes the same multiplier (6.5, 6.12). A dish with no ingredient list has no multiplier; it says "No ingredient list" and where the recipe is, if anywhere: its cookbook and page ("Salt Fat Acid Heat, p. 142"), or "Recipe on smittenkitchen.com" opening the link. 

**The list.** A heading with the number of lines still to buy ("18 to buy"), then the shop sections that have lines, in the order of section 5, one under another in a single list at every width (on desktop too, so the shop's order reads straight down; until 2026-11-23 desktop flowed them into two columns). Each line is a large tap target with a tick box, the amount and food ("3 onions", "⅝ cup butter", "Kosher salt"), and under it, smaller, the dishes that use it with how much each needs ("Black bean soup (1) · Hamburgers (1)"). Tapping a line ticks it: it is struck through and moves to the end of its section; tapping again unticks it. Ticks are kept on the device. A line whose amount changes (a dish added, a multiplier changed) loses its tick, since what was bought may no longer be enough. **Clear ticks**, under the list, unticks every line and removes the ticked items added by hand (they are bought), negative ones on those lines too, with no confirmation.

**Moving a line to another section.** Added 2026-11-23 at Paula's request, for when the word list puts a food in the wrong section. A line is dragged to another section: with a mouse, by pressing on it and moving; on a phone, by pressing and holding it for about half a second until it lifts, then dragging in the same touch, as dishes are on the Plan (6.1). A finger that moves before the line lifts is scrolling, and a quick tap still ticks it. While a line is dragged it follows the pointer, every section is shown (an empty one as a dashed "Drop here" area) and the section under it is outlined. Dropping puts it in that section at once; Escape, or letting go outside a section, puts it back. Dragging never ticks or unticks a line. The food's section is remembered on the device, by its food (section 5), so the food is in that section on later lists too, from recipes and items added by hand alike, until it is dragged again; dragging it back to the section the word list chose forgets it.

**Add an item.** Above the shop sections, a field "Add an item" with an **Add** button (Enter adds too) puts an item added by hand on the list (section 5, **Items added by hand**); the field clears for the next one. A line with an item added by hand has a remove button (×) beside it, which takes off what was added by hand and leaves what the recipes need. The field is there whatever days are chosen, so a list of only items added by hand works too.

- When the list is empty: with no day chosen, it says "Choose the days you are shopping for"; with no dishes on the chosen days, "Nothing planned on these days" with a link to the Plan; when none of the chosen dishes has an ingredient list, "None of these dishes has an ingredient list"; with every dish skipped, "Nothing to buy". Items added by hand are listed in any of these cases, under the message.
- Nothing on the page edits a dish or the plan: dishes are added on the Plan and ingredients on the dish form.

```
 Plan | Dishes | Ideas | Groceries | Household         (Paula)
 Groceries
 +- Shopping for ---------------+  18 to buy
 | [Mon 23 Today][Tue 24][Wed 25]|  [ Add an item         ] [Add]
 | [Thu 26][Fri 27] ...          |  PRODUCE
 +- Dishes ----------------------+  [ ] 3 onions
 | Mon 23                        |      Black bean soup · Chili
 |  Black bean soup  Serves 6    |  [ ] 2 lb apples           (x)
 |                               |      Added
 |               [-] ×2 [+]      |  DAIRY AND EGGS
 |  Classic risotto  Serves 4    |  [ ] ⅝ cup butter
 |               [-] ×1 [+]      |      Classic risotto · Cheesecake
 | Tue 24  Dining out: Thai place|  [x] ~~4 eggs~~
 | Wed 25                        |      Cheesecake
 |  Hamburgers                   |  ...
 |   No ingredient list          |                 [Clear ticks]
 +-------------------------------+
```

### 6.12 Cooking from the dish page

**Standing: short-term only.** Chosen by Paula on 2026-12-01 as good enough for this household for now, with the condition that the app cannot go to a broader launch with cooking in this state. What is wrong with it, as known on the day it was chosen:

- Moving between a dinner's dishes is left to the browser's tabs. That needs a laptop, and a permission to open pop-ups that each browser has to be given once, by a setting the app can only point to.
- A phone has no equal to it: the day's other dishes are two taps away, through the Plan.
- Tabs from earlier dinners stay open until someone closes them.
- On a phone the recipe starts more than a screen down the dish page, and the dish's numbers are below the whole recipe (6.5).
- No form of a selector inside the app looked right to Paula: eight were drawn (below). A lasting answer is an open item (section 13).

Cooking is done from the dish page (6.5). From 2026-11-24 to 2026-12-01 it had a screen of its own, the cooking view: a day's recipes one at a time, without the app's bars, with the day's dishes on a rail or a bottom bar. After five days of cooking from it Paula liked moving between the day's dishes there and did not like the view itself: it was a separate screen, it left out what everyone said the last times the dish was made, and it was less to look at without the photos. The dish page has all three, and was still showing the recipe, so the recipe was being read in two places. The cooking moved to the dish page and the cooking view went.

What cooking from the app is for. Agreed on 2026-11-24 before any form was drawn, and changed since as marked:

- One person cooks, on one device. **Mostly a laptop** (2026-12-01; on 2026-11-24 a phone and a laptop were to work equally well. In practice the phone is the lesser case, so it takes the plainer route).
- The dinner, not the dish, is what is cooked. Two or three recipes are in play at once and the cook goes back and forth between them. They are nearly always the dishes planned for that day.
- **The cook has the dish's record around them** (2026-12-01): its photo, and what everyone said the last times it was made.
- It is for reading, not for keeping track. What gets in the way is the screen going dark and working out a changed amount in your head.
- The cook sets the ingredients out first, working down the list, and then follows the steps. (Changed 2026-11-26, after Paula first used the cooking view. On 2026-11-24 we had agreed that she measures each ingredient when a step calls for it.)
- Making more or less than the recipe is a one-off for that night, in simple multiples.
- There is no timer: everyone has one in their pocket or kitchen. So the cook leaves the app and comes back, and has to find it as it was.

What the app does:

- **The dish page is set out to cook from** (6.5): the recipe in reading sizes, the whole ingredient list first with each amount in bold, a multiple, a switch to keep the screen on, and Last time beside the recipe.
- **Keep screen on** is a switch among the dish page's buttons (6.5), and it starts off. (Changed by Paula on 2026-12-01, the day this form was chosen: as first written the screen stayed on whenever a dish page with a recipe was open, with no switch, which also kept it lit while a recipe was only being looked over. The cooking view kept it on whenever it was open, but nobody opened that except to cook.)
  - Pressed, it shows as on, and the screen stays on while a dish page with a stored recipe is in front. A tab that is not in front lets the screen go and asks again when it is shown, as does coming back from another app.
  - It is one choice for every dish page on the device, kept there until the day changes. So one press covers all of a dinner's tabs, and the next day starts with it off. Pressing Cook on the Plan does not turn it on.
  - Browsers keep a screen on only over a secure connection, which the deployed app has (section 9). Where it cannot be done the switch is not shown, and if the browser refuses when it is pressed (a low battery, say) it goes back to off: the page never says the screen is staying on when it is not.
- **The multiple** is for that night only and is kept on the device. For a page opened from a cook it is the one multiplier the Groceries list keeps for that cook (6.11): a dish doubled on the list starts doubled here, and a dish doubled here is doubled on the list. A dish the list has on Skip cooks at ×1, and changing its multiple here takes it off Skip. A page not opened from a cook has a multiple only while it is open.
- **Cook, on a laptop.** On the desktop Plan, today has a **Cook** button beside Rate (6.1), shown when at least one of the day's dishes has a stored recipe. It opens each of those dishes in its own browser tab, in the day's order, at tonight's cook (`/dishes/:id?cook=`). The Plan stays open in its own tab. The browser's row of tabs is then the way between the dishes: it is above the page, each tab is named for its dish, and each keeps its own place.
  - Each dish has one tab. Pressing Cook again opens only the dishes whose tabs have been closed, and leaves the open ones as they are.
  - Browsers open the first tab and block the others until pop-ups are allowed for the site, once for each browser. When any are blocked, a line above the days says how many opened ("Your browser opened 1 of 3 dishes") and that allowing pop-ups for this site, then pressing Cook again, opens the rest. Tried by Paula in Chrome on 2026-12-01 with `tabs-test.html`: one tab opened, and all three after allowing pop-ups.
  - Which tab is in front afterwards is the browser's to decide; the app asks for the first dish.
  - No other day has a Cook button. Another day's dishes are opened from the Plan one at a time, or each in a tab of its own the way the browser offers for any link.
- **On a phone** there is no Cook button, since a phone's browser has no row of tabs to move along and an app opened from the home screen has no tabs at all. A dish is opened by tapping it on the Plan, and the Plan tab at the bottom of the screen leads back to today's other dishes.
- **A dish reopens where it was left.** A dish page opened from a cook opens at the place it was last scrolled to, until the day changes; this is kept on the device. So going to another dish and back, on a phone or in one tab, does not lose the step.
- **A dish without a structured recipe.** A free-text recipe is shown as written, with the Keep screen on switch and no multiple. A dish with no recipe is as the dish page has always shown it, with its source if it has one.
- Nothing on the dish page edits a dish, the plan or a rating.
- **Old addresses.** `/days/:date/cook` leads to the dish page of that day's first dish with a stored recipe, at its cook, or to the Plan when the day has none. `/dishes/:id/cook` leads to `/dishes/:id`. Calendar events made before 2026-12-01 carry the first of these (section 5, **Calendar feed**).

Not in it (section 11, **Cook mode**): a way to move between the day's dishes inside the app; each step showing the amounts it calls for ("Amounts in steps", a switch in the cooking view that started off; Paula measures first); timers, a highlighted current step, crossing off ingredients, and ending in the rating sheet, since rating happens at the table. Also no multiples other than the steps above, no fitting a recipe to the amount of one ingredient, no converting between US and metric measures, and no multiple remembered for a dish or shared between devices.

**How this got here.** Everything drawn is kept in `docs/design-iterations/2026-11-30-dish-page-cooking/`, on Paula's dinner of 2026-11-14.

- Round 1, with the day's dishes on the dish page: a strip across the top under the dish's title, with the page otherwise as it was (A) or with Last time moved up beside the recipe (B); and the cooking view's rail and bottom bar kept inside the app (C). Paula turned down A and B: the dishes of the dinner should not sit under the title of one of them.
- Round 2, with the dishes above the title: a bar for the day under the app's bar (D), tabs on a sheet that holds the dish (E), and a row of photos in which the dish being read opens out (F). All still complicated to use.
- Round 3, nothing that sticks or opens out: a plain line of links where the way back to the Plan is, with every dish (G) or without the one being read (G2). Neither looked right.
- Round 4, Paula's idea: no selector in the app, and Cook opens the dishes in browser tabs (H, with `tabs-test.html` to try it). It works on a laptop only, which is where she mostly cooks.
- The page under the chosen form is B's. Two things differ from board H: This cook's line is under Last time on a phone too (the board has it after the recipe), and Last time has the Rate / Edit ratings button and menu of any earlier cook (the board leaves them off). The page opened from a past cook was not drawn.
- The cooking view's own forms are in `docs/design-iterations/2026-11-24-cooking-view/` and `docs/design-iterations/2026-11-26-cooking-view-narrow/`. A Cook switch on the dish page was form C there and lost on 2026-11-25, because the other dishes were other pages and the page shared the screen with the app's bars, the photo and the history. The second of those is now what Paula wants, and the first is what the browser's tabs answer.

### 6.10 New recipe page (removed)

Added and removed on 2026-11-15. It was a read-only page in the app (`/ideas/new/:id`) showing a new recipe's stored recipe, laid out like a dish page, with Save to dishes and Not for us, so a recipe could be judged before it became a dish. It was removed when Discover was revised so that a new recipe is read on its own site and the publisher gets the visit (section 11, **Recipe content and publishers**). Discover itself was removed on 2026-12-22 (section 5). `/ideas/new/:id` redirects to Ideas.

### 6.13 Internal pages (`/internal/…`) and the usage dashboards (`/internal/dash`)

Added 2026-12-09 at Paula's request.

**Internal pages.** Pages under `/internal` are for whoever runs and improves the app, not for the household as users. They do not follow the brand book (`docs/brand.md`), section 8's look or the UI kit rule, and this doc's rules about what users see do not bind them: they may show who entered what. They are linked from nowhere in the app, sit outside its chrome (no tabs, no "who are you?" chip), report nothing to the usage log, and change nothing. In a full launch they will not be available to end users; for now they sit behind Cloudflare Access like the rest of the app.

**The usage dashboards.** `/internal/dash` reads the usage log (section 5) and the household's rows over a period picked at the top: the last 7, 30 or 90 days, or everything (30 to start). It has four parts, each answering one of the log's questions (section 5, **What it is for**):

1. **Rating tonight.**
   - Per week: dinners on past days, how many got any stars, and how many cooks each person gave stars to (from the rows).
   - When stars come: the days between a dinner and the first stars on each person's row for it, as on the day, the next day, 2 to 6 days, and a week or more (from `feedback_set`).
   - Who enters whose stars: the name picked on the device against whose row it is, counted, with no name picked as a row of its own.
   - On which layout stars were entered.
   - How long a sitting takes: from the rating sheet opening on a device to the last stars entered there within 30 minutes, as a median and a count.
   - Days not rated: past days in the last 14 with dinners and no stars at all.
2. **Planning.**
   - Where dishes put on days came from: each `cook_added` joined by its action id to the `dish_put_on_day` that led to it, by control (a recipe box card tapped or dragged, and of those, which were suggested and for which reason; a search result; a new dish; an Ideas card, by shelf). A `cook_added` with no report beside it counts as "not reported", with its screen.
   - How far ahead: the days between the day it was added and the day it is on, as already past, the same day, 1 to 2 days, 3 to 6, and a week or more.
   - After planning: moves, reorders and removals against additions.
   - On which layout dishes were added.
3. **Getting recipes in.**
   - New dishes: from Discover (only those saved before it was removed, 2026-12-22), with a link and a recipe, with a link and no recipe, and with no link.
   - The dish form opened from the share sheet (with a link in its address), and from the browser bookmark.
   - Link previews by site: how many, and how many gave a recipe, a name only or nothing, with the share overall.
4. **Friction.**
   - Refused changes, by what was asked (method and route) and the error code.
   - Searches that found nothing, against all searches, by screen.
   - Cook presses that opened fewer recipes than the day has (a browser holding back tabs, 6.12).

People are shown by name. No device is shown: none of the four parts needs one.

**Contract.** `GET /api/internal/dash?days=` (`7`, `30`, `90` or `all`). Its view is built by shared rules (`src/shared/dash.ts`) from the log's events and the household's rows. The fake Api keeps no log, so on it the parts built from rows are filled and the rest are empty.

## 7. Rules and edge cases

| Situation | Behaviour |
| --- | --- |
| Planned but never made | The cook stays on its day, greyed "No feedback", and counts as cooked, since the app cannot tell it from a dinner nobody rated. Remove it from its day, or move it, and it no longer counts. |
| Made something unplanned | Add it to today (or to a past day) with the same "+". |
| Not cooking (leftovers, dining out) | Put a day note on the day from its "+" (section 6.1). No dish is created and nothing is rated. |
| A special day (a visit, a birthday) | Also a day note. It shows at the top of the day, alongside any dishes. |
| Moving a note to a day that already has one | Refused, like a dish already on that day: the day is dimmed while dragging, and a move there says "That day already has a note." Edit or remove the other note first. Notes are never merged or swapped. |
| Plans changed to dining out | Add the note, then move or remove the day's cooks; the note does not touch them. |
| Leftovers of a known dish | Just a note ("Leftover risotto"). It does not count as another cook of the dish. |
| Dinner slipped a day | Move the cook to another day. |
| Dessert listed before the main | Drag it down within the day (on a phone, press and hold it first). Order is only presentation: it changes no rating or count. |
| Same dish twice in one day | Not allowed. |
| Removing a cook | No confirmation when it has no activity. With activity, one confirmation that says what will be lost ("This deletes 3 ratings and 1 photo"). |
| Deleting a dish | Only allowed when it has no counted cooks. Its planned cooks and its photo go with it, and it cannot be undone. A dish that has been cooked can be edited, renamed or archived but not deleted; a disliked dish stays findable with its low score. |
| Archiving a dish | Any dish can be archived; the dish form offers it once the dish has been cooked (Delete is offered before). It comes off every day after today; nothing else changes. Restore, from its dish page or by planning it again, brings it back as it was. |
| Adding a dish whose name is archived | Refused: "There's an archived dish called Ravioli. Restore it from Archived dishes." Names stay unique, archived or not. |
| Pasted recipe text read wrongly | It is in the recipe box before anything is saved: move or delete the lines there, or Undo to keep the text as pasted, which is stored as free text as before (6.6). The rules are fixed in code for everyone; the household's correction is to that one recipe. |
| A dish's link is not a web address | Refused when the dish is saved: "A link has to start with http:// or https://." Everyone in the household opens a dish's link, so only `http` and `https` addresses are kept. Anything else (a `javascript:` or `file:` address, or an address with no `https://` in front) is refused by the dish form, which says so at the link field and moves to it, and by the server on every create and edit that sends a link. An empty link is fine. Added 2026-12-07, from the security read (section 14). |
| A recipe the household has changed | What is bought goes in the ingredient list, not the notes, so the grocery list, suggestions and tags read it. Save it as the same dish when the old stars still say how it is; Save as a new dish when they would mislead (section 5, **A dish made from another**; not yet built). |
| Save as a new dish with the name unchanged | Refused at the name field: a new dish needs a name of its own. Nothing is saved, and the dish being edited is unchanged. |
| Deleting a dish that others were made from | Allowed by the usual rule (no counted cooks). The dishes made from it stay, no longer say what they were based on, and show their link's site icon again. Archiving it changes nothing for them: it is still named, marked "Archived". |
| A guest who is vegan is coming | Filter the Dishes list by Vegan with "Include easy modifications" checked, put a dish on the day, then open it from that day and choose Make it vegan. The Plan, the dish's page and the grocery list then all say so (section 5, **Easy modifications**; not yet built). |
| A dinner made vegan whose recipe is then changed | The choice stays on the dinner. What it changes is worked out from the recipe as it is: nothing if the recipe now fits, and if it can no longer be made to fit, the page says so and the grocery list buys the recipe as written. |
| A swap the household always makes | Change the recipe on the dish form. The dish's diets follow (section 5, **Tags**, Suggested changes), and no dinner needs a choice. |
| A tag suggestion is not taken | Nothing changes: the dish keeps its tags. Diets are not suggestions: when an edit changes which diets the ingredients give, the form adds and takes them off to match, and the person can put each back before saving (section 5, **Tags**, Suggested changes). |
| A dish typed by name gets its recipe later | Its diets are given when the recipe is saved on the form, or comes by the bookmark. Its other tags are suggested. |
| Removing a person | Only allowed when they have no feedback. |
| A tag's name is taken | Refused: "There's already a tag called Chicken." Names are unique across the household's whole list, ignoring case, in whichever group (section 5, **Tags**). |
| Removing a tag | Allowed for any tag, after a confirmation that says how many dishes it comes off. It cannot be undone; a starter tag added again by name is given by the app to dishes added from then on, not put back on the old ones. |
| A dish is saved with a tag someone else has just removed | The dish is saved without that tag. |
| Cook is pressed and the browser blocks some of the tabs | The dishes it allowed open. A line above the days says how many opened and that pop-ups have to be allowed for this site to open the rest (6.12). Pressing Cook again opens only what is missing. |
| Rating window | Household members can add or change feedback on any cook from its day onward, with no cutoff. Still to rate (section 5) lists a person's unrated dinners for seven days; after that a dinner is still rated from its dish page. |
| A dinner someone was not at | It shows in their Still to rate for seven days and then goes. There is no Skip and no attendance (section 5, **Still to rate**). |
| A dish the household knows by heart | Turn on No recipe needed on its form (6.6), and it no longer needs details. |
| Two people rating at once | Each star, comment and tick saves independently, so they rarely collide; the last write wins. The sheet and summaries refetch when the window regains focus. No live sync. |
| What "today" means | The current date in the household's time zone, computed on the server and sent to the client, so every device agrees. The day changes at local midnight. |

## 8. Visual design

Direction, since 2026-12-08: **a food magazine's pages, in aubergine and tomato**. What the look has to do: someone seeing one screen for the first time, on a phone at the table or as a picture of the app, should take away that the household's cook is appreciated here (section 1). Its register is proud, with a little celebration. It is never silly and never cluttered. The change of 2026-12-08 is to appearance only: every screen has the same elements, doing the same things, as before it.

- **Ruled, not carded.** Sections and lists are set off by ruled lines: a heavy rule in the ink colour above a section, hairlines between rows. There are no shadows. A surface has a white ground only where it has to stand apart from the page: today on the desktop Plan, a dish's section on the rating sheet, the recipe box, fields, menus and dialogs.
- **Rounded corners on whatever has an edge of its own** (Paula, 2026-12-08, after the first build, which had square ones): photos, buttons, fields, pills, the recipe box, a rating section, a day's panel on a phone, menus and dialogs, by 6 to 14px. The ruled lines stay straight, and so does today's band on the desktop Plan, which is made of two of them.
- **Aubergine ink, tomato accent.** Text, rules and outlines are a deep aubergine in place of black, on a warm white page with a hint of blush. Tomato is the one accent: small labels, the main button, stars, links, and the mark on today and on the current tab. Green is kept for what is done (a tick, "I made it", "Saved") and a darker red for what deletes.
- **One sans-serif family (Manrope)** for everything: large, open lower-case letters, softer than a news face. (Chosen by Paula on 2026-12-08, after the first build in Libre Franklin; below.) Headlines are bold and set tight. Names are a medium weight. Labels are small capitals, letter-spaced: a section's heading, the line over a page's title, a day's weekday on the desktop Plan, a person's name beside their stars. There is no serif anywhere: the serif options were not readable enough (Paula, 2026-12-07). Manrope has no italic, so the one thing set in italics, a person's comment, is slanted by the browser. Fonts are bundled with the app, not loaded from a third party.
- **Bold where there is one subject, tight where there is work** (agreed 2026-12-07). The Plan, Groceries and the rating sheet show at least as much on a screen as they did; what is bold there is weight and contrast, not size. A dish page's title, page titles and dish cards are where type and photographs are large.
- **Photos carry the pages.** On a phone a dish page's photo runs from edge to edge, and that one has square corners.
- A dish with no photo gets a tinted tile with the dish's initial in the heading font; the tint is picked from a small palette by the dish name, so it is stable.
- **Site badge.** A dish card (on the Plan, in the Dishes list and on the Ideas shelves) whose dish has a site icon (section 5) shows it as a small badge on the bottom-right corner of the card's photo or placeholder tile: the icon in a white rounded square with a thin border and a soft shadow, so it reads on any photo. (It is the one soft shadow left.) It is decoration (the dish page names the site), so screen readers skip it. Added 2026-11-15. A dish made from another shows the app's logo there (section 5, **Site icons**; designed 2027-01-01, not yet built).
- Tap targets at least 44px. Light theme only.
- **Phone sizes.** Added 2026-12-05 at Paula's request: on a phone everything was too big, so little fitted on a screen. Below the layout breakpoint the type and the space between things are a size down from the desktop's: body text 15px (17px on desktop), small text 13px, headings and page titles in step, and tighter padding, gaps, photos on dish rows and top and bottom bars. Three things keep their size: tap targets (44px), the rating sheet's stars (about 40px, 6.2) and the recipe on the dish page (18px, 6.5). Text in a field is never under 16px, because an iPhone zooms the page when a smaller field is focused. The desktop is unchanged.
- Favicon: a "chef's kiss" chef's toque in two colours, the page's warm white on a tomato circle, with a tomato heart on the hat and the hat's band set off from it by a thin tomato line. The toque fills most of the circle and sits in its middle. The home-screen icon is the same toque, a little smaller, on a full tomato square. (Redrawn 2026-12-08 at Paula's request, in the terracotta and cream of the look before: the first drawing had a separate amber band, which blurred into the terracotta at small sizes, and a smaller heart; the top bar, at 28px, is the size it is drawn for. Recoloured the same day to the new look's tomato and page colour, with the browser's theme colour.)
- One shared UI kit (buttons, stars, cards, fields, sheet, photo tile, name chip) built on design tokens. Feature screens use the kit and do not define their own controls.

The exact palette, fonts and breakpoint are in the kit's tokens (`src/web/ui/tokens.css`).

**How it got here.** Until 2026-12-08 the direction was "warm, and a little more tool than cookbook": a cream page, one terracotta accent, amber stars, one rounded sans-serif (Figtree) and rounded cards with soft shadows. (That had started as "warm cookbook" with serif headings, changed to sans-serif after the first build, keeping the palette. Forest green and navy were tried as the accent and terracotta kept. Source Sans 3 was the first sans-serif; Figtree replaced it after a comparison with DM Sans, Nunito Sans, Inter, Rubik and Plus Jakarta Sans.)

On 2026-12-07 Paula said the app was "kind of boring", and that the serif build before it had been "just dull" too, so the typeface had never been the cause: both were timid in the same way, with one card for everything, everything about the same size and weight, and colour used sparingly. Agreed before anything was drawn: appearance only, with nothing added to a screen; it has to work as one still picture for someone who has never used the app, and it is what the rest of the household meets first on the rating sheet; every earlier visual decision was open; and the food magazine was the first direction to try.

The options were drawn on the running app with the sample data, each as one stylesheet laid over it, in five rounds over two days, all kept with their pictures in `docs/design-iterations/2026-12-07-look-and-feel/`:

1. Three magazine looks: white paper, black ink and one red, with a serif (A); bottle-green fields on cream, with a serif (B); and cobalt, butter and tomato in heavy capitals with outlines (C). The serifs were not readable enough, so everything after is sans-serif. C was the closest, and its tomato and blush colours the best so far, but too loud.
2. Tomato and blush at four volumes. Paula took the quietest.
3. The quietest, toned down in three steps. Paula chose the middle one, and it was drawn on every screen. It did not hold up there: one colour was doing every job.
4. Two colours with separate jobs, and lighter type (Paula: "a little less chunky").
5. Paula asked for option A's ruled layout again, in sans-serif and aubergine. Of five, she chose aubergine ink with a tomato accent. It was drawn on every screen and held up, and is what was built.

Three things changed after that build, all on 2026-12-08, each drawn over the built app first (same folder):

- **Colour.** Three text colours measured just under the usual contrast guideline, so the tomato and the faint ink went a shade deeper (implementation plan section 20).
- **Corners.** Paula asked to see softer type and rounded corners, and kept the rounded corners.
- **Typeface.** Libre Franklin, the news face of the first build, gave way to Manrope. On the way: Figtree, Nunito Sans and DM Sans; then Be Vietnam Pro, Merriweather Sans and Open Sans, of which Paula liked Be Vietnam Pro's feel and found it too wide; then five narrower faces with that feel, measured by setting one dish name in each (Be Vietnam Pro 100%, Plus Jakarta Sans 96%, Manrope 95%, Albert Sans 93%, Outfit 89%). Manrope sets at the width of Libre Franklin, so nothing wraps differently.

## 9. Architecture

One small server on an always-on machine at home, reached through a Cloudflare Tunnel.

| Concern | Choice |
| --- | --- |
| Language | TypeScript throughout, one package, pnpm, Node 22 or later. |
| Server | Hono on Node. One process serves the API (`/api/*`), photo files (`/photos/*`) and the built client with a single-page-app fallback. |
| Database | One SQLite file via better-sqlite3 and Drizzle ORM. Migrations run at startup. |
| Client | React, Vite, React Router, TanStack Query. Plain CSS with design tokens as custom properties. |
| Shared | Request and response shapes and validation (zod) in one folder imported by both sides. |
| Images | The browser downsizes a photo before upload (longest edge about 2000px). The server (sharp) corrects rotation, strips metadata and writes a full size (max 1600px) and a thumbnail (max 400px) as JPEG. |
| Data on disk | A single data directory (`DATA_DIR`, default `./data`) holding `app.db` and `photos/`. Backing up the app is copying that directory; the server also keeps its own snapshots (see **Backups**). |
| Deployment | A Raspberry Pi (64-bit OS) running Docker Compose: the app's container and a `cloudflared` container, nothing else (2026-11-21). The `cloudflared` image is a named version, not `latest`, so the tunnel changes only when `deploy/compose.yaml` does (2026-12-05). The data directory and snapshots are folders on the Pi mounted into the app's container. See `deploy/README.md`. |
| Tests | Vitest for the rules in sections 5 and 7 and for the API; Playwright for the plan, rate, review loop at phone and desktop sizes. |

**Access.** `cloudflared` maps a hostname to the server's local port. A Cloudflare Access application on that hostname allows only the household's approved accounts. The app itself does no authentication and ignores the identity Access provides. The server listens on `127.0.0.1` by default so nothing on the home network can reach it around Access; a `HOST` setting overrides this for testing from a phone during development. In the container the server listens on all addresses of the container's own network, and the container publishes no port, so the same holds: only the `cloudflared` container beside it can reach it.

The calendar feed (section 5, **Calendar feed**) is the one exception. Its path, `/calendar/`, has a second Cloudflare Access application with a **Bypass** policy, so a calendar app can read it without signing in (`deploy/README.md`). The server answers only `/calendar/<token>.ics` with the household's current token, compared in constant time; any other address under `/calendar/` is "not found". The feed is sent with `Cache-Control: no-store` and `X-Robots-Tag: noindex`. The links in it are built from the address the feed was read at (`X-Forwarded-Proto` from the tunnel, then the request's host).

**Requests the server refuses.** Added 2026-12-05, before the code was published. Access is the only gate, so the server does not leave these to Cloudflare alone:

- **Dot segments.** A request whose path, as it was sent, has a `.` or `..` segment (plain or percent-encoded, as in `/calendar/%2e%2e/api/people`) is refused with 400. The server would otherwise read such a path as the address it points to, so an address under `/calendar/`, which Access lets through, could name any other. Cloudflare tidies paths before applying its rules by default, but that is a setting, and nothing here should depend on it.
- **Changes from other sites.** Under `/api`, a request that changes something (any method but GET, HEAD or OPTIONS) is refused with 403 unless it comes from the app's own pages: the browser's `Sec-Fetch-Site` header must be `same-origin`, or, where the browser sends no such header (plain `http` on the home network during development), the `Origin` header's host must be the request's host. A request with neither header is not from a web page (the tests, a script) and is let through. Otherwise another website could make the browser of someone signed in through Access change the household's data.
- **Bodies that are too large.** Added the same day. Under `/api`, a request body over 2 MB is refused as `invalid`, and a photo upload over 15 MB, whether or not the request says how long its body is. 2 MB is the most a recipe page the server reads can be, so a recipe imported from one always fits. The server would otherwise hold whatever it was sent in memory.

**Response headers.** Added 2026-12-05. Every response says how a browser may use it, so that a mistake elsewhere does less harm:

| Header | Value | What it does |
| --- | --- | --- |
| `Content-Security-Policy` | `default-src 'self'`; `img-src 'self' data: blob: https: http:`; `style-src 'self' 'unsafe-inline'`; `object-src 'none'`; `base-uri 'none'`; `form-action 'self'`; `frame-ancestors 'none'` | The app's pages run only the app's own scripts, and talk only to the app's own server. Images may come from anywhere, because the dish form shows a recipe page's photo before it is saved. Inline styles are allowed because the screens position things with them; inline scripts are not. |
| `X-Frame-Options` | `DENY` | No other page can show the app inside itself (with `frame-ancestors` above, for older browsers). |
| `X-Content-Type-Options` | `nosniff` | A file is only ever what the server says it is. |
| `Referrer-Policy` | `same-origin` | A recipe site opened from the app is not told the app's address. (Not `no-referrer`: a browser then sends `Origin: null` with the app's own changes, which **Requests the server refuses** would turn away.) |
| `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` | `same-origin` | Other sites cannot hold a handle on the app's window, or load its photos and answers into their own pages. |
| `Strict-Transport-Security` | `max-age=15552000` (180 days) | Once reached over `https` (through the tunnel), the browser uses nothing else for that address. Browsers ignore it over plain `http`, so development on the home network is unaffected. |

The policy forbids building code from text, so in the browser the validation library (zod) is told not to try (`src/web/no-eval.ts`). In development the pages come from Vite, not from the server, so the content policy is in force only on the built app (`pnpm build`, `pnpm start`).

**Request timing.** Added 2026-12-08 at Paula's request. The deployed app had a slow spell that day that could not be traced, because nothing timed a request: the server, the disk, the route through Cloudflare and the page each had to be probed by hand, and none showed it. So the server now says how long it takes, in three ways, all in its own output or on its own responses and none in the database:

- **On every response,** a `Server-Timing` header with the time the server spent on that request (`app;dur=12.3`, in milliseconds). A browser's Network tab shows it beside the request's whole time, so the server's share can be told from the trip there and back.
- **A line for a slow request.** A request that takes 300 ms or more is written to the server's output with its method, its path, how long it took and its status ("Slow: GET /api/dishes 812ms (200)"). `SLOW_REQUEST_MS` changes the 300. The line never has a query string, since a search's words are typed text, and never the calendar feed's token: that path is written as `/calendar/…`.
- **A line when the server was held up.** The server does one thing at a time, so a long job (a snapshot, reading a feed) makes every request wait, and that wait is not part of any request's own time. When the server could not turn to anything for 250 ms or more, it says so and for how long ("Held up for 1840ms"), checked every 10 seconds.

On the Pi these are read with `docker compose logs` (`deploy/README.md`). Left out: timing kept in the usage log or anywhere in the database, and how long a screen took as the page saw it; both would need the contract to change.

**Time.** The household time zone is stored on the `household` row. The server computes "today" and includes it in responses.

**Link preview.** The server fetches a recipe page to read the dish's name, a preview image and the recipe. The name is the `name` in the recipe data the recipe is taken from, falling back to the page's title (`og:title`, then `<title>`). Either way it is trimmed to the dish: a site name after a separator goes (text after " | " always; after a dash or colon only when it is the page's `og:site_name` or matches its host, as in "new york cheesecake – smitten kitchen"), and so does the word "Recipe" or "Recipes" at the start or end ("Chicken Tikka Masala Recipe", "Recipe: Black Bean Soup"). Nothing else is rewritten, so a headline-style name ("The Best Chili") is kept as the page gives it, to be edited on the form. The recipe is read only from the page's structured recipe data: a schema.org `Recipe` in JSON-LD, which most recipe sites publish, or in microdata (`itemprop` attributes in the page's HTML), which older blogs use; or the h-recipe microformat (`h-recipe`, `p-ingredient`, `e-instructions` classes), which some blog platforms add. Its yield, ingredients and instructions are read into the stored shape, and its other properties kept as the page gives them (section 5, **Recipes**). The three are tried in that order, and the first with both ingredients and steps is used; if none has both, the first with either. The older hRecipe microformat and Google's retired data-vocabulary.org are not read. There is no guessing from the page's visible text, with one exception since 2026-12-25: the headings between ingredients, which recipe data has no place for (section 5, **Parts of a recipe**). A page without that data gives no recipe, and a page that marks up only some parts (for example ingredients but not steps) gives only those. Because the server sits inside the home network, it only fetches `http`/`https` URLs, refuses private, loopback and link-local addresses, follows at most three redirects, times out after 5 seconds, and accepts only image content up to 10 MB. The form shows the remote image as a proposal; the server downloads and stores it when the dish is saved. Reading what was fetched is limited too (added 2026-12-05): finding the name, image and recipe in a page, the icon tags in a page, the entries in a feed, or whether a `robots.txt` rule matches an address stops after 2 seconds, and the page, feed or rule is then treated as one that could not be read. A page built to be slow to read would otherwise hold up the whole server, which does one thing at a time.

**Site icons.** Added 2026-11-15 (section 5, **Site icons**). To find a site's icon, the server reads the `<link rel="icon">`, `rel="shortcut icon"` and `rel="apple-touch-icon"` tags of the dish's linked page, largest declared size first (an apple touch icon counts as 180px), then tries `/favicon.ico` on the page's site, which answers even on sites that refuse to serve recipe pages to the server. SVG icons are skipped, like SVG photos. Every fetch goes through the same safe outbound fetch as link previews (same address checks and redirect limit), each image at most 1 MB, and the whole search gives up after 5 seconds. An `.ico` file is read for its largest image (PNG, or a 24- or 32-bit bitmap). The first icon that decodes is stored as a 64×64 PNG (padded to a square with transparency) in the photo directory, named by a new id (`<icon id>.png`), so it is backed up with the photos and served at `/photos/<icon id>.png`.

**Sites that refuse the server.** Some sites answer the server's requests with a refusal, so a link to them imports nothing: the form stays as it is. On a computer the browser bookmark can read the page instead (6.6), and the recipe can always be pasted as text (section 5, **Pasted recipe text**). The server names itself honestly and does not pose as a person's browser to get past a refusal. Known so far: Serious Eats, Simply Recipes, and Food & Wine (403, a bot challenge); Budget Bytes and The Kitchn (403); Food52 (429), all found 2026-11-15; and NYT Cooking (403, a bot challenge on recipe pages), found 2026-12-22, though its pages were still read on 2026-12-09. That refusal is not about the household's address: the same request was refused the same day from a phone's mobile connection.

**First run.** With an empty database the server creates one household (name and time zone from `HOUSEHOLD_NAME` and `HOUSEHOLD_TZ`, defaulting to "Our household" and the machine's zone). People are added in the app.

**Backups.** The app keeps restorable snapshots of the data directory, mainly so that an accidental `pnpm db:seed --reset` can be undone.

- A snapshot is a folder shaped like a data directory (`app.db`, `photos/`) plus `snapshot.json` (when, why, row counts, a fingerprint of the data). Any snapshot can be used directly as `DATA_DIR`.
- Snapshots live beside the data directory, not inside it: `BACKUP_DIR`, default `<DATA_DIR>-backups` (so `./data-backups`). A reset never touches them and copying the data directory does not copy them.
- The database is copied with SQLite's `VACUUM INTO`, which is consistent while the server is running; photos are copied as files.
- When: right before `db:seed --reset` deletes anything; right before a restore; and daily, which the server checks at startup and hourly, taking one only when the newest snapshot is over 24 hours old.
- A daily snapshot is skipped when the data is unchanged since the newest snapshot (same fingerprint: a hash of every row and the photo file names). An empty database (no people, no dishes) is never snapshotted.
- Only the **3 newest** snapshots are kept, of every kind together. A pre-reset snapshot therefore survives until three more snapshots have been taken, at least three days of changes.
- `pnpm db:restore` lists snapshots, newest first, with date, reason and counts. `pnpm db:restore <name>` snapshots the current data, then replaces `app.db` and `photos/` with the chosen snapshot. It refuses while a server is running on that data directory (the server keeps a lock file holding its process id).
- Snapshots are on the same disk as the data, so they do not protect against losing the machine; an off-machine copy of `BACKUP_DIR` is part of deployment.

**API sketch.** Names may be adjusted in the implementation plan; the shape should hold.

| Route | Purpose |
| --- | --- |
| `GET /api/bootstrap` | Household, today's date, people. Since 2026-12-07 it also gives a browser its device cookie when it has none (section 5, **Usage log**). |
| `GET /api/plan?from=&to=` | Days in range with their cooks, cook summaries and day note (or null). |
| `PUT /api/days/:date/note`, `PATCH /api/days/:date/note`, `DELETE /api/days/:date/note` | Set or replace a day's note; move it to another date; remove it. |
| `POST /api/cooks`, `PATCH /api/cooks/:id`, `DELETE /api/cooks/:id` | Add a dish to a day (last); move it to a day and optionally a place in that day's order (last when omitted), which with its own date reorders it; remove it. Once built, the change to a cook also sets the diets the dinner is made to fit (designed 2027-01-01; section 5, **Easy modifications**). |
| `GET /api/cooks/:id` | Cook summary. |
| `GET /api/days/:date` | Everything the rating sheet needs: that day's cooks, all feedback, photos. |
| `GET /api/still-to-rate?person=` | The dinners of the last seven days that this person has given no stars to, newest first, each with its date and its dishes (added 2026-12-28; section 5, **Still to rate**). |
| `PUT /api/cooks/:id/feedback/:personId` | Set any of stars, comment, made_it for one person on one cook. |
| `POST /api/cooks/:id/photos`, `DELETE /api/photos/:id` | Add and remove cook photos. |
| `GET /api/dishes?q=&sort=&archived=&tag=&course=&cuisine=&method=&needs=`, `POST /api/dishes` | Search or list dishes with their stats (archived ones left out, only, or last), filtered by any number of tags, courses, cuisines and methods (added 2026-12-10, cuisines and methods 2026-12-15; diets are tags since 2026-12-22; section 5, **Tags**), or only those that need details (`needs=details`, added 2026-12-28; section 5, **Dishes that need details**). Since 2027-01-01 `q` is looked for in ingredient lists too, and a row says which ingredients it was found by (`foundIn`; section 5, **Search by ingredient**). Create, which is to take the dish the new one is based on and copy its photo (designed 2027-01-01, not yet built; section 5, **A dish made from another**). Once built, the list also takes the check that includes dishes an easy modification would make fit a diet (designed 2027-01-01; section 5, **Easy modifications**). |
| `POST /api/dishes/:id/archive`, `POST /api/dishes/:id/restore` | Archive a dish (it comes off days after today); restore it. |
| `GET /api/dishes/:id`, `PATCH`, `DELETE` | Dish with stats, per-person averages and history, and, once built, the dish it is based on and its variations (designed 2027-01-01); edit; delete. |
| `PUT /api/dishes/:id/photo`, `DELETE /api/dishes/:id/photo` | Upload or replace the dish's own photo; remove it. |
| `POST /api/link-preview` | Title, image URL and recipe (JSON-LD, section 5) for a recipe link. |

Dish cards and dishes in every response carry their site icon's URL (or null); there is no route of its own for sites.
| `GET /api/people`, `POST`, `PATCH /api/people/:id`, `DELETE` | Household members. |
| `GET /api/tags`, `POST /api/tags`, `PATCH /api/tags/:id`, `DELETE /api/tags/:id` | The household's list of tags by group, each with how many unarchived dishes have it; add, rename and remove one (added 2026-12-10; section 5, **Tags**). |
| `GET /api/ideas` | The Ideas shelves (6.9), in order, each a list of dishes with their stats; empty shelves included, for the client to hide. |
| `GET /api/calendar`, `POST /api/calendar` | The calendar feed's path (`/calendar/<token>.ics`), or null before a link has been made; make a link, or a new one in place of the old (added 2026-11-30). |
| `GET /calendar/<token>.ics` | The calendar feed itself, outside `/api` and outside Cloudflare Access: iCalendar (RFC 5545), `text/calendar` (section 5, **Calendar feed**). |
| `GET /api/groceries` | The next 14 days, today first, each with its note and its dishes in the day's order: cook, dish, yield line, ingredient lines, cookbook and link (added 2026-11-23, 6.11). The client builds the list from it with the shared rules of section 5, **Grocery list**, since the days, multipliers and ticks are kept on the device. |
| `GET /api/suggestions` | The suggested dishes for the desktop Plan's recipe box (6.1): the household's date and at most 12 dishes, most likely first, each as the Dishes list gives it with its reason as facts and never its score (added 2026-12-07; section 5, **Suggestions**). |
| `GET /api/internal/dash?days=` | The usage dashboards' view (6.13): the four parts over the last 7, 30 or 90 days or everything, built from the usage log and the household's rows (added 2026-12-09). |
| `POST /api/usage` | What happened on the device, for the usage log, a few events at a time (added 2026-12-07; section 5, **Usage log**). Answers with nothing, and the client ignores a failure. |

## 10. Seed data for development

People: Penny; Theo (notes: tree nut allergy); Hana.

Dishes:

- Black bean soup with toasted cumin seed crema: https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/
- Classic risotto: https://www.seriouseats.com/classic-risotto-recipe-8347844
- New York cheesecake: https://smittenkitchen.com/2010/04/new-york-cheesecake/ (notes: "Scale down by 80%. Use 10-inch springform; cook time with bain-marie is about 30 minutes.")
- Burst tomato galette with corn and zucchini: https://smittenkitchen.com/2013/08/burst-tomato-galette-with-corn-and-zucchini/
- Hamburgers
- Grilled chicken thighs
- Ravioli

The seed includes a site row with an icon for each site the seed links use (Smitten Kitchen, Serious Eats).

The seed creates the starter list of tags and gives every seed dish its tags by the app's rules (section 5, **Tags**), so the filter and the dish page have something to show.

More dishes may be added. The seed should also create enough history to exercise every screen: about two weeks of past cooks with varied ratings and comments, one dish with a split verdict (5, 5, 2), one past cook with no feedback, a day with three dishes, dishes planned across the coming week, a past day whose only entry is the note "Leftovers", and an upcoming day with the note "Out: Thai place". So that every Ideas shelf (6.9) has dishes, it also needs older cooks one to three months back: at least two well-rated dishes last cooked over 30 days ago and not planned, one dish cooked three or more times, and at least two never-cooked dishes with a recipe or link.

So that the Groceries tab (6.11) has a list, three dishes planned in the coming week store ingredient lists that share foods (Black bean soup and Hamburgers both use onion and olive oil; Classic risotto adds butter, stock and Parmesan), while other planned dishes have none (Ravioli, and the free-text Grilled chicken thighs). Added 2026-11-23.

So that Still to rate (6.1) can be seen in each state, the last seven days need a dinner the first person has not given stars to while someone else has, with two dishes on it (one dinner: the button opens its sheet); a second person with two such dinners (the button opens the list; since 2026-12-29); and a third with none. So that dishes that need details show in each place (section 5), one dish with no recipe text is planned in the coming week and needs details (Ravioli), and one is marked No recipe needed (Pot roast); the other dishes without recipe text need details too, and fill the Dishes list's view. Added 2026-12-28.

So that search by ingredient has something to find (section 5, **Search by ingredient**), a food must be in the ingredient lists of two dishes and in no dish's name or tag, and the seed has one as it stands: cheddar, in Hamburgers and in Mac and cheese. Noted 2027-01-01.

So that easy modifications can be seen in each place (section 5, **Easy modifications**), the seed needs a vegetarian dish with an ingredient list whose only dairy is butter, planned in the coming week with its dinner made vegan, and once in the past made vegan too; and a dish kept from Gluten-free by a soy sauce alone. Added 2027-01-01, for when it is built.

So that Based on, Variations and the app's logo as a site icon can be seen (section 5, **A dish made from another**), the seed needs one dish made from another seed dish that has a link and cooks of its own, with a changed ingredient list and no cooks. Added 2027-01-01, for when it is built.

So that the recipe box has a suggested dish of each kind (section 5, **Suggestions**), the seed needs three more things: a dish added in the last few days and never on a day; a dish that is not planned, with an ingredient list sharing a fresh food with a dish planned in the coming week, where few other dishes use that food; and a well-rated dish last on a day three to six weeks ago and not planned. Added 2026-12-07. In the seed as it stood that day the never-made dishes were all added months back, so none would be suggested, and only four dishes had an ingredient list.

## 11. Future work

Not to be built now. Where a decision was already made, it is recorded so it does not need to be reopened.

**Guests and guest rating**

- A guest is a saved person with a name and preference notes, marked as a guest (a `kind` column on `person` when the time comes). Test guest: Kayla (dairy and gluten intolerant).
- Access is by a QR code or link that is **new for each day**. It covers that date's cooks only and stops accepting ratings at 3am local time the following day.
- Opening the link shows "Who are you?" with known guests plus an "I'm new" name field; the choice is remembered on that phone.
- A guest sees summaries of that day's cooks and can edit only their own row.
- Household members can add a guest to a day's rating sheet and enter ratings for them.
- Household members can promote a guest to household member from the Household page.
- The guest path will need to bypass Cloudflare Access.

**Dish status**

- One mutually exclusive mark per dish: none, Keeper (beloved by all), Special occasion (great but a lot of work), Retired (not again). Set by hand, never automatically, shown as a badge wherever the dish appears.
- Retired dishes stay in the Dishes list (filterable) and still appear in planning search, at the bottom with the badge. (Retired became **Archive** in the MVP on 2026-11-15, section 5, with archived dishes in their own view of the Dishes list rather than filtered in it. Keeper and Special occasion stay here.)

**Requests**

Added 2026-11-15. A sketch, not a decision. Requests were one of the features that crept into the first version before the core loop felt right (section 2), so they need a deliberate design of their own before any of this is built.

- **Why.** Ratings share out judging dinner; requests share out deciding it, which is the heavier part of the planner's mental load. Everyone gets a reason to open the app before dinner, not only to rate after it, and children who picked a dinner are more likely to eat it.
- **A planning day.** A household setting ("we plan on Sundays"). Requests for the coming week are open until then. It is household-wide, not per device like food days, so it needs a change to the contract and schema.
- **What can be requested.** An existing dish (found with the same search as the Plan's add dialog) or a free-text wish ("something with mango", "soup night"), optionally for a particular day ("Thursday, Kayla's coming").
- **Who asked.** A request names the person picked in "who are you?" ("Theo asked for this"). It would be the first record that says who acted, which section 4 avoids today, so this is a decision to make on purpose.
- **Where the planner sees them.** In the add dialog under the search results, as a **Requested** shelf first on Ideas, and possibly as a strip above the coming week on the Plan.
- **Closing the loop.** Putting a requested dish on a day links the request to that cook, and the person who asked sees "Your pick is on Thursday". The rating sheet marks the dish "Theo's pick"; later, stats such as "Theo's picks average 4.6".
- **A limit per person,** perhaps one or two a week, so a request is a real choice and seven pizza requests are not a negotiation.
- **Suggestions, not orders.** A request that was not planned quietly expires after the planning day, with no "declined" message, so the feature does not add to the planner's load.
- **No planner role.** Anyone can plan and anyone can request; a request is a note to whoever plans this week, in keeping with "everyone can edit everything".
- **A reminder before the cutoff** ("Requests close Saturday") is where this works best, and it depends on notifications (below). Without them, an in-app banner is a weaker fallback.

**Recipe manager features**

Added 2026-11-15, from a comparison with Paprika, an established recipe manager. Listed, not designed or ordered, except where a priority is noted. Several of them (scaling, unit conversion, grocery lists, pantry, allergy matching, search by ingredient, computed nutrition) need the same foundation: ingredients read into quantity, unit and food ("2 tbsp", "olive oil") rather than stored only as text lines (section 5, **Recipes**). Several also show or edit recipe fields beyond yield, ingredients and steps. Since 2026-11-16 an imported recipe already keeps the page's other fields (section 5, **Recipes**), so for imported dishes the data is there; showing it, and typing it for other dishes, is the future work.

- **Cook mode.** A view of a dish's recipe for cooking from: the screen stays on, the current step is highlighted, ingredients can be crossed off, and tapping a time in a step ("simmer 20 minutes") starts a timer. It could end by asking how it went, opening the day rating sheet for that dish. (Moved into the MVP on 2026-11-24 as the cooking view, 6.12: the screen kept on, with each step showing its amounts. The highlighted step, crossing off, timers and the rating prompt stay here; Paula's cooking does not need them. On 2026-12-01 the cooking view went: keeping the screen on (now a switch) and the multiples moved to the dish page, 6.5, and steps showing their amounts came back here. So did a way to move between a dinner's dishes inside the app, which a broader launch needs: 6.12 has the eight forms tried and why none was taken.)
- **Scaling and unit conversion.** (The grocery list's per-dish multiplier moved into the MVP on 2026-11-23, 6.11, and the same multiples while cooking on 2026-11-24, 6.12; changing the servings to any number and converting units did not.) Change the servings and have the quantities follow, and switch between US and metric measures (some sites' recipes are metric). Scaling needs the yield as a number as well as a line of text.
- **More recipe details:** prep time, active time, servings, difficulty and author. Imported recipes already keep them where the page's recipe data has them (schema.org has `prepTime`, `cookTime`, `totalTime` and `author`, but nothing for active time or difficulty); they would be shown, and typed in otherwise. (Total time, hands-on time and author moved into the MVP on 2026-12-07 as dish details, with course, cuisine, method, diets and description: section 5, **Dish details**. Still here: servings as a number, and difficulty, which has no schema.org property and so waits for tags.)
- **Collections** (lower priority). A named group of dishes ("Thanksgiving", "Sick-day food") that can be put on the plan together. Since 2026-12-10 a tag is the named group (section 5, **Tags**: Occasion and Ours); what is left of this item is putting a tag's dishes on the plan together.
- **Preferences and allergies linked to recipes.** Today a person's notes are free text (section 6.7). Structured allergies and dislikes, for household members and later guests (above), matched against a dish's ingredients, would let the app warn when a dish is planned for a day ("contains pecans: Theo has a tree nut allergy") and let Ideas offer dishes for the whole household that leave such dishes out. Matching needs to know which foods fall under an allergy (pecans are tree nuts), will never be complete, and should be worded as a help, not a guarantee. (On 2027-01-01 Paula raised Nut-free, for a brownie whose optional nuts can be left off, and left it for later: section 5, **Easy modifications**. It would be a diet tag with word rules of its own, and is higher stakes than a diet: it can say only that no nuts are in the ingredient list. Whether it means tree nuts, peanuts or both is open.)
- **Search by ingredient** ("what can I make with chicken thighs"), in planning search and on the Dishes list. (Moved into the MVP on 2027-01-01: section 5, **Search by ingredient**. Kinds of food followed the same day, so that "cheese" finds cheddar. Still future: dishes with either of two foods, or without one; a food as a filter to switch on; a kind used beside another word left for the ingredients; putting first the dishes that use the most of a food; and the pantry, below.)
- **Learning from pasted recipes.** Added 2026-12-14 at Paula's request, for after pasted recipe text is built (section 5, **Pasted recipe text**). The rules were made on the household's own recipes; this would make them more accurate from real use, so that each change to them is tried on every recipe the household has pasted before it goes out. Four parts that work together, and where they are read:
  - **A version for the rules.** A number in the shared code, raised whenever the rules change, carried by everything below. Readings before and after a change can then be compared.
  - **What the reader did**, as a device event in the usage log (section 5, **Usage log**) each time text is read or Read as a recipe is pressed: the version; how many lines were pasted; how many became ingredients, steps, section headings, the name, details or left out; how the ingredients were found (under a heading, or as the run of amounts); which label lines were read (yield, total time, hands-on time, author); and whether the text was not read at all. **Undo** is an event of its own. Counts and fixed words only, never the text, as the log requires.
  - **What the person changed before saving**, worked out on the page at Save by comparing the reading with the text saved, and carried on the same action id as the dish's create or edit (section 5, **Action id**): of the reading's ingredient and step lines, how many were saved as read, edited, deleted, or moved to the other part; how many lines were added; how many left-out lines were put back; and whether the name and details it filled were kept. These say where the rules go wrong without reading anyone's text: steps deleted from the end are notes read as steps, lines moved from the steps to the ingredients are an ingredient list cut short, and a left-out line put back is an ingredient or a step the rules missed.
  - **The pasted text itself**, kept beside the dish on the home machine and never in the usage log, which records no typed text: the text as pasted, the version that read it, and when, in a table of its own (one row per dish, replaced by a later paste, deleted with the dish), at most 64 KB, shown on no screen. With the recipe as the household saved it as the answer, every real paste becomes a test: a new version of the rules is run on all of them by a script on the home machine, as the trials in `docs/design-iterations/` were run by hand, and scored by how many of the household's corrections it would have spared, before it goes out. The script reports counts and which dishes changed, never their text. Open when it is designed: this keeps a publisher's text a second time, beside the dish's own copy of nearly the same words (section 11, **Recipe content and publishers**); it needs a schema change; and a text pasted with Undo pressed is kept or not.
  - Read on the internal dashboards (6.13): how often text is read, undone, or not read at all; and, by version, how many of a reading's lines are changed before saving, and which kind of change is most common.
- **Tags.** In the MVP since 2026-12-10 (section 5, **Tags**): step one, tags on dishes, the household's list and finding dishes by them. Until then this item held what had been decided: on 2026-12-07 Paula chose that what schema.org's `Recipe` has a property for is a dish detail and tags are for the rest, and a first list with word rules was tried on the household's 65 dishes (`docs/design-iterations/2026-12-07-tags/`), where the name gave a main ingredient to 26 and a kind of dish to 25. Still for later: what else a dish is free of (nuts), with allergy matching (above); Ideas filtered by tag; and the steps in section 13. (Gluten-free worked out by the app was here until it was built on 2026-12-26.)
- **Meal types in the planning view** (optional). Breakfast, lunch, dinner or snack for a day's dishes, off by default so a household that only plans dinner sees no change. Not in the MVP (section 3, meal slots).
- (The **calendar feed** moved into the MVP on 2026-11-30; see section 5, **Calendar feed**. Still out: times and reminders, which need a dinner time the plan does not store.)
- **Sharing and export.** Send a recipe to someone, print it, and export the whole collection. Recipes are already stored as schema.org `Recipe` data (section 5), a standard other apps can read.
- **Offline use.** Recipes readable in the kitchen without a connection. Rating offline is harder, since each star saves at once (6.2).
- **Nutrition information** (stretch). From a page's recipe data, or computed from the ingredients against a food database. Further still: connecting to nutrition apps or Apple Health, which would need a native app.
- **Grocery lists and pantry.** A shopping list built from the coming week's planned dishes, with like ingredients combined ("2 onions" and "1 onion, diced"), grouped by aisle, shared by the household and ticked off in the shop. (Moved into the MVP on 2026-11-23 as the Groceries tab, 6.11, with ticks kept on each device. Items added by hand followed the same day, also kept on the device. Still future: a list shared between devices, sending the list to another app such as Reminders, and the pantry.) A pantry of what is already in the house, left off the list, and usable for search by ingredient.

**Other ideas, undesigned**

- Catch-up for missed ratings (for example a "still to rate" strip for recent days). (Moved into the MVP on 2026-12-28: section 5, **Still to rate**. Still future: reminders and notifications, below; a Skip, or any way to say who was not at a dinner; and offering "we did not have this" beside Rate, to take a dinner that was planned and not made off its day.)
- Dragging a day note on a phone (moved into the MVP for dishes on 2026-11-15; see section 6.1).
- Push notifications or reminders to rate.
- Quick-adding recipes via the phone's share sheet without opening the form, or reading the recipe from the page open on the phone (a native share extension; section 11, **Recipe content and publishers**, option 1). (Importing the recipe from a pasted link moved into the MVP on 2026-11-10, and sharing a link to the form on 2026-11-23; see section 6.6.)
- More on the Ideas tab (its four shelves moved into the MVP on 2026-11-15; see section 6.9). Shelves suggested but not chosen: **Everyone's happy** (every person's own average 4 or more, so a 5, 5, 2 split stays off), **your favourites** (top dishes for the person picked in "who are you?"), **Worth another go** (average under 3.5 with comments, showing the latest one; the earlier "needs work"). Also undesigned: search by tag or prep time, which the app does not store.
- Refining Ideas as the household's data grows. With more dishes and ratings, the shelves' simple thresholds and orders will matter more: better ranking (for example weighting recent ratings, how many people liked a dish, how long since it was last made, and not repeating a dish across shelves when there are plenty). And new recipes from sources the household trusts (favourite sites and cookbooks), pulled in as suggestions to try rather than typed in one by one. Both undesigned. (New recipes from sites' feeds were in the MVP as Discover from 2026-11-15 to 2026-12-22, section 5.)
- Suggestions that share ingredients with the plan (added 2026-12-07). When a planned dish uses part of something bought whole ("2 ribs celery"), suggest other dishes that use the same food, so the rest of the bunch gets used: more celery recipes for the same week. (Moved into the MVP the same day, as one of the three parts of the Plan's suggested dishes: section 5, **Suggestions**, which settles where it shows and which foods are worth matching.) Still future: whether an amount left over matters or only the food; and showing them on Ideas or Groceries as well.
- More for the Plan's suggested dishes (added 2026-12-07; section 5, **Suggestions**). Raised and not built: **a dish's own rhythm**, due again once its usual gap between dinners has passed, for when dishes have repeats (the household's data had one); **goes with this**, the dishes served before alongside what is already on a picked day; **fits the day**, by weekday or weekend, a food day or the season; suggestions in the phone's add dialog; a way to say "not this week"; and setting the weights from which suggestions the usage log shows were taken. Also raised: counting a dish page opened lately and not planned as a sign of interest. That would be the first use of the usage log inside the app, which section 5 rules out today.
- Other households, which requires real authentication. The data model already scopes records by household. Opening the app to other households also raises how it takes and shows publishers' recipes (next).

**Recipe content and publishers**

Added 2026-11-15. **Direction chosen the same day: option 1** (below), read the recipe on its site first, then save it and make it the household's own, so the blogger gets the visit and the cook gets one clean view with their own notes. It comes in two stages:

- **Stage 1, built 2026-11-15; removed with Discover on 2026-12-22** (section 5). Discover cards opened the recipe on its site, and Save was offered only after that. What is left is the pasted link, which the server still reads, so sites that refuse the server (section 9) needed stage 2.
- **Stage 2, built 2026-12-22 for computers.** The recipe is read from the page in the person's own browser, by a bookmark (6.6, **From the browser bookmark**), so blocked sites can be saved, and the publisher gets the visit. Two changes from the first plan, both Paula's choice: the server still reads a pasted link where the site allows it, and there is no phone version yet, since these recipes are mostly read on a computer. On an iPhone the share sheet shortcut could do the same with its "Run JavaScript on Web Page" action, from Safari pages only.

Since 2026-11-16 a saved dish also keeps the rest of its page's recipe data (description, author, image addresses, the site's rating, but not readers' reviews), stored and not shown (section 5, **Recipes**). That is more of the publisher's content kept than before, but only for a recipe the household chose to save.

The other options stay recorded: 2 was not chosen; 3, 4 and 5 can still be added to option 1. Not legal advice: get a lawyer's view before the app is opened to anyone else.

*Precedent.* In 2021 Recipeasly, a site that pulled bloggers' recipes into its own clean pages without a visit to the blogs, closed within days after food bloggers objected. Importing one recipe a person has read, for their own use, is what apps such as Paprika do, and publishers broadly tolerate it.

*The tension.* For a cook, one clean, consistent recipe view is much of the app's value: recipe sites are hard to cook from, with heavy ads and long text before the recipe. Publishers earn from people visiting their pages, so they object to their recipes being read without a visit, to their content being stored and shown to people who never chose it, and to paywalls being bypassed. Importing one recipe from a link a person pasted, for their own use, is what apps such as Paprika, Mela and Crouton do, and publishers broadly tolerate it. (In the US an ingredient list is generally not protected by copyright; the wording of the steps and the photos are.)

*What the design did before stage 1, which these options address.* (Kept as written then; Discover has since been removed.)

- Discover's server read every new recipe's page and stored its full recipe and photo URL, whether or not anyone in the household opened it. Stage 1 keeps only the name and photo URL.
- The new recipe page (6.10) showed the full stored recipe before it was saved, including recipes from NYT Cooking, which needs a subscription to read on its site. Stage 1 removes the page.
- A saved dish stores a downloaded copy of the page's photo (6.6). Unchanged.
- The server did not check a site's `robots.txt`. Stage 1 checks it for Discover's own reads.
- Several sites already refuse the server (section 9, **Sites that refuse the server**). A server on shared hosting is likely to be refused more often than one on a home connection.

*Options.*

1. **Read the recipe on the person's device.** The page is loaded in the person's own browser, so the publisher gets the visit and its ads, and the recipe data is read from that loaded page when they tap Save. The server never fetches recipe pages. This is how Paprika's built-in browser and Safari's Reader view work. Sites that block the server stop mattering, and a paywall is respected without special rules: a subscriber can save a recipe from a subscription site and others cannot. Ways in: an iOS share extension (it can run a script on the open page, so it needs a small native app), a browser inside a native app with a Save bar, or a bookmarklet or browser extension on desktop. Cost: going from Discover to a saved dish becomes open, look, Save, instead of one tap.
2. **Show ingredients only before saving.** Keep Discover and its one-tap Save. The new recipe page shows the title, a thumbnail, the source and the ingredient list (what people judge a recipe by), but not the steps or the full-size photo, with "Read on <site>" for the whole page. Subscription sites show no stored recipe before saving. Saving stays a deliberate import by one household, like pasting a link on the dish form. This is the smallest change to the current design.
3. **Make the recipe view the household's working copy.** Put the household's own layer beside the steps: its notes, ratings and past comments ("came out dry last time"), scaling, substitutions and a cook mode (one step at a time, screen kept on, timers), with the source and a "View original" link always visible. This makes the view more clearly a personal tool; it does not change who owns the steps' wording. (Since 2027-01-01 a recipe the household has changed can be saved as a new dish of its own, which says what it was based on and keeps the original's link: section 5, **A dish made from another**. Substitutions shown against the original's lines stay here.)
4. **Agreements with publishers.** An opt-in program for creators, who get visitors, credit and aggregate numbers ("cooked 340 times, rated 4.6"), and in return allow the full recipe in the app with a link back. Agreements with the ad networks that run many food blogs (Raptive, Mediavine), so one agreement covers many sites. A share of subscription revenue paid to creators by how often their recipes are cooked. All of these need an audience first.
5. **Content with no publisher.** Family recipes typed in, or read from photos of handwritten cards; cookbooks the household owns (cookbook title and page already exist); recipes shared between households; public-domain sources such as the US government's MyPlate Kitchen. Later, Discover could draw on what similar households rated highly instead of publishers' feeds.

*Smaller measures that fit any option:* honour `robots.txt`; send an honest user agent with a contact address; give publishers a way to opt out; show publishers' photos from their own sites, or store only thumbnails, rather than storing full-size copies; keep the source and a link to the original visible wherever a recipe is shown.

*Sharing and export* (**Recipe manager features**, above) should keep to the same line: sharing a saved recipe with another household sends its link and the household's own notes, not the publisher's full text.

*Raised and flagged as a risk:* rewriting a recipe's steps with AI so they are no longer the publisher's words. It is likely to anger publishers more than copying, and its legal standing is unclear.

**Considered and declined for now**

- Attendance ("wasn't here", "didn't eat it"): a blank row is enough.
- A "did you make it?" confirmation step: replaced by the activity rule.
- "Rate as…" switching: replaced by the row-per-person sheet.
- An "entered by" audit trail on ratings. (Taken up on 2026-12-07 in the usage log, section 5: recorded for every change, shown nowhere in the app.)

## 12. Constraints for the implementation plan

- **Mockups gate the build.** The first deliverable is a clickable mockup on fixture data with no server: Plan (grid and list, with past, today and future days), add in place, the day rating sheet with three dishes, cook summary, Dishes, dish page, dish form, Household, and the who-are-you picker, at phone and desktop widths. Nothing else is built until Paula approves it.
- The mockup is built with the real client stack and UI kit so approved screens are kept, not redrawn.
- The UI kit comes before feature screens.

## 13. Open items

- How the snapshot folder (`BACKUP_DIR`) is copied off the home machine (local snapshots are decided; see section 9, **Backups**).
- Exact palette, fonts and layout breakpoint, to be settled in the mockups. (Settled again for the look of 2026-12-08, section 8.)
- **A lasting way to cook a dinner's dishes together.** The form of 2026-12-01 (6.12) is short-term only, by Paula's decision: it has to be replaced, or decided afresh, before any broader launch.
- Which tab Chrome shows after Cook opens several (6.12). The app asks for the first dish; what the browser does has not been noted in use.
- **How the usage log is read.** Settled 2026-12-09 by Paula: on internal dashboards at `/internal/dash` (6.13).
- **Suggested dishes** (section 5, **Suggestions**; 2026-12-07). The rules are agreed, and so is how they look (6.1, chosen from mockups the same day). Still open:
  - How they look in a window under about 1200px, where the box is all rows. Settled 2026-12-08 for a row while a day is picked: its reason is one line, cut short (Paula; 6.1). Still open: the form was built without a mockup and has not been drawn; and whether a cut line says enough. As built at 1024×768 every reason is cut, the short ones too: a shared food keeps its first food or most of it and loses the day ("Uses parmesan c…", "Uses fresh basil, li…"), a never-had dish keeps its number ("Added 3 weeks a…"), and a liked and rested dish keeps its average and loses the unit ("★ 5.0 last had 5…"). Four rows are in view there, where three were; the names, which wrap to two or three lines beside Add, and the box's head now take the room. Reported to Paula, whose call the wording is (implementation plan section 19, **As built**).
  - Telling dinners from desserts and baking, which Paula is taking to a design of its own.
  - Whether foods should match on their main word, so that "onion" and "red onion" are one. Tried during the build and not adopted; what it joined is in implementation plan section 19, **As built**. Paula's to decide.
  - The weights. Liked and rested above all: it was only ever tried on sample dishes, and should be tried on the home machine's data.
- **Dish details** (section 5, **Dish details**; 2026-12-07). The design is agreed (section 14). Still open:
  - Whether the places chosen for the details on the dish page and the form (6.5, 6.6; 2026-12-09) are right, which use will show. They were chosen without mockups, at Paula's word.
  - Running `pnpm db:reread-links --write` on the home machine (section 5, **Reading old links again**). Built and tried on 2026-12-09 (three pages, on a copy); not yet run on the household's data.
  - How suggestions use the course (**Suggestions**, "Dinner or not"): which courses count as a dinner, and by how much the rest are held back.
- **Tags** (section 5, **Tags**; 2026-12-10). Step one is built. Still open:
  - Step two: suggestions that use the course, so that only mains are suggested as dinners and sides are offered once a day has a main (jobs 2 and 3; the same question as "Dinner or not" above).
  - Step three: a note on the Plan when a main ingredient or kind of dish repeats in the week (job 7).
  - Step four: averages by tag and by person, shown only once a tag has enough rated dinners (job 8).
  - Running `pnpm db:assign-tags --write` on the home machine, after the old links have been read again; and once more after 2026-12-22, for diets.
  - The diet rules (2026-12-22) were tried on 28 dishes with an ingredient list, and are for use to judge. Dishes with no ingredient list get no diet until someone gives one.
  - Where the tags sit on the dish page and the form, how the filter and the Household page's list look, and whether Plan search needs a list of tags to pick from: all chosen without mockups, for use to judge. So were picking tags by typing, the row of what is on, and the links on the dish page (2026-12-15).
  - Whether course, cuisine and method should also be stored when a dish is added, to match tags. Asked of Paula on 2026-12-10 and not answered; they stay worked out when shown.
- **Still to rate** (section 5, **Still to rate**; 6.1; 2026-12-28). What it is for and its two rules were chosen by Paula. Made while building, while she was away, and hers to judge from use:
  - That a dinner is a day and stars on any one of its dishes take it off the list, so rating the main alone is enough.
  - Its form on the Plan, since 2026-12-29: one small button beside the word "Plan" over the title ("3 to rate"), which opens a list of the dinners over the page, or the sheet at once when there is only one. How much it says and that it never moves tonight down are Paula's (section 5); the button, its place, its words and the one-dinner shortcut were made while building, without a mockup. (The first form, rows above the days, she turned down on 2026-12-29.)
  - That a person added to the household sees the week before they were added.
  - Whether the internal dashboards should read its two usage events (6.13). Not yet.
- **Dishes that need details** (section 5, **Dishes that need details**; 2026-12-28). What it is for, which dishes count and where "fine as it is" is kept were chosen by Paula. Made while building, while she was away, and hers to judge from use:
  - The words: "Needs details" for the mark and the view, "No recipe yet" on the dish page, "No recipe needed" for the switch.
  - Where each sits: the mark as the dish's line on the Plan, in the quiet style; the view reached from the Dishes list's count line; the switch under the empty recipe box. Built without mockups.
  - That the dishes there were before all need details until gone through, the ones known by heart included. On the home machine that is likely most of the name-only dishes; a command to mark a batch was not built.
  - That the view's rows do not say what each dish has to go on (a link, a cookbook page, only a name).
- **Search by ingredient** (section 5, **Search by ingredient**; 2027-01-01). What it is for, that every word must be found and that a result names its ingredient were chosen by Paula. Made while building, and hers to judge from use:
  - That a word typed need only begin a word of a food, so "chicken" finds chicken stock and "butter" finds butternut squash.
  - That dishes found by an ingredient come after those found by a tag or detail in the Plan's search.
  - How the ingredient is shown: cut at the end of its food, in place of the average and last cooked in the Plan's search, after them on the Dishes list. Built without a mockup.
  - That search does not say how many dishes have no ingredient list to look in. How many there are on the home machine has not been counted.
  - Whether the internal dashboards should read the new count (6.13). Not yet.
  - Kinds of food: that they are wanted, and a wide list with a command to find its gaps, were chosen by Paula. Made while building: that a kind is used only for the one word left for the ingredients, so "cheese spinach" does not use it; what is in each kind, with lentils among beans, leeks among onions, tuna and anchovies among fish, and sausages a kind of their own and not pork; and leaving out vegetables and dairy. `pnpm db:food-kinds` has not been run on the home machine.
- **A dish made from another, and suggested tag changes** (section 5, **A dish made from another**; **Tags**, Suggested changes; 6.5, 6.6; 2027-01-01). What it is for, the three kinds of change and the choices listed there are Paula's. Not built. Still open:
  - Her OK for the new column, `dish.based_on_dish_id`, and for the additions to the contract.
  - The words and where each part sits, written without a drawing: "Save as a new dish" and the line under it, "Based on" in Source, "Variations" after it, and the line of suggestions under the form's Tags line.
  - Whether the link, the author and the page's other properties should come along to the new dish as they are. They do, so that the original page stays one press away, but "By" then names someone who did not write the changed recipe.
  - A diet given by hand that the rules never gave is not taken off when a food that breaks it is added (**Tags**, Suggested changes, "Where it falls short"). Raising a diet whenever a changed line rules it out would close that, and would question tags people set knowingly. Asked of Paula on 2027-01-01 (should a diet set by hand hold whatever the recipe later says?) and not answered.
  - Diets kept in step only on the form: whether that is enough, or diets should be worked out whenever a dish is shown, which was the recommendation and is the way a better rule would reach every dish (**Tags**, Suggested changes, "How that was chosen"). For use to judge.
  - The command's pass for dishes whose recipe came after they were added (**Tags**, **Dishes whose recipe came after they were added**) was written to make "old dishes are fixed by the command" true, and was not put to Paula as a choice. It would also put back a diet someone took off by hand from a dish left with none.
  - Whether a recipe changed and saved as the same dish should show anywhere that it differs from its source. Left out for now.
- **Easy modifications** (section 5, **Easy modifications**; 6.1, 6.4, 6.5, 6.11; 2027-01-01). What it is for and the choices listed there are Paula's. Not built. Still open:
  - Her OK for the new column, `cook.made_as`, and for the additions to the contract. That the choice is kept on the dinner was inferred from her answers (the grocery list buys the substitute, and the dinner says afterwards how it was made), not said by her in those words.
  - Trying the rules on the household's recipes before anything is built, as the diet rules were: which dishes come out as "can be" each diet, and whether each named change is one she would make. The lists are from her examples and the diet rules' word lists alone.
  - Two changes at most. Suggested to her and not answered.
  - The list of known swaps: butter, milk, honey and stock are in. Whether gluten-free pasta for pasta, and a starch for a spoonful of flour, belong on it.
  - Which foods count as depending on the brand for Dairy-free (dark chocolate, puff pastry), where the diet rules only say "made with dairy more often than not".
  - The words, and where each part sits, written without a drawing: "Can be vegan: …" under the tags, "Make it vegan" in This cook, "Made vegan" in the history, the small "Vegan" on the Plan, and the check's words.
  - That choosing it takes a step after planning (open the dish at that dinner). Offering it where a dish is put on a day was not designed.
  - Nut-free, left for later by Paula (section 11, **Preferences and allergies linked to recipes**).
- **Pasted recipe text** (section 5, **Pasted recipe text**; 6.6; 2026-12-14). Confirmed by Paula as drafted on 2026-12-15, with the two rules from the three-bean chili, and built the same day: reading at once on a paste, the title becoming the name when the name is empty, and "Source" left out rather than taken for the author. Still open:
  - Trying the rules on more recipes pasted for real: about ten, copied from recipe pages in a browser on a phone and a computer, from a note, from an email, and from a photo through Live Text. So far one, the chili; the rest of the trial is on the household's own recipes, which the rules were made on. Paula chose to build first and learn from use.
  - What to record to make the rules more accurate from use, and when (section 11, **Learning from pasted recipes**). Not in the MVP.

## 14. Decision log

| Decision | Choice |
| --- | --- |
| Planned vs cooked | One `cook` record created at planning; it counts only once it has activity. |
| Non-cooking nights and special days | A day note: one line of text per day, shown at the top of the day, not a dish and not a cook, never rated or counted; it moves like a dish, and a move onto a day with a note is refused (2026-11-15). Notes show one of three icons (leftovers, dining out, any other note), recognised from the note's words rather than a stored kind, so the contract and data stay as they are (2026-11-16). A quick pick takes an optional detail, kept in the note's text as "Leftovers: Lasagna" rather than a separate field, for the same reason; "Eating out" became "Dining out" (2026-11-17). Rejected: a "Leftovers" dish (it would pollute search, stats and the rating sheet) and a cook with no dish (it would break the one-dish-per-cook model). |
| Opening a cook | The dish page, read-only, with that cook picked out above the numbers and a prominent Rate / Edit ratings button leading to the sheet (2026-11-14). Until then each cook had its own summary page. |
| Order within a day | Household-chosen, stored as a position on each cook; first added at the top by default; reordered by dragging on desktop, and on a phone by press and hold, which leaves the Plan in a Reorder mode with handles and a Done bar (2026-11-15). Before, always the order added. |
| Rating layout | One sheet per day, a section per dish, a row per household member; stars save on tap. |
| Rating sheet on desktop | A modal over the page it was opened from, at the same address (2026-11-11); full-screen on a phone. |
| Rating scale | 1 to 5 stars, whole stars. |
| Rating prompt | A Rate button on today. Since 2026-12-28 also Still to rate, below. (Until then: today only, no catch-up prompt.) |
| Attendance | Not tracked. |
| Desktop planning | The days in a column beside a **recipe box** of dishes to choose from (the "worktop", section 6.1), since 2026-11-24: a rolling span from yesterday, each day a meal card of equal rows with every name in full, and "+" picking a day for the recipe box to add to. Chosen from three layouts mocked after agreeing what the page is for, kept in `docs/design-iterations/2026-11-24-plan-worktop/`. Before that, a week grid: "+" on a day opened a search dialog (inline search until 2026-11-11), and from 2026-11-15 each day was a fixed-height collage tile (a photo mosaic over a list of dish lines), chosen from four mocked alternatives kept in `docs/design-iterations/2026-11-15-plan-desktop/`. The tile cut names short and hid the dish menu on busy days. From 2026-12-08 a day's dishes are one under another, each the full width of its meal card, at Paula's request; until then they were two across, and one across only in a card too narrow for two names. |
| Dish headline number | Plain average of all ratings, with per-person averages on the dish page. |
| Editing rights | Every household member can edit everything; no audit trail. (Since 2026-12-07 the usage log records who entered a change, below; it is shown nowhere and limits nothing.) |
| Deleting | History is protected: cooked dishes cannot be deleted; removing a cook with activity needs confirmation. |
| Archiving | Added 2026-11-15 with Paula's OK: a cooked dish can be archived instead (`dish.archived_at`), leaving the Dishes list, Ideas and Schedule while its history stays; Restore undoes it. Never-cooked dishes are still deleted. Both were chosen over one mechanism: delete is right for mistakes and duplicates, archive for dishes with ratings worth keeping. Archived dishes come last in planning search, as section 11 had planned for Retired. A soft delete hidden everywhere (past days included) was considered and declined: it loses the history from view and cannot be undone in a household where anyone can edit anything. |
| Guests | Out of the MVP entirely; design recorded in section 11. |
| Dish status marks | Out of the MVP; design recorded in section 11. |
| Hosting | Node server and SQLite on the always-on home machine, behind Cloudflare Tunnel and Access. The home machine is a Raspberry Pi; the server runs in a Docker container beside a `cloudflared` container, both restarted by Docker on boot and on failure (2026-11-21, answering the open item on the home machine's operating system). Chosen over a systemd service: one file describes both processes, and the Pi needs nothing installed but Docker. |
| Backups | Automatic snapshots beside the data directory (before a reset, before a restore, daily when changed); keep the 3 newest; `pnpm db:restore`. |
| Recipe import | In the MVP (2026-11-10): pasting a link on the dish form fills the recipe from the page's schema.org `Recipe` data, with the same keep-what-you-chose rules as name and photo. Share-sheet adding stays out. |
| Share-to | Added 2026-11-23 with Paula's OK: an Apple Shortcut in the share sheet opens `/dishes/new?link=…`, which imports the link as a paste would; the person saves. Chosen over a Web Share Target (Safari on iPhone does not support it) and over a native app with a share extension (a separate app to build, sign and install). No change to the contract or schema. |
| Imported dish name | The recipe data's own `name`, else the page title, with the site name and the word "Recipe" removed; nothing else rewritten (2026-11-10). |
| Site icons | Added 2026-11-15 at Paula's request: a dish linked to a website shows the site's favicon as a badge on its card's photo and in front of its link on the dish page. Stored once per site (a `site` table keyed by host, the icon a PNG beside the photos), since recipes come from a handful of sites; not per dish. Found from the page's icon links, then `/favicon.ico`, on save and at startup; a missing icon is retried at most weekly. Adds `siteIcon` to dishes in the contract frozen on 2026-11-10. |
| Recipe storage | schema.org `Recipe` JSON-LD with yield, ingredients and steps (or free text), edited as one text box in a fixed layout and converted on save (2026-11-10). Since 2026-11-16, at Paula's request, an imported recipe also keeps every other property of the page's Recipe data, stored but not shown, so later features need not read pages again; a change to the contract frozen on 2026-11-10 (`Recipe` accepts other properties). Reviews and comments are left out (chosen by Paula over keeping everything): they are other people's words and can be very large. |
| Identity | No login; a "who are you?" picker stored per device. |
| Food days | A fixed list of food days with emoji, shown with the holidays; on by default, turned off per device on the Household page (2026-11-15). Per device so it needs no change to the data contract or schema; a household-wide setting would need both. Holidays got the same per-device toggle on 2026-11-21, for the same reason. |
| Ideas tab | Moved into the MVP on 2026-11-15, ahead of the original plan: a third tab (Plan, Dishes, Ideas, Household) of four fixed shelves (Most-loved, Try something new, Bring it back, Your heavy rotation) with a Schedule button on every card; dishes already planned are left off. Built from a new `GET /api/ideas` view whose shelf rules live in the shared rules, which adds to the contract frozen on 2026-11-10 (with Paula's OK). Thresholds: Most-loved 4.0+ from 3+ ratings; Bring it back over 3.0 and more than 30 days; Your heavy rotation 3+ cooks and 3.0+; a recipe can be recipe text, a link or a cookbook title. |
| Discover | Added 2026-11-15 with Paula's OK: a fifth Ideas shelf, last, of recipes recently published by a fixed list of six sources read from their RSS feeds every 6 hours; each opens on its own site and, once opened, saves as an ordinary dish in one tap (revised the same day, see **Publishers' recipes** below; first designed and built with a read-only page in the app); "Not for us" hides it for the household. Only items whose page has recipe data are shown, which filters out articles and blocked sites without per-site rules. A new `feed_item` table and additions to the contract (the Ideas view, a new-recipe view, hide and unhide). Sources included and excluded, with reasons, in this document's history; Serious Eats, the first site asked for, is excluded because it blocks the server. A separate Discover tab was not chosen: the Ideas tab already answers "what should we have?". |
| Publishers' recipes | Chosen 2026-11-15 by Paula, after weighing five options (section 11, **Recipe content and publishers**): a recipe is read on its own site first, so the publisher gets the visit, then saved as the household's own dish. Stage 1, now: Discover cards open the site and offer Save only once opened on that device; saving reads the page again like a pasted link; the server keeps no recipe in advance; the new recipe page (6.10) and `GET /api/new-recipes/:id` are removed, and `preview` holds only name and image (a change to the contract frozen on 2026-11-10); Discover's own reads honour `robots.txt`; subscription sites (NYT Cooking) save as a link without the recipe. Stage 2, future: read the recipe from the page in the person's own browser. Rejected: an ingredients-only preview in the app before saving (option 2). Reason: a clean, consistent view to cook from, without taking bloggers' visits, as Recipeasly did in 2021. |
| Groceries | Added 2026-11-23 with Paula's OK: a fifth tab, between Ideas and Household, listing what to buy for the days picked from the next 14, from the dishes' ingredient lines. Per-dish multipliers (Skip, ×½ to ×4), chosen over one multiplier for the whole list, so one dish can be doubled for lunches. Like ingredients are one line with their amounts added up where the units allow (US and metric are not converted into each other), chosen over listing each dish's amount unsummed; each line names its dishes, each with its own amount (added the same day, at Paula's request). Sections from a fixed word list in code. The list is worked out from the plan each time and never stored; days, multipliers and ticks are kept on the device, chosen over a list shared through the server, which would need a new table. Ingredient lines are read when the list is built, not stored as quantity, unit and food, so recipes and the schema are unchanged. Adds `GET /api/groceries` to the contract frozen on 2026-11-10. Items added by hand (the same day, at Paula's request) are read like ingredient lines and joined to the recipes' lines of the same food, kept on the device with the ticks for the same reason; "Clear ticks" removes the ticked ones. A hand-added item with a negative amount takes it away from its line, for what is already in the house until there is a pantry (the same day, at Paula's request). A line can be dragged to another section when the word list gets it wrong (the same day, at Paula's request); the choice is remembered on the device by food, chosen over a list shared through the server for the same reason. |
| Cooking view | Added 2026-11-24 with Paula's OK, moving cook mode and multiples while cooking in from section 11 (6.12): a day's recipes together, the screen kept on, a multiple per dish in the Groceries steps, and each step showing the amounts it calls for. What it is for was agreed before any form was drawn: one cook on one device, going back and forth between two or three recipes, measuring as they go, with multiples as one-offs. So it is a reading view, and the highlighted step, crossing off, timers and rating prompt of the section 11 sketch were left out. The multiple is kept on the device like the Groceries multipliers, so no change to the contract or schema is expected. Form chosen 2026-11-25 from three mocked on the household's Thanksgiving recipes, kept in `docs/design-iterations/2026-11-24-cooking-view/`: one dish at a time on a screen of its own, with the day's other dishes one tap away. Runner-up: up to three recipes side by side (smaller type, needs a wide window). Not chosen: a Cook switch on the dish page (the other dishes are other pages). A step's amounts go under the step as the recipe's own lines, chosen over writing them into its sentence, where a wrong match reads as fact. It opens from today on the Plan and from any dish page; a dish's notes are shown; and the multiple is the same one as on the Groceries list, both ways (section 5, **Cooking amounts**; 6.1, 6.5, 6.11). Changed 2026-11-26, after Paula used it on Thanksgiving in a window about 950px wide: the ingredient list folds away above the steps unless there is room for it beside them, and a step's amounts are at the step's size with the amount in bold. Then, the same day: she measures everything first, not as each step calls for it as agreed on 2026-11-24, so the whole list is open above the steps (beside them where there is room), and the amounts in the steps are a switch that starts off (mockups in `docs/design-iterations/2026-11-26-cooking-view-narrow/`). Removed 2026-12-01: the next row. |
| Cooking from the dish page | **Short-term only** (Paula, 2026-12-01): good enough for this household now, and the app cannot go to a broader launch with cooking in this state. The cooking view is removed and the dish page is the one place a recipe is read and cooked from, found while counting the ways a dish is viewed (the recipe was read in two places). Paula liked moving between the day's dishes in the cooking view and not the view: a separate screen, without what was said the last times, and without the photos. The dish page gains the multiple, a switch to keep the screen on (a switch, starting off, at Paula's word the same day: not on whenever the page is open), the recipe's reading sizes, and Last time beside the recipe; "Amounts in steps" goes. Each control is by what it changes: Keep screen on with the page's buttons by the title, the multiple on the yield line, or beside the word "Amounts" when a recipe has no yield (chosen the same day from three placements, so that the page's buttons and the recipe's are not two rows). Unit conversion was raised and left out of the MVP as before. For moving between the day's dishes, eight forms of a selector on the dish page were drawn in three rounds and none was taken: a strip under the dish's title (the wrong way round: the dinner holds the dish); a rail down the side, and a bar, tabs or a row of photos above the title (complicated to use); and a plain line of links (did not look right). Chosen instead, Paula's idea: no selector in the app; Cook on today's desktop Plan opens each of the day's recipes in its own browser tab. It needs pop-ups allowed once in each browser (tried in Chrome) and works on a laptop only, which is where Paula mostly cooks, so the phone takes the plain route through the Plan tab. No change to the contract or schema. Boards in `docs/design-iterations/2026-11-30-dish-page-cooking/` (6.5, 6.12, 6.1; section 5, **Cooking amounts** and **Calendar feed**; section 13). |
| Calendar feed | Added 2026-11-30 at Paula's request, from section 11. For seeing the plan beside the rest of the week, not for reminders, so one all-day event per day with no times or alerts; day notes included, before the dishes, since a night out is exactly what a calendar should show. All history rather than only upcoming days (Paula's choice, after checking it has no technical cost: a few hundred small events a year), so the calendar keeps a record and nothing vanishes from it. A secret link outside Cloudflare Access, which a calendar app cannot pass, with **Make a new link** on the Household page to replace it if it leaks, chosen over a token set on the Pi (no way to change it from the app). Adds a `calendar_feed` table and `GET`/`POST /api/calendar` to the contract frozen on 2026-11-10. |
| Security read before publishing | 2026-12-05, when the repository was made ready to be public (section 9, **Access** and **Link preview**): the server refuses paths with dot segments and changes sent from other sites, and limits the time it spends reading a fetched page. The same day: a limit on the size of request bodies, response headers that restrict what a browser does with the app's pages (**Response headers**), and a named version of the `cloudflared` image. Access is still the only gate and the app still has no login. 2026-12-07: a dish's link has to be an `http` or `https` address (section 7). |
| Internal pages and usage dashboards | Added 2026-12-09 at Paula's request (6.13): pages under `/internal` are for whoever runs the app, not end users, and are free of the brand book and the rules about what users see; the first is `/internal/dash`, four dashboards over the usage log (rating tonight, planning, getting recipes in, friction). Chosen over a `pnpm usage` report (section 13). |
| Request timing | Added 2026-12-08 at Paula's request, after a slow spell on the deployed app that no probe by hand could trace (section 9, **Request timing**): a `Server-Timing` header on every response, a line in the server's output for a request of 300 ms or more, and a line when the server was held up for 250 ms or more. In the server's output and on its responses only, chosen over keeping times in the usage log or the database, which would change the contract. A slow request's line has no query string and no calendar token. |
| Usage log | Added 2026-12-07 at Paula's request, to see what is used and how the main journeys go (section 5, **Usage log**). For this household, not a wider launch. First-party only: events are stored in the app's own database on the home machine, chosen over any outside analytics service, which the content policy forbids anyway. It records who entered each change (the name picked in "who are you?"), reversing "no entered by" from section 4 and section 11, and on which device, by a random id in a cookie the server sets, chosen over an id in `localStorage`. Entered-by is not shown in the app (Paula), and lives in the log, not on the rows. Events say which dish or dinner they were about but never carry typed text (Paula); each event's details are a fixed list the server checks. An event's time is a whole number of microseconds since 1970 by the server's clock, in `event_time` (Paula); its dates are the household's, not UTC, and named `_local`, with the household's offset from UTC kept beside them for time of day (Paula); and each event says whether the server or the device recorded it. Kept forever (Paula). A device has no name and nothing about devices is shown in the app (Paula), chosen over a name field on the Household page; so a phone's browser and its home-screen icon stay two devices. Wanted from devices: phone or computer, and which particular device; not telling people apart by device. Some devices are shared, so a device with more than one picked name is read as shared. Kept as they were: anyone can be anyone, the Access identity is ignored, no attendance, no "did you make it?" step. Added the same day, before any of it was built, after listing the analyses wanted (does the loop close, where planned dishes come from, use of each feature by week, getting a recipe in, use on the day, time of day): an action id joining a page's report to the change it led to; the control that put a dish on a day; refused changes; the build's version on every event; an event for the app shown again; and counts of grocery lines, ticks and the cards Ideas showed. Left out: making events for what happened before the log began, from the rows already there; and any sign that a dinner was cooked, which would need the "did you make it?" step. Two new tables, `POST /api/usage` and four request headers added to the contract frozen on 2026-11-10. How the log is read is open (section 13). |
| Suggested dishes | Added 2026-12-07 with Paula's OK (section 5, **Suggestions**; 6.1): the desktop Plan's recipe box puts first the dishes most likely to be cooked next. For the whole-week sit-down, not the picked day (Paula). One ranked list of mixed kinds, each dish showing its reason, chosen by Paula over shelves; mixed by one weighted score, chosen by Paula over the kinds taking turns, which was the recommendation given there is no history to set weights from. Three parts added up: never had (3 points on the day a dish is added, halving every 14 days), shares a fresh food with a planned dish (up to 2, rarer foods counting for more), liked and rested (up to 3). Suggested from a score of 1.0, at most 12; a dish planned, or had in the last seven days, never. No penalty for a dish with no recipe to cook from (Paula: those are the dishes the household knows, and is likelier to make); such dishes fade like any other, chosen by Paula over a steady score. Any past day on the Plan counts as had, rated or not, for suggestions only (Paula), leaving "counted cooks" as it is everywhere else. Dinner or not is left out, for a design of its own (Paula). Worked out when shown, with no new table; the contract gains one view, `GET /api/suggestions`, with Paula's OK of 2026-12-07. Moves "suggestions that share ingredients with the plan" in from section 11, added there the same day. Tried on a copy of the household's data, which had three dinners ever picked from the recipe box, so the weights are a first pass to be checked against the usage log. Their look was chosen by Paula the same day from three forms mocked on the household's dishes (6.1): a ranked list of dish rows over the other dishes' cards, six showing and the rest behind "6 more suggested", the reason as the row's line, a shared food naming the day ("like tonight's dinner") and not the planned dish, and a dish just added holding its place. The same cards four across, and rows two across, were drawn and left out. On 2026-12-08, from the built screen at 1024×768 and before the branch was merged ("Fix narrow first"), Paula decided the one thing about the window under about 1200px that the mockups had not drawn: with a day picked, a suggested row's reason is one line, cut short with an ellipsis, since beside Add it ran to three lines and three rows filled the box. Browsing at that width, and everything from 1200px, stay as built. On 2026-12-09 Paula raised a shared fresh food from up to 2 points to up to 5; what that did to the list on the household's dishes is in section 5 (**How it was tried**). |
| Unrated dinners count as cooked | 2026-12-22, chosen by Paula: a dish that was on the Plan on a day before today counts as cooked, whether or not anyone left feedback, everywhere times cooked and last cooked are used (section 5, **A planned dish and a cooked dish are the same record**). Dishes the household had eaten were showing as "Never cooked" because nobody had rated them. It widens to the whole app the rule Suggestions had used since 2026-12-07. Accepted with it: a dinner that was planned and skipped counts until it is removed from its day, and a dish with a past day on the Plan is archived rather than deleted. Not chosen: changing only the words "Never cooked". No change to the shape of the contract or the schema. |
| Dish details | Added 2026-12-07 at Paula's request and built the same day (section 5, **Dish details**). Asked for as a scheme of tags that the household can see and edit and the app fills in by itself; Paula chose to widen what a dish stores first. Her rule: what schema.org's `Recipe` has a property for is a detail kept in the recipe's JSON-LD (course, cuisine, method, diets, total time, hands-on time, author, description), and tags are for the rest (section 11). No schema change, since the recipe column already holds a page's other properties; a change to the contract frozen on 2026-11-10. Course, cuisine and method are worked out from the name and ingredients when nothing is stored, tried on the household's 65 dishes (every dish got a course, two seen wrong); a diet is never worked out, after one wrong Vegetarian in 20. Confirmed by Paula the same day, as drafted: the lists (eight courses, six cuisines and seven methods, with cuisine and method also taking other words); working course, cuisine and method out when shown, not storing them; a dish without recipe text holding details, which stay when recipe text is emptied; and hands-on time kept as schema.org's preparation time. Still open in section 13: reading old links again, where the details sit, and how suggestions use the course. On 2026-12-09 Paula asked for sensible places for the details and for old links to be read again without burdening the sites: each detail now sits where it is used (what the dish is above its name, the description under it, the times on the yield line, the author in Source; the form's Details line moved up under the cookbook), and `pnpm db:reread-links` reads each old link once, one request at a time, at least 20 seconds apart on any one site, after its `robots.txt`, listing first and changing nothing without `--write`. On 2026-12-22 diets left the details and became the Diet group of tags (see Tags). |
| Tags | Added 2026-12-10 at Paula's request (section 5, **Tags**). Of ten jobs tags could do she took all but finding a half-remembered dish. Six fixed groups (main ingredient, kind of dish, effort, free of, occasion, ours), each with a list the household renames, adds to and removes from; details stay details. Her two changes to the first proposal: tags are given by the app once, when a dish is added, and stored, then changed only by the household (the proposal had worked them out each time they were shown, like a course); and free-of tags are by hand for now, to be worked out by the app later. The scheme has tags take the place of the Keeper and Special occasion marks and of Collections as a named group. Built in steps: step one is tags on dishes, the list, and search and the Dishes list's filter by tag and detail. Two new tables and a column, and a change to the contract frozen on 2026-11-10, with her OK. On 2026-12-15 Paula asked for tags to be clickable where they appear and for several to be picked together on the Dishes list ("vegan + italian"). A diet and a cuisine are details in the app and tags to the household, so the filter now takes every word on a dish: cuisines and methods joined courses, tags and diets. A tag or a word of what the dish is, on the dish page, links to the list filtered by it; the search field offers the tags its text could mean, each picked with one press; what is on shows as a row of its own. A small addition to the contract (two lists on the Dishes list's query), no schema change. On 2026-12-22 Paula asked for "Free of" to become "Diet", filled in with Vegan, Vegetarian, Pescatarian, Dairy-free and Gluten-free. Agreed by her the same day, as recommended after a trial on the household's dishes: diets are tags only and stop being a dish detail (reversing, for this one property, her rule of 2026-12-07 that what schema.org has a property for is a detail); the app gives Vegan, Vegetarian, Pescatarian and Dairy-free from the ingredient list (reversing "a diet is never worked out"), and Gluten-free only when the recipe's page says so; a dish shows the strictest diet that fits and a stricter diet answers for a looser one when filtering; dishes from before get theirs from `pnpm db:assign-tags`. On 2026-12-26 Paula asked for Gluten-free to be filled in by the app as well. It is now read from the ingredient list like the others. Chosen with it, so that the rule still gives nothing when in doubt: a food that has gluten in some brands only (soy sauce, miso, stock, oats, a sausage) rules the tag out, and such a dish gets it by hand. Tried first on the household's dishes: 6 of the 28 with an ingredient list, none wrong. Dishes from before get it from the same command. No change to the contract or the schema. |
| Pasted recipe text | Added 2026-12-14 at Paula's request (section 5, **Pasted recipe text**; 6.6): pasted text is read into the recipe layout, so that a recipe with no link or no recipe data still gets its parts and the features built on them. Her conditions: no online model with usage costs, a local one only if needed, and little complexity. Chosen: fixed rules in the shared code on top of the grocery reader, about 150 lines in the trial; read on the page when text is pasted, shown in the box with what was left out, stored only on Save, with Undo. No change to the contract or the schema. Not chosen: a model on the home machine (a container and several GB, tens of seconds a recipe on the Pi, readings that vary, and it can reword or invent lines); reading on Save without showing it (it would rearrange typed text unseen). Tried on the household's 7 free-text and 29 structured recipes (all read; the structured ones exactly, after rules made on them). Recording what the reader does, to improve it, was asked for by Paula as future work (section 11, **Learning from pasted recipes**). |
| Discover removed | 2026-12-22 at Paula's request, after NYT Cooking began refusing the server: the app does not suggest recipes from other sites, and the server reads no site unless someone gives the app a link or runs a command (section 5, **Discover**). Removed: the shelf, the feeds and their schedule, the source list, hide and unhide, and their parts of the contract and the usage log. Kept: importing from a pasted link; the `feed_item` table and its rows, unused, so nothing was deleted and no migration was needed. This reverses the Discover row above, and stage 1 of Publishers' recipes with it. |
| Browser bookmark | 2026-12-22 at Paula's request (6.6, **From the browser bookmark**; 6.7): a recipe is read from the page open in the person's own browser and opens in the dish form. Chosen: a bookmark, on computers, beside the pasted link. Not chosen: a browser extension (to be installed, kept up to date and trusted with every page), dressing the server up as a browser (it dodges a refusal the site chose), and ending the server's own reading of pasted links. The contract gains one optional key in the usage log (`fromPage`) and a count on the internal dashboard; no change to the schema or the server's routes. |
| Recipes found on a phone | 2026-12-22, Paula's choice: they are mostly found in the NYT Cooking app, which shares only a link, so the dish is saved with its link and the browser bookmark fills in that same dish later (6.6, **From the browser bookmark**). Not chosen: a share sheet shortcut that reads the page (from Safari only), and a native app or Safari extension. The contract gains `GET /api/dishes/linked`; no change to the schema. |
| Parts of a recipe | 2026-12-25 at Paula's request (section 5, **Parts of a recipe**): an import keeps the headings among a page's ingredients, and splits steps that open "To make the dough:" into sections. Chosen: headings read from the page's text around the ingredients its data gives, by one rule for every site, all or nothing. Not chosen: rules for each site or recipe plugin (they break when a site changes), and reading whole recipes from the page's text. No change to the contract or the schema. |
| Re-fetch recipe | 2026-12-25 at Paula's request (6.6): a button beside the link on the edit form that reads the page again and replaces the recipe in the form, with Undo, stored only on Save. The server's existing link preview does the reading, so no change to the contract or the schema. |
| Still to rate | Added 2026-12-28 at Paula's request, from section 11 (section 5, **Still to rate**; 6.1): the Plan lists, for the person picked on the device, the dinners of the last seven days they have given no stars to, each one press from its rating sheet. Chosen by Paula: the person's own missing stars, over only dinners nobody rated and over everyone's; and leaving by being rated or after seven days, over a Skip kept on the device and over no cutoff. It reverses "Rating prompt: today only, no catch-up prompt" and takes catch-up prompts out of "Not in the MVP". Attendance stays untracked, so a dinner someone missed shows for them for a week. Decided while building, in her absence: a dinner is a day, and stars on any one dish are enough; three rows and then the rest; no mockup (section 13). On 2026-12-29 Paula turned down that form (rows above the days took too much room) and chose that it says only that dinners are waiting and how many, and never moves tonight's dinner down: one button in the Plan's header, which opens the list (6.1). The contract gains one view, `GET /api/still-to-rate`, the first that depends on who asks, and two details in the usage log; no change to the schema. |
| Dishes that need details | Added 2026-12-28 at Paula's request (section 5, **Dishes that need details**; 6.1, 6.4 to 6.6): a dish with no recipe text needs details, and says so on the Plan where it is planned, in a view of the Dishes list, and on its page. Chosen by Paula: both a list and a mark where planned, over either alone; no recipe text as the test, over nothing to cook from and over only a name; and "fine as it is" kept on the dish for the whole household, over each device and over working it out from how often the dish was cooked. So one new column, `dish.no_recipe_needed`, set by a switch on the dish form, and additions to the contract frozen on 2026-11-10 (the switch, `needsDetails` on dishes, `needs` on the Dishes list's query), with her OK. Decided while building, in her absence: the words and where each part sits (section 13). |
| Search by ingredient | Added 2027-01-01 at Paula's request, from section 11 (section 5, **Search by ingredient**; 6.1, 6.4): search on the Plan and the Dishes list also finds a dish by the foods in its ingredient list. Chosen by Paula: one rule for using up a food and for finding a half-remembered dish, over a search made for either; every word typed found, over dishes with either of two foods; and a result that names the ingredient it was found by, over results as they were. It adds `foundIn` to the dish list's rows in the contract. Kinds of food were added the same day, when she found that "beans" did not find chickpeas or "cheese" cheddar: a wide fixed list in the shared rules, with a command that shows what the household's recipes have that it misses, over a list from a food database. |
| A dish made from another | Designed 2027-01-01 at Paula's request and not yet built (section 5, **A dish made from another**; **Tags**, Suggested changes; 6.5, 6.6). The household tailors recipes and wrote the changes in notes, which the grocery list, suggestions and tags do not read. What the function is was agreed before any screen: three kinds of change (a note; a changed recipe, which is the same dish; a new dish), with what is bought always in the ingredient list, and the cook deciding at the moment of saving whether it is still the same dish. Chosen by Paula: a new dish starts with no stars, over sharing the original's; the original stays a dish, since it is sometimes cooked again; **Save as a new dish** as a second way to save on the Edit form; tag changes suggested when a dish is edited or saved as new, for the person to confirm, which softens "given once, then the household's" of 2026-12-10 without the app changing a tag by itself; diets kept in step with the recipe by the form itself, both ways and in sight before Save, where every other tag is only suggested (her first choice that day was for a diet's removal alone to need no press; then, of three ways put to her, she chose this over suggesting diets and over working them out whenever a dish is shown, which was the recommendation and needs a schema change), so a dish typed by name gets its diets when its recipe arrives; the photo carried to the new dish; and the app's logo as the new dish's source icon. Left out, from her answers: a part shared between dishes, since her changes run across a whole recipe. Left out for now: a mark in a dish's history when its recipe changes, showing what differs from the original, and the app proposing when a change is a new dish. One new column and additions to the contract frozen on 2026-11-10, which need her OK before the build (section 13). |
| Easy modifications | Designed 2027-01-01 at Paula's request and not yet built (section 5, **Easy modifications**; 6.1, 6.4, 6.5, 6.11). Her idea: a "can be" label for dishes with an easy swap, as a vegetarian recipe whose only dairy is butter can be vegan with margarine. Agreed first: it is an instruction and not a promise, so it always names the change, is never counted as the diet, and a swap made every time belongs in the recipe. Four kinds of easy change (the recipe offers another, it is optional, it depends on the brand, a known swap), and a known swap is one that uses the same amount at the same step. Chosen by Paula: a check on the Dishes list's filter, "Include easy modifications", over such dishes never showing or always showing; baking included, over leaving desserts and breads out; for planning and for cooking; "Make it vegan" chosen for one dinner on the dish's page, over the label alone, which is there every night and reminds nobody; the grocery list buying the substitute for that dinner; and the dinner saying afterwards that it was made vegan. So the choice is kept on the dinner for the whole household, and not on the device as a multiple is. Nut-free, which her brownie example needs, is left for later at her word. One new column and additions to the contract frozen on 2026-11-10, which need her OK; the label and the filter need no schema change and can be built first (section 13). |
| Visual direction | Since 2026-12-08, chosen by Paula from options drawn on the running app over two days (section 8): a food magazine's ruled pages, with aubergine ink and a tomato accent on a warm white page, in one sans-serif (Manrope, after a first build in Libre Franklin; Figtree before the change), with rounded corners on photos and controls and straight ruled lines. Appearance only: nothing was added to or taken from any screen. The reason: the app had no character, and should show that the household's cook is loved (section 1). Turned down on the way: any serif (not readable enough), heavy capitals and outlines (too loud), tomato as the only colour (it did every job at once). The logo was recoloured to the tomato and the page's white the same day. Before that: a warm palette (cream, terracotta, amber stars) and Figtree, sans-serif throughout. |
| Process | Clickable mockups approved before any other build work. |
