import type { RoutePoint } from "@/routing/types";
import { DAY_MS } from "@/shared/clock";
import type { KeyStorage } from "@/shared/page-storage";
import { storedValue } from "@/shared/stored-value";
import { heightsKey, isKeptHeights, keptRoute, withKept } from "@/trip/graph/kept-heights.helpers";

const keptJson = storedValue({
  key: "weather-route-heights",
  isValue: isKeptHeights,
  logEvents: {
    readFailed: "route_heights_read_failed",
    saveFailed: "route_heights_save_failed",
  },
});

const keptOf = (samples: RoutePoint[], storage: KeyStorage | null) =>
  keptRoute(keptJson.load(storage), heightsKey(samples), samples.length);

/** The heights this browser keeps for the route of `samples`, or null when it keeps none. */
export function keptHeights(samples: RoutePoint[], storage: KeyStorage | null): number[] | null {
  return keptOf(samples, storage)?.h ?? null;
}

/** `keptHeights`, marking the route used now once its mark is a day old: the mark only orders
 * which routes go first, and rewriting the whole record on every load would risk it all on a
 * refused write. */
export function loadKeptHeights(
  samples: RoutePoint[],
  storage: KeyStorage | null,
): number[] | null {
  const kept = keptOf(samples, storage);
  if (kept && Date.now() - kept.u >= DAY_MS) keepHeights(samples, kept.h, storage);
  return kept?.h ?? null;
}

/** Keeps `heights` for the route of `samples` as used now. Storage refusing the write drops the
 * whole record, so heights never hold space the lists kept beside them need. */
export function keepHeights(
  samples: RoutePoint[],
  heights: number[],
  storage: KeyStorage | null,
): void {
  // Read again just before writing, as another tab may have kept a route since.
  const record = withKept(keptJson.load(storage), heightsKey(samples), heights, Date.now());
  if (!keptJson.save(storage, record)) keptJson.save(storage, null);
}
