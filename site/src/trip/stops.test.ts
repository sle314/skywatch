import { describe, expect, it } from "vitest";
import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import type { RoutePoint, Town } from "@/routing/types";
import {
  buildStops,
  countryAt,
  hoursByStop,
  stopsWithin,
  townRadiusKm,
  tripSamples,
  tripSpan,
  weatherAt,
} from "@/trip/stops";
import type { TimedWeather } from "@/weather/types";

const from = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
const to = { id: "l", name: "Ljubljana", country: "Slovenia", latitude: 46.05, longitude: 14.51 };
const countries = [
  { code: "HR", fromKm: 0 },
  { code: "SI", fromKm: 40 },
];

const sample = (km: number): RoutePoint => ({
  latitude: 45.9,
  longitude: 15.98 - km / 100,
  km,
  seconds: km * 40,
});
const town = (name: string, longitude: number, kind: Town["kind"] = "town"): Town => ({
  id: name,
  name,
  kind,
  latitude: 45.9,
  longitude,
});

describe("townRadiusKm", () => {
  it("is half the spacing, at most 15 km", () => {
    expect(townRadiusKm(25)).toBe(12.5);
    expect(townRadiusKm(200)).toBe(15);
  });
});

describe("countryAt", () => {
  it("finds the country the route is in", () => {
    expect(countryAt(countries, 10)).toBe("HR");
    expect(countryAt(countries, 40)).toBe("SI");
    expect(countryAt([], 10)).toBe("");
  });
});

describe("buildStops", () => {
  const samples = [0, 25, 50, 75, 100, 117].map(sample);

  it("puts the trip's own places first and last, with towns or km marks between", () => {
    const towns = [
      town("Zaprešić", 15.7),
      null,
      town("Novo Mesto", 15.2),
      town("Grosuplje", 14.65),
    ];
    const stops = buildStops(samples, towns, { from, to, countries });
    expect(stops.map((stop) => [stop.kind, stop.name, stop.countryCode, stop.km])).toEqual([
      ["start", "Zagreb", "HR", 0],
      ["town", "Zaprešić", "HR", 25],
      ["mark", "", "SI", 50],
      ["town", "Novo Mesto", "SI", 75],
      ["town", "Grosuplje", "SI", 100],
      ["end", "Ljubljana", "SI", 117],
    ]);
    expect(stops[0]).toMatchObject({ latitude: from.latitude, seconds: 0 });
    expect(stops[1]).toMatchObject({ longitude: 15.7, seconds: 1000 });
    expect(stops[2]?.id).toBe("km-50");
  });

  it("keeps a town once, where the route passes closest", () => {
    const brezice = town("Brežice", 15.45);
    const stops = buildStops(samples, [brezice, brezice, null, null], { from, to, countries });
    expect(stops.filter((stop) => stop.name === "Brežice").map((stop) => stop.km)).toEqual([50]);
  });

  it("lists a town once even when another wins a sample in between", () => {
    const novoMesto = town("Novo Mesto", 15.2, "city");
    const stops = buildStops(samples, [novoMesto, town("Trebnje", 15.0), novoMesto, null], {
      from,
      to,
      countries,
    });
    const ids = stops.map((stop) => stop.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(stops.filter((stop) => stop.name === "Novo Mesto").map((stop) => stop.km)).toEqual([25]);
  });

  it("leaves out towns named like the start or the end", () => {
    const stops = buildStops(
      samples,
      [town("zagreb", 15.9, "city"), null, null, town("Ljubljana", 14.5)],
      {
        from,
        to,
        countries,
      },
    );
    expect(stops.map((stop) => stop.kind)).toEqual(["start", "mark", "mark", "end"]);
  });

  it("is empty without samples", () => {
    expect(buildStops([], [], { from, to, countries })).toEqual([]);
  });
});

describe("weatherAt", () => {
  const hour = (iso: string): TimedWeather => ({
    time: Date.parse(iso),
    temperature: 5,
    code: 61,
    precipitation: 1.2,
    precipitationProbability: 80,
    windSpeed: 12,
  });
  const hours = [hour("2026-12-19T00:00Z"), hour("2026-12-19T01:00Z"), hour("2026-12-19T02:00Z")];
  const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };

  it("takes the hour nearest the arrival", () => {
    expect(weatherAt(hours, Date.parse("2026-12-19T01:29Z"), days)).toEqual({
      status: "found",
      weather: hours[1],
    });
    expect(weatherAt(hours, Date.parse("2026-12-19T01:31Z"), days)).toEqual({
      status: "found",
      weather: hours[2],
    });
  });

  it("says whether an arrival is before or beyond the forecast", () => {
    expect(weatherAt(hours, Date.parse("2026-12-18T20:00Z"), days)).toEqual({ status: "past" });
    expect(weatherAt(hours, Date.parse("2026-12-19T05:00Z"), days)).toEqual({ status: "beyond" });
    expect(weatherAt([], Date.parse("2026-12-18T20:00Z"), days)).toEqual({ status: "past" });
    expect(weatherAt([], Date.parse("2026-12-21T00:00Z"), days)).toEqual({ status: "beyond" });
  });
});

describe("stopsWithin and hoursByStop", () => {
  // Leaving at 00:00 UTC, the stops are reached at 00:00, 01:40, 03:20, 05:00 and 06:40.
  const stops = buildStops([0, 150, 300, 450, 600].map(sample), [null, null, null], {
    from,
    to,
    countries,
  });
  const departure = Date.parse("2026-12-19T00:00Z");
  const days = { from: Date.parse("2026-12-19T01:00Z"), to: Date.parse("2026-12-19T05:00Z") };

  it("asks only about the stops reached within the days, and gives each stop its own hours", () => {
    const asked = stopsWithin(stops, departure, days);
    expect(asked.map((stop) => stop.km)).toEqual([150, 300, 450]);
    const fetched = asked.map((stop) => [
      {
        time: stop.km,
        temperature: 0,
        code: 0,
        precipitation: 0,
        precipitationProbability: 0,
        windSpeed: 0,
      },
    ]);
    expect(
      hoursByStop(stops, departure, days, fetched).map((hours) => hours[0]?.time ?? null),
    ).toEqual([null, 150, 300, 450, null]);
  });
});

describe("tripSamples", () => {
  const route = (km: number) => Array.from({ length: km + 1 }, (_, index) => sample(index));

  it("samples every spacing on a route of ordinary length", () => {
    expect(tripSamples(route(120), 50).map((point) => point.km)).toEqual([0, 50, 100, 120]);
  });

  it("spaces a very long route's samples wider, evenly, to stay within the lookup's limit", () => {
    const samples = tripSamples(route(30_000), 25);
    expect(samples.length - 2).toBeLessThanOrEqual(MAX_TOWN_SAMPLES);
    expect(samples.length - 2).toBeGreaterThan(MAX_TOWN_SAMPLES - 2);
    const gaps = samples.slice(1, -1).map((point, index) => point.km - (samples[index]?.km ?? 0));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
  });
});

describe("tripSpan", () => {
  it("runs from the departure to the last arrival", () => {
    const stops = buildStops([0, 50, 117].map(sample), [null], { from, to, countries });
    expect(tripSpan(stops, 1_000_000)).toEqual({ from: 1_000_000, to: 1_000_000 + 117 * 40_000 });
    expect(tripSpan([], 5)).toEqual({ from: 5, to: 5 });
  });
});
