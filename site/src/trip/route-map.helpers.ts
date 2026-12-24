import type { Route } from "@/routing/types";

export type LatLngPair = [latitude: number, longitude: number];

/** A route to draw: its points as `[lat, lng]`, and whether it is the one chosen. */
export interface RouteLine {
  id: string;
  points: LatLngPair[];
  selected: boolean;
}

/** Every route found, the alternatives first and the chosen one last, so it is drawn on top. */
export function routeLines(found: readonly Route[], selected: number): RouteLine[] {
  const lines = found.map((route, index) => ({
    id: route.id,
    points: route.points.map((point): LatLngPair => [point.latitude, point.longitude]),
    selected: index === selected,
  }));
  return [...lines.filter((line) => !line.selected), ...lines.filter((line) => line.selected)];
}

/** `[[south, west], [north, east]]` around every route found, null with no point to frame. The
 * routes never cross the antimeridian, so west is simply the smallest longitude. */
export function routeBounds(found: readonly Route[]): [LatLngPair, LatLngPair] | null {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const route of found) {
    for (const { latitude, longitude } of route.points) {
      south = Math.min(south, latitude);
      west = Math.min(west, longitude);
      north = Math.max(north, latitude);
      east = Math.max(east, longitude);
    }
  }
  if (south === Infinity) return null;
  return [
    [south, west],
    [north, east],
  ];
}

/** What the route map is handed: every route found (one array per answer, so the map refits only
 * on a new search) and the one chosen. */
export interface RouteMapView {
  found: readonly Route[];
  selected: number;
}

/** The map's view while routes are found, else null (no map to show). */
export const routeMapView = (found: readonly Route[] | null, selected: number) =>
  found && found.length > 0 ? { found, selected } : null;
