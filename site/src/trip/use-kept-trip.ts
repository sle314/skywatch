import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { holdsRoutes } from "@/routing/route-api";
import { pageStorage, tabStorage } from "@/shared/page-storage";
import { keepTieFor, saveTie } from "@/trip/route-list-tie";
import {
  clearTrip,
  holdUnsearched,
  namesPlace,
  queryToRestore,
  type Restore,
  restoredAddress,
  returnsToKeptTrip,
  saveTrip,
  shownTrip,
  stillRestoring,
  type TripStores,
} from "@/trip/trip-storage";
import { holdsTrip, parseTrip, tripQuery } from "@/trip/trip-url";

const tripStores = (): TripStores => ({ tab: tabStorage(), browser: pageStorage() });

function keptToShow(address: Pick<URLSearchParams, "has">): Restore | null {
  const kept = queryToRestore(address, tripStores(), Date.now());
  return kept === null ? null : holdUnsearched(kept, holdsRoutes);
}

/** The address's trip, kept in this tab and browser and brought back when the route view opens on
 * an address with no place, or its address stops naming one. A trip whose routes this page
 * doesn't hold comes back with its places `waiting` for Find routes, out of the address. */
export function useKeptTrip() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const address = useMemo(() => parseTrip(searchParams), [searchParams]);
  const inAddress = holdsTrip(address);
  // Also read on mount, so a returning trip has no empty first render; shown until its address
  // commits.
  const [initial] = useState(() => keptToShow(searchParams));
  const [restored, setRestored] = useState(initial?.query ?? null);
  const [waiting, setWaiting] = useState(initial?.waiting ?? null);
  // Hiding the view keeps its trip as restoring; an address naming a place on the re-show, even
  // one that can't be read, replaces it.
  const restoring = stillRestoring(restored, searchParams);
  if (restoring !== restored) setRestored(restoring);
  if (waiting !== null && namesPlace(searchParams)) setWaiting(null);
  const settings = useMemo(
    () => (restored === null ? address : parseTrip(new URLSearchParams(restored))),
    [restored, address],
  );

  // Leaving the view only hides it (Activity), and its effects re-run, restoring, only once it
  // shows again: kept as restoring now, the trip comes back with it rather than after a render
  // with none, which would empty the place fields and lose places typed but not yet searched.
  // Routes not held (a failed search, or one still on its way) wait for Find routes, as on any
  // return.
  const keepShownOnHide = useEffectEvent(() => {
    const shown = shownTrip(restored, address);
    if (shown === null) return setRestored(null);
    const kept = holdUnsearched(shown, holdsRoutes);
    setRestored(kept.query);
    // Places already waiting stay so: the trip shown has none to hold out.
    setWaiting((held) => kept.waiting ?? held);
  });
  useLayoutEffect(() => () => keepShownOnHide(), []);

  // The trip New trip dropped (or the unreadable address it left): a restoring address committing
  // after the press mustn't save it, nor the press itself bring the kept trip back.
  const dropped = useRef<string | null>(null);

  const restoreKept = useEffectEvent(() => {
    const kept = keptToShow(searchParams);
    if (kept === null) return;
    setRestored(kept.query);
    setWaiting(kept.waiting);
    router.replace(restoredAddress(pathname, kept.query, new URLSearchParams(searchParams)), {
      scroll: false,
    });
  });
  // Before the trip shown is kept below, which `keepTieFor` compares with.
  const checkTie = useEffectEvent(() =>
    keepTieFor(tabStorage(), inAddress ? tripQuery(address) : null),
  );
  // On opening or an Activity re-show (effects re-run then), not on later address changes, so a
  // departure change after New trip can't pull in a trip another tab kept.
  useEffect(() => {
    dropped.current = null;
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

  // Whatever the address shows is kept, so a shared link just opened wins over an older trip; while
  // places wait for Find routes, they and their route are kept with it.
  const kept = inAddress ? address : waiting && { ...settings, ...waiting };
  const query = kept ? tripQuery(kept) : null;
  useEffect(() => {
    if (query === dropped.current) return;
    dropped.current = null;
    if (query !== null) saveTrip(tripStores(), query);
  }, [query]);

  return {
    settings,
    waiting,
    forget: () => {
      dropped.current = shownTrip(restored, address) ?? searchParams.toString();
      clearTrip(tripStores());
      saveTie(tabStorage(), null);
      setRestored(null);
      setWaiting(null);
      router.replace(pathname, { scroll: false });
    },
  };
}
