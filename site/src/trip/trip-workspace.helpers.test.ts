import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { Route } from "@/routing/types";
import type { Stop } from "@/trip/stops";
import {
  departureOnAddressChange,
  departureOnLeave,
  departureToKeep,
  durationText,
  pendingAfterTyping,
  placeText,
  routeCards,
  stopRows,
} from "@/trip/trip-workspace.helpers";
import type { TimedWeather } from "@/weather/types";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });

const route = (id: string, roads: [string, number][], codes: string[]): Route => ({
  id,
  distanceKm: 2693.4,
  durationSeconds: 92_400,
  points: [],
  roads: roads.map(([name, km]) => ({ name, km })),
  countries: codes.map((code, index) => ({ code, fromKm: index * 100 })),
});

describe("placeText", () => {
  it("adds the country when there is one", () => {
    const place = { id: "", name: "Zagreb", country: "Croatia", latitude: 0, longitude: 0 };
    expect(placeText(place)).toBe("Zagreb, Croatia");
    expect(placeText({ ...place, country: "" })).toBe("Zagreb");
  });
});

describe("departureToKeep", () => {
  it("keeps a valid typed time the address hasn't caught up with, else the address's", () => {
    expect(departureToKeep("2026-12-20T09:00", null, "2026-12-20T08:00")).toBe("2026-12-20T09:00");
    expect(departureToKeep("2026-12-20T08:00", null, "2026-12-20T08:00")).toBeNull();
    expect(departureToKeep("", "2026-12-20T07:00", "2026-12-20T07:00")).toBe("2026-12-20T07:00");
  });
});

describe("departureOnAddressChange", () => {
  const at = (time: string) => `2026-12-20T${time}`;

  it("keeps what is being typed and follows any other change of the address", () => {
    const editing = { typed: at("09:3"), pending: null, editing: true };
    expect(departureOnAddressChange(editing, at("09:00"))).toEqual({
      typed: at("09:3"),
      pending: null,
    });
    const left = { typed: at("09:30"), pending: null, editing: false };
    expect(departureOnAddressChange(left, at("07:00"))).toEqual({
      typed: at("07:00"),
      pending: null,
    });
  });

  it("writes the last time typed when an earlier keystroke reaches the address after leaving", () => {
    // 09:00 then 09:30 typed (each written to the address), then the field is left.
    const typed = departureOnLeave(at("09:30"), at("09:30"));
    const left = { typed, pending: at("09:30"), editing: false };
    // The address reaches 09:00 late: the field keeps 09:30, still on its way.
    const late = departureOnAddressChange(left, at("09:00"));
    expect(late).toEqual({ typed: at("09:30"), pending: at("09:30") });
    // A route card picked now writes 09:30, not the 09:00 the address shows.
    expect(departureToKeep(late.typed, at("09:00"), at("09:00"))).toBe(at("09:30"));
    // Once the address has 09:30, the field follows the address again.
    const caughtUp = departureOnAddressChange({ ...left, ...late }, at("09:30"));
    expect(caughtUp).toEqual({ typed: at("09:30"), pending: null });
    expect(departureOnAddressChange({ ...left, ...caughtUp }, at("12:00")).typed).toBe(at("12:00"));
  });
});

describe("pendingAfterTyping", () => {
  it("waits for the typed time unless the address already shows it", () => {
    expect(pendingAfterTyping("2026-12-20T09:00", "2026-12-20T08:00", null)).toBe(
      "2026-12-20T09:00",
    );
    expect(pendingAfterTyping("2026-12-20T08:00", "2026-12-20T08:00", null)).toBeNull();
    // Typed back to the address's time while 09:00 is on its way: 08:00 will arrive after it.
    expect(pendingAfterTyping("2026-12-20T08:00", "2026-12-20T08:00", "2026-12-20T09:00")).toBe(
      "2026-12-20T08:00",
    );
  });
});

describe("departureOnLeave", () => {
  it("keeps a typed time and puts the trip's back over anything else", () => {
    expect(departureOnLeave("2026-12-20T09:00", "2026-12-20T08:00")).toBe("2026-12-20T09:00");
    expect(departureOnLeave("", "2026-12-20T08:00")).toBe("2026-12-20T08:00");
    expect(departureOnLeave("2026-12-20T9", "2026-12-20T08:00")).toBe("2026-12-20T08:00");
    expect(departureOnLeave("2026-02-31T25:00", "2026-12-20T08:00")).toBe("2026-12-20T08:00");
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
    const rows = stopRows(stops, departure, { days, hours: forecast }, t, "UTC");
    expect(rows.map((row) => [row.name, row.country, row.km, row.time, row.day])).toEqual([
      ["Zagreb", "Croatia", "0 km", "22:00", "Sat, Dec 19"],
      ["Km 150", "Slovenia", "150 km", "23:23", null],
      ["Ljubljana", "Slovenia", "140 km", "00:00", "Sun, Dec 20"],
    ]);
    expect(rows[0]?.edge).toBe(true);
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

  it("shows no weather while the forecast loads", () => {
    const rows = stopRows(stops, departure, null, t, "UTC");
    expect(rows.every((row) => row.weather === null && row.note === null)).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });
});
