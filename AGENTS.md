# Working on skywatch

Skywatch shows the weather along a driving route (its start page) and the coming days' weather for
many cities side by side, five times a day, from Open-Meteo's free forecast. It runs in the browser:
the cities live in its `localStorage`, and so do saved city lists, except for a visitor signed in
with Google, whose lists are kept in a Postgres database (Neon). The only server code is two route
handlers that call the routing and place services for the route forecast, Google sign-in (Better
Auth at `/api/auth`, serving only Google's sign-in, callback and sign-out), the saved-list Server
Actions (`accounts/list-actions.ts`) and the route draft's (`accounts/route-draft-actions.ts`), all
working only when the account keys are set (see Accounts below). What it is for is in
`docs/product.md`, how to run it in `README.md`, ideas for later in `docs/ideas.md`.

| Part    | What    | Stack                                                            |
| ------- | ------- | ---------------------------------------------------------------- |
| `site/` | the app | Next.js 16, React 19, Tailwind 4, shadcn/ui (Base UI), next-intl |

The dev site runs on port 3000. The user runs the dev site themselves.

## Commands

`scripts/check.sh` runs everything CI runs but `scripts/db-check.sh` (see Accounts), in order
(`scripts/check.sh site`, `hooks` or `semgrep` for one part, `--quick` to leave out the build and browser
tests). Run it before calling work done.

```sh
# site/
pnpm check                      # Biome, TypeScript, Vitest
pnpm build && pnpm e2e          # Playwright, against a production build
```

Commit hooks (prek: Biome, tsc) only format, lint and type-check; the pre-push hook runs
`scripts/check.sh site --quick` and Semgrep; the build and e2e run only in CI and a full
`scripts/check.sh`. Never skip a hook.
`.claude/settings.json` denies Claude's Read and Edit tools on real `.env` files (`.env`,
`.env.local`, `.env.*.local`, `.env.production`, `.env.development`, `.env.test`,
`.env.hosted`) and denies `git push`. A shell command can still read those files: the rule guards against accidents,
it is not a wall. Don't work around it, ask. After each edit, `.claude/hooks/lint-edited-file.py` formats and
lints that file and hands back what it can't fix: fix it before moving on. Its tests are in
`.claude/hooks/tests/` (`scripts/check.sh hooks`).

`site/AGENTS.md` is written by `next dev`; leave it as it is. This Next.js is newer than
most training data: read `site/node_modules/next/dist/docs/` before using a Next API.

## Code

- Modern, modular, DRY; small files with one job each.
- Types all the way: no `any`, `@ts-ignore` or `biome-ignore` to silence a checker (a
  `biome-ignore` with a real reason, like the constant theme script, is the exception).
- Logic that can be a pure function is one, in a `.helpers.ts` file with its tests beside it.
- Test what would hurt if it broke (data, sign-in and permissions, what people rely on) and the
  common cases, not every input or helper: one test per behaviour, a flow over many tiny tests,
  no unlikely edge cases or trivial code. A suite that tests everything grows slow and
  unmaintainable; merge or drop tests that only repeat others.
- Comments and logging: read `docs/comment-style.md` before writing or editing code, every
  time. It is short, and it is the only place those rules are written down.
- Every interface text in `site/messages/en.json` (ICU, next-intl), except the `error`
  namespace, which lives in `site/messages/en/error.json` so the root error page can import
  it alone (a unit test checks no client component imports them all); the Biome rule in
  `site/lint/interface-text.grit` rejects literal words in JSX. Biome skips `src/shared/ui`,
  so that rule never checks the primitives: move a new primitive's literal texts (such as a
  screen-reader-only "Close") to messages by hand.
- Light and dark themes; pages work on phones; loading states for anything fetched.
- Outside services go through one small client module per service (timeouts, errors turned
  into typed results), never `fetch` scattered through components. Tests never call real
  services.
- Open-Meteo (forecast, geocoding and elevation): free, no API key, called from the browser only
  through `site/src/weather/open-meteo.ts`, at most 3 requests at a time across the page, a
  city search going ahead of waiting forecast batches (URLs and parsing in `open-meteo.helpers.ts`;
  `forecast-store.ts` shares one request per place, asks for the places asked at the same time
  (a comparison's rows) together, 20 places a request; `route-forecast-store.ts` caches a route's
  forecast per place and UTC day, so a change to the departure or the hours asks only the
  place-days not yet held, and asks the places lacking the same days together, as many
  a request as keep an answer near 0.47 MB (`routePlacesPerRequest`: 100 over a few days, 33
  over all 16), for a route only the trip's whole UTC days and the
  stops reached within them (without a departure, today's UTC day for every stop, for the
  graph's weather now), and the whole 16 days only when advice on when to leave is asked,
  since each place counts against the viewer's free limit; a stop opened from the route asks
  that place's whole forecast, as a city does; a route's or a place's forecast is called off
  once no view still waits for it, through `useLoaded`'s signal, a request shared by several
  places only once none of them is; the road's heights, for the stops' altitude and a day's
  highest point, come from the Elevation API, 100 points a request, asked only for the chosen
  route, once per route for the session (`trip/route-heights.ts`), at the route's points
  `heightSamples` keeps, one every 3 km (spread so a route never asks more than 300 points,
  3 requests), a failed request asked once more and its points' heights otherwise unknown, the
  points between interpolated by `withHeights`). Unit tests use fixtures or fakes;
  e2e serves `site/e2e/fixtures` with `page.route` (`e2e/open-meteo.ts`) and never reaches the
  network.
- Routing and towns for the route forecast go through the server only, behind provider-neutral
  interfaces in `site/src/routing/provider.ts`: `RoutingProvider.findRoutes` and
  `PlaceFinder.nearestTowns`, answering the app's own types (`routing/types.ts`). Each service
  is one server-only adapter in `routing/providers/` (its request and answer shapes stay in
  there, with its limits); `provider.ts` picks one from `ROUTING_PROVIDER` / `PLACE_FINDER`. To
  add one: write the adapter (and its `.helpers.ts` and tests with a fake `fetch`), register it
  in `provider.ts`, and add a recorded answer to `provider.test.ts`, whose contract test checks
  every registered adapter's output. Today: GraphHopper (key `GRAPHHOPPER_API_KEY`, never sent
  to the browser or logged; every search costs credits, so routes are only fetched on "Find
  routes" or a shared link; a search through more points than `GRAPHHOPPER_MAX_POINTS` (the
  plan's points per request, 5 by default) goes in legs, each starting where the last ended,
  the first alone and then 3 at a time under one 50 s deadline, stitched into one route by
  `graphhopper-legs.helpers.ts`, a leg costing 1 credit up to 10 points (more: points / 10,
  rounded up), and a first leg refused for too many points teaches the adapter the plan's number
  for the instance's lifetime once a search with it goes through, logged as `routing_plan_limit_lower`; `/api/routes` allows each
  IP 40 credits an hour, a search charged what `RoutingProvider.credits` says it costs (2
  between two places, as they ask for alternatives), refused uncharged past it (and always when
  it costs more than the whole 40); before a retry with the plan's smaller legs the adapter asks
  the handler's `canSpend` for what it would spend beyond that price, answering `tooMany` when
  the hour can't pay for it, and the handler charges afterwards what the search reports it spent
  (every leg asked) beyond what it was charged; the request's signal calls the remaining legs off once the visitor
  leaves; counted in
  memory per server instance, not globally; GraphHopper's own daily limit (answered as
  `quotaExceeded`) holds beyond it, and a firewall rule at the host can limit on top (its own 429 page reads in the browser as
  `tooMany`); the IP
  comes from `x-real-ip` / `x-forwarded-for`, which Vercel sets and a client can fake on a host
  without such a proxy) for routes, never asked for elevation (the heights come from
  Open-Meteo); for towns, GeoNames by default: no service, a list of
  the world's places of 5,000 people or more bundled at `routing/data/towns.tsv` (CC BY 4.0,
  credited under the stop list, as Overpass's OpenStreetMap data is when chosen: each adapter
  names its `source`; `scripts/towns-data.py` rebuilds it, see README) and read once per server
  instance. OpenStreetMap Overpass stays selectable with `PLACE_FINDER=overpass` (free, no key,
  fair use: one request per route and spacing, a generic User-Agent, at most one retry; routes
  up to about 1,250 km at 25 km spacing, as one query holds at most 200 samples, taken every
  quarter of the spacing, while GeoNames has no such limit). The browser reaches them through
  `/api/routes` and `/api/towns` (the latter allows each IP 120 lookups an hour, counted the
  same way; POST, never cached on the server; `routing/route-api.ts` keeps answers for the
  session). Tests never call them: unit
  tests fake `fetch`, e2e answers the browser's calls to `/api/*` with `page.route`
  (`e2e/routes-api.ts`).
- OpenStreetMap tiles (the route's map): free, no key, under its tile usage policy. Loaded by
  Leaflet in the browser only from `site/src/map/osm-tiles.ts`'s one URL; Leaflet is imported
  only by `trip/route-map-canvas.tsx` and its hook, reached through `next/dynamic` with
  `ssr: false` in `route-map.tsx` (it reads `window` as it loads; `leaflet-imports.test.ts`
  checks), its tile layer's health a typed result judged by the latest tiles answered
  (`osm-tiles.helpers.ts`). The attribution, OpenStreetMap's alone (Leaflet's English prefix is
  off), stays visible on the map; the map is mounted only once Map is pressed, and nothing prefetches
  tiles, raises `keepBuffer` or caches them for offline use. The Referrer-Policy must keep
  sending the origin (the policy asks for a Referer); the content security policy allows the
  tile host and `data:` in `img-src` (Leaflet blanks a cancelled tile with a data: image) and
  Leaflet's inline styles. e2e answers the tile host with
  `e2e/fixtures/tile.png` in `fakeRouteApi` and never reaches it.
- The content security policy in `site/next.config.ts` lets the browser load only from this
  site, Open-Meteo's two hosts (`connect-src`), OpenStreetMap's tiles and Google's account
  pictures (`lh3` to `lh6.googleusercontent.com`, named one by one as other
  `googleusercontent.com` hosts serve what users upload, `img-src`), and lets a
  form post lead only here: an outside host the browser must reach goes into the matching
  directive. Every e2e test fails on a violation on any of its pages
  (`site/e2e/csp.ts`; import `test` from there; a browser context a test makes itself needs
  `watchCspViolations`, and a page or context it closes itself `flushAndClose`), as
  `page.route` answers only after the policy allows a request.
  Scripts are allowed `'unsafe-inline'` (prerendered pages can't carry a nonce), so the policy
  limits where content loads from but doesn't stop an injected inline script: escaping still
  has to.
- Ask before adding a dependency.

## Accounts

Signed-in visitors' saved city lists live in their account; everyone else's, and everyone's
working cities, stay in the browser. Everything here is off (no sign-in button, every `/api/auth`
route 404, lists in the browser) unless `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and
`DATABASE_URL` are all set; sign-in also needs the site's address in production
(`accountSettings`).

- List actions: `site/src/accounts/list-actions.ts` (`"use server"`) exports only
  `accountLists`, `saveAccountList`, `deleteAccountList` and `moveBrowserList`, as every
  export is a public POST endpoint. Each asks `currentOwner()` first and answers
  `{ signedIn: false }` with nothing read or written when there is no owner, takes its
  arguments as `unknown` and checks them (a list with `checkedList` in
  `cities/list-validation.ts`, the delete id as a non-empty string within `MAX_LIST_ID`),
  allows each owner 600 reads and 120 writes an hour (`shared/rate-limiter.ts`, per server
  instance; a move counts as a read, and as a write only when it saves), and answers a typed
  `AccountListsAnswer` (`accounts/account-lists.ts`): the lists or a reason, with the account's
  fingerprint (`account-fingerprint.ts`, an HMAC of the owner id keyed with `AUTH_SECRET`),
  never the owner id itself and never a thrown error. Save, delete and move also take the
  fingerprint of the account the page shows and answer `{ signedIn: false }`, touching nothing,
  when it isn't the signed-in one's (signed in to another account in another tab). A move is `all`, `mergeLists`, then
  `save`, one list per call (an action's body is capped at 1 MB). The store comes from
  `serverListStore()` (`server-list-store.ts`, null with accounts off). The checks every action
  shares (owner first, the page's fingerprint on a write, the store, the per-owner limit, no
  throw) live in `accounts/owner-action.ts` (`ownerActions`, `server-only`, deliberately not a
  `"use server"` file so nothing in it is an endpoint), each family passing its own log event
  names. Add an action only through it: each actions file's test calls every export signed out.
- Route draft actions: `site/src/accounts/route-draft-actions.ts` (`"use server"`) exports only
  `accountRouteDraft` (a read, no fingerprint) and `saveAccountRouteDraft(address, account,
  basedOn)` (null deletes the draft, for New trip; else the address is checked with `checkedDraft` in
  `trip/trip-draft.ts`: the route view's address query naming a place, within
  `MAX_ROUTE_ADDRESS` as given and once normalised by `tripQuery`, the normalised form stored).
  `basedOn` (`DraftBasis`, checked by `basisOf` in `accounts/route-draft.ts`, after the address)
  is the revision of the draft the browser last had from the account (`{ revision }`, a uuid, or
  null when it held none) or `"replace"` for a trip just chosen. A write based on a revision
  lands only while the account still holds it (one statement: `update … where revision`,
  `insert … on conflict do nothing` for none, `delete … where revision`); otherwise nothing is
  written and the draft is read again in a statement of its own and answered as a clash
  (`{ ok: false, error: "clash", draft }`, the draft held now or null), so of two saves at once on
  the same revision one lands. A delete finding nothing stored is done, not a clash; `"replace"`
  upserts (or deletes) whatever is held. One draft per account, in `route_drafts`
  (`owner`, `address`, `revision` uuid made new on every write, `updated_at`), through
  `RouteDraftStore` (`accounts/route-draft-store.ts`, SQL in `route-draft-sql.ts`,
  `serverRouteDraftStore()` null with accounts off, behaviour shared in
  `route-draft-store.contract.ts`); a stored address that no longer reads as a draft is
  answered as none: the next save based on none replaces it, and any delete removes it. Their own limits, 300 reads and 600 writes an
  hour per owner (`ROUTE_DRAFT_LIMITS`, apart from the lists'), and a typed `RouteDraftAnswer`
  (`accounts/route-draft.ts`): the draft (`{ address, revision }` or null), a clash or a reason,
  with the account's fingerprint; never the address in a log.
  The browser side is `trip/draft-sync.ts` (`createDraftSync`, decisions in
  `draft-sync.helpers.ts`), which `use-kept-trip.ts` drives. Beside each kept trip, the tab's in
  `sessionStorage` and the browser's in `localStorage`, is a record (`weather-trip-account`): the
  account (fingerprint), revision and kept query last confirmed (`InStep`), both written after a
  confirmed save or an adopted draft, and both dropped once the page sees nobody signed in
  (signed out or expired), and again whenever such a page keeps or clears the trip (another tab
  may have written them since), so a change made signed out is never sent unasked. A view opening on
  the browser's trip copies the browser's record into the tab with it. Signed in, each change of
  the kept trip's query (null only from New trip) is sent a second after the last change, one call at a time, a failed one tried
  again after 5 s, 30 s, then every 2 min while the tab is open, and at once when the browser
  comes back online or the page into view; nothing unsent is stored, as the trip itself is: the
  next opening finds it differs from the record and sends it. Opening the route view signed in
  (`openingStep`) sends a trip just chosen without reading (unless none of its places reads): a
  list opened as a route (`routeOpenings.unshown()`, cleared when the view shows) or a link (an
  address naming a place other than the tab's trip), also when it lands in a view kept alive,
  hidden, which then sends it on its re-show (`choose`). Otherwise it reads the account's draft once
  (again at the next showing when that read failed or the view was hidden) and compares the trip
  with the tab's record: this account's, one still equal to it takes a newer draft, its places
  waiting for Find routes (no paid search; the tab's tie to a saved list is kept only for the same places, `keepTieFor`), or
  is cleared when the draft is gone (New trip on another device), unless places picked in the
  fields over it wait for Find routes (`loadPicked`), left then; one that differs (changed here
  signed in but not yet sent: an empty view where the record holds a trip is a New trip, and
  deletes the draft) is sent while the account still holds the record's revision, and is a clash
  when it holds another (below). A trip with no record or another account's is not this account's:
  never sent at opening, unless Sign in was pressed from this tab and the tab still shows the trip it kept then
  (`accounts/sign-in-tab.ts`, the tab's kept query in `sessionStorage`, set by the button and
  taken by the next signed-in opening once its read answers, and forgotten once the page sees
  nobody signed in, as after a cancelled sign-in); a change made
  to it sends it, and New trip on it deletes nothing, the empty view then taking the draft. Any
  other empty view takes the draft. A kept trip the view brings back after it opened (the Route
  link, Back) is no change (`rebase`): the next opening decides. Each write is based on
  (`basisFor`) the revision kept over a clash, else the tab's record's when it is this
  account's, else the one the opening read; a trip just chosen, and a change to it before it is
  sent, is `"replace"`. A clash, answered by a save or found at opening (`openingStep`'s
  `clash`, writing nothing), holds what is unsent: nothing more is sent, later changes only
  replace it, until the person chooses in the notice above the trip's settings
  (`trip/draft-clash.tsx`, from `draftSync.clash`; focus is not moved to it, and goes to the
  trip once it closes): Keep this trip (`keepMine`) sends the latest change, else the trip shown
  (an empty one deletes), based on the revision the account then held, which clashes again if it
  changed once more; Use the other (`useOther`) adopts the account's trip, or clears the view when
  it was cleared, dropping the change. A clash whose draft is the same trip is confirmed
  quietly. Nothing of a clash is stored: a reload finds it again at opening, and signing out
  forgets it. Another tab of this browser that saved since counts as another device. Signed out,
  unknown or expired, nothing is read or sent and the
  trip stays in the browser as before. Unit tests hand `createDraftSync` fake actions; e2e
  (accounts off) checks no action is sent.
- The browser learns who is signed in from the header: `AccountMenu` renders `AccountState` (it
  shows nothing) in every case, with the account's fingerprint or null (always null with
  accounts off), which publishes into `accounts/signed-in-store.ts` (`unknown` until then).
  `cities/list-source.ts` picks the browser or the account per call from it; signed in, a failed
  call is an error, except a new list (`create`) the account can't be reached for
  (`unavailable`): it is held in this browser for that account, in its own key by the account's
  fingerprint (`cities/held-lists.ts`), never among the browser's own lists, so it is never
  shown signed out or to another account nor offered by Move, and its name is checked only
  against that account's other held lists. A read that can't reach the account answers the lists
  held for it, flagged `heldHere` (the Save dialog then turns Update off, and the Lists page's
  Delete only drops a list from what is held, `removeHeld`); a read that reaches it moves them
  in first (`mergeLists` and all, reporting each move and any new name, e.g. "Trip (2)"; a
  refused list stays held, with its reason and a Remove button (`removeHeld`), for the next
  read), and so does `moveHeldOnLoad`, which `use-account-state.ts` calls once per page load
  (no call when nothing is held); `listSource` keeps a move's report
  until the Lists page's next `read({ withReport: true })` takes it (a plain read, such as the
  Save dialog's, leaves it). A held-lists value that can't be read is set aside under
  `…-held-unreadable` (the latest only, logged `held_lists_unreadable`) and the store starts
  empty, so holding works again. Reads made at once share one call, so a list moves once. An
  `update` or `remove` it can't be reached for is refused, never kept here. Lists in the browser
  from before signing in are never moved without the Move button. An action answering signed
  out, or for another account than the header's (signed in elsewhere), flips the state to
  `expired` and its answer is dropped; so does the header publishing a different account than
  before, and `expired` holds until the page is loaded again. The Lists page and the Save dialog
  tag each answer with the place and account it came from (`listSource.where()`) and drop it
  when either changed. Unit tests hand `createListSource` fake actions; the action tests mock
  `accounts/session.ts` and `accounts/server-list-store.ts` with the memory store.
- Database (Neon Postgres, for account lists and route drafts): server only, through
  `@neondatabase/serverless`'s HTTP driver behind the small `Db` port in
  `site/src/accounts/db.ts` (`neon-db.ts` builds it, an 8 s timeout per call). Stores
  implement `ListStore` (`accounts/list-store.ts`), run `checkedList` in `save` and answer
  typed errors; `list-store.contract.ts` holds the behaviour every store shares. SQL lives as
  plain strings in `accounts/list-sql.ts`, parameterised only (`$n` with a cast on each, never
  text built from values), every statement scoped by `owner = $1`. Names clash by `nameKey`,
  stored as `name_key`, never SQL `lower()`. `DATABASE_URL` comes from the environment only
  (`site/.env.example`); never log it or rows' contents. Schema changes are new files in
  `site/db/migrations/` (never edit one applied), applied by `pnpm db:migrate`
  (`site/db/migrate.ts`, logic in `accounts/migrations.ts`) as the migrator login at
  `MIGRATE_DATABASE_URL` (it refuses any other login), which each deploy runs before its build (`deploy.yml`, when GitHub's
  `production` environment has that secret): a migration must work with the code still live.
  Two logins, made once by `pnpm db:logins` as Neon's owner (`site/db/logins.ts`, SQL and steps
  in `accounts/logins.ts`, URL checks in `logins.helpers.ts`, run in one transaction, safe to run
  again): `skywatch_migrator` owns the tables, may only read and add to `schema_migrations` (the
  owner's), and can't make roles; `skywatch_site` (`DATABASE_URL`) gets only `select`, `insert`,
  `update` and `delete` on the migrator's tables, through default privileges, never on
  `schema_migrations`; each run first takes back anything else the site holds (refusing a site
  login that owns anything) and takes `create` on `public` and `temporary` on the database from
  `public`, then checks the site has nothing more (`SITE_EXCESS`). A migration runs as the migrator, so the site can use what it creates
  without a grant; role names and passwords reach SQL only through Postgres' `format`
  (`%I`, `%L`), and it runs with `search_path = pg_catalog, pg_temp` (naming `public.` where
  meant), so a function the migrator put in `public` never runs as the owner. Unit tests fake the `Db` or
  Neon's `fetch`; `scripts/db-check.sh` (Docker, not in `check.sh`; CI runs it on every run)
  sets up the logins as a non-superuser owner like Neon's `neondb_owner`, migrates as the migrator and runs the contract as the site's login against
  a throwaway Postgres, checking what each login must not do: run it after changing SQL, a
  migration or the logins. `migrate` applies each file under a transaction-scoped advisory lock, checking
  again under it, so two runs at once take turns, also through Neon's pooled URL.
- Google sign-in: Better Auth with no database (`site/src/accounts/create-auth.ts`), built
  once by `siteAuth()` (`accounts/auth.ts`, server only) from `accountSettings`
  (`auth.helpers.ts`: the three keys and the base URL, from `SITE_URL`, else Vercel's production
  domain, `BETTER_AUTH_URL`, or `localhost:3000` in dev; else off, logged
  `sign_in_off_site_url_missing`, so Google's callback never comes from a Host header). The owner
  id `google:<Google's sub>` lives in the user field `owner`, set by `mapProfileToUser`; never key
  by Better Auth's `user.id`, which is new at each sign-in. The session is an encrypted (`jwe`)
  cookie holding the owner, name and picture, with no email, IP or browser; it lasts 30 days from
  sign-in, and nothing extends it. `answer` serves only `POST /sign-in/social`, `POST /sign-out`
  and `GET /callback/google` (no `/get-session`: the browser never gets the owner id); add a
  route only with a test that it can't set `owner`. Sign-in and sign-out run in the browser
  through Better Auth's client (`auth-client.ts`, loaded on press by the buttons' hooks), so
  Better Auth checks the Origin and both callback URLs against the base URL and rate-limits
  sign-in; never start a sign-in with `auth.api.signInSocial` from server code, as an `auth.api`
  call skips those checks. `disableOriginCheck: false` stays explicit, as Better Auth turns the
  checks off under `NODE_ENV=test`, and a `before` hook adds its form CSRF check to
  `/sign-in/social`, which it otherwise checks only for a request with cookies. A posted ID token
  is refused. A failed or cancelled sign-in comes back to the page (or `/`) with
  `?signInFailed=1`, the only thing the dismissible notice beside the button reads. Server code
  asks `currentOwner()` / `accountState()` (`accounts/session.ts`), which answer null / off
  without reading a session when `siteAuth()` is null, and signed out (logged as
  `session_read_failed`) when the read throws; reading the session is request-time: keep it
  behind `connection()` and a `<Suspense>` boundary, as the header's `AccountMenu` does. Tests
  sign in through Better Auth's API (`create-auth.test.ts`; callers mock `accounts/auth.ts` or
  `accounts/session.ts`). e2e runs with the four variables empty.

## Site components

A component's logic and its look live in separate files, side by side in its feature
folder. For `panel-details.tsx`:

- `panel-details.tsx` puts the parts together. Each component in it gets its texts
  (`useTranslations`, or `getTranslations` when it is async), any React context
  (`use(Context)`), and everything else from one call named after it: `usePanelDetails()`
  from `use-panel-details.ts` if it needs state or effects, otherwise, when there is
  anything to work out, `panelDetailsView(…)` from `panel-details.helpers.ts`, given what
  it awaited or was handed, client or server alike. Its body and JSX only map lists to
  elements, branch on a flag or a missing value it was handed, and pass props on, handlers
  included; an inline callback that only binds a value to a handler is fine
  (`onClick={() => select(row.id)}`). No state, effects, router calls, comparisons,
  arithmetic, string building, reshaping data (the hook or view function returns it
  ready), `className` or `style`.
- `panel-details.style.tsx` holds its style components: small components named for their
  role (`PanelTitle`, `RetryButton`, not `GreySmallText`), each putting the Tailwind
  classes on one element. Differences are props (`<Bar empty />`, `<Swatch series={2} />`,
  with the class lookup in the style file), never a `className` passed in. No hooks,
  `"use client"`, `await` or data loading. Only its own `panel-details.tsx` imports it; a
  route's style file only that route's files.
- `use-panel-details.ts` holds the state, effects, refs, router calls and anything worked
  out from them, and returns named values and handlers (`{ isOpen, open, close }`). A
  file with several components has one hook or view function per component, all in its
  one `use-<name>.ts` or `<name>.helpers.ts`.
- Other pure functions and constants go in `<name>.helpers.ts`, or the feature's existing
  module when one fits, with unit tests in `<name>.helpers.test.ts`.

`"use client"` stays on the component that has it. The `shared/ui` primitives count as style:
use their `variant` and `size` directly, and wrap one in a style component as soon as it needs
a class; library parts such as Base UI's `Popover.Popup` too. Size a primitive from a
wrapping element rather than a `className` on it, and check the result in the browser: `cn`
does let a later class win a Tailwind conflict, but a primitive's classes often sit on inner
parts a `className` can't reach (a slider's track and thumb), and its own classes are its
design. Add primitives with `pnpm exec shadcn add <name>` in `site/`
(they land in `src/shared/ui`, any hook they bring in `src/shared`); delete a new primitive's
`outline-none`, which hides the focus outline `globals.css` gives links and buttons. Route
files load their data; their markup follows the same rule, in
`<feature>/<route>-page.style.tsx` beside its view functions in `<route>-page.helpers.ts`,
imported only by that route's files (`layout/root.style.tsx`, the root layout's, also serves
the root error and not-found pages). `site/lint/style-file.grit` checks every style file and
`component-file.grit` every other `.tsx` under `site/src` except tests and `shared/ui`. The
rest is left to review.

## Secrets and personal data

- Don't print or commit secrets. `.env*` files are git-ignored; read the `*.example` files
  for variable names. Ask before changing a real `.env` file.
- Keep personal details (names, emails, accounts) out of code, docs and commits.

## Git

- Work on `main`, one logical commit at a time, with a message that says what and why.
- No AI attribution in commits or PRs (no `Co-Authored-By`, no "Generated with").
- Never push, force-push or open a PR unless the user asks. A push to `main` deploys the
  site once CI passes.
- Don't declare work done until the checks for the part you changed pass; say plainly what
  was run and what wasn't.
