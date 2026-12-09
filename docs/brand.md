# Crowd Pleasers: Brand Book

Status: drafted 2026-12-08 from an interview with Paula, who owns the project; she has not yet read this draft. Nothing here has been applied: what the app and the repository still do differently is listed under [Open](#9-open).

**Who reads this.** Anyone, or any agent, about to make something for Crowd Pleasers that is not a screen of the app, or about to write words for it: the icon, the README, a store listing, a description of the project, the sample household's comments.

**What it decides, and what it does not.**

- How the app's screens look and work is decided by [`design.md`](design.md), section 8 above all. If this book and the design doc disagree about a screen, the design doc wins.
- This book decides what is outside the screens: what the brand stands for, the name, the tagline, the voice, the mark and the pictures.
- It adds nothing to any screen. A rule here that seems to need something new in the app is a change to the design doc, made there first.

## 1. What the brand stands for

**The purpose** (Paula, 2026-12-07; design section 1): the app makes the household's cook feel beloved and cherished for the work they do.

That sentence is the reason behind the choices in this book. It is never used as copy.

**Who the brand speaks to.** The cook. The cook is the app's main user and the one who chooses it. The rest of the household are users the cook brings in: the brand has to be easy and pleasant for them, and it does not have to persuade them.

**The promise holds with one user.** A cook whose household never opens the app still gets what the brand offers: the week planned, and every dinner they made kept with its photo and how it went. The household adding stars and comments is the celebration on top, not the condition.

**The register.** Proud, with a little celebration.

**What it must never be**, in Paula's words:

| Never | Said of |
| --- | --- |
| Silly | A replacement for the star rating that was built and set aside (said 2026-12-07). |
| Cluttered | The same. |
| Dull | Both the first, serif build and the sans-serif one that followed it (2026-12-07). |
| Schmaltzy | A wording of the promise offered in the interview for this book: "kept and shown with pride" (2026-12-08). |

## 2. The name

- It is written **Crowd Pleasers**: two words, both capitalised, plural. It is not run together and not shortened to initials.
- **Said outright, a crowd pleaser is a dish**: a dinner the household rated highly.
- **The name can also be heard as the cook**, and that reading is welcome. It is never spelled out. No sentence calls a person a crowd pleaser, or a pleaser: said of a person, "pleaser" is not a compliment.
- **The name is not explained.** No sentence says why the app is called what it is. The tagline and the pictures do that.
- **"The crowd" stays inside the name.** In a sentence the household is "your household" or "everyone at the table".

## 3. The tagline

> Every household has a champion. Usually they're in the kitchen.

- **The wording is fixed.** It is used word for word, both sentences, and not rewritten for a place. "Usually" stays: without it the line claims too much.
- **It goes first under the name, outside the app**: the README's opening, the project's one-line summary where it is hosted, a store listing if there is ever one, a picture made for sharing a link if there is ever one.
- **It does not go in the app.** No screen carries the tagline or the word "champion". In the app the cook's own name is their title.

## 4. Voice

The brand has two voices, by place.

**In the app: plain.** Someone rating dinner or writing a grocery list wants the fact. The words on a screen say what is so, shortly, in ordinary words: "First time making this.", "Nothing to rate", "Add a comment…". This is how the app is written today, and this book does not change a word of it.

**Outside the app: warm, by raising the cook up.** The warmth comes from one move: the cook is called the household's champion, and the cooking is treated as an achievement.

- **One title: champion.** It is the brand's only title for the cook. Not hero (in food writing the hero is the dish), and not legend, star, royalty or any other.
- **Once in a piece.** The title appears in the tagline. What follows the tagline is a plain description of what the app does, then the pictures.
- **Admiration, with no complaint in it.** The brand does not hint that the cook is taken for granted. No "again", no "finally", no "thankless".
- **The feeling is not named.** The brand's own sentences do not say the cook is loved, cherished or deserving. People's comments in the app can say whatever they like; those are theirs.
- **No exclamation marks and no emoji** in the brand's own sentences.

**The plain description** that follows the tagline may be reworded for its place. It stays at this temperature:

> Plan the week's dinners. Keep what you cooked and how it went. Everyone at the table can add their stars.

**Lines that were tried**, to show where the edges are:

| Line | Verdict |
| --- | --- |
| "Every household has a champion. Usually they're in the kitchen." | The tagline. |
| "For whoever cooks dinner at your house. Plan the week, and keep what you made and how it went." | Fine as description. |
| "You made dinner. Again. Here's where that goes on the record." | Out: the "Again" is a complaint. |
| "Every dinner you make is kept and shown with pride." | Out: schmaltzy. |
| "Because the cook deserves to feel loved." | Out: names the feeling. |
| "Be the crowd pleaser." | Out: calls a person a pleaser. |

## 5. The mark

![The mark: a chef's toque with a heart on it, on a round ground](../public/favicon.svg)

- **One mark: a chef's toque with a heart on the hat**, as redrawn on 2026-12-08. The toque says who the brand is about. The heart is the one place the brand shows the feeling outright, and it can, because it is a picture and not a sentence.
- **There is no other mark**, and no second drawing for another use. The round one is the browser's icon and the top bar's (`public/favicon.svg`, `public/favicon-32.png`); the same toque on a full square is the home-screen icon (`public/apple-touch-icon.png`).
- **Its colours are the brand's colours**, taken from the tokens (section 6), so that the mark cannot drift from the app. It is drawn in two colours.
- **It is drawn to be read at 28px**, the size it has in the top bar.

As of this writing the mark is still in the terracotta and cream of the look before 2026-12-08 ([Open](#9-open)).

## 6. Colour

Each colour has a job. The values are in `src/web/ui/tokens.css`, which is the one place they are set; the kit page (`/kit` in the running app) draws them. The values below are as of 2026-12-08, and the tokens win if they differ.

| Colour | Job | Token | Value |
| --- | --- | --- | --- |
| Aubergine | The ink, where black would be: text, heavy rules, the outlines of controls. | `--ink` | `#2e1230` |
| Tomato | The one accent: small labels, the main button, stars, links, the mark on today. | `--accent` | `#cc3f29` |
| Warm white | The page, with a hint of blush. | `--paper` | `#fbf6f3` |
| White | A surface that has to stand apart from the page. | `--paper-raised` | `#ffffff` |
| Green | Only what is done: a tick, "I made it", "Saved". | `--ok` | `#3f7a4a` |
| Dark red | Only what deletes. | `--danger` | `#b42318` |

- **Aubergine and tomato are the brand's two colours**, and tomato is the only accent.
- **Text passes 4.5 to 1** against its ground, small text included (implementation plan section 20).
- Light theme only (design section 8).

## 7. Type

- **One family, Manrope, for everything.** It is bundled with the app, not loaded from a third party. There is no serif anywhere: the serif options were not readable enough (Paula, 2026-12-07).
- **Headlines are bold and set tight. Names are a medium weight. Labels are small capitals, letter-spaced.**
- There is no drawn wordmark. Where the name appears in the app (the top bar, the "Who are you?" screen) it is set in type.

How type is used on screens, and the sizes, are in design section 8 and the tokens.

## 8. Pictures

- **The Plan leads.** Where the app is shown outside itself, the first picture is the Plan on a desktop, under the tagline. Rating, a dish page and the grocery list follow.
- **Only the sample household is ever shown** (design section 10). The household's own plan, photos, names and comments do not appear in any picture, anywhere.
- **The sample dishes' photos are real photographs**, each credited to its photographer in the README (Sample photos).
- **The sample household's comments are brand copy.** They are in every picture, so they are written with care: they sound like people at a table, and none is a joke at the cook's expense.

## 9. Open

What this book says and what is so today, as of 2026-12-08. None of these was changed when the book was written; each is its own piece of work.

- **The mark's colours.** It is cream on terracotta, from the look before. It is to be recoloured from the tokens. Whether its ground is tomato or aubergine is to be drawn both ways and chosen by eye. (Also design section 13.)
- **The README's opening.** It has no tagline, and opens with a description of a planning tool.
- **The project's one-line summary where it is hosted.** It reads "Crowd Pleasers - log and rate the meals you cook".
- **Pointers to this book.** `CLAUDE.md` and design sections 1 and 8 do not mention it yet, so nobody is told to read it.
- **A picture for sharing a link.** There is none. Whether there should be one is not decided.

## 10. How this was decided

On 2026-12-08, the day the look in design section 8 was built, Paula asked for a brand book and was interviewed for it, one question at a time. What she decided, in order:

1. The book is for whoever makes something that is not a screen, or writes the app's words. It does not restate design section 8.
2. The look built on 2026-12-08 is the brand: "pretty final", with small cleanups still likely. So colours and type are named here by their jobs, and the tokens hold the values.
3. The cook is the primary user and the one who chooses the app. Household members are additional users and generally not the ones who decide.
4. The promise has to hold when nobody else in the household rates.
5. The words carry a little warmth. A first wording of the promise, "kept and shown with pride", was "too schmaltzy".
6. The warmth raises the cook up "as a champion and hero of the household", without what she called "the sly underappreciation note".
7. The cook is raised up by title. A rule against titles was proposed and she turned it down: a title does not make it silly.
8. Of the lines offered, "Every household has a champion. Usually they're in the kitchen." was "great". It is the tagline, with fixed wording. "Champion" became the one title with it.
9. The tagline and the title stay outside the app.
10. The toque with the heart is the one mark, kept as drawn and recoloured only.
11. The name can mean the cook too, but not out loud: "pleaser" has a negative connotation when said of a person.
12. The Plan stays the first picture. A rated dinner was proposed as the lead and turned down.
13. The book is this file, in the public repository.
14. Writing the book changes nothing else: the README, the project's summary, the mark and the pointers are left as they are, and listed above.

Three rules here were proposed during the interview and not objected to, without being put as questions of their own: no exclamation marks or emoji in the brand's sentences (section 4), "the crowd" only inside the name (section 2), and the sample household's comments as brand copy (section 8).
