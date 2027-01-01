# Accounts: saved lists, route drafts, comparisons, preferences, the database and sign-in

Signed-in visitors' saved city lists, their route draft, their compared trips and their
preferences live in their account; everyone else's, and everyone's working cities, stay in the browser. The rules an agent
must follow are in `AGENTS.md` (Accounts); this is the detail behind them. Paths are under `site/src/` unless they
say otherwise.

## Off unless configured

Everything here is off (no sign-in button, every `/api/auth` route 404, lists in the browser)
unless `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `DATABASE_URL` are all set.
Sign-in also needs the site's address in production (`accountSettings`).

## List actions

`accounts/list-actions.ts` (`"use server"`) exports only `accountLists`, `saveAccountList`,
`deleteAccountList` and `moveBrowserList`, as every export is a public POST endpoint. Each:

- asks `currentOwner()` first and answers `{ signedIn: false }`, with nothing read or written,
  when there is no owner;
- takes its arguments as `unknown` and checks them: a list with `checkedList` in
  `cities/list-validation.ts`, the delete id as a non-empty string within `MAX_LIST_ID`;
- allows each owner 600 reads and 120 writes an hour (`shared/rate-limiter.ts`, per server
  instance; a move counts as a read, and as a write only when it saves);
- answers a typed `AccountListsAnswer` (`accounts/account-lists.ts`): the lists or a reason, with
  the account's fingerprint (`account-fingerprint.ts`, an HMAC of the owner id keyed with
  `AUTH_SECRET`), never the owner id itself and never a thrown error.

Save, delete and move also take the fingerprint of the account the page shows, and answer
`{ signedIn: false }`, touching nothing, when it isn't the signed-in one's (signed in to another
account in another tab).

A move is `all`, `mergeLists`, then `save`, one list per call (an action's body is capped at
1 MB). The store comes from `serverListStore()` (`server-list-store.ts`, null with accounts off).

### `ownerActions`

The checks every action shares (owner first, the page's fingerprint on a write, the store, the
per-owner limit, no throw) live in `accounts/owner-action.ts` (`ownerActions`, `server-only`,
deliberately not a `"use server"` file so nothing in it is an endpoint), each family passing its
own log event names. Add an action only through it: each actions file's test calls every export
signed out.

## Route draft actions

`accounts/route-draft-actions.ts` (`"use server"`) exports only:

- `accountRouteDraft`: a read, no fingerprint;
- `saveAccountRouteDraft(address, account, basedOn)`: null deletes the draft, for New trip. Else
  the address is checked with `checkedDraft` in `trip/sync/trip-draft.ts`: the route view's address
  query naming a place, within `MAX_ROUTE_ADDRESS` as given and once normalised by `tripQuery`;
  the normalised form is stored.

### Revisions and clashes

- `basedOn` (`RevisionBasis`, checked by `basisOf` in `accounts/revision.ts`, after the address)
  is the revision of the draft the browser last had from the account (`{ revision }`, a uuid, or
  null when it held none), or `"replace"` for a trip just chosen.
- A write based on a revision lands only while the account still holds it, in one statement:
  `update … where revision`, `insert … on conflict do nothing` for none, `delete … where
  revision`.
- Otherwise nothing is written, and the draft is read again in a statement of its own and
  answered as a clash (`{ ok: false, error: "clash", draft }`, the draft held now or null), so of
  two saves at once on the same revision one lands.
- A delete finding nothing stored is done, not a clash; `"replace"` upserts (or deletes) whatever
  is held.

### Storage, limits and answers

- One draft per account, in `route_drafts` (`owner`, `address`, `revision` uuid made new on every
  write, `updated_at`), through the revision store the compared trips share
  (`accounts/revision-store.ts`: memory and Neon, SQL built per kind in `revision-sql.ts`, each kind
  in `revision-kinds.ts`, `serverRouteDraftStore()` in `server-revision-stores.ts` null with
  accounts off, behaviour shared in `revision-store.contract.ts`, run for every kind).
- A stored address that no longer reads as a draft is answered as none: the next save based on
  none replaces it, and any delete removes it.
- Their own limits: 300 reads and 600 writes an hour per owner (`ROUTE_DRAFT_LIMITS`, apart from
  the lists').
- A typed `RouteDraftAnswer` (`accounts/route-draft.ts`): the draft (`{ address, revision }` or
  null), a clash or a reason, with the account's fingerprint.
- Never the address in a log.

## Comparison actions and sync

Signed in, the trips compared beside the route view's (the Trips tab's other columns and where
the selected one sits) are kept in the account too, one comparison per account, apart from the
route draft, which still holds the trip shown.

- **Value:** `with=<trip>&with=…&at=<n>` (`trip/comparison/comparison-value.ts`):
  `checkedComparison` allows 1 to 4 `with` trips, each passing `checkedDraft` with no `with` or
  `at` of its own, exactly one whole `at` from 0 to the count, no other keys, within
  `MAX_ROUTE_ADDRESS` (`tooLong` past it, else `invalid`), and returns the rebuilt value the store
  saves. No comparison is null, which deletes the row. `parseComparison` gives fresh ids and
  pinned trips.
- **Actions** `accounts/route-comparison-actions.ts` (`"use server"`): only
  `accountRouteComparison` and `saveAccountRouteComparison(value, account, basedOn)`, through
  `ownerActions` with their own limits (`ROUTE_COMPARISON_LIMITS`) and events
  (`account_route_comparison_*`), `basedOn` checked by `basisOf` (`accounts/revision.ts`). The same revision
  rules and clash answers as the draft's.
- **Storage:** `route_comparisons` (`owner`, `value`, `revision`, `updated_at`) through the same
  revision store as the draft's (the `ROUTE_COMPARISON` kind). A stored value that no longer reads
  counts as none. Never
  the value in a log: it holds addresses.
- **Browser sync** `trip/comparison/comparison-sync.ts`, opened from the same signed-in effect as
  the draft's, once per page (again after a failed read or one made while the view was hidden):
  - a record (`weather-comparison-account`: fingerprint, revision, value) beside the tab's and
    the browser's copy, dropped once nobody is signed in; it keeps what the account holds, so a
    change made during a write is still sent after a reload;
  - each change sent a second after the last, one call at a time, retried as the draft's, based
    on the record's revision, else the one the opening read;
  - opening (`comparisonOpening`): equal values only confirm the record; this account's record
    with the value unchanged takes the account's, changed here sends it; no record, or another
    account's, takes the account's into a tab with none and keeps a tab's own, unsent until its
    next change;
  - a clash takes the account's comparison, the one it replaced kept for Undo ("Comparison
    replaced by the one in your account"), which puts it back as an ordinary change, sent in
    turn. Taken trips wait for Find routes. A taken comparison (and its Undo) drops a column
    holding the trip shown, and when the account's route draft brings a trip a column holds,
    that column is selected, as Back does.

## Preferences actions

`accounts/preferences-actions.ts` (`"use server"`) exports only `accountPreferences` (a read, no
fingerprint) and `saveAccountPreferences(preferences, account)`. Preferences are how the account
likes the site shown: `rowFields` (which parts of a stop's row its line shows,
`trip/stops/row-fields.ts`), `highlights` (the weather ticked under Highlight,
`weather/highlights.ts`) and `breaks` (the breaks the arrival times include, `trip/days/breaks.ts`). A save names only the keys it changes.

- A save is checked strictly (`checkedPreferences` in `accounts/preferences.ts`: an object of
  known keys, each as this version writes it), so only what this version sends is kept.
- A read is tolerant (`readPreferences`): unknown keys are ignored and a part that doesn't read
  is left out, so a value a newer version stored still reads after a rollback.
- One row per account in `account_preferences` (`owner`, `preferences` jsonb, `updated_at`),
  through `PreferencesStore` (`preferences-store.ts`, SQL in `preferences-sql.ts`,
  `serverPreferencesStore()` null with accounts off, behaviour shared in
  `preferences-store.contract.ts`). A save merges its keys over the stored ones (`||`), so a key it
  doesn't name, written by another version, stays; the last write of a key wins, with no revisions,
  as a display choice isn't worth a clash.
- Their own limits: 300 reads and 300 writes an hour per owner (`PREFERENCES_LIMITS`).
- A typed `PreferencesAnswer`: the preferences ({} for none) or a reason, with the fingerprint.

The browser's side is `trip/sync/preferences-sync.ts`, started once by the route or lists view (opening a
route list there chooses its ticks, a tick the sync then keeps and sends). Each key goes its own
way, through its store (`shared/ticked-choice.ts`, which tells the visitor's ticks from a value
taken elsewhere):

- The first time the page is signed in (at once if the header has already said so), it reads the
  account's preferences, once per page load. Each key the account holds is taken, unless it
  changed meanwhile, ticked here (then sent instead) or in another tab. A key the account
  lacks is sent from this browser when it isn't the usual one.
- Each tick (only the visitor's own, never a value taken from the account or another tab) is sent
  a second after the last, with only the keys ticked since the last send, one call at a time,
  and only while signed in, with the page's fingerprint.
- A failed read or send is logged; a key not sent goes with the next send, so a tick never sent
  can lose to the account's on the next visit. An answer signed out or for another account
  expires the page, as the draft sync's do.

## The browser's draft sync

The kept trip is the route view's last address query, saved per tab in `sessionStorage` and per
browser in `localStorage`; `InStep` is the record of what the account last confirmed for it.
The browser side is `trip/sync/draft-sync.ts` (`createDraftSync`, decisions in
`draft-sync.helpers.ts`), which `use-kept-trip.ts` drives.

### The record beside each kept trip

- Beside each kept trip (the tab's in `sessionStorage` and the browser's in `localStorage`) is a
  record (`weather-trip-account`): the account (fingerprint), revision and kept query last
  confirmed (`InStep`).
- Both are written after a confirmed save or an adopted draft.
- Both are dropped once the page sees nobody signed in (signed out or expired), and again whenever
  such a page keeps or clears the trip (another tab may have written them since), so a change made
  signed out is never sent unasked.
- A view opening on the browser's trip copies the browser's record into the tab with it.

### Sending changes

- Signed in, each change of the kept trip's query (null only from New trip) is sent a second
  after the last change, one call at a time.
- A failed one is tried again after 5 s, 30 s, then every 2 min while the tab is open, and at once
  when the browser comes back online or the page into view.
- Nothing unsent is stored, as the trip itself is: the next opening finds it differs from the
  record and sends it.

### Opening the route view signed in (`openingStep`)

- **A trip just chosen** is sent without reading (unless none of its places reads): a list opened
  as a route (`routeOpenings.unshown()`, cleared when the view shows) or a link (an address naming
  a place other than the tab's trip). Also when it lands in a view kept alive, hidden, which then
  sends it on its re-show (`choose`).
- **Otherwise** it reads the account's draft once (again at the next showing when that read
  failed or the view was hidden) and compares the trip with the tab's record.
- **This account's record, the trip still equal to it**: takes a newer draft, its places waiting
  for Find routes (no paid search; the tab's tie to a saved list is kept only for the same places,
  `keepTieFor`), or is cleared when the draft is gone (New trip on another device), unless places
  picked in the fields over it wait for Find routes (`loadPicked`), in which case the trip is left
  as it is.
- **This account's record, the trip differs from it** (changed here signed in but not yet sent;
  an empty view where the record holds a trip is a New trip, and deletes the draft): sent while
  the account still holds the record's revision, and a clash when it holds another (below).
- **No record, or another account's**: the trip is not this account's, and is never sent at
  opening, unless Sign in was pressed from this tab and the tab still shows the trip it kept then
  (`accounts/sign-in-tab.ts`: the tab's kept query in `sessionStorage`, set by the button, taken
  by the next signed-in opening once its read answers, and forgotten once the page sees nobody
  signed in, as after a cancelled sign-in). A change made to it sends it, and New trip on it
  deletes nothing, the empty view then taking the draft.
- **Any other empty view** takes the draft.
- A kept trip the view brings back after it opened (the Route link, Back) is no change
  (`rebase`): the next opening decides.

### What each write is based on (`basisFor`)

The revision kept over a clash, else the tab's record's when it is this account's, else the one
the opening read. A trip just chosen, and a change to it before it is sent, is `"replace"`.

### Clashes

- A clash, answered by a save or found at opening (`openingStep`'s `clash`, writing nothing),
  holds what is unsent: nothing more is sent, and later changes only replace it, until the person
  chooses in the notice above the trip's settings (`trip/sync/draft-clash.tsx`, from
  `draftSync.clash`). Focus is not moved to the notice, and goes to the trip once it closes.
- **Keep this trip** (`keepMine`) sends the latest change, else the trip shown (an empty one
  deletes), based on the revision the account then held, which clashes again if it changed once
  more.
- **Use the other** (`useOther`) adopts the account's trip, or clears the view when it was
  cleared, dropping the change.
- A clash whose draft is the same trip is confirmed quietly.
- Nothing of a clash is stored: a reload finds it again at opening, and signing out forgets it.
- Another tab of this browser that saved since counts as another device.

### Signed out

Signed out, unknown or expired, nothing is read or sent, and the trip stays in the browser as
before.

### Tests

Unit tests hand `createDraftSync` fake actions; e2e (accounts off) checks no action is sent.

## Who is signed in, in the browser

- The browser learns who is signed in from the header: `AccountMenu` renders `AccountState` (it
  shows nothing) in every case, with the account's fingerprint or null (always null with accounts
  off), which publishes into `accounts/signed-in-store.ts` (`unknown` until then).
- An action answering signed out, or for another account than the header's (signed in
  elsewhere), flips the state to `expired`, and its answer is dropped; so does the header
  publishing a different account than before. `expired` holds until the page is loaded again.

## Where lists are read and written

- `cities/list-source.ts` picks the browser or the account per call from the signed-in state.
- Signed in, a failed call is an error, except a new list (`create`) the account can't be reached
  for (`unavailable`).
- Reads made at once share one call, so a list moves once.
- An `update` or `remove` it can't be reached for is refused, never kept here.
- Lists in the browser from before signing in are never moved without the Move button.
- The Saved page and the Save dialog tag each answer with the place and account it came from
  (`listSource.where()`) and drop it when either changed.

### Lists held for an account

- A new list the account can't be reached for is held in this browser for that account, in its
  own key by the account's fingerprint (`cities/held-lists.ts`), never among the browser's own
  lists. So it is never shown signed out or to another account, nor offered by Move, and its name
  is checked only against that account's other held lists.
- A read that can't reach the account answers the lists held for it, flagged `heldHere`: the Save
  dialog then turns Update off, and the Saved page's Delete only drops a list from what is held
  (`removeHeld`).
- A read that reaches it moves them in first (`mergeLists` and all), reporting each move and any
  new name (e.g. "Trip (2)"). A refused list stays held, with its reason and a Remove button
  (`removeHeld`), for the next read.
- `moveHeldOnLoad` moves them in the same way; `use-account-state.ts` calls it once per page
  load (no call when nothing is held).
- `listSource` keeps a move's report until the Saved page's next `read({ withReport: true })`
  takes it; a plain read, such as the Save dialog's, leaves it.
- A held-lists value that can't be read is set aside under `…-held-unreadable` (the latest only,
  logged `held_lists_unreadable`) and the store starts empty, so holding works again.

### Tests

Unit tests hand `createListSource` fake actions; the action tests mock `accounts/session.ts` and
`accounts/server-list-store.ts` with the memory store.

## The database

Neon Postgres, for account lists, route drafts and preferences: server only, through
`@neondatabase/serverless`'s HTTP driver behind the small `Db` port in `accounts/db.ts`
(`neon-db.ts` builds it, an 8 s timeout per call).

### Stores and SQL

- Stores implement `ListStore` (`accounts/list-store.ts`), run `checkedList` in `save` and answer
  typed errors; `list-store.contract.ts` holds the behaviour every store shares.
- SQL lives as plain strings in `accounts/list-sql.ts`, parameterised only (`$n` with a cast on
  each, never text built from values), every statement scoped by `owner = $1`.
- Names clash by `nameKey`, stored as `name_key`, never SQL `lower()`.
- `DATABASE_URL` comes from the environment only (`site/.env.example`); never log it or rows'
  contents.

### Migrations

- Schema changes are new files in `site/db/migrations/` (never edit one applied), applied by
  `pnpm db:migrate` (`site/db/migrate.ts`, logic in `accounts/migrations.ts`) as the migrator
  login at `MIGRATE_DATABASE_URL` (it refuses any other login).
- Each deploy runs it before its build (`.github/workflows/deploy.yml` at the repo root, when
  GitHub's `production` environment has that secret): a migration must work with the code still
  live. The deploy fails when that environment has `DATABASE_URL` but no `MIGRATE_DATABASE_URL`
  (set up before the split logins), as it would otherwise skip the migrations.
- `migrate` applies each file under a transaction-scoped advisory lock, checking again under it,
  so two runs at once take turns, also through Neon's pooled URL.

### Two logins

Made once by `pnpm db:logins` as Neon's owner (`site/db/logins.ts`, SQL and steps in
`accounts/logins.ts`, URL checks in `logins.helpers.ts`), run in one transaction, safe to run
again.

- `skywatch_migrator` owns the tables, may only read and add to `schema_migrations` (the
  owner's), and can't make roles.
- `skywatch_site` (`DATABASE_URL`) gets only `select`, `insert`, `update` and `delete` on the
  migrator's tables, through default privileges, never on `schema_migrations`.
- Each run first takes back anything else the site holds (refusing a site login that owns
  anything) and takes `create` on `public` and `temporary` on the database from `public`, then
  checks the site has nothing more (`SITE_EXCESS`).
- A migration runs as the migrator, so the site can use what it creates without a grant.
- Role names and passwords reach SQL only through Postgres' `format` (`%I`, `%L`), and it runs
  with `search_path = pg_catalog, pg_temp` (naming `public.` where meant), so a function the
  migrator put in `public` never runs as the owner.

### Tests

- Unit tests fake the `Db` or Neon's `fetch`.
- `scripts/db-check.sh` at the repo root (Docker, not in `scripts/check.sh`; CI runs it on every
  run) sets up the logins as a non-superuser owner like Neon's `neondb_owner`, migrates as the
  migrator and runs the contract as the site's login against a throwaway Postgres, checking what
  each login must not do. Run it after changing SQL, a migration or the logins.

## Google sign-in

Better Auth with no database (`accounts/create-auth.ts`), built once by `siteAuth()`
(`accounts/auth.ts`, server only) from `accountSettings` (`auth.helpers.ts`).

### Settings

`accountSettings` reads the three keys and the base URL: from `SITE_URL`, else Vercel's
production domain, `BETTER_AUTH_URL`, or `localhost:3000` in dev; else off, logged
`sign_in_off_site_url_missing`, so Google's callback never comes from a Host header.

### The owner and the session

- The owner id `google:<Google's sub>` lives in the user field `owner`, set by
  `mapProfileToUser`. Never key by Better Auth's `user.id`, which is new at each sign-in.
- The session is an encrypted (`jwe`) cookie holding the owner, name and picture, with no email,
  IP or browser. It lasts 30 days from sign-in, and nothing extends it.

### Routes and checks

- `answer` serves only `POST /sign-in/social`, `POST /sign-out` and `GET /callback/google` (no
  `/get-session`: the browser never gets the owner id). Add a route only with a test that it
  can't set `owner`.
- Sign-in and sign-out run in the browser through Better Auth's client (`auth-client.ts`, loaded
  on press by the buttons' hooks), so Better Auth checks the Origin and both callback URLs against
  the base URL and rate-limits sign-in.
- Never start a sign-in with `auth.api.signInSocial` from server code, as an `auth.api` call
  skips those checks.
- `disableOriginCheck: false` stays explicit, as Better Auth turns the checks off under
  `NODE_ENV=test`.
- A `before` hook adds its form CSRF check to `/sign-in/social`, which it otherwise checks only
  for a request with cookies.
- A posted ID token is refused.
- A failed or cancelled sign-in comes back to the page (or `/`) with `?signInFailed=1`, the only
  thing the dismissible notice beside the button reads.
- A short trip (≤ 700 characters) stays in the sign-in return address, so its routes come back
  after sign-in; a longer one comes back from the tab's storage, waiting for Find routes.
- Sign-out also expires the old Auth.js cookies, so going back to the Auth.js build can't sign
  someone back in.

### Reading the session on the server

- Server code asks `currentOwner()` / `accountState()` (`accounts/session.ts`), which answer
  null / off without reading a session when `siteAuth()` is null, and signed out (logged as
  `session_read_failed`) when the read throws.
- Reading the session is request-time: keep it behind `connection()` and a `<Suspense>` boundary,
  as the header's `AccountMenu` does.

### Tests

Tests sign in through Better Auth's API (`create-auth.test.ts`); callers mock `accounts/auth.ts`
or `accounts/session.ts`. e2e runs with the four variables empty.
