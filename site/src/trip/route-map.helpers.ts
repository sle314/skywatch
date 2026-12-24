import type { Translate } from "@/i18n";
import type { Route } from "@/routing/types";
import type { Stop } from "@/trip/stops";
import type { StopRow } from "@/trip/trip-workspace.helpers";
import type { ConditionKind } from "@/weather/conditions";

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

export type MapText = Translate<"trip.mapPin" | "trip.mapNightHere">;

/** How big a stop's pin is: the trip's own places biggest, km marks smallest. */
export type PinSize = "end" | "town" | "mark";

/** Each pin's width in CSS pixels, by its size. */
export const PIN_PIXELS: Record<PinSize, number> = { end: 32, town: 28, mark: 24 };

export const pinSize = (kind: Stop["kind"]): PinSize => {
  if (kind === "start" || kind === "via" || kind === "end") return "end";
  return kind === "mark" ? "mark" : "town";
};

/** What a pin shows: the weather on arrival, that the arrival is past the forecast, or nothing
 * (no departure, or no forecast yet). */
export type PinFace = "weather" | "beyond" | "plain";

export interface MapPin {
  id: string;
  index: number;
  latitude: number;
  longitude: number;
  face: PinFace;
  /** The weather on arrival, for a weather face. */
  condition: ConditionKind | null;
  /** A plain face's dot. */
  dot: boolean;
  size: PinSize;
  night: boolean;
  /** Hidden while the map is zoomed out too far for the pins to stand apart. */
  thinnable: boolean;
  /** Its button's name, starting as the stop list's button does. */
  label: string;
  hover: { name: string; time: string | null };
}

const faceOf = (row: StopRow): PinFace => {
  if (row.weather) return "weather";
  return row.beyondForecast ? "beyond" : "plain";
};

/** One pin per stop (a night's stop once, though the days list it twice), in stop order, from
 * its row in the stop list, so the map tells what the list does. */
export function mapPins(
  stops: readonly Stop[],
  rows: readonly StopRow[],
  overnights: readonly number[],
  t: MapText,
): MapPin[] {
  return stops.flatMap((stop, index) => {
    const row = rows[index];
    if (!row) return [];
    const night = overnights.includes(index);
    const size = pinSize(stop.kind);
    const face = faceOf(row);
    const details = [
      row.time,
      row.weather?.condition,
      row.weather?.temperature.text,
      row.note,
      night ? t("trip.mapNightHere") : null,
    ].filter((detail): detail is string => Boolean(detail));
    return [
      {
        id: row.id,
        index,
        latitude: stop.latitude,
        longitude: stop.longitude,
        face,
        condition: row.weather?.kind ?? null,
        dot: face === "plain",
        size,
        night,
        thinnable: size !== "end" && !night,
        label:
          details.length > 0
            ? t("trip.mapPin", { place: row.townLabel, details: details.join(", ") })
            : row.townLabel,
        hover: { name: row.name, time: row.time },
      },
    ];
  });
}

/** Pin discs need this many pixels between neighbours to stand apart. */
const PIN_ROOM_PX = 28;

/** The lowest zoom at which stops `spacingKm` apart sit a pin's width apart, at `latitude`
 * (Web Mercator: 156,543.03 m a pixel at zoom 0 on the equator, halving each zoom). */
export function thinBelowZoom(spacingKm: number, latitude: number): number {
  const metresPerPixelAtZero = 156_543.03 * Math.cos((latitude * Math.PI) / 180);
  return Math.ceil(Math.log2((PIN_ROOM_PX * metresPerPixelAtZero) / (spacingKm * 1000)));
}

/** What the route map is handed: every route found (one array per answer, so the map refits only
 * on a new search), the one chosen and its stops (kept while they are), for the map's effects;
 * and, worked out each render, the pins, the zoom below which towns hide, and the opener of a
 * stop's forecast. */
export interface RouteMapView {
  found: readonly Route[];
  selected: number;
  stops: readonly Stop[] | null;
  pins: MapPin[];
  thinBelow: number;
  /** The forecast failed, so the pins show no weather. */
  forecastFailed: boolean;
  openTown: (index: number, opener: HTMLElement) => void;
}

/** The map's view while routes are found, else null (no map to show). */
export function routeMapView(
  found: readonly Route[] | null,
  selected: number,
  stops: readonly Stop[] | null,
  rows: readonly StopRow[],
  overnights: readonly number[],
  spacingKm: number,
  forecastFailed: boolean,
  openTown: RouteMapView["openTown"],
  t: MapText,
): RouteMapView | null {
  const bounds = found && routeBounds(found);
  if (!found || !bounds) return null;
  const middle = (bounds[0][0] + bounds[1][0]) / 2;
  return {
    found,
    selected,
    stops,
    pins: stops ? mapPins(stops, rows, overnights, t) : [],
    thinBelow: thinBelowZoom(spacingKm, middle),
    forecastFailed,
    openTown,
  };
}
