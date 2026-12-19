import type { Route } from "@/routing/types";

/** A road counts as part of a route from this many km of it. */
const MAIN_ROAD_KM = 20;
const ROADS_SHOWN = 3;

const mainRoads = (route: Route) =>
  new Set(route.roads.filter((road) => road.km >= MAIN_ROAD_KM).map((road) => road.name));

/**
 * The roads that tell a route apart from the others: its longest main roads that not every
 * other route takes, or its longest ones when all routes share them. In the order driven.
 */
export function distinctRoads(routes: Route[], index: number): string[] {
  const route = routes[index];
  if (!route) return [];
  const others = routes.filter((_, other) => other !== index).map(mainRoads);
  const main = route.roads.filter((road) => road.km >= MAIN_ROAD_KM);
  const own = main.filter((road) => !others.every((roads) => roads.has(road.name)));
  const pool = others.length > 0 && own.length > 0 ? own : main;
  const longest = new Set(
    pool
      .toSorted((a, b) => b.km - a.km)
      .slice(0, ROADS_SHOWN)
      .map((road) => road.name),
  );
  return route.roads.filter((road) => longest.has(road.name)).map((road) => road.name);
}
