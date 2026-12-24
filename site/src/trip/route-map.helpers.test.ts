import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { Route, RoutePoint } from "@/routing/types";
import {
  type MapPin,
  mapLegend,
  mapPins,
  routeBounds,
  routeLines,
  routeMapView,
  thinBelowZoom,
  watchKey,
  withShowFrom,
} from "@/trip/route-map.helpers";
import type { Stop } from "@/trip/stops";
import { dayTimeline, stopTimes } from "@/trip/timeline";
import { stopRows } from "@/trip/trip-workspace.helpers";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });

const point = (latitude: number, longitude: number): RoutePoint => ({
  latitude,
  longitude,
  km: 0,
  seconds: 0,
});

const route = (id: string, points: RoutePoint[]): Route => ({
  id,
  distanceKm: 0,
  durationSeconds: 0,
  points,
  roads: [],
  countries: [],
  ferries: [],
});

describe("routeLines", () => {
  it("draws one route, selected", () => {
    expect(routeLines([route("a", [point(45, 15), point(46, 16)])], 0)).toEqual([
      {
        id: "a",
        points: [
          [45, 15],
          [46, 16],
        ],
        selected: true,
      },
    ]);
  });

  it("puts the selected route last, over the others", () => {
    const lines = routeLines(
      [route("a", [point(1, 1)]), route("b", [point(2, 2)]), route("c", [point(3, 3)])],
      1,
    );
    expect(lines.map((line) => [line.id, line.selected])).toEqual([
      ["a", false],
      ["c", false],
      ["b", true],
    ]);
  });

  it("keeps the points in order as [lat, lng]", () => {
    const [line] = routeLines([route("a", [point(45, 15), point(44, 14), point(43, 13)])], 0);
    expect(line?.points).toEqual([
      [45, 15],
      [44, 14],
      [43, 13],
    ]);
  });
});

describe("routeBounds", () => {
  it("frames one route", () => {
    expect(routeBounds([route("a", [point(45, 15), point(38, -9), point(44, 2)])])).toEqual([
      [38, -9],
      [45, 15],
    ]);
  });

  it("frames every route together", () => {
    const bounds = routeBounds([
      route("a", [point(45, 15), point(40, 0)]),
      route("b", [point(47, 10), point(39, 5)]),
    ]);
    expect(bounds).toEqual([
      [39, 0],
      [47, 15],
    ]);
  });

  it("has nothing to frame without routes or points", () => {
    expect(routeBounds([])).toBeNull();
    expect(routeBounds([route("a", [])])).toBeNull();
  });

  it("frames a route with more points than a call can take as arguments", () => {
    const points = Array.from({ length: 200_000 }, (_, index) =>
      point(40 + index / 100_000, 10 - index / 100_000),
    );
    expect(routeBounds([route("a", points)])).toEqual([
      [40, 10 - 199_999 / 100_000],
      [40 + 199_999 / 100_000, 10],
    ]);
  });
});

const stop = (kind: Stop["kind"], name: string, km: number, seconds: number): Stop => ({
  id: name || `km-${km}`,
  kind,
  name,
  countryCode: "HR",
  latitude: 45 + km / 100,
  longitude: 15 - km / 100,
  km,
  seconds,
  altitude: null,
});

const stops = [
  stop("start", "Zagreb", 0, 0),
  stop("town", "Ljubljana", 140, 5000),
  stop("mark", "", 200, 7200),
  stop("night", "Lyon", 300, 10_800),
  stop("end", "Lisbon", 400, 14_400),
];
const departure = Date.parse("2026-12-19T10:00:00Z");
const times = stopTimes(dayTimeline(stops, []), departure);
const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
const weather = (time: number, code = 63): TimedWeather => ({
  time,
  temperature: 8,
  code,
  precipitation: code === 0 || code === 45 ? 0 : 1.2,
  precipitationProbability: 80,
  windSpeed: 10,
  windGusts: null,
});
const hour = (offset: number) => departure + offset * 3_600_000;
// Lisbon is reached after the forecast's last hour.
const hours = [
  [weather(hour(0), 0)],
  [weather(hour(1))],
  [weather(hour(2))],
  [weather(hour(3))],
  [],
];
const rows = stopRows(stops, times, { days, hours }, t, "UTC");

describe("mapPins", () => {
  it("gives one pin per stop, in stop order", () => {
    const pins = mapPins(stops, rows, [3], t);
    expect(pins.map((pin) => [pin.id, pin.index])).toEqual(rows.map((row) => [row.id, row.index]));
    expect(pins[1]).toMatchObject({ latitude: 46.4, longitude: 13.6 });
  });

  it("shows the weather on arrival, past the forecast hollow, and plain without either", () => {
    const pins = mapPins(stops, rows, [], t);
    expect(pins.map((pin) => [pin.face, pin.condition, pin.dot])).toEqual([
      ["weather", "clear", false],
      ["weather", "heavyRain", false],
      ["weather", "heavyRain", false],
      ["weather", "heavyRain", false],
      ["beyond", null, false],
    ]);
    const untimed = mapPins(stops, stopRows(stops, null, null, t), [], t);
    expect(untimed.every((pin) => pin.face === "plain" && pin.dot)).toBe(true);
    const loading = mapPins(stops, stopRows(stops, times, null, t, "UTC"), [], t);
    expect(loading.map((pin) => pin.face)).toEqual(["plain", "plain", "plain", "plain", "plain"]);
  });

  it("sizes the trip's own places biggest and km marks smallest", () => {
    const via = [stop("via", "Graz", 50, 1800)];
    expect(mapPins(stops, rows, [], t).map((pin) => pin.size)).toEqual([
      "end",
      "town",
      "mark",
      "town",
      "end",
    ]);
    expect(mapPins(via, stopRows(via, null, null, t), [], t)[0]?.size).toBe("end");
  });

  it("marks the nights", () => {
    const pins = mapPins(stops, rows, [3], t);
    expect(pins.map((pin) => pin.night)).toEqual([false, false, false, true, false]);
  });

  it("names each pin as the list's button, then what its row says", () => {
    const pins = mapPins(stops, rows, [3], t);
    expect(pins[1]?.label).toBe("Forecast for Ljubljana, 11:23, Moderate rain, 8°");
    expect(pins[3]?.label).toBe("Forecast for Lyon, 13:00, Moderate rain, 8°, night here");
    expect(pins[4]?.label).toBe("Forecast for Lisbon, 14:00, No forecast yet");
    const untimed = mapPins(stops, stopRows(stops, null, null, t), [], t);
    expect(untimed[0]?.label).toBe("Forecast for Zagreb");
  });

  it("shows the name and time on hover", () => {
    const pins = mapPins(stops, rows, [], t);
    expect(pins[2]?.hover).toEqual({ name: "Km 200", time: "12:00" });
  });
});

describe("thinBelowZoom", () => {
  it("is the zoom at which one spacing spans a pin", () => {
    // At zoom 6, 25 km is about 14 px at latitude 45; at 7, about 28.
    expect(thinBelowZoom(25, 45)).toBe(7);
  });

  it("is lower for a wider spacing or further from the equator", () => {
    expect(thinBelowZoom(100, 45)).toBeLessThan(thinBelowZoom(25, 45));
    expect(thinBelowZoom(25, 70)).toBeLessThan(thinBelowZoom(25, 45));
  });
});

describe("watch-for on the map", () => {
  // Lyon is a night: rain on arrival, fog the next morning as it is left.
  const nightTimes = stopTimes(dayTimeline(stops, [3]), departure);
  // The forecast's hours are whole; each stop's weather is its arrival's nearest hour.
  const onHour = (instant: number) => Math.round(instant / 3_600_000) * 3_600_000;
  const arrive = (index: number) => onHour(nightTimes.arrivals[index] ?? 0);
  const leaves = onHour(nightTimes.leaves[3] ?? 0);
  const wide = { from: days.from, to: days.from + 3 * 86_400_000 };
  const watchHours = (lyonArrival: number, lyonLeaving: number) => [
    [weather(arrive(0), 0)],
    [weather(arrive(1), 63)],
    [weather(arrive(2), 0)],
    [weather(arrive(3), lyonArrival), weather(leaves, lyonLeaving)],
    [weather(arrive(4), 0)],
  ];
  const pinsFor = (ticked: ("rain" | "fog")[], lyonArrival = 63, lyonLeaving = 45) =>
    mapPins(
      stops,
      stopRows(
        stops,
        nightTimes,
        { days: wide, hours: watchHours(lyonArrival, lyonLeaving) },
        t,
        "UTC",
        ticked,
      ),
      [3],
      t,
    );

  it("takes the arrival's ticked weather, and a night's next morning", () => {
    expect(pinsFor(["rain"]).map((pin) => pin.watch)).toEqual([[], ["Rain"], [], ["Rain"], []]);
    expect(pinsFor(["fog"])[3]?.watch).toEqual(["Fog on leaving"]);
    expect(pinsFor(["rain", "fog"])[3]?.watch).toEqual(["Rain", "Fog on leaving"]);
    expect(pinsFor([]).every((pin) => pin.watch.length === 0 && !pin.watched)).toBe(true);
  });

  it("keeps the kinds met, a night's morning included, in the Highlight order", () => {
    expect(pinsFor(["rain", "fog"]).map((pin) => pin.watchKinds)).toEqual([
      [],
      ["rain"],
      [],
      ["rain", "fog"],
      [],
    ]);
    expect(mapLegend(pinsFor(["rain", "fog"]), t)).toContainEqual({
      mark: "watch",
      text: "Watch for: rain and fog",
    });
  });

  it("names the watched weather after the forecast, arrival first", () => {
    const [, ljubljana, , lyon] = pinsFor(["rain", "fog"]);
    expect(ljubljana?.label).toMatch(/, Moderate rain, 8°, Rain$/);
    expect(lyon?.label).toMatch(/, Moderate rain, 8°, Rain, Fog on leaving, night here$/);
  });

  it("lists only the watched pins in the key, the same for the same pins", () => {
    const pins = pinsFor(["rain"]);
    expect(watchKey(pins)).toBe([pins[1]?.id, pins[3]?.id].join(" "));
    expect(watchKey(pinsFor(["rain"]))).toBe(watchKey(pins));
    expect(watchKey(pinsFor([]))).toBe("");
  });
});

describe("mapLegend", () => {
  const marks = (legend: ReturnType<typeof mapLegend>) => legend.map((line) => line.mark);

  it("says what the weather icons are, once there is weather", () => {
    expect(mapLegend(mapPins(stops, rows, [], t), t)).toEqual([
      { mark: "weather", text: "Weather on arrival, as in the list" },
      { mark: "beyond", text: "No forecast yet" },
    ]);
  });

  it("names only the ticked weather some pin meets", () => {
    // Fog is ticked too, but no stop is foggy.
    const watchedRows = stopRows(stops, times, { days, hours }, t, "UTC", ["rain", "fog"]);
    const legend = mapLegend(mapPins(stops, watchedRows, [], t), t);
    expect(legend).toContainEqual({ mark: "watch", text: "Watch for: rain" });
    const dry = stopRows(stops, times, { days, hours }, t, "UTC", ["snow"]);
    expect(marks(mapLegend(mapPins(stops, dry, [], t), t))).not.toContain("watch");
  });

  it("tells nights, and nothing else for a trip without a departure", () => {
    const untimed = mapPins(stops, stopRows(stops, null, null, t), [3], t);
    expect(marks(mapLegend(untimed, t))).toEqual(["night"]);
  });
});

describe("withShowFrom", () => {
  /** A town `km` east along the 45th parallel, watched or not. */
  const town = (km: number, watched = false): MapPin => ({
    id: `town-${km}`,
    index: km,
    latitude: 45,
    longitude: 15 + km / (111.195 * Math.cos(Math.PI / 4)),
    face: "plain",
    condition: null,
    dot: true,
    size: "town",
    night: false,
    watch: watched ? ["Rain"] : [],
    watchKinds: watched ? ["rain"] : [],
    watched,
    label: "",
    hover: { name: "", time: null },
  });
  const zooms = (pins: MapPin[]) => withShowFrom(pins, 25, 45).map((pin) => pin.showFrom);

  it("shows the trip's own places and nights at every zoom, towns once a spacing spans a pin", () => {
    const pins = [
      { ...town(0), size: "end" as const },
      town(25),
      { ...town(50), night: true },
      { ...town(75), size: "mark" as const },
    ];
    expect(zooms(pins)).toEqual([0, 7, 0, 7]);
  });

  it("shows watched pins further out, as far apart as a pin's width", () => {
    // A pin's width is 25 km at zoom 7, about 48 km at 6 and 97 km at 5.
    const wet = [0, 25, 50, 75, 100].map((km) => town(km, true));
    expect(zooms(wet)).toEqual([0, 7, 6, 7, 5]);
  });

  it("shows a watched pin beside an end with the towns, when there is no room before", () => {
    expect(zooms([{ ...town(0), size: "end" }, town(10, true)])).toEqual([0, 7]);
  });
});

describe("routeMapView", () => {
  const found = [route("a", [point(44, 1), point(46, 3)])];
  const openTown = () => {};
  const view = (changes: Partial<Parameters<typeof routeMapView>[0]> = {}) =>
    routeMapView(
      {
        found,
        selected: 0,
        stops,
        rows,
        overnights: [],
        spacingKm: 25,
        forecastFailed: false,
        openTown,
        ...changes,
      },
      t,
    );

  it("hands the routes and stops through as they are, with the pins", () => {
    const shown = view();
    expect(shown?.found).toBe(found);
    expect(shown?.stops).toBe(stops);
    expect(shown?.selected).toBe(0);
    expect(shown?.pins).toHaveLength(stops.length);
    expect(shown?.pins.map((pin) => pin.showFrom)).toEqual(
      withShowFrom(mapPins(stops, rows, [], t), 25, 45).map((pin) => pin.showFrom),
    );
    expect(shown?.openTown).toBe(openTown);
    expect(shown?.watchKey).toBe("");
    expect(shown?.legend.map((line) => line.mark)).toEqual(["weather", "beyond"]);
  });

  it("tells the map when the forecast failed", () => {
    expect(view()?.forecastFailed).toBe(false);
    expect(view({ forecastFailed: true })?.forecastFailed).toBe(true);
  });

  it("draws the route without pins while the stops are on their way", () => {
    expect(view({ stops: null, rows: [] })?.pins).toEqual([]);
  });

  it("has no map before routes are found", () => {
    expect(view({ found: null })).toBeNull();
    expect(view({ found: [] })).toBeNull();
  });
});
