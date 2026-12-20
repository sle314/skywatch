import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import type { Route } from "@/routing/types";
import type { Stop } from "@/trip/stops";
import { driveDays, stopTimes } from "@/trip/timeline";
import {
  departureOnAddress,
  departureOnLeave,
  departureToKeep,
  departureTyped,
  driveNote,
  durationText,
  placesOf,
  placeText,
  routeCards,
  routeOnFind,
  samePlaces,
  sameSpot,
  stopRows,
  UNTOUCHED,
} from "@/trip/trip-workspace.helpers";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });

const route = (id: string, roads: [string, number][], codes: string[]): Route => ({
  id,
  distanceKm: 2693.4,
  durationSeconds: 92_400,
  points: [],
  roads: roads.map(([name, km]) => ({ name, km })),
  countries: codes.map((code, index) => ({ code, fromKm: index * 100 })),
});

describe("sameSpot and samePlaces", () => {
  const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
  const renamed = { ...zagreb, id: "other", name: "Agram" };
  const split = { ...zagreb, longitude: 16.44 };

  it("compares places by where they are, not their names", () => {
    expect(sameSpot(zagreb, renamed)).toBe(true);
    expect(sameSpot(zagreb, split)).toBe(false);
    expect(sameSpot(null, null)).toBe(true);
    expect(sameSpot(zagreb, null)).toBe(false);
  });

  it("needs the start, the stop on the way and the end all at the same spots", () => {
    const trip = { from: zagreb, via: null, to: split };
    expect(samePlaces(trip, { from: renamed, via: null, to: { ...split } })).toBe(true);
    expect(samePlaces(trip, { ...trip, via: zagreb })).toBe(false);
    expect(samePlaces(trip, { ...trip, to: zagreb })).toBe(false);
  });
});

describe("placesOf and routeOnFind", () => {
  const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
  const lisbon = {
    id: "l",
    name: "Lisbon",
    country: "Portugal",
    latitude: 38.72,
    longitude: -9.13,
  };
  const waiting = { from: zagreb, via: null, to: lisbon, route: 2 };

  it("takes only the places", () => {
    expect(placesOf(waiting)).toEqual({ from: zagreb, via: null, to: lisbon });
  });

  it("keeps a kept trip's route while its places wait unchanged", () => {
    expect(routeOnFind(placesOf(waiting), waiting)).toBe(2);
  });

  it("starts from the first route for other places, or with none waiting", () => {
    expect(routeOnFind({ ...placesOf(waiting), via: zagreb }, waiting)).toBe(0);
    expect(routeOnFind(placesOf(waiting), null)).toBe(0);
  });
});

describe("placeText", () => {
  it("adds the country when there is one", () => {
    const place = { id: "", name: "Zagreb", country: "Croatia", latitude: 0, longitude: 0 };
    expect(placeText(place)).toBe("Zagreb, Croatia");
    expect(placeText({ ...place, country: "" })).toBe("Zagreb");
  });
});

describe("the departure field", () => {
  const at = (time: string) => `2026-12-20T${time}`;
  const typed = (...times: string[]) => times.reduce(departureTyped, UNTOUCHED);

  it("waits for the last time typed while earlier ones reach the address", () => {
    // 09:00 then 09:30 typed; the address reaches 09:00 first.
    const late = departureOnAddress(typed(at("09:00"), at("09:30")), at("09:00"));
    expect(late.draft).toBe(at("09:30"));
    // A route card picked now writes 09:30, not the 09:00 the address shows.
    expect(departureToKeep(late, at("09:00"))).toBe(at("09:30"));
    expect(departureOnAddress(late, at("09:30"))).toEqual(UNTOUCHED);
  });

  it("keeps a time typed back to the address's while another is on its way", () => {
    // From 08:00, 09:00 then 08:00 typed: 09:00 lands first, then 08:00.
    const field = typed(at("09:00"), at("08:00"));
    const late = departureOnAddress(field, at("09:00"));
    expect(late.draft).toBe(at("08:00"));
    expect(departureOnAddress(late, at("08:00"))).toEqual(UNTOUCHED);
  });

  it("follows a change from outside, even mid-typing", () => {
    // Batched into no change of the address, then a link brings 07:00.
    const link = departureOnAddress(typed(at("09:00"), at("08:00")), at("07:00"));
    expect(link).toEqual(UNTOUCHED);
    // A card picked afterwards keeps the link's time.
    expect(departureToKeep(link, at("07:00"))).toBe(at("07:00"));
    // Half-typed when the link comes.
    expect(departureOnAddress(typed(at("09:00"), ""), at("07:00"))).toEqual(UNTOUCHED);
  });

  it("follows the address when nothing is typed, focused or not", () => {
    // The default departure moves on with the clock, or a link brings another.
    expect(departureOnAddress(UNTOUCHED, at("11:00"))).toEqual(UNTOUCHED);
    expect(departureToKeep(UNTOUCHED, null)).toBeNull();
    expect(departureToKeep(UNTOUCHED, at("07:00"))).toBe(at("07:00"));
  });

  it("keeps a half-typed time while the last one written lands", () => {
    const settled = departureOnAddress(typed(at("09:00"), ""), at("09:00"));
    expect(settled).toEqual({ draft: "", written: [] });
    expect(departureToKeep(settled, at("09:00"))).toBe(at("09:00"));
  });

  it("puts back the last time written, or the address's, when left half-typed", () => {
    expect(departureOnLeave(typed("")).draft).toBeNull();
    expect(departureOnLeave(typed(at("9"))).draft).toBeNull();
    expect(departureOnLeave(typed("2026-02-31T10:00")).draft).toBeNull();
    expect(departureOnLeave(typed("2026-02-28T25:00")).draft).toBeNull();
    expect(departureOnLeave(typed(at("09:00"), "")).draft).toBe(at("09:00"));
    expect(departureOnLeave(typed(at("09:30"))).draft).toBe(at("09:30"));
  });

  it("writes only times", () => {
    expect(typed(at("09:00"), "", at("9")).written).toEqual([at("09:00")]);
  });
});

describe("durationText", () => {
  it("gives hours and minutes", () => {
    expect(durationText(92_400, t)).toBe("25 h 40 min");
    expect(durationText(2_400, t)).toBe("40 min");
  });
});

describe("routeCards", () => {
  it("describes each route, the chosen one marked", () => {
    const routes = [
      route(
        "0",
        [
          ["A4", 400],
          ["A9", 300],
        ],
        ["HR", "SI", "IT"],
      ),
      route(
        "1",
        [
          ["A4", 400],
          ["A26", 200],
        ],
        ["HR", "SI"],
      ),
    ];
    expect(routeCards(routes, 1, t)).toEqual([
      {
        id: "0",
        index: 0,
        selected: false,
        name: "Route 1",
        distance: "2,693 km",
        duration: "25 h 40 min",
        roads: "Via A9",
        countries: "Croatia → Slovenia → Italy",
      },
      expect.objectContaining({ selected: true, name: "Route 2", roads: "Via A26" }),
    ]);
    expect(routeCards([route("0", [], [])], 0, t)[0]?.roads).toBe("Local roads");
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
  });
  const stops = [
    stop("start", "Zagreb", 0, 0),
    stop("mark", "", 150.4, 5000),
    stop("town", "Ljubljana", 140, 7200),
  ];
  const departure = Date.parse("2026-12-19T22:00:00Z");
  const nonStop = driveDays(stops, []);
  const times = stopTimes(nonStop, departure);
  const weather = (time: number): TimedWeather => ({
    time,
    temperature: 3,
    code: 61,
    precipitation: 0.44,
    precipitationProbability: 75,
    windSpeed: 14,
  });

  it("gives each stop its arrival, the day when it changes, and the weather then", () => {
    const forecast = [
      [weather(departure)],
      // 23:23 is nearest 23:00.
      [weather(departure + 3_600_000)],
      // Ljubljana's forecast ends before the car gets there.
      [weather(departure)],
    ];
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const rows = stopRows(stops, nonStop, times, { days, hours: forecast }, t, "UTC");
    expect(rows.map((row) => [row.name, row.country, row.km, row.time, row.day])).toEqual([
      ["Zagreb", "Croatia", "0 km", "22:00", "Sat, Dec 19"],
      ["Km 150", "Slovenia", "150 km", "23:23", null],
      ["Ljubljana", "Slovenia", "140 km", "00:00", "Sun, Dec 20"],
    ]);
    expect(rows.map((row) => row.chosen)).toEqual([true, false, false]);
    const via = [stop("via", "Novo Mesto", 70, 3000)];
    expect(stopRows(via, driveDays(via, []), null, null, t)[0]?.chosen).toBe(true);
    expect(rows.every((row) => row.night === null)).toBe(true);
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

  it("shows no chance of rain where the forecast gives none", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[{ ...weather(departure), precipitationProbability: null }]];
    const [row] = stopRows(stops.slice(0, 1), nonStop, times, { days, hours }, t, "UTC");
    expect(row?.weather).toMatchObject({ rain: "0.4 mm", chance: null });
  });

  it("shows the weather without the rain where the forecast gives no amount", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[{ ...weather(departure), precipitation: null }]];
    const [row] = stopRows(stops.slice(0, 1), nonStop, times, { days, hours }, t, "UTC");
    expect(row?.weather).toMatchObject({ condition: "Slight rain", rain: null });
  });

  it("says an hour left out of the answer has no forecast, not that it lies beyond", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[weather(departure - 3_600_000), weather(departure + 3_600_000)]];
    const [row] = stopRows(stops.slice(0, 1), nonStop, times, { days, hours }, t, "UTC");
    expect(row).toMatchObject({ weather: null, note: "No forecast for this hour" });
  });

  it("shows no weather while the forecast loads", () => {
    const rows = stopRows(stops, nonStop, times, null, t, "UTC");
    expect(rows.every((row) => row.weather === null && row.note === null)).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it("lists the places alone without a departure", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = stops.map(() => [weather(departure)]);
    const rows = stopRows(stops, nonStop, null, { days, hours }, t, "UTC");
    expect(rows.map((row) => [row.name, row.country, row.km, row.chosen])).toEqual([
      ["Zagreb", "Croatia", "0 km", true],
      ["Km 150", "Slovenia", "150 km", false],
      ["Ljubljana", "Slovenia", "140 km", false],
    ]);
    expect(
      rows.every(
        (row) => row.time === null && row.day === null && row.weather === null && row.note === null,
      ),
    ).toBe(true);
  });

  describe("over days of driving", () => {
    // Driving 2 h a day from Sat 22:00 UTC: the first night is at Ljubljana (1 h on), as Celje
    // (2.5 h) is past 2 h + 10%; the second day leaves Sun 22:00 and crosses midnight before
    // Maribor.
    const driven = [
      stop("start", "Zagreb", 0, 0),
      stop("town", "Ljubljana", 140, 3600),
      stop("town", "Celje", 200, 3600 * 2.5),
      stop("end", "Maribor", 260, 3600 * 3),
    ];
    const timeline = driveDays(driven, [2]);
    afterEach(() => vi.unstubAllEnvs());

    it("dates a row when the date changes, midnight within a day too, and marks each night", () => {
      // Days start at the departure's time on the viewer's clock.
      vi.stubEnv("TZ", "UTC");
      const rows = stopRows(driven, timeline, stopTimes(timeline, departure), null, t, "UTC");
      expect(rows.map((row) => [row.name, row.time, row.day, row.night])).toEqual([
        ["Zagreb", "22:00", "Sat, Dec 19", null],
        ["Ljubljana", "23:00", null, "Night here · leaves Sun 22:00"],
        ["Celje", "23:30", "Sun, Dec 20", null],
        ["Maribor", "00:00", "Mon, Dec 21", null],
      ]);
    });

    it("marks no night where the car leaves as soon as it gets in, after a long stretch", () => {
      vi.stubEnv("TZ", "UTC");
      // 30 h to Lisbon on a 2 h day: in Mon 04:00, past Sunday's 22:00, so it drives straight on.
      const ferry = [
        stop("start", "Zagreb", 0, 0),
        stop("town", "Ljubljana", 140, 3600 * 30),
        stop("end", "Maribor", 260, 3600 * 31),
      ];
      const overrun = driveDays(ferry, [2]);
      const rows = stopRows(ferry, overrun, stopTimes(overrun, departure), null, t, "UTC");
      expect(rows.map((row) => row.night)).toEqual([null, null, null]);
    });

    it("heads each day of driving without a departure", () => {
      const rows = stopRows(driven, timeline, null, null, t, "UTC");
      expect(rows.map((row) => [row.name, row.time, row.day, row.night])).toEqual([
        ["Zagreb", null, "Day 1", null],
        ["Ljubljana", null, null, "Night here"],
        ["Celje", null, "Day 2", null],
        ["Maribor", null, null, null],
      ]);
    });
  });
});

describe("driveNote", () => {
  it("names the hours each day and the time the car leaves each morning", () => {
    const departure = Date.parse("2026-12-19T08:00:00Z");
    expect(driveNote([4, 8.5, 3], departure, t, "UTC")).toBe(
      "Drives 4 h, 8.5 h, 3 h a day, each day leaving at 08:00.",
    );
    expect(driveNote([], departure, t, "UTC")).toBeNull();
  });
});
