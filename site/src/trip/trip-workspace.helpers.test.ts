import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { Route } from "@/routing/types";
import {
  driveNote,
  placesOf,
  placeText,
  routeCards,
  routeOnFind,
  samePlaces,
  sameSpot,
} from "@/trip/trip-workspace.helpers";

const t = createTranslator({ locale: "en", messages });

const route = (id: string, roads: [string, number][], codes: string[]): Route => ({
  id,
  distanceKm: 2693.4,
  durationSeconds: 92_400,
  points: [],
  roads: roads.map(([name, km]) => ({ name, km })),
  countries: codes.map((code, index) => ({ code, fromKm: index * 100 })),
  ferries: [],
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
    const trip = { from: zagreb, vias: [], to: split };
    expect(samePlaces(trip, { from: renamed, vias: [], to: { ...split } })).toBe(true);
    expect(samePlaces(trip, { ...trip, vias: [zagreb] })).toBe(false);
    const both = { ...trip, vias: [zagreb, split] };
    expect(samePlaces(both, { ...both, vias: [renamed, split] })).toBe(true);
    expect(samePlaces(both, { ...both, vias: [split, zagreb] })).toBe(false);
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
  const waiting = { from: zagreb, vias: [], to: lisbon, route: 2, nights: [] };

  it("keeps a kept trip's route while its places wait unchanged", () => {
    expect(placesOf(waiting)).toEqual({ from: zagreb, vias: [], to: lisbon });
    expect(routeOnFind(placesOf(waiting), waiting)).toBe(2);
  });

  it("starts from the first route for other places, or with none waiting", () => {
    expect(routeOnFind({ ...placesOf(waiting), vias: [zagreb] }, waiting)).toBe(0);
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
    const short = { ...route("0", [], []), durationSeconds: 2_400 };
    expect(routeCards([short], 0, t)[0]).toMatchObject({
      roads: "Local roads",
      duration: "40 min",
    });
  });
});

describe("driveNote", () => {
  it("names the chosen nights, then the hours each day or driving without stops, and the time the car leaves", () => {
    const departure = Date.parse("2026-12-19T08:00:00Z");
    expect(driveNote([4, 8.5, 3], [], departure, t, "UTC")).toBe(
      "Drives 4 h, 8.5 h, 3 h a day, each day leaving at 08:00.",
    );
    expect(driveNote([], [], departure, t, "UTC")).toBeNull();
    expect(driveNote([8], ["Lyon", "Bordeaux"], departure, t, "UTC")).toBe(
      "Nights at Lyon and Bordeaux; otherwise drives 8 h a day, each day leaving at 08:00.",
    );
    expect(driveNote([], ["Lyon"], departure, t, "UTC")).toBe(
      "Nights at Lyon; otherwise driving without stops, each day leaving at 08:00.",
    );
  });

  it("says a later day may leave at its own time only when one does", () => {
    const departure = Date.parse("2026-12-19T08:00:00Z");
    for (const leaveAt of [[], [null, null], ["08:00", null]]) {
      expect(driveNote([8], [], departure, t, "UTC", leaveAt)).toBe(
        "Drives 8 h a day, each day leaving at 08:00.",
      );
    }
    const own = [null, "06:00"];
    expect(driveNote([8], [], departure, t, "UTC", own)).toBe(
      "Drives 8 h a day, leaving at 08:00 unless a day says otherwise.",
    );
    expect(driveNote([8], ["Lyon"], departure, t, "UTC", own)).toBe(
      "Nights at Lyon; otherwise drives 8 h a day, leaving at 08:00 unless a day says otherwise.",
    );
    expect(driveNote([], ["Lyon"], departure, t, "UTC", own)).toBe(
      "Nights at Lyon; otherwise driving without stops, leaving at 08:00 unless a day says otherwise.",
    );
  });
});
