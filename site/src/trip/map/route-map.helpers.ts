import { locale, type Translate } from "@/i18n";
import { listText } from "@/i18n/format";
import { haversineKm } from "@/routing/geometry";
import type { Route } from "@/routing/types";
import type { StopRow } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { ConditionKind } from "@/weather/conditions";
import { HIGHLIGHTS, type Highlight } from "@/weather/highlights";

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

export type MapText = Translate<
  | "trip.mapPin"
  | "trip.mapNightHere"
  | "trip.mapLegend.weather"
  | "trip.mapLegend.watch"
  | "trip.mapLegend.beyond"
  | "trip.mapLegend.night"
  | `trip.highlight.${Highlight}`
>;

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
  /** The ticked weather met at this stop: on arrival, then, at a night's stop, on leaving. */
  watch: string[];
  /** The kinds of ticked weather behind `watch`. */
  watchKinds: Highlight[];
  watched: boolean;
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
    const watch = [row.highlight?.text, row.leavingHighlight?.text].filter((text): text is string =>
      Boolean(text),
    );
    const kinds = [...(row.highlight?.types ?? []), ...(row.leavingHighlight?.types ?? [])];
    const details = [
      row.time,
      row.weather?.condition,
      row.weather?.temperature.text,
      ...watch,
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
        watch,
        watchKinds: HIGHLIGHTS.filter((type) => kinds.includes(type)),
        watched: watch.length > 0,
        label:
          details.length > 0
            ? t("trip.mapPin", { place: row.townLabel, details: details.join(", ") })
            : row.townLabel,
        hover: { name: row.name, time: row.time },
      },
    ];
  });
}

/** The pins with ticked weather, as one string that stays equal while they do, so the map
 * raises them only when they change. */
export const watchKey = (pins: readonly MapPin[]) =>
  pins
    .filter((pin) => pin.watched)
    .map((pin) => pin.id)
    .join(" ");

export type LegendMark = "weather" | "watch" | "beyond" | "night";

/** The marks the map holds, each told in words, in a fixed order; "Watch for" names only the
 * ticked weather some pin meets. */
export function mapLegend(
  pins: readonly MapPin[],
  t: MapText,
): { mark: LegendMark; text: string }[] {
  const met = HIGHLIGHTS.filter((type) => pins.some((pin) => pin.watchKinds.includes(type)));
  const kinds = listText(met.map((type) => t(`trip.highlight.${type}`).toLocaleLowerCase(locale)));
  const lines: { mark: LegendMark; text: string; shown: boolean }[] = [
    {
      mark: "weather",
      text: t("trip.mapLegend.weather"),
      shown: pins.some((pin) => pin.face === "weather"),
    },
    {
      mark: "watch",
      text: t("trip.mapLegend.watch", { kinds }),
      shown: pins.some((pin) => pin.watched),
    },
    {
      mark: "beyond",
      text: t("trip.mapLegend.beyond"),
      shown: pins.some((pin) => pin.face === "beyond"),
    },
    { mark: "night", text: t("trip.mapLegend.night"), shown: pins.some((pin) => pin.night) },
  ];
  return lines.filter((line) => line.shown).map(({ mark, text }) => ({ mark, text }));
}

/** Pin discs need this many pixels between neighbours to stand apart. */
const PIN_ROOM_PX = 28;

/** Web Mercator's metres a pixel at zoom 0 at `latitude`, halving with each zoom. */
const metresPerPixelAtZero = (latitude: number) =>
  156_543.03 * Math.cos((latitude * Math.PI) / 180);

/** The lowest zoom at which stops `spacingKm` apart sit a pin's width apart, at `latitude`. */
export function thinBelowZoom(spacingKm: number, latitude: number): number {
  return Math.ceil(Math.log2((PIN_ROOM_PX * metresPerPixelAtZero(latitude)) / (spacingKm * 1000)));
}

/** A pin with the lowest zoom it shows at: zoomed further out, pins would pile into a blob. */
export type ShownPin = MapPin & { showFrom: number };

/** Each pin's lowest zoom: the start, places passed, destination and nights at every zoom; town
 * and km-mark pins from the zoom where one spacing spans a pin (`thinBelowZoom`); a pin with
 * ticked weather, what a driver looks for next, from the lowest zoom where it stands a pin's
 * width from every pin shown before it, taken in route order, so a wet stretch shows a few of
 * its pins rather than a blob. Distances are as the crow flies, at the routes' `latitude`. */
export function withShowFrom(
  pins: readonly MapPin[],
  spacingKm: number,
  latitude: number,
): ShownPin[] {
  const towns = thinBelowZoom(spacingKm, latitude);
  const showFrom: (number | null)[] = pins.map((pin) => {
    if (pin.size === "end" || pin.night) return 0;
    return pin.watched ? null : towns;
  });
  for (let zoom = 0; zoom < towns; zoom++) {
    const roomKm = (PIN_ROOM_PX * metresPerPixelAtZero(latitude)) / 2 ** zoom / 1000;
    const shown = pins.filter((_, index) => (showFrom[index] ?? Infinity) <= zoom);
    pins.forEach((pin, index) => {
      if (showFrom[index] !== null) return;
      if (shown.every((other) => haversineKm(other, pin) >= roomKm)) {
        showFrom[index] = zoom;
        shown.push(pin);
      }
    });
  }
  return pins.map((pin, index) => ({ ...pin, showFrom: showFrom[index] ?? towns }));
}

/** What the route map is handed: every route found (one array per answer, so the map refits only
 * on a new search), the one chosen and its stops (kept while they are), for the map's effects;
 * and, worked out each render, the pins with the zoom each shows from, which of them to raise,
 * the legend and the opener of a stop's forecast. */
export interface RouteMapView {
  found: readonly Route[];
  selected: number;
  stops: readonly Stop[] | null;
  pins: ShownPin[];
  watchKey: string;
  legend: { mark: LegendMark; text: string }[];
  /** The forecast failed, so the pins show no weather. */
  forecastFailed: boolean;
  openTown: (index: number, opener: HTMLElement) => void;
}

/** The map's view while routes are found, else null (no map to show). */
export function routeMapView(
  {
    found,
    selected,
    stops,
    rows,
    overnights,
    spacingKm,
    forecastFailed,
    openTown,
  }: {
    found: readonly Route[] | null;
    selected: number;
    stops: readonly Stop[] | null;
    rows: readonly StopRow[];
    overnights: readonly number[];
    spacingKm: number;
    forecastFailed: boolean;
    openTown: RouteMapView["openTown"];
  },
  t: MapText,
): RouteMapView | null {
  const bounds = found && routeBounds(found);
  if (!found || !bounds) return null;
  const middle = (bounds[0][0] + bounds[1][0]) / 2;
  const pins = stops ? withShowFrom(mapPins(stops, rows, overnights, t), spacingKm, middle) : [];
  return {
    found,
    selected,
    stops,
    pins,
    watchKey: watchKey(pins),
    legend: mapLegend(pins, t),
    forecastFailed,
    openTown,
  };
}
