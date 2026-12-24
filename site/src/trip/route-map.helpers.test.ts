import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { Route, RoutePoint } from "@/routing/types";
import {
  mapPins,
  routeBounds,
  routeLines,
  routeMapView,
  thinBelowZoom,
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
  precipitation: 1.2,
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

  it("marks the nights, and hides only towns and km marks when zoomed out", () => {
    const pins = mapPins(stops, rows, [3], t);
    expect(pins.map((pin) => pin.night)).toEqual([false, false, false, true, false]);
    expect(pins.map((pin) => pin.thinnable)).toEqual([false, true, true, false, false]);
    const asTown = mapPins(stops, rows, [1], t);
    expect(asTown[1]?.thinnable).toBe(false);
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

describe("routeMapView", () => {
  const found = [route("a", [point(44, 1), point(46, 3)])];
  const openTown = () => {};

  it("hands the routes and stops through as they are, with the pins", () => {
    const view = routeMapView(found, 0, stops, rows, [], 25, false, openTown, t);
    expect(view?.found).toBe(found);
    expect(view?.stops).toBe(stops);
    expect(view?.selected).toBe(0);
    expect(view?.pins).toHaveLength(stops.length);
    expect(view?.thinBelow).toBe(thinBelowZoom(25, 45));
    expect(view?.openTown).toBe(openTown);
  });

  it("tells the map when the forecast failed", () => {
    expect(routeMapView(found, 0, stops, rows, [], 25, false, openTown, t)?.forecastFailed).toBe(
      false,
    );
    expect(routeMapView(found, 0, stops, rows, [], 25, true, openTown, t)?.forecastFailed).toBe(
      true,
    );
  });

  it("draws the route without pins while the stops are on their way", () => {
    expect(routeMapView(found, 0, null, [], [], 25, false, openTown, t)?.pins).toEqual([]);
  });

  it("has no map before routes are found", () => {
    expect(routeMapView(null, 0, null, [], [], 25, false, openTown, t)).toBeNull();
    expect(routeMapView([], 0, null, [], [], 25, false, openTown, t)).toBeNull();
  });
});
