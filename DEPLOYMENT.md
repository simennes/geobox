# Deploy Geobox

Geobox is hosted on **Cloudflare Workers** and can also run on a laptop for local
network play. Both share the same game code; only the server adapter differs.

| Where | Server code | Game state |
| --- | --- | --- |
| Cloudflare | `src/worker/` (one Durable Object per lobby) | Saved after every change; survives restarts and deploys |
| Laptop | `src/server/` (Express + `ws` + Vite) | In memory; lost on restart |

`/` is the home page, `/host/<CODE>` the lobby's TV screen and `/join/<CODE>` the
phone screen.

## Cloudflare

### Test locally first

```sh
npm ci
npm run cf:dev        # builds, then runs the Workers runtime on http://localhost:8787
npm run smoke -- http://127.0.0.1:8787   # in a second terminal
```

The smoke test plays every mode in Classic and Party Mode over real WebSockets
and checks access control, reconnecting, idle recovery and server timers. It also
works against a deployed URL; each run creates two lobbies.

### Staging on workers.dev (deploy from GitHub)

1. Create a free account at https://dash.cloudflare.com. No payment card or paid
   plan is needed.
2. Open **Workers & Pages > Create > Import a repository** and connect the GitHub
   repository. Use these settings:
   - Project name: `geobox` (must match `name` in `wrangler.jsonc`)
   - Production branch: `cloudflare` (change to `main` after merging)
   - Build command: `npm run typecheck && npm test -- src/server src/room && npm run build`
   - Deploy command: `npx wrangler deploy`
   - Turn off builds for non-production branches.
3. The first deploy creates the Durable Object classes and serves the game at
   `https://geobox.<your-subdomain>.workers.dev`.
4. Run `npm run smoke -- https://geobox.<your-subdomain>.workers.dev`, then play a
   real round: host on the laptop, join two phones by QR code, check maps, flags,
   images and a music round, lock a phone and unlock it again.

To deploy from your laptop instead: `npx wrangler login` once, then
`npm run cf:deploy`.

Deploying disconnects everyone for a moment. Screens and phones reconnect on their
own and the game continues. If the new version removed content that the running
round uses, players return to the lobby instead. Prefer deploying between games.

### Custom domain (geobox.cc)

`geobox.cc` is registered at Porkbun, so Cloudflare must manage its DNS:

1. In Cloudflare, **Add a domain**, enter `geobox.cc` and choose the Free plan.
2. Delete the imported parking records (`A`, `AAAA` and `CNAME`), otherwise the
   deploy cannot create its own record.
3. At Porkbun, replace the nameservers with the two Cloudflare shows. Wait until
   Cloudflare marks the domain **Active**.
4. Deploy. `wrangler.jsonc` connects the domain:

```jsonc
"routes": [{ "pattern": "geobox.cc", "custom_domain": true }],
"workers_dev": true,
```

Deploying creates the DNS record and certificate. `workers_dev` keeps the
workers.dev address working. No code changes are needed: the QR code and origin
checks use whatever address the host opened.

### Free plan limits and expected use

Limits reset daily at 00:00 UTC. Static files (pages, scripts, maps, flags and
images) are free and unlimited and never run the Worker.

Estimate for one two-hour game with 20 players (measured writes, estimated
traffic):

| Quota | Free per day | Per game | Games per day |
| --- | --- | --- | --- |
| Worker requests | 100,000 | about 300 | 300+ |
| Durable Object requests (20 WebSocket messages count as 1) | 100,000 | about 2,000 | about 50 |
| Rows written | 100,000 | about 2,500 | about 40 |
| Duration | 13,000 GB-s | under 100 GB-s with hibernation, at most 920 | 14 even without hibernation |

Simultaneous games are independent; they only share the daily totals. A lobby
stores less than 30 KB and is deleted two hours after the last screen or phone
leaves. If a limit is exceeded, requests fail until the next day. The Workers Paid
plan (USD 5/month) raises the limits; nothing is charged on the Free plan.

## Local network play

Run `npm run dev`, open `http://127.0.0.1:3000` and click **Host a lobby**.
Phones on the same Wi-Fi scan the QR code. Locally the first player to join also
gets host controls on their phone, and debug topic previews are available.

## Game language

Choose English or Norsk (Bokmal) in the host's lobby settings. The choice is
saved in that browser and applies to every phone, questions and country-name
rules. Player names, submitted answers and music titles keep their original text.

Translations are bundled locally; gameplay makes no translation-service calls.
Run `npm run build:translations -- --check` to verify catalog coverage without
network requests or file changes. This checks collected strings, not the quality
of translations or every dynamically assembled message. Map-pin questions use a
shared template; review new place names separately. `npm run build:translations` saves reviewed
overrides locally and reports missing strings for review. It does not call an
external service by default. `npm run build:translations -- --machine-translate`
explicitly opts into Google's endpoint for draft translations; review those
before publishing. Both languages offer the same registered modes and topics.

## Round introductions

After a tile is picked, the TV and phones show instructions and an illustrative
preview of the mode's layout. There is no countdown: the host starts the round
from the TV or host phone when everyone is ready. Turn off **Show round tutorials**
in the lobby to start rounds immediately, or select **Turn off tutorials** during
a tutorial to skip it and all later tutorials. The TV saves this setting locally.
The round timer and each player's 2x token window start when the round begins,
not while the introduction is displayed.

## Party Mode

With at least six joined players, enable Party Mode in the host's lobby settings.
Grid, Ranking, Timeline and Top 10 then use simultaneous turns:
correct players continue and missed or wrong answers eliminate them. Grid answers
are revealed together; the most common correct answer fills each square, with
random ties. A country already on the grid cannot be used again, though answers
to the same question may share one. Every grid starts out completable without
repeats, and the round ends if no empty square can be filled. In Top 10 every
correctly named entry is filled in at the reveal, entries already on the board
are rejected, and the round ends when the board is full or everyone is out.

The existing simultaneous modes stay unchanged. Turn-based list and map topics
remain available only when they have at least twice as many answers as joined
players; other turn-based modes are left out. Party Mode is off by default and
is not saved as a browser preference. Answer pools for language-dependent
topics, such as starting-letter challenges, can differ between English and
Norwegian, so the eligible topics can differ too. Restricting categories can
also leave fewer tiles than the configured board size.

## Placing items and pins

Ranking and Timeline players drag the new item into place and press Lock in. In
those rounds and in Map pin, an item or pin that is not locked in counts where it
is when the time runs out. The new item starts at the top of the line; if it was
never dragged, it counts as no answer. So does a map with no pin.

## Pointless

Pointless is currently switched off while it is being improved (re-enable it in
`src/game/modes/index.ts`). When on, it is available in both normal and Party
Mode. Everyone answers the same
four questions simultaneously. The percentage shown is how many of 20 study
participants named that answer; a lower percentage earns more points. A listed
answer named by nobody scores 0% and earns 101 round points; an answer named by
everyone scores 100% and earns one. Unlisted or missed answers earn zero. Round
points determine placement; the usual placement points are then awarded.

The answer lists are curated, not exhaustive: an unlisted answer is not
necessarily incorrect. English and Norwegian names are accepted. The data come
from UK participants naming as many category members as they could in 60 seconds,
not from a Norwegian or 100-person Pointless survey. The small UK sample can
differ considerably from what Norwegian players would say.

Frequencies are adapted from Briony Banks and Louise Connell, [Category
production norms for 117 concrete and abstract categories](https://doi.org/10.3758/s13428-021-01787-z)
(2022), [data](https://osf.io/v4mkp/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The game selects and translates 28 categories, removes unsuitable responses,
combines some spelling variants (by participant in the original 16 categories,
by summing counts in the geography, wildlife and measurement topics), and adds verified valid answers
not named in the study as zeroes. The prime-number question restricts answers to
numbers under 100; the original study did not impose that limit. The older
Wikipedia page-view data are not used to score this mode.

## Country data

Country statistics come from [Our World in Data](https://ourworldindata.org/)
(CC BY 4.0), including ERA5 temperature series (Copernicus Climate Change
Service), and highest points, lowest points, mean elevation, coastline and land
borders from the [CIA World Factbook](https://www.cia.gov/the-world-factbook/)
(public domain, via [factbook.json](https://github.com/factbook/factbook.json)).
Run `npx tsx scripts/fetch-raw.mts` and then `npm run build:content`
to refresh them. Statistics older than 2015 are dropped, and average temperature
uses the 1991–2020 normal. Top 10 lists throw on load if 10th and 11th
place would display the same value.

Big Mac prices come from [The Economist](https://github.com/TheEconomist/big-mac-data)
(CC BY 4.0). Norwegian names, cabins, moose and cars come from
[Statistics Norway](https://www.ssb.no/) (CC BY 4.0) and are refreshed with
`npx tsx scripts/fetch-ssb.mts`. Photos and national anthems come from Wikimedia
Commons; `data/images/credits.json` and `data/audio/credits.json` list the author
and licence of each file. `npx tsx scripts/fetch-anthems.mts` adds missing anthem
clips and needs ffmpeg.

## Lobbies and access

Anyone who opens the site can host a lobby; there are no passwords. Each lobby
is a separate game with a six-character code. Creating a lobby returns a random
host token that only that browser stores, so only it controls the TV screen; the
server keeps only a hash of it. Anyone with the code or QR link can join as a
player, and the host can remove players in the lobby. The host can also delegate
controls to a phone.

Lobby creation must come from the site's own origin, with at most 100 lobbies
open; on Cloudflare it is also limited to 20 per network per 15 minutes.
WebSocket connections are also origin-checked, messages are limited to 16 KB and
120 per second, and each lobby accepts at most 100 connections. A lobby is
removed after two hours with no connected screens or phones. Debug topic previews
are local-only.

A phone that loses its network without closing the connection is shown as away
after about 90 seconds (on Cloudflare, up to three minutes if nothing else is
happening).

## Verification

Run `npm run typecheck`, `npm test` and `npm run build` before deploying. Four
gameplay tests already fail on `main`: three refer to unregistered modes
(`hotCold`, `matching`) and one checks board mode distribution. Node 24.22.1
(`.node-version`) is the tested version.

Useful checks: `/health` returns JSON; `/host` and `/join` load; unauthorized
`/api/lobbies/<CODE>/join-info` requests and cross-origin WebSockets are
rejected; flags, world/USA maps, images and music previews load.
`npm run smoke -- <url>` covers most of these.

References: https://developers.cloudflare.com/durable-objects/platform/pricing/,
https://developers.cloudflare.com/workers/static-assets/,
https://developers.cloudflare.com/workers/ci-cd/builds/.