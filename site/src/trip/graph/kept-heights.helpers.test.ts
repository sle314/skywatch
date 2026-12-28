import { describe, expect, it } from "vitest";
import type { RoutePoint } from "@/routing/types";
import {
  heightsKey,
  isKeptHeights,
  KEPT_HEIGHT_ROUTES,
  keptRoute,
  withKept,
} from "@/trip/graph/kept-heights.helpers";

const route = (latitude: number): RoutePoint[] =>
  [0, 3, 6].map((km) => ({ latitude: latitude + km / 100, longitude: 15, km, seconds: km * 36 }));

describe("kept heights", () => {
  it("keeps a route's heights, dropping the least recently used past the cap", () => {
    const first = route(45);
    const key = heightsKey(first);
    expect(heightsKey(route(45))).toBe(key);
    let record = withKept(null, key, [200.4, 900, 400], 1);
    expect(keptRoute(record, key, 3)?.h).toEqual([200, 900, 400]);
    for (let n = 0; n < KEPT_HEIGHT_ROUTES; n += 1) {
      if (n === 1) record = withKept(record, key, [200, 900, 400], 1000);
      record = withKept(record, heightsKey(route(50 + n)), [1, 2, 3], 2 + n);
    }
    expect(Object.keys(record.routes)).toHaveLength(KEPT_HEIGHT_ROUTES);
    expect(keptRoute(record, key, 3)?.h).toEqual([200, 900, 400]);
    expect(keptRoute(record, heightsKey(route(50)), 3)).toBeNull();
    // A route holding fewer heights than its samples, as only a hand-edited record could, asks again.
    expect(keptRoute(record, key, 4)).toBeNull();
    expect(isKeptHeights(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(isKeptHeights({ ...record, v: 2 })).toBe(false);
  });
});
