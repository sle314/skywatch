import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import { filledZones, stopRows, townOpening } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { Highlight } from "@/weather/highlights";
import { nearestHour, placeKey } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });

describe("filledZones", () => {
  const at = (countryCode: string, km: number): Stop => ({
    id: `${countryCode}-${km}`,
    kind: "town",
    name: "",
    countryCode,
    latitude: 0,
    longitude: 0,
    km,
    seconds: km * 36,
    altitude: null,
  });

  it("lends a one-zone country's zone anywhere in it, a several-zone one's only nearby", () => {
    const stops = [at("SI", 0), at("SI", 400), at("US", 500), at("US", 600), at("US", 1500)];
    const zones = ["Europe/Ljubljana", null, "America/New_York", null, null];
    expect(filledZones(stops, zones)).toEqual([
      "Europe/Ljubljana",
      "Europe/Ljubljana",
      "America/New_York",
      "America/New_York",
      null,
    ]);
  });
});

describe("stopRows", () => {
  const stop = (kind: Stop["kind"], name: string, km: number, seconds: number): Stop => ({
    id: name || `km-${km}`,
    kind,
    name,
    countryCode: kind === "start" ? "HR" : "SI",
    latitude: 0,
    longitude: 0,
    km,
    seconds,
    altitude: null,
  });
  const stops = [
    stop("start", "Zagreb", 0, 0),
    stop("mark", "", 150.4, 5000),
    stop("town", "Ljubljana", 140, 7200),
  ];
  const departure = Date.parse("2026-12-19T22:00:00Z");
  const nonStop = dayTimeline(stops, []);
  const times = stopTimes(nonStop, departure);
  const weather = (time: number): TimedWeather => ({
    time,
    temperature: 3,
    code: 61,
    precipitation: 0.44,
    precipitationProbability: 75,
    windSpeed: 14,
    windGusts: null,
    humidity: 80,
  });

  it("tells each arrival by the stop's own clock, warning with the start's where they differ", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-20T23:00Z") };
    const zones = ["Europe/Zagreb", null, "Europe/Lisbon"];
    const rows = stopRows(
      { stops, times, forecast: { days, hours: [[], [], []], zones }, timeZone: "Europe/Zagreb" },
      t,
    );
    // The km mark has no zone of its own: it goes by Ljubljana's, the same country's.
    expect(rows.map((row) => row.time)).toEqual(["23:00", "23:23", "00:00"]);
    expect(rows.map((row) => row.otherZone?.text ?? null)).toEqual([
      null,
      "Other time zone: 00:23 in Zagreb",
      "Other time zone: 01:00 in Zagreb",
    ]);
  });

  it("gives each stop its arrival and the weather then", () => {
    const forecast = [
      [weather(departure)],
      // 23:23 is nearest 23:00.
      [weather(departure + 3_600_000)],
      // Ljubljana's forecast ends before the car gets there.
      [weather(departure)],
    ];
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const rows = stopRows(
      { stops, times, forecast: { days, hours: forecast }, timeZone: "UTC" },
      t,
    );
    expect(rows.map((row) => [row.name, row.country, row.tripKm, row.time])).toEqual([
      ["Zagreb", "Croatia", "0 km", "22:00"],
      ["Km 150", "Slovenia", "150 km", "23:23"],
      ["Ljubljana", "Slovenia", "140 km", "00:00"],
    ]);
    expect(rows.map((row) => row.chosen)).toEqual([true, false, false]);
    const via = [stop("via", "Novo Mesto", 70, 3000), stop("night", "Lyon", 90, 4000)];
    expect(
      stopRows({ stops: via, times: null, forecast: null }, t).map((row) => row.chosen),
    ).toEqual([true, true]);
    expect(rows[1]?.weather).toEqual({
      kind: "rain",
      condition: "Slight rain",
      temperature: { text: "3°", band: 2 },
      rain: "0.4 mm",
      chance: { text: "75%", level: "high" },
      wind: "14 km/h",
    });
    expect(rows[2]).toMatchObject({ weather: null, note: "No forecast yet" });
  });

  it("gives each stop its height, when the route has one", () => {
    const high = [{ ...stop("town", "Brenner", 300, 10_000), altitude: 1370 }];
    expect(stopRows({ stops: high, times: null, forecast: null }, t)[0]?.altitude).toBe("1,370 m");
    expect(stopRows({ stops, times: null, forecast: null }, t).map((row) => row.altitude)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("leaves out the chance or amount of rain where the forecast gives none", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const row = (overrides: Partial<TimedWeather>) =>
      stopRows(
        {
          stops: stops.slice(0, 1),
          times,
          forecast: { days, hours: [[{ ...weather(departure), ...overrides }]] },
          timeZone: "UTC",
        },
        t,
      )[0];
    expect(row({ precipitationProbability: null })?.weather).toMatchObject({
      rain: "0.4 mm",
      chance: null,
    });
    expect(row({ precipitation: null })?.weather).toMatchObject({
      condition: "Slight rain",
      rain: null,
    });
    // A trace that rounds to 0 mm counts as dry.
    expect(row({ precipitation: 0.03 })?.weather).toMatchObject({ rain: null });
  });

  it("says an hour left out of the answer has no forecast, not that it lies beyond", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[weather(departure - 3_600_000), weather(departure + 3_600_000)]];
    const [row] = stopRows(
      { stops: stops.slice(0, 1), times, forecast: { days, hours }, timeZone: "UTC" },
      t,
    );
    expect(row).toMatchObject({ weather: null, note: "No forecast for this hour" });
  });

  it("names each stop's town button for its forecast", () => {
    expect(stopRows({ stops, times: null, forecast: null }, t).map((row) => row.townLabel)).toEqual(
      ["Forecast for Zagreb", "Forecast for Km 150", "Forecast for Ljubljana"],
    );
  });

  it("shows no weather while the forecast loads", () => {
    const rows = stopRows({ stops, times, forecast: null, timeZone: "UTC" }, t);
    expect(rows.every((row) => row.weather === null && row.note === null)).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it("keeps a stop's row id when the stops before it change, and tells a town's passes apart", () => {
    const [start, mark, town] = stopRows({ stops, times: null, forecast: null }, t);
    const [, again] = stopRows(
      { stops: [stops[0] as Stop, stops[2] as Stop], times: null, forecast: null },
      t,
    );
    expect(again?.id).toBe(town?.id);
    const back = stopRows(
      { stops: [...stops, stop("town", "Ljubljana", 280, 9000)], times: null, forecast: null },
      t,
    );
    expect(new Set(back.map((row) => row.id)).size).toBe(4);
    expect([start?.id, mark?.id]).not.toContain(town?.id);
  });

  describe("highlights", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-21T23:00Z") };
    const one = (overrides: Partial<TimedWeather>, ticked?: readonly Highlight[]) =>
      stopRows(
        {
          stops: stops.slice(0, 1),
          times,
          forecast: { days, hours: [[{ ...weather(departure), ...overrides }]] },
          timeZone: "UTC",
          ticked,
        },
        t,
      )[0]?.highlight;

    it("tells only the kinds ticked, in a sentence", () => {
      expect(one({}, ["rain"])).toEqual({ types: ["rain"], text: "Rain" });
      expect(one({}, ["snow", "fog"])).toBeNull();
      expect(one({}, [])).toBeNull();
      expect(one({}, undefined)).toBeNull();
      expect(one({ code: 45, precipitation: 0 }, ["rain", "fog"])).toEqual({
        types: ["fog"],
        text: "Fog",
      });
    });

    it("names strong wind by its gusts, or its sustained speed when the gusts aren't strong", () => {
      expect(one({ code: 0, windGusts: 65 }, ["wind"])?.text).toBe("Strong wind (gusts 65 km/h)");
      expect(one({ code: 0, windSpeed: 55, windGusts: null }, ["wind"])?.text).toBe(
        "Strong wind (55 km/h)",
      );
      expect(one({ code: 0, windSpeed: 55, windGusts: 48 }, ["wind"])?.text).toBe(
        "Strong wind (55 km/h)",
      );
      expect(one({ windGusts: 65 }, ["rain", "wind"])).toEqual({
        types: ["rain", "wind"],
        text: "Rain and strong wind (gusts 65 km/h)",
      });
      expect(one({ code: 66, temperature: -1, windGusts: 70 }, ["rain", "ice", "wind"])?.text).toBe(
        "Rain, ice risk, and strong wind (gusts 70 km/h)",
      );
    });

    it("tells none without a departure or past the forecast", () => {
      const hours = stops.map(() => [weather(departure)]);
      const untimed = stopRows(
        { stops, times: null, forecast: { days, hours }, timeZone: "UTC", ticked: ["rain"] },
        t,
      );
      expect(untimed.map((row) => row.highlight)).toEqual([null, null, null]);
      const past = stopRows(
        { stops, times, forecast: { days, hours }, timeZone: "UTC", ticked: ["rain"] },
        t,
      );
      // Only Zagreb's arrival has its hour in this forecast.
      expect(past.map((row) => row.highlight?.text ?? null)).toEqual(["Rain", null, null]);
    });

    it("judges a night's stop again when it is left the next morning, and no other stop", () => {
      const withNight = stopTimes(dayTimeline(stops, [1]), departure);
      const leaves = withNight.leaves[1];
      expect(leaves).toEqual(expect.any(Number));
      const dry = { code: 0, precipitation: 0 };
      const hours = [
        [weather(departure)],
        [
          { ...weather(nearestHour(withNight.arrivals[1] ?? 0)), ...dry },
          { ...weather(nearestHour(leaves ?? 0)), code: 45, precipitation: 0 },
        ],
        [weather(nearestHour(withNight.arrivals[2] ?? 0))],
      ];
      const rows = stopRows(
        {
          stops,
          times: withNight,
          forecast: { days, hours },
          timeZone: "UTC",
          ticked: ["rain", "fog"],
        },
        t,
      );
      expect(rows.map((row) => row.highlight?.text ?? null)).toEqual(["Rain", null, "Rain"]);
      expect(rows.map((row) => row.leavingHighlight?.text ?? null)).toEqual([
        null,
        "Fog on leaving",
        null,
      ]);
    });
  });

  it("lists the places alone without a departure", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = stops.map(() => [weather(departure)]);
    const rows = stopRows({ stops, times: null, forecast: { days, hours }, timeZone: "UTC" }, t);
    expect(rows.map((row) => [row.name, row.country, row.tripKm, row.chosen])).toEqual([
      ["Zagreb", "Croatia", "0 km", true],
      ["Km 150", "Slovenia", "150 km", false],
      ["Ljubljana", "Slovenia", "140 km", false],
    ]);
    expect(
      rows.every((row) => row.time === null && row.weather === null && row.note === null),
    ).toBe(true);
  });
});

describe("townOpening", () => {
  const stop = (kind: Stop["kind"], name: string, km: number, seconds: number): Stop => ({
    id: kind === "mark" ? `km-${km}` : kind,
    kind,
    name,
    countryCode: "SI",
    latitude: 46.05,
    longitude: 14.5 + km / 1000,
    km,
    seconds,
    altitude: null,
  });
  const stops = [
    stop("start", "Zagreb", 0, 0),
    stop("mark", "", 255, 9000),
    stop("town", "Ljubljana", 300, 4 * 3600),
    stop("end", "Trieste", 400, 6 * 3600),
  ];
  const departure = Date.parse("2026-12-19T08:00:00Z");
  // A night at Ljubljana, the third stop.
  const times = stopTimes(dayTimeline(stops, [2]), departure);

  it("leaves the start at the departure, with no km or arrival to tell", () => {
    expect(townOpening(stops[0] as Stop, 0, times, t, null)).toMatchObject({
      km: null,
      kmMark: false,
      timed: null,
      marks: [{ kind: "leave", at: departure }],
      date: null,
      reach: null,
    });
    expect(townOpening(stops[0] as Stop, 0, null, t, null)).toMatchObject({
      km: null,
      timed: null,
      marks: [],
    });
  });

  it("arrives at a night's stop and leaves it the next morning, marking nothing without a departure", () => {
    const opening = townOpening(stops[2] as Stop, 2, times, t, null);
    expect(opening.marks).toEqual([
      { kind: "arrive", at: departure + 4 * 3_600_000 },
      { kind: "leave", at: Date.parse("2026-12-20T08:00:00Z") },
    ]);
    expect(townOpening(stops[2] as Stop, 2, null, t, null)).toMatchObject({
      marks: [],
      timed: false,
    });
  });

  it("opens a km mark at its own spot, named by its km", () => {
    const opening = townOpening(stops[1] as Stop, 1, times, t, null);
    expect(opening).toMatchObject({ km: 255, kmMark: true });
    expect(opening.place).toEqual({
      id: placeKey(stops[1] as Stop),
      name: "Km 255",
      country: "Slovenia",
      latitude: 46.05,
      longitude: 14.755,
    });
  });

  it("keeps two trips' starts apart", () => {
    const other = { ...(stops[0] as Stop), latitude: 45.8 };
    expect(townOpening(other, 0, null, t, null).place.id).not.toBe(
      townOpening(stops[0] as Stop, 0, null, t, null).place.id,
    );
  });
});
