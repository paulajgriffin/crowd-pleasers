# <img src="public/favicon.svg" width="36" height="36" alt="" align="top" /> Crowd Pleasers

A web app for one household to plan meals and record what everyone thought of
them: plan dishes on days, rate them together after dinner (1–5 stars, a
comment, "I made it", photos), and look back at what people loved before
planning the next week.

![The Plan on a desktop: this week's dinners by day, beside the recipe box of dishes to add](docs/screenshots/plan-desktop.png)

<p>
  <img src="docs/screenshots/rate-phone.png" width="31%" alt="Rating tonight's dishes on a phone: stars, a comment and I made it for each person" />
  <img src="docs/screenshots/dish-phone.png" width="31%" alt="A dish page on a phone: its photo, how it went last time, and the recipe" />
  <img src="docs/screenshots/groceries-phone.png" width="31%" alt="The grocery list on a phone: what to buy for the week's dishes, by shop section" />
</p>

The screenshots show the sample data ([Sample photos](#sample-photos)).

**Status.** A personal project, built for one household and used by it, shared
as it is. There is no hosted version and there are no releases: `main` is what
runs at home.

**It has no login.** Anyone who can reach the server can read and change
everything; the app leaves it to whatever stands in front of it to decide who
gets in. Here that is Cloudflare Access ([Production](#production)). Do not put
it on the internet, or on a network you do not trust, without something like it.

- What it does and why: [`docs/design.md`](docs/design.md)
- How it was built: [`docs/implementation-plan.md`](docs/implementation-plan.md)
- Rules for anyone (or any agent) changing the code: [`CLAUDE.md`](CLAUDE.md)

## Requirements

- Node 22 or later and pnpm
- macOS or Linux (the image library, sharp, and SQLite install prebuilt binaries)

```bash
pnpm install
```

## Run it

```bash
pnpm db:seed
```

```bash
pnpm dev
```

Then open http://localhost:5173. `pnpm db:seed` fills an empty data directory
with sample people, dishes and two weeks of history (it downloads a few sample
photos from Wikimedia Commons and Flickr); skip it to start with an empty household and add yourself.

`pnpm dev` runs the server (port 8787) and the client (port 5173) together.
To try it on a phone on the same wifi, start it with `HOST=0.0.0.0` and open
`http://<this computer's address>:5173`.

`pnpm dev:mock` runs the approved mockup instead: the same screens on
in-memory sample data, no server. Reloading resets it.

## Settings

All from the environment.

| Variable         | Default              | What it does                                                                                                 |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`           | `8787`               | Server port                                                                                                  |
| `HOST`           | `127.0.0.1`          | Address to listen on. The default only accepts connections from this machine (where Cloudflare Tunnel runs). |
| `DATA_DIR`       | `./data`             | Holds `app.db` and `photos/`                                                                                 |
| `BACKUP_DIR`     | `<DATA_DIR>-backups` | The app's own snapshots of `DATA_DIR` (see "Your data")                                                      |
| `HOUSEHOLD_NAME` | `Our household`      | Name given to the household created on first run                                                             |
| `HOUSEHOLD_TZ`   | this machine's zone  | Time zone for "today", as an IANA name such as `America/New_York`                                            |

## Your data

Everything lives in `DATA_DIR`: the SQLite database `app.db` (with `app.db-wal`
and `app.db-shm` next to it while the server runs) and the `photos/` folder.
Backing up the app is copying that folder; for a copy taken while the server is
running, use `sqlite3 data/app.db ".backup backup.db"` for the database.

### Snapshots

The app also keeps its own snapshots in `BACKUP_DIR` (by default `data-backups`,
next to `data`). Each one is a folder with `app.db`, `photos/` and
`snapshot.json`, and works as a `DATA_DIR` on its own. A snapshot is taken:

- right before `pnpm db:seed --reset` deletes anything,
- right before `pnpm db:restore` replaces the data,
- daily: the server checks at startup and every hour, and takes one when the
  newest snapshot is over 24 hours old and the data has changed since.

Empty databases are never snapshotted. Only the 3 newest snapshots are kept.

```bash
pnpm db:restore
```

lists the snapshots, newest first, with their date, reason and counts. Stop the
server, then restore one by name:

```bash
pnpm db:restore 2026-11-10T23-32-04Z_before-reset
```

Snapshots sit on the same disk as the data. For protection against losing the
machine, copy `BACKUP_DIR` somewhere else as well.

`pnpm db:seed --reset` deletes the data directory's database and photos before
seeding, after saving a snapshot (it prints the restore command). It is for
development only; plain `pnpm db:seed` refuses to touch a database that already
has people or dishes.

## Tests

```bash
pnpm check
```

```bash
pnpm e2e
```

- `pnpm check`: typecheck, lint, formatting, and the unit and server tests
  (rules, the database, every API route, the link-preview safety checks, and a
  speed check at 1,000 dishes and 3,000 cooks).
- `pnpm e2e`: Playwright at phone (390×844) and desktop (1440×900) sizes
  against the real server, on its own data directory (`data/e2e`) reset before
  every test. Outbound fetches are canned, so it needs no internet.
  `E2E_API=fake pnpm e2e` runs the same tests against the mockup's fake data.

## Production

```bash
pnpm build
```

```bash
pnpm start
```

One process serves the API, the photos and the app on `PORT`. Access control is
Cloudflare Access in front of a Cloudflare Tunnel; the app itself has no
login. It runs on a Raspberry Pi in Docker beside a `cloudflared` container;
steps in [`deploy/README.md`](deploy/README.md).

That arrangement is the whole of the access control, so two parts of it matter:

- The server listens on `127.0.0.1` unless `HOST` says otherwise, and the
  container publishes no port, so only the tunnel can reach it. Setting
  `HOST=0.0.0.0` outside a container opens the app to everyone on the network.
- The calendar feed's address (`/calendar/…`) is the one path outside Access,
  guarded by the secret in the link. Anyone with the link can read the plan
  until someone makes a new link on the Household page.

## Layout

| Path         | What is there                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| `src/shared` | The data contract, the product rules, the view builders, the sample data. Used by both sides.                |
| `src/server` | The Hono server: routes, SQLite schema and migrations, photo store, safe outbound fetch.                     |
| `src/web`    | The React client: the UI kit (`ui`, gallery at `/kit`), app shell, screens, and the Api (`http` and `fake`). |
| `tests`      | Unit and server tests (Vitest) and end-to-end tests (Playwright).                                            |

## Security

How the app is guarded, and what the server refuses on its own account, is in
[`docs/design.md`](docs/design.md), sections 4 and 9 (**Access**, **Requests the
server refuses**, **Link preview**).

If you find a security problem, please report it privately with **Report a
vulnerability** on the repository's Security tab, not in a public issue.

## Contributing

Bug reports and ideas are welcome as
[issues](https://github.com/paulajgriffin/crowd-pleasers/issues).

The project is not taking code contributions for now, so pull requests will be
closed without being merged. You are free to fork it and change your own copy
under the license below.

## Sample photos

The food photos in the sample data, which the screenshots show, are not part of
this project and not under its license. Each belongs to its photographer, under
the license named. The app crops and scales them.

- [Black bean soup with avocado salsa](https://www.flickr.com/photos/14157366@N04/6421363773) by psrobin, [CC BY-SA 2.0]
- [Risotto Champignons](https://commons.wikimedia.org/wiki/File:Risotto_Champignons.jpg) by PixelBrûlé, [CC BY-SA 4.0]
- [Baked cheesecake with raspberries and blueberries](https://commons.wikimedia.org/wiki/File:Baked_cheesecake_with_raspberries_and_blueberries.jpg) by zingyyellow, [CC BY 2.0]
- [Homemade Hamburger](https://www.flickr.com/photos/93755244@N00/16175781631) by Håkan Dahlström, [CC BY 2.0]
- [Spinach and ricotta ravioli](https://www.flickr.com/photos/71317184@N00/4073129072) by Rool Paap, [CC BY 2.0]
- [Shrimp tacos, El Dorado Kitchen](https://commons.wikimedia.org/wiki/File:Shrimp_tacos_-_El_Dorado_Kitchen_-_Sarah_Stierch.jpg) by Sarah Stierch, [CC BY 4.0]
- [Shakshuka](https://www.flickr.com/photos/33993074@N00/14288758258) by Joy (joyosity), [CC BY 2.0]
- [Chicken makhani](https://commons.wikimedia.org/wiki/File:Chicken_makhani.jpg) by stu_spivack, [CC BY-SA 2.0]
- [American pot roast](https://commons.wikimedia.org/wiki/File:American_pot_roast.jpg) by Mark Miller, [CC BY-SA 4.0]
- [Macaroni and cheese (2) (cropped)](<https://commons.wikimedia.org/wiki/File:Macaroni_and_cheese_(2)_(cropped).jpg>) by Sumeet Jain, [CC BY-SA 2.0]
- [Miso salmon, roasted broccoli, burned lemon](https://www.flickr.com/photos/71132408@N00/28363516891) by Neeta Lind, [CC BY 2.0]
- [Beef stew with small potato dumplings and carrots](https://www.flickr.com/photos/98193606@N00/4311612078) by Clemens v. Vogelsang, [CC BY 2.0]
- [Varenyky with Potatoes](https://commons.wikimedia.org/wiki/File:Varenyky_with_Potatoes_-_2026_-02.jpg) by DemieK07, [CC BY-SA 4.0]
- [Roasted Brussels Sprouts with Kumquats](https://commons.wikimedia.org/wiki/File:Roasted_Brussels_Sprouts_with_Kumquats.jpg) by Kelly Sue, [CC BY-SA 2.0]
- [Apple cake with vanilla ice cream](https://commons.wikimedia.org/wiki/File:Apple_cake_with_vanilla_ice_cream_2.jpg) by W.carter, [CC0]

[CC BY 2.0]: https://creativecommons.org/licenses/by/2.0/
[CC BY 4.0]: https://creativecommons.org/licenses/by/4.0/
[CC BY-SA 2.0]: https://creativecommons.org/licenses/by-sa/2.0/
[CC BY-SA 4.0]: https://creativecommons.org/licenses/by-sa/4.0/
[CC0]: https://creativecommons.org/publicdomain/zero/1.0/

## License

Copyright © 2026 Paula Griffin.

Crowd Pleasers is free software: you can redistribute it and modify it under
the terms of the GNU Affero General Public License, version 3, as published by
the Free Software Foundation. It comes with no warranty. The full text is in
[`LICENSE`](LICENSE).

In short: you may run it and change it for your own household. If you let
other people use a changed version over a network, you must offer them its
source under the same license.
