# Deploy Geobox on Render

## First deployment

1. Publish this project to a private GitHub repository. Include `src/content`,
   `data/images`, the lockfile and `render.yaml`. Do not publish secrets, `.env`,
   `node_modules`, `dist` or `data/raw`. Check source attribution and image
   redistribution rights before publishing content.
2. Sign in to https://dashboard.render.com and connect that repository through
   **New > Blueprint**. Review the configuration before creating the service:
   one Node web service, Free compute, Frankfurt, no database or disk.
3. Enter a unique `GEOBOX_HOST_PASSWORD` of 16-256 characters and a
   `GEOBOX_JOIN_CODE` of 6-256 characters directly in Render. Do not share the
   host password with players. Render generates `GEOBOX_SESSION_SECRET`.
4. Render's `RENDER_EXTERNAL_URL` supplies the public HTTPS origin automatically.
   For a custom domain, set `GEOBOX_PUBLIC_URL` to that exact HTTPS origin, without
   paths or query parameters. Host and phones must use the same origin.
5. Wait for the initial deploy. Open `https://<service>.onrender.com/host` on the
   laptop and sign in. Phones scan the QR code and enter the displayed join code.
   Only an authenticated host can retrieve the join code through the API.
6. Join two players, check avatars and maps, start a round and test reconnecting
   a phone. Repeat joining over mobile data to verify access outside your Wi-Fi.

The root page is the phone entry point on public hostnames. `/host` selects the
laptop screen and `/join` selects the phone. Local development remains
`npm run dev`; open the host on `http://127.0.0.1:3000` and phones at the LAN URL.

## Game language

Choose English or Norsk (Bokmal) in the host's lobby settings. The choice is
saved in that browser and applies to every phone, questions and country-name
rules. Player names, submitted answers and music titles keep their original text.

Translations are bundled locally; gameplay makes no translation-service calls.
Run `npm run build:translations -- --check` to verify catalog coverage without
network requests or file changes. `npm run build:translations` saves reviewed
overrides locally and reports missing strings for review. It does not call an
external service by default. `npm run build:translations -- --machine-translate`
explicitly opts into Google's endpoint for draft translations; review those
before publishing. Both languages offer the same registered modes and topics.

## Access and sessions

Signed, HTTP-only, SameSite cookies expire after eight hours. Public deployments
require HTTPS. HTTP loopback origins are supported only for local verification.
Login attempts and socket event traffic are rate-limited. Hosted mode does not
trust loopback connections or proxy headers as host authorization.

The first player does not automatically become host online. An authenticated
host can explicitly delegate controls to a joined phone. Removing that phone
does not appoint another host. Debug topic previews are local-only.

Access cookies contain role and expiry, not passwords or join codes. To revoke
all existing access cookies, rotate `GEOBOX_SESSION_SECRET` and redeploy. Changing
only the join code or host password does not revoke already-issued cookies.

## Optional uptime monitoring

Create an HTTP monitor in https://uptimerobot.com pointing to
`https://<service>.onrender.com/health`, using the free five-minute interval.
Use HTTP monitoring, not ICMP ping or a process pinging itself.

Render sleeps after 15 minutes without inbound traffic, so 20-minute checks
are too far apart. Five-minute checks should avoid idle sleep under the
documented behavior, but are not an uptime guarantee or a verified provider
endorsement of artificial keep-alive traffic. Alternatively, open the host
page a couple of minutes before playing and let it sleep between game nights.

One always-running service uses 720-744 hours in a 30-31 day month. Render's
750 free instance-hours are shared across the workspace. Monitor bandwidth and
build quotas too; pings do not protect against quota suspension.

## Restarts and updates

Games, scores, timers and player reconnect secrets are held in memory. Sleep,
redeployment or maintenance restarts lose the game. Access cookies remain valid
when the session signing key is unchanged, but players must join the new game.
Phones show a notice when their previous identity is no longer valid.

Automatic deploys are disabled. Deploy manually between games. Keep one service
instance: multiple instances would have separate games without shared storage.
Free compute is for hobby/testing use, not guaranteed production availability.

## Verification

The build uses Node 24.22.1, installs development dependencies required by
`tsx` and Vite, runs the typecheck and hosted-access integration tests, and builds
the client. Startup serves the production client without Vite HMR.

Before launch, run the full suite as well. Five existing gameplay tests fail:
four refer to unregistered modes (`hotCold`, `top10`, `matching`) and one checks
board mode distribution. These are separate from deployment/access tests and
are not silently skipped by the full `npm test` command.

Useful checks: `/health` returns JSON; `/host` and `/join` load; unauthorized
`/api/join-info` and Socket.IO connections are rejected; `/api/shutdown` is
disabled in production; flags, world/USA maps, images and music previews load.

References: https://render.com/docs/free,
https://render.com/docs/websocket, https://render.com/docs/blueprint-spec,
https://render.com/docs/node-version, https://uptimerobot.com/pricing/.