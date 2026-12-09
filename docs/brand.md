# Crowd Pleasers: Brand Book

Status: draft of 2026-12-09, written from an interview with Paula, who owns the project, and revised on her reading. It has not been applied yet: what the app and the repository still do differently is listed under [Open](#9-open).

**Who reads this.** Anyone, or any agent, about to make something for Crowd Pleasers that is not a screen of the app, or about to write words for it: the icon, the README, a store listing, a description of the project, the sample household's comments.

**What it decides.** What is outside the screens: what the brand stands for, the name, the tagline, the voice, the mark and the pictures. How the app's screens look and work is decided by [`design.md`](design.md), section 8 above all, and the screens stay as the design doc has them. Where the two disagree about a screen, the design doc wins.

## 1. What the brand stands for

**The purpose.** The app makes the household's cook feel appreciated for the work they do.

That sentence is the reason behind every choice in this book. It is kept for the people making things; what is said in public is the tagline (section 3).

**Who the brand speaks to.** The cook. The cook is the app's main user and the one who chooses it. The rest of the household are users the cook brings in, and for them the brand is easy and pleasant.

**The promise is to the cook alone.** The week planned, and every dinner they made kept with its photo and how it went. When the household adds its stars and comments, that is the celebration on top.

**The register.** Proud, with a little celebration.

## 2. The name

- It is always written in full: **Crowd Pleasers**, two words, both capitalised, plural.
- **Said outright, a crowd pleaser is a dish**: a dinner the household rated highly.
- **The name can also be heard as the cook.** That reading is left to the reader.
- **The name stands on its own.** The tagline and the pictures say the rest.
- In a sentence, the household is "your household" or "everyone at the table".

## 3. The tagline

> Every household has a champion. Usually they're in the kitchen.

- **The wording is fixed.** It is used word for word, both sentences.
- **It goes first under the name, outside the app**: the README's opening, the project's one-line summary where it is hosted, a store listing, a picture made for sharing a link.
- **In the app, the cook's own name is their title.** The tagline and the word "champion" belong to the places above.

## 4. Voice

The brand has two voices, by place.

**In the app: plain.** Someone rating dinner or writing a grocery list wants the fact. The words on a screen say what is so, shortly, in ordinary words: "First time making this.", "Nothing to rate", "Add a comment…". This is how the app is written today.

**Outside the app: warm, by raising the cook up.** The cook is the household's champion, and the cooking is an achievement.

- **One title: champion.** It is the brand's title for the cook.
- **Once in a piece.** The title appears in the tagline. A plain description of what the app does follows it, then the pictures.
- **Admiration.** The brand looks up to the cook.
- **The pictures and the mark carry the feeling.** The sentences say who the app is for and what it does.
- **Whole sentences in ordinary words**, each ending in a full stop.

**The plain description** that follows the tagline may be reworded for its place. It stays at this temperature:

> Plan the week's dinners. Keep what you cooked and how it went. Everyone at the table can add their stars.

Or, speaking to the cook:

> For whoever cooks dinner at your house. Plan the week, and keep what you made and how it went.

## 5. The mark

<img src="../public/favicon.svg" width="128" height="128" alt="The mark: a chef's toque with a heart on it, on a round ground" />

- **One mark: a chef's toque with a heart on the hat.** The toque says who the brand is about. The heart shows the feeling outright, as a picture can.
- **It is the same drawing everywhere.** The round one is the browser's icon and the top bar's (`public/favicon.svg`, `public/favicon-32.png`). The same toque on a full square is the home-screen icon (`public/apple-touch-icon.png`).
- **It is drawn in two colours, and they are the brand's colours**, taken from the tokens (section 6), so that the mark and the app stay in step.

### At its sizes

The mark is drawn to be read at 28px, the size it has in the app's top bar. These are the one drawing, `public/favicon.svg`, at each width.

<table>
  <tr>
    <td align="center" valign="bottom"><img src="../public/favicon.svg" width="16" height="16" alt="The mark at 16 pixels" /></td>
    <td align="center" valign="bottom"><img src="../public/favicon.svg" width="28" height="28" alt="The mark at 28 pixels" /></td>
    <td align="center" valign="bottom"><img src="../public/favicon.svg" width="32" height="32" alt="The mark at 32 pixels" /></td>
    <td align="center" valign="bottom"><img src="../public/favicon.svg" width="64" height="64" alt="The mark at 64 pixels" /></td>
    <td align="center" valign="bottom"><img src="../public/favicon.svg" width="128" height="128" alt="The mark at 128 pixels" /></td>
    <td align="center" valign="bottom"><img src="../public/apple-touch-icon.png" width="90" height="90" alt="The home-screen icon: the same toque on a full square" /></td>
  </tr>
  <tr>
    <td align="center">16px<br />a browser tab</td>
    <td align="center">28px<br />the top bar</td>
    <td align="center">32px</td>
    <td align="center">64px</td>
    <td align="center">128px</td>
    <td align="center">the home-screen icon,<br />at half its size</td>
  </tr>
</table>

### In black and white

For anywhere that prints or shows one colour. Black is for a light ground (`brand/mark-black.svg`), white for a dark one (`brand/mark-white.svg`).

<img src="brand/black-and-white.png" width="416" alt="The mark in black on white, and in white on black" />

### With the name

Beside the name, the mark sits to the left, as in the app's top bar: the name in Manrope, bold and set tight, in the aubergine ink, on the page's warm white.

<img src="brand/with-name.png" width="504" alt="The mark beside the name, Crowd Pleasers" />

The two pictures above are drawn from the mark and the tokens by `docs/brand/build.mjs` (`node docs/brand/build.mjs`), which is run again when either changes.

## 6. Colour

Each colour has a job. The values are in `src/web/ui/tokens.css`, which is the one place they are set; the kit page (`/kit` in the running app) draws them. The values below are as of 2026-12-09, and the tokens win if they differ.

| Colour | Job | Token | Value |
| --- | --- | --- | --- |
| Aubergine | The ink, where black would be: text, heavy rules, the outlines of controls. | `--ink` | `#2e1230` |
| Tomato | The one accent: small labels, the main button, stars, links, the mark on today. | `--accent` | `#cc3f29` |
| Warm white | The page, with a hint of blush. | `--paper` | `#fbf6f3` |
| White | A surface that stands apart from the page. | `--paper-raised` | `#ffffff` |
| Green | What is done: a tick, "I made it", "Saved". | `--ok` | `#3f7a4a` |
| Dark red | What deletes. | `--danger` | `#b42318` |

- **Aubergine and tomato are the brand's two colours**, and tomato is the accent.
- **Text passes 4.5 to 1** against its ground, small text included (implementation plan section 20).
- The brand is light: aubergine on warm white.

## 7. Type

- **One sans-serif family, Manrope, for everything.** It is bundled with the app.
- **Headlines are bold and set tight. Names are a medium weight. Labels are small capitals, letter-spaced.**
- **The name is set in type**, as in the picture in section 5.

How type is used on screens, and the sizes, are in design section 8 and the tokens.

## 8. Pictures

- **The Plan leads.** Where the app is shown outside itself, the first picture is the Plan on a desktop, under the tagline. Rating, a dish page and the grocery list follow.
- **Every picture shows the sample household** (design section 10).
- **The sample dishes' photos are real photographs**, each credited to its photographer in the README (Sample photos).
- **The sample household's comments are brand copy.** They are in every picture, so they are written with care: they sound like people at a table, and they are kind to the cook.

## 9. Open

What this book says and what is so today, as of 2026-12-09. Each is its own piece of work.

- **The mark's colours.** It is cream on terracotta, from the look before 2026-12-08, and is to be recoloured from the tokens. Its ground, tomato or aubergine, is to be drawn both ways and chosen by eye. (Also design section 13.) The pictures in section 5 are then drawn again.
- **The README's opening.** It opens with a description of the app, and the tagline is to go above it.
- **The project's one-line summary where it is hosted.** It reads "Crowd Pleasers - log and rate the meals you cook".
- **Pointers to this book.** `CLAUDE.md` and design sections 1 and 8 are to name it, so that it is read.
- **The purpose's wording in the design doc.** Design section 1 says "beloved and cherished", and section 8 "loved". This book says "appreciated" (Paula, 2026-12-09).
- **A picture for sharing a link.** Whether there is one is still to be decided.
