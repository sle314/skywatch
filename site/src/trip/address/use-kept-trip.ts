import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { signedInStore } from "@/accounts/signed-in-store";
import { holdsRoutes } from "@/routing/route-api";
import { pageStorage, tabStorage } from "@/shared/page-storage";
import { useStore } from "@/shared/use-store";
import { routeOpenings } from "@/trip/address/route-opening";
import {
  clearTrip,
  holdUnsearched,
  keptPlaces,
  loadPicked,
  loadTrip,
  namesPlace,
  queryToRestore,
  type Restore,
  restoredAddress,
  returnsToKeptTrip,
  saveTrip,
  shownTrip,
  stillRestoring,
  type TripStores,
} from "@/trip/address/trip-storage";
import {
  holdsTrip,
  parseTrip,
  restoredQuery,
  tripParamsQuery,
  tripQuery,
} from "@/trip/address/trip-url";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { comparisonStore } from "@/trip/comparison/comparison-store";
import { comparisonSync } from "@/trip/comparison/comparison-sync";
import { keepTieFor, saveTie } from "@/trip/save-list/route-list-tie";
import { draftSync } from "@/trip/sync/draft-sync";
import {
  type Adopting,
  adoptLanding,
  keptQueryOf,
  opensNewTrip,
} from "@/trip/sync/draft-sync.helpers";
import {
  type RouteView,
  routeViewOf,
  withReturningView,
  withRouteView,
} from "@/trip/views/route-views.helpers";

const tripStores = (): TripStores => ({ tab: tabStorage(), browser: pageStorage() });

function keptToShow(address: Pick<URLSearchParams, "has">): Restore | null {
  comparisonStore.load(tripStores(), namesPlace(address));
  const kept = queryToRestore(address, tripStores(), Date.now(), comparisonStore.comparing());
  return kept === null ? null : holdUnsearched(kept, holdsRoutes);
}

/** Whether the view opens on a trip just chosen (a list opened as a route, or a link), read before
 * this view keeps anything. An address naming a place counts even when none reads, as the restore
 * then brings no kept trip back. */
function opensChosenTrip(searchParams: URLSearchParams) {
  const address = namesPlace(searchParams) ? tripQuery(parseTrip(searchParams)) : null;
  return routeOpenings.unshown() || opensNewTrip(address, loadTrip(tabStorage()), Date.now());
}

/** The address's trip, kept in this tab and browser and brought back when the route view opens on
 * an address with no place, or its address stops naming one. A trip whose routes this page
 * doesn't hold comes back with its places `waiting` for Find routes, out of the address. Signed
 * in, it is kept in step with the account's draft too (`draft-sync.ts`), `clash` asking which trip
 * to keep when another device changed it as this one did. */
export function useKeptTrip() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Parsed from the trip's keys alone, so a tab change makes no new trip for effects to follow.
  const tripParams = tripParamsQuery(searchParams);
  const address = useMemo(() => parseTrip(new URLSearchParams(tripParams)), [tripParams]);
  const inAddress = holdsTrip(address);
  // Also read on mount, so a returning trip has no empty first render; shown until its address
  // commits.
  const [chosen] = useState(() => opensChosenTrip(searchParams));
  // Which kept trip the view opens on, read before this view keeps one in both stores.
  const [fromTab] = useState(() => loadTrip(tabStorage()) !== null);
  const [initial] = useState(() => keptToShow(searchParams));
  const [restored, setRestored] = useState(initial?.query ?? null);
  const [waiting, setWaiting] = useState(initial?.waiting ?? null);
  // The account's draft shown in place of the trip, until the address shows it or moves on.
  const [adopting, setAdopting] = useState<Adopting | null>(null);
  const landing = adoptLanding(adopting, searchParams);
  if (landing !== adopting) setAdopting(landing);
  // Hiding the view keeps its trip as restoring; an address naming a place on the re-show, even
  // one that can't be read, replaces it.
  const restoring = landing === null ? stillRestoring(restored, searchParams) : restored;
  if (restoring !== restored) setRestored(restoring);
  if (landing === null && waiting !== null && namesPlace(searchParams)) setWaiting(null);
  const settings = useMemo(
    () => (restored === null ? address : parseTrip(new URLSearchParams(restored))),
    [restored, address],
  );

  // The tab last shown, which a trip coming back (on showing again, or through the Route link)
  // reopens.
  const view = routeViewOf(searchParams);
  const shownView = useRef(view);

  // Leaving the view only hides it (Activity), and its effects re-run, restoring, only once it
  // shows again: kept as restoring now, the trip comes back with it rather than after a render
  // with none, which would empty the place fields and lose places typed but not yet searched.
  // Routes not held (a failed search, or one still on its way) wait for Find routes, as on any
  // return.
  const keepShownOnHide = useEffectEvent(() => {
    const shown = shownTrip(restored, address);
    if (shown === null) return setRestored(null);
    const toRestore = holdUnsearched(shown, holdsRoutes);
    setRestored(toRestore.query);
    // Places already waiting stay so: the trip shown has none to hold out.
    setWaiting((held) => toRestore.waiting ?? held);
  });
  const visible = useRef(false);
  // Before the compared trips follow the trip shown (a layout effect after this one), once: a
  // re-show isn't another opening.
  const openingMarked = useRef(false);
  const markOpening = useEffectEvent(() => {
    if (chosen && inAddress && !openingMarked.current) {
      comparisonMarks.mark({ kind: "opened", trip: tripQuery(address) });
    }
    openingMarked.current = true;
  });
  useLayoutEffect(() => markOpening(), []);
  useLayoutEffect(() => {
    visible.current = true;
    return () => {
      keepShownOnHide();
      visible.current = false;
    };
  }, []);

  // The trip New trip dropped (or the unreadable address it left): a restoring address committing
  // after the press mustn't save it, nor the press itself bring the kept trip back.
  const dropped = useRef<string | null>(null);

  function showRestore(restore: Restore) {
    setRestored(restore.query);
    setWaiting(restore.waiting);
    const current = withReturningView(new URLSearchParams(searchParams), shownView.current);
    router.replace(restoredAddress(pathname, restore.query, current), { scroll: false });
  }

  const restoreKept = useEffectEvent(() => {
    const toShow = keptToShow(searchParams);
    if (toShow === null) return;
    sync.rebase(keptQueryOf(toShow));
    showRestore(toShow);
  });
  // Before the trip shown is kept below, which `keepTieFor` compares with.
  const checkTie = useEffectEvent(() =>
    keepTieFor(tabStorage(), inAddress ? tripQuery(address) : null),
  );
  // Whatever the address shows is kept, so a shared link just opened wins over an older trip; while
  // places wait for Find routes, they and their route are kept with it.
  const kept = inAddress ? address : waiting && { ...settings, ...waiting };
  const query = kept ? tripQuery(kept) : null;
  // On a re-show the view opened long ago: a trip chosen since (a list, a link) is still just
  // chosen, sent over whatever the account holds.
  const chooseIfChosen = useEffectEvent(() => {
    if (query !== null && opensChosenTrip(searchParams)) sync.choose(query);
  });
  // On opening or an Activity re-show (effects re-run then), not on later address changes, so a
  // departure change after New trip can't pull in a trip another tab kept.
  useEffect(() => {
    dropped.current = null;
    chooseIfChosen();
    routeOpenings.shown();
    checkTie();
    restoreKept();
  }, []);

  // The Route link or Back while a trip shows drops its places without remounting the view. Runs
  // before the save effect below, which forgets `dropped` once the address moves on.
  const named = namesPlace(searchParams);
  const namedBefore = useRef(named);
  useEffect(() => {
    const returns = returnsToKeptTrip(namedBefore.current, named, dropped.current !== null);
    namedBefore.current = named;
    if (returns) restoreKept();
  }, [named]);
  // After the restores above, so they reopen the tab shown before the address moved.
  useEffect(() => {
    shownView.current = view;
  }, [view]);

  // The kept query as the view opened, the restore's even before its address commits: only a
  // change from it is a change to send.
  const [baseline] = useState(() => (initial ? keptQueryOf(initial) : query));
  const [sync] = useState(() => draftSync.session(chosen, baseline, fromTab));
  // A null kept query only passes by while the restore brings the trip back, unless New trip.
  const shownQuery = useRef(baseline);
  useEffect(() => {
    if (query === dropped.current) return;
    dropped.current = null;
    if (query !== null) {
      shownQuery.current = query;
      saveTrip(tripStores(), query);
      draftSync.tripKept();
    }
    // A trip opened while the view shows (Load route) lands here, with no re-show to choose it.
    if (query !== null && visible.current && routeOpenings.unshown()) {
      routeOpenings.shown();
      sync.choose(query);
    } else sync.note(query);
  }, [query, sync]);

  /** Empties the view; `view` keeps that tab open through the next trip's search. */
  function drop(view?: RouteView) {
    dropped.current = shownTrip(restored, address) ?? searchParams.toString();
    shownQuery.current = null;
    clearTrip(tripStores());
    draftSync.tripKept();
    saveTie(tabStorage(), null);
    setAdopting(null);
    setRestored(null);
    setWaiting(null);
    const query = view ? withRouteView("", view) : "";
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const adopt = useEffectEvent((draft: string) => {
    const restore = holdUnsearched(restoredQuery(draft, Date.now()), holdsRoutes);
    // Before the adopted trip is kept, which `keepTieFor` compares with: Update must not write
    // another device's trip over the list this tab's trip was opened from.
    keepTieFor(tabStorage(), keptQueryOf(restore));
    const from = [tripQuery(address), restored].filter((trip) => trip !== null);
    comparisonMarks.mark({ kind: "account" });
    setAdopting({ query: restore.query, from });
    showRestore(restore);
    return keptQueryOf(restore);
  });
  const clearShown = useEffectEvent(() => drop());
  // After the save effect above, so the trip it compares is the one the restore committed.
  const signedIn = useStore(signedInStore);
  useEffect(() => {
    if (signedIn !== "signedIn") return;
    void sync.open({
      shown: () => shownQuery.current,
      picked: () => {
        const shown = parseTrip(new URLSearchParams(shownQuery.current ?? ""));
        return keptPlaces(loadPicked(tabStorage()), shown) !== null;
      },
      hidden: () => !visible.current,
      adopt,
      clear: clearShown,
    });
    void comparisonSync.open(() => !visible.current);
  }, [signedIn, sync]);

  const clash = useStore(draftSync.clash);

  const shown = shownTrip(restored, address);
  return {
    settings,
    waiting,
    /** The trip shown, with its places waiting for Find routes; null for none. */
    keptTrip: waiting ? tripQuery({ ...settings, ...waiting }) : shown,
    forget: ({ view }: { view?: RouteView } = {}) => {
      drop(view);
      sync.note(null, true);
    },
    /** Another device changed the account's trip as this one did: which to keep, until chosen. */
    clash: clash && {
      cleared: clash.draft === null,
      keepMine: sync.keepMine,
      useOther: sync.useOther,
    },
  };
}
