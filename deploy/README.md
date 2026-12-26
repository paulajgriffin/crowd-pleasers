# Deploying to the Raspberry Pi

Crowd Pleasers runs on a Raspberry Pi as two Docker containers (`compose.yaml`):

- **crowd-pleasers**: the server, serving the API, the photos and the app on port 8787 inside
  Docker's own network. It publishes no port, so nothing on the home network can
  reach it directly.
- **cloudflared**: a Cloudflare Tunnel that connects out to Cloudflare and forwards
  your hostname to `crowd-pleasers:8787`. Cloudflare Access in front of the hostname decides
  who gets in.

Docker restarts both on boot and on failure. The data lives in folders on the Pi
(`/srv/crowd-pleasers/data` and `/srv/crowd-pleasers/data-backups`), outside the
code checkout, so rebuilding or deleting the containers never touches it.

## 1. Prepare the Pi

You need a Pi 4 or 5 with at least 2 GB of memory, running a **64-bit** Raspberry
Pi OS (Lite is fine). Check with `uname -m`: it should print `aarch64`.

Install Docker (Docker's own install script), then let your user run it:

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
sudo usermod -aG docker $USER
```

Log out and back in, then check `docker compose version` works.

Make the data folders, owned by the user the app runs as (uid 1000):

```bash
sudo mkdir -p /srv/crowd-pleasers/data /srv/crowd-pleasers/data-backups
```

```bash
sudo chown -R 1000:1000 /srv/crowd-pleasers
```

## 2. Get the code onto the Pi

```bash
git clone https://github.com/paulajgriffin/crowd-pleasers.git ~/crowd-pleasers
```

```bash
cd ~/crowd-pleasers/deploy && cp .env.example .env
```

Edit `.env`: set `HOUSEHOLD_TZ` (for example `America/New_York`). The tunnel
token comes in the next step.

**From a private copy.** If you keep your own copy of the repository private,
the Pi has to sign in to GitHub to read it, and it is better that it keeps no
login of its own. It can borrow your computer's SSH key for as long as you are
connected (agent forwarding). The key must be one your GitHub account knows:
GitHub, Settings, SSH and GPG keys. On your computer, add `ForwardAgent yes` to
the Pi's entry in `~/.ssh/config`, or connect with `ssh -A`. Then, on the Pi,
check that GitHub greets you by your user name, and clone by SSH instead:

```bash
ssh -T git@github.com
```

```bash
git clone git@github.com:<you>/crowd-pleasers.git ~/crowd-pleasers
```

## 3. Create the tunnel and the Access application (in Cloudflare)

These steps are yours, in your Cloudflare account. The hostname must be on a
domain whose DNS is on Cloudflare.

**Tunnel**

1. Cloudflare dashboard → **Zero Trust** → **Networks** → **Tunnels** →
   **Create a tunnel** → **Cloudflared**. Name it, for example `crowd-pleasers`.
2. On the install page choose **Docker**. The command shown ends in
   `--token eyJ...`. Copy just the token into `TUNNEL_TOKEN=` in `deploy/.env`.
   (You don't run that command; `compose.yaml` runs cloudflared for you.)
3. Add a **public hostname**: pick the subdomain and domain (for example
   `meals.example.com`), service type **HTTP**, URL **`crowd-pleasers:8787`**.

**Access** (do this before sharing the address: until it exists, the hostname
is open to anyone)

1. **Zero Trust** → **Access** → **Applications** → **Add an application** →
   **Self-hosted**.
2. Application domain: the same hostname.
3. Add a policy: action **Allow**, include **Emails**, and list the household's
   addresses. The default login method (a one-time PIN sent by email) is fine.

**Calendar feed** (only if you want the calendar feed; design section 5). A
calendar app cannot sign in to Access, so the feed's path gets its own
application that lets anyone through. The secret in the link is then the only
gate, and until someone makes a link on the Household page every address there
answers "not found".

1. **Access** → **Applications** → **Add an application** → **Self-hosted**.
2. Application domain: the same hostname, with path **`calendar/`**.
3. Add a policy: action **Bypass**, include **Everyone**.

Access uses the most specific path, so `/calendar/…` skips the login and
everything else still asks for it. Check from a private window: the app's
address shows the Access login, and the link from the Household page downloads
a `.ics` file.

## 4. Start it

```bash
cd ~/crowd-pleasers/deploy && APP_VERSION=$(git rev-parse --short HEAD) docker compose up -d --build
```

The first build on a Pi takes several minutes. `APP_VERSION` is the commit the
image is built from. The app keeps it on every event of its usage log (design
section 5, **Usage log**), so use before and after a change can be told apart;
`update.sh` sets it on every later build, and without it the build is recorded
as `dev`. Then:

```bash
docker compose ps
```

```bash
docker compose logs -f crowd-pleasers
```

`crowd-pleasers` should show `healthy`, and its log a line starting `Crowd Pleasers server
on http://0.0.0.0:8787`. In the Cloudflare dashboard the tunnel shows
**Healthy**.

## 5. Bring your existing data (optional)

To start from the data on your Mac rather than an empty household: stop the
server on the Mac, stop the app on the Pi, copy the database and photos, start
again. From the Mac, in the repo folder (`pi` being the Pi's address):

```bash
ssh pi 'cd ~/crowd-pleasers/deploy && docker compose stop crowd-pleasers'
```

```bash
rsync -av data/app.db data/photos pi:/srv/crowd-pleasers/data/
```

```bash
ssh pi 'sudo chown -R 1000:1000 /srv/crowd-pleasers && rm -f /srv/crowd-pleasers/data/app.db-wal /srv/crowd-pleasers/data/app.db-shm && cd ~/crowd-pleasers/deploy && docker compose up -d'
```

Don't copy `data/e2e`; it is test data.

## 6. Check it

- From a phone **on mobile data**, open the hostname: the Access prompt appears,
  an approved address gets in, and the plan, rate and review loop works,
  including a photo upload.
- From another device **on home wifi**, `http://<the Pi's address>:8787` must
  not connect. Only the tunnel reaches the app.

## Restarting and updating

`restart.sh` restarts the server, waits until it is healthy, and makes sure the
tunnel is running. If the server doesn't come up healthy, it prints the recent
log instead.

To restart, for example after changing `deploy/.env`:

```bash
~/crowd-pleasers/deploy/restart.sh
```

To update to the latest code (pull, rebuild, restart):

```bash
~/crowd-pleasers/deploy/update.sh
```

`update.sh` runs `restart.sh --update`; it has the same name in every app on the
Pi. If the Pi reads a private copy by SSH (step 2), the pull works only in a
session with your forwarded key, run as yourself: not under `sudo`, and not
inside a `tmux` or `screen` session started earlier.

Restarting is safe for the data: the server closes the database cleanly. After
a reboot of the Pi there is nothing to do; Docker starts both containers.

Each build made by `update.sh` carries the commit it was built from
(`APP_VERSION`, step 4). To see which one is running:

```bash
docker compose exec crowd-pleasers printenv APP_VERSION
```

Migrations run when the server starts. Old images pile up; clear them now and
then with `docker image prune`.

The tunnel runs the version of `cloudflared` named in `compose.yaml`, so it
changes only when that line does. To move to a newer one, change the version
there and run `restart.sh`: its last step starts the tunnel on the new version.
The app is unreachable for a few seconds while it does.

## Is it slow?

The app says how long it takes (design section 9, **Request timing**). When it
feels slow, look at what it wrote:

```bash
cd ~/crowd-pleasers/deploy && docker compose logs --since 1h crowd-pleasers | grep -E "Slow:|Held up"
```

- `Slow: GET /api/dishes 812ms (200)` is one request that took 300 ms or more.
  `SLOW_REQUEST_MS` in `deploy/.env` changes the 300; run `restart.sh` after.
- `Held up for 1840ms` is the server unable to turn to anything for that long,
  which makes every request wait: a snapshot or a feed being read.
- Nothing printed means the server answered quickly, and the wait is on the way
  to it or in the browser. The browser's developer tools show which: in the
  Network tab, a request's Timing has a **Server Timing** line (`app`), the
  server's own share of that request's time.

## Reading old links again

Dishes saved before the app kept a recipe page's details (times, author,
description, category) can have their page read once more (design section 5,
Dish details). The app stays running. First see what it would read, which reads
nothing:

```bash
cd ~/crowd-pleasers/deploy && docker compose exec crowd-pleasers pnpm db:reread-links
```

Then read them. It is slow on purpose, about 8 minutes for 37 dishes: one
request at a time, and at least 20 seconds between two requests to one site.

```bash
docker compose exec crowd-pleasers pnpm db:reread-links --write
```

It takes a snapshot before its first change, and says for each dish what it
gained. If a site turned it away, the same command another day reads only what
is left: what it has tried is kept in `reread-links.json` beside the database.
`--limit 5` reads only the first five, and `--site smittenkitchen.com` only one
site's.

## Giving old dishes their tags

A dish gets its tags when it is added (design section 5, Tags). Three kinds of
older dish are without some until this is run:

- dishes added before there were tags have none;
- dishes given their tags before 2026-12-22 have no diets (Vegan, Vegetarian,
  Pescatarian, Dairy-free, Gluten-free), which the app has given since then;
- dishes given their tags before the update of 2026-12-26 have Gluten-free only
  if their recipe's page said so: since then the app reads it from the
  ingredient list, and this gives them that one tag.

Run it once after updating to a version that has diets, and once more after
updating to one that reads Gluten-free from the ingredients, even if it was
run before. It lists each kind apart, and a dish it has done is not done again. Run it after reading old links again (above), so that the Effort tags
have times to read and a diet has what the recipe's page says. The app stays
running. First see what each dish would get, which changes nothing:

```bash
cd ~/crowd-pleasers/deploy && docker compose exec crowd-pleasers pnpm db:assign-tags
```

Then give them:

```bash
docker compose exec crowd-pleasers pnpm db:assign-tags --write
```

It takes a snapshot first. A dish that already has tags keeps them and only
gains its diets. A dish it has done is not done again, so a second run does
nothing; a tag it got wrong is changed on the dish's Edit page. A diet comes
only from an ingredient list or from the recipe's page, so a dish with neither
gets none until someone gives it one.

## Snapshots and restore

The server takes its daily snapshots into `/srv/crowd-pleasers/data-backups` as
usual. To list them:

```bash
cd ~/crowd-pleasers/deploy && docker compose exec crowd-pleasers pnpm db:restore
```

To restore one, stop the app first:

```bash
docker compose stop crowd-pleasers
```

```bash
docker compose run --rm crowd-pleasers pnpm db:restore <snapshot name>
```

```bash
docker compose up -d
```

If restore says a server is still running after a crash, the lock file is
stale: remove `/srv/crowd-pleasers/data/server.pid` and try again.

**Off the Pi.** Snapshots sit on the Pi's SD card or disk, so they don't survive
losing the Pi. Copy `/srv/crowd-pleasers/data-backups` somewhere else as well
(an open item in the design doc, section 13).
