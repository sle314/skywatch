import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { Route } from "@/routing/types";
import type { Stop } from "@/trip/stops";
import { dayTimeline, stopTimes } from "@/trip/timeline";
import {
  canHighlight,
  dayOneDeparture,
  departureHint,
  departureOnAddress,
  departureOnLeave,
  departureReasonDropped,
  departureToKeep,
  departureTyped,
  departureWindowText,
  driveNote,
  durationText,
  highlightOptions,
  leaveAtWith,
  legAt,
  nightsOnFind,
  nightsWith,
  nightsWithout,
  placesOf,
  placeText,
  routeCards,
  routeOnFind,
  samePlaces,
  sameSpot,
  searchedNight,
  stopNight,
  stopRows,
  townOpening,
  UNTOUCHED,
} from "@/trip/trip-workspace.helpers";
import { nearestHour, placeKey } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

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

describe("nightsOnFind", () => {
  const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
  const lisbon = { ...zagreb, id: "l", name: "Lisbon", latitude: 38.72, longitude: -9.13 };
  const lyon = { ...zagreb, id: "y", name: "Lyon", latitude: 45.76, longitude: 4.83 };
  const oslo = { ...zagreb, id: "o", name: "Oslo", latitude: 59.91, longitude: 10.75 };
  const nights = [{ place: lyon, leg: 0 }];
  const trip = { from: zagreb, vias: [], to: lisbon, nights };

  it("keeps the nights for the same start and destination, either way round", () => {
    expect(nightsOnFind({ from: zagreb, vias: [], to: lisbon }, null, trip)).toBe(nights);
    expect(nightsOnFind({ from: lisbon, vias: [], to: zagreb }, null, trip)).toEqual(nights);
  });

  it("swaps each night's pass when the start and destination swap round a stop on the way", () => {
    const passes = [
      { place: lyon, leg: 0 },
      { place: oslo, leg: 1 },
    ];
    const turning = { from: zagreb, vias: [oslo], to: lisbon, nights: passes };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 1 },
      { place: oslo, leg: 0 },
    ]);
    expect(nightsOnFind({ from: zagreb, vias: [oslo], to: lisbon }, null, turning)).toBe(passes);
    // Without a stop on the way the route passes each place once.
    expect(nightsOnFind({ from: lisbon, vias: [], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: oslo, leg: 0 },
    ]);
  });

  it("keeps them for a new stop on the way, placing those past the old one by nearest pass", () => {
    const passes = [
      { place: lyon, leg: 0 },
      { place: oslo, leg: 1 },
    ];
    const turning = { from: zagreb, vias: [oslo], to: lisbon, nights: passes };
    // Leg 2 is past the new trip's last, so the way back isn't taken for the way out.
    expect(nightsOnFind({ from: zagreb, vias: [lyon], to: lisbon }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: oslo, leg: 2 },
    ]);
    expect(nightsOnFind({ from: zagreb, vias: [oslo], to: lisbon }, null, trip)).toEqual(nights);
  });

  it("keeps each night on the stretch after the same place to pass as others come and go", () => {
    const madrid = { ...zagreb, id: "m", name: "Madrid", latitude: 40.42, longitude: -3.7 };
    const passes = [
      { place: lyon, leg: 0 },
      { place: madrid, leg: 1 },
      { place: lyon, leg: 2 },
    ];
    const turning = { from: zagreb, vias: [oslo, lisbon], to: zagreb, nights: passes };
    // A place added before Oslo moves the nights past it one leg on, the way back included.
    expect(
      nightsOnFind({ from: zagreb, vias: [madrid, oslo, lisbon], to: zagreb }, null, turning),
    ).toEqual([
      { place: lyon, leg: 0 },
      { place: madrid, leg: 2 },
      { place: lyon, leg: 3 },
    ]);
    // Oslo dropped: the night after it can't be told, the one after Lisbon keeps its stretch.
    expect(nightsOnFind({ from: zagreb, vias: [lisbon], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: madrid, leg: 2 },
      { place: lyon, leg: 1 },
    ]);
    // The same place twice can't tell its passes apart.
    expect(
      nightsOnFind({ from: zagreb, vias: [oslo, oslo, lisbon], to: zagreb }, null, turning)[1],
    ).toEqual({ place: madrid, leg: 4 });
  });

  it("counts from the other end when swapped round another stop on the way", () => {
    const chosen = { from: zagreb, vias: [], to: lisbon, nights: [{ place: lyon, leg: 0 }] };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, chosen)).toEqual([
      { place: lyon, leg: 0 },
    ]);
    const passes = { from: zagreb, vias: [oslo], to: lisbon, nights: [{ place: lyon, leg: 1 }] };
    expect(nightsOnFind({ from: lisbon, vias: [lyon], to: zagreb }, null, passes)).toEqual([
      { place: lyon, leg: 0 },
    ]);
  });

  it("keeps a night past the last place to pass past the last when swapped", () => {
    const past = { from: zagreb, vias: [oslo], to: lisbon, nights: [{ place: lyon, leg: 2 }] };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, past)).toEqual([
      { place: lyon, leg: 2 },
    ]);
    expect(nightsOnFind({ from: lisbon, vias: [oslo, lyon], to: zagreb }, null, past)).toEqual([
      { place: lyon, leg: 3 },
    ]);
  });

  it("takes a kept trip's nights while it waits, else the nights shown", () => {
    const shown = { ...trip, nights: [...nights, { place: oslo, leg: 0 }] };
    const waiting = { ...trip, vias: [], route: 0 };
    const draft = { from: zagreb, vias: [], to: lisbon };
    expect(nightsOnFind(draft, null, shown)).toBe(shown.nights);
    expect(nightsOnFind(draft, waiting, shown)).toBe(nights);
  });

  it("drops them for a new start or destination", () => {
    expect(nightsOnFind({ from: zagreb, vias: [], to: oslo }, null, trip)).toEqual([]);
    expect(nightsOnFind({ from: oslo, vias: [], to: lisbon }, null, trip)).toEqual([]);
  });
});

describe("choosing a stop's night", () => {
  const stop: Stop = {
    id: "town-1",
    kind: "town",
    name: "Lyon",
    countryCode: "FR",
    latitude: 45.76,
    longitude: 4.83,
    km: 900,
    seconds: 30_000,
    altitude: null,
  };
  const at = (km: number) => ({ latitude: 0, longitude: 0, km, seconds: 0 });
  const top = { id: "t", name: "Top", country: "", latitude: 0, longitude: 0 };
  const via = (turnsBack: boolean) => ({ city: top, at: at(500), turnsBack });

  it("counts the stops on the way before a km as its leg, whether or not the route turns back", () => {
    const vias = [
      { city: top, at: at(200), turnsBack: false },
      { city: top, at: at(500), turnsBack: true },
    ];
    expect([100, 300, 600].map((km) => legAt(vias, km))).toEqual([0, 1, 2]);
    const passing = vias.map((via) => ({ ...via, turnsBack: false }));
    expect([100, 300, 600].map((km) => legAt(passing, km))).toEqual([0, 1, 2]);
    expect(legAt([], 600)).toBe(0);
    expect(stopNight(stop, vias).leg).toBe(2);
  });

  it("keeps the stop's name, country and spot", () => {
    expect(stopNight(stop, [])).toEqual({
      place: {
        id: "45.76-4.83",
        name: "Lyon",
        country: "France",
        latitude: 45.76,
        longitude: 4.83,
      },
      leg: 0,
    });
  });

  it("puts a stop past the stop on the way on leg 1, whether or not the route turns back there", () => {
    expect(stopNight(stop, [via(true)]).leg).toBe(1);
    expect(stopNight({ ...stop, km: 400 }, [via(true)]).leg).toBe(0);
    expect(stopNight(stop, [via(false)]).leg).toBe(1);
    expect(stopNight({ ...stop, km: 400 }, [via(false)]).leg).toBe(0);
  });

  describe("by search, on a route that turns back at its stop on the way", () => {
    // North a degree to the stop, then back south a fifth of a degree east (about 22 km).
    const points = Array.from({ length: 201 }, (_, step) => ({
      latitude: step <= 100 ? step / 100 : (200 - step) / 100,
      longitude: step <= 100 ? 0 : 0.2,
      km: step,
      seconds: step * 36,
    }));
    const turning = { city: top, at: points[100] ?? at(100), turnsBack: true };
    const spot = (longitude: number) => ({ ...top, latitude: 0.5, longitude });

    it("takes the pass nearer the place, the way out when both are about as near", () => {
      expect(searchedNight({ points }, [turning], spot(0.19)).leg).toBe(1);
      expect(searchedNight({ points }, [turning], spot(0.01)).leg).toBe(0);
      expect(searchedNight({ points }, [turning], spot(0.1)).leg).toBe(0);
    });

    it("counts the legs between every stop on the way", () => {
      const passed = { city: top, at: points[50] ?? at(50), turnsBack: false };
      expect(searchedNight({ points }, [passed, turning], spot(0.19)).leg).toBe(2);
      expect(searchedNight({ points }, [passed, turning], spot(0.01)).leg).toBe(0);
    });

    it("counts the stops on the way before the nearest pass on a route that doesn't turn back", () => {
      const passing = { ...turning, turnsBack: false };
      expect(searchedNight({ points }, [passing], spot(0.19))).toEqual({
        place: spot(0.19),
        leg: 1,
      });
      expect(searchedNight({ points }, [passing], spot(0.01)).leg).toBe(0);
      expect(searchedNight({ points }, [], spot(0.19)).leg).toBe(0);
      expect(searchedNight(null, [passing], spot(0.19)).leg).toBe(0);
    });
  });

  const place = (name: string) => ({ id: name, name, country: "", latitude: 0, longitude: 0 });
  const night = (name: string) => ({ place: place(name), leg: 0 });
  const [a, b, c, off] = [night("A"), night("B"), night("C"), night("Off")];

  it("adds a night in route order, the nights set aside after", () => {
    const ends = [
      { night: a, index: 2 },
      { night: c, index: 9 },
    ];
    const setAside = [{ night: off, reason: "offRoute" as const, offRoadKm: 40 }];
    expect(nightsWith(ends, setAside, b, 5)).toEqual([a, b, c, off]);
  });

  it("drops every night ending the day at a stop", () => {
    const twice = night("A");
    const ends = [
      { night: a, index: 2 },
      { night: twice, index: 2 },
      { night: c, index: 9 },
    ];
    expect(nightsWithout([a, twice, c, off], ends, 2)).toEqual([c, off]);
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

  it("takes only the places", () => {
    expect(placesOf(waiting)).toEqual({ from: zagreb, vias: [], to: lisbon });
  });

  it("keeps a kept trip's route while its places wait unchanged", () => {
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

// The departure window every test below types within, unless it means to type outside it.
const WINDOW = { min: "2026-12-19T00:00", max: "2027-01-04T00:00" };

describe("the departure field", () => {
  const at = (time: string) => `2026-12-20T${time}`;
  const typed = (...times: string[]) =>
    times.reduce((field, time) => departureTyped(field, time, WINDOW), UNTOUCHED);

  it("waits for the last time typed while earlier ones reach the address", () => {
    // 09:00 then 09:30 typed; the address reaches 09:00 first.
    const late = departureOnAddress(typed(at("09:00"), at("09:30")), at("09:00"));
    expect(late.draft).toBe(at("09:30"));
    // A route card picked now writes 09:30, not the 09:00 the address shows.
    expect(departureToKeep(late, at("09:00"), WINDOW)).toBe(at("09:30"));
    expect(departureOnAddress(late, at("09:30"))).toEqual(UNTOUCHED);
  });

  it("keeps a departure set from day 1's time for other changes until the address has it", () => {
    const set = departureTyped(UNTOUCHED, at("06:00"), WINDOW);
    // A later day's time changed meanwhile writes 06:00, not the 08:00 the address still shows.
    expect(departureToKeep(set, at("08:00"), WINDOW)).toBe(at("06:00"));
    expect(departureOnAddress(set, at("06:00"))).toEqual(UNTOUCHED);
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
    expect(departureToKeep(link, at("07:00"), WINDOW)).toBe(at("07:00"));
    // Half-typed when the link comes.
    expect(departureOnAddress(typed(at("09:00"), ""), at("07:00"))).toEqual(UNTOUCHED);
  });

  it("follows the address when nothing is typed, focused or not", () => {
    // The default departure moves on with the clock, or a link brings another.
    expect(departureOnAddress(UNTOUCHED, at("11:00"))).toEqual(UNTOUCHED);
    expect(departureToKeep(UNTOUCHED, null, WINDOW)).toBeNull();
    expect(departureToKeep(UNTOUCHED, at("07:00"), WINDOW)).toBe(at("07:00"));
  });

  it("keeps a half-typed time while the last one written lands", () => {
    const settled = departureOnAddress(typed(at("09:00"), ""), at("09:00"));
    expect(settled).toEqual({ draft: "", written: [], refused: null });
    expect(departureToKeep(settled, at("09:00"), WINDOW)).toBe(at("09:00"));
  });

  it("puts back the last time written, or the address's, when left half-typed", () => {
    expect(departureOnLeave(typed(""), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed(at("9")), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed("2026-02-31T10:00"), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed("2026-02-28T25:00"), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed(at("09:00"), ""), WINDOW).draft).toBe(at("09:00"));
    expect(departureOnLeave(typed(at("09:30")), WINDOW).draft).toBe(at("09:30"));
  });

  it("writes only times", () => {
    expect(typed(at("09:00"), "", at("9")).written).toEqual([at("09:00")]);
  });

  it("writes no time outside the window", () => {
    expect(departureTyped(UNTOUCHED, "1999-12-20T10:00", WINDOW).written).toEqual([]);
    expect(departureTyped(UNTOUCHED, "2027-02-01T10:00", WINDOW).written).toEqual([]);
    expect(departureTyped(UNTOUCHED, WINDOW.max, WINDOW).written).toEqual([WINDOW.max]);
  });

  it("puts back the last time written when left on one outside the window", () => {
    expect(departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW).draft).toBe(
      at("09:00"),
    );
    expect(departureOnLeave(typed(at("09:00"), ""), WINDOW).draft).toBe(at("09:00"));
  });

  it("keeps the address's departure over one typed outside the window", () => {
    expect(departureToKeep(typed("2027-02-01T10:00"), at("07:00"), WINDOW)).toBe(at("07:00"));
  });

  it("says why only once the field is left, not on the dates passed while typing", () => {
    // Chromium reports year 0002, 0020, 0202 on the way to 2026.
    const typing = typed(at("09:00"), "0002-12-20T09:00", "0020-12-20T09:00", "");
    expect(typing.refused).toBeNull();
    expect(departureOnLeave(typing, WINDOW).refused).toBe("incomplete");
    expect(departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW).refused).toBe(
      "outside",
    );
    expect(departureOnLeave(typed("2026-02-31T10:00"), WINDOW).refused).toBe("incomplete");
  });

  it("keeps the reason after putting the time back, until a time is taken", () => {
    const left = departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW);
    // Its own write landing, typing on, or leaving again keep it.
    const landed = departureOnAddress(left, at("09:00"));
    expect(landed.refused).toBe("outside");
    expect(departureTyped(landed, "", WINDOW).refused).toBe("outside");
    expect(departureOnLeave(landed, WINDOW).refused).toBe("outside");
    expect(departureTyped(landed, at("10:00"), WINDOW).refused).toBeNull();
    // A change from outside clears it with everything else.
    expect(departureOnAddress(left, at("07:00"))).toEqual(UNTOUCHED);
  });

  it("leaves a field with nothing typed as it was", () => {
    expect(departureOnLeave(UNTOUCHED, WINDOW)).toEqual(UNTOUCHED);
  });

  it("drops the reason, and only it, once the settings fold or open again", () => {
    const left = departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW);
    expect(departureReasonDropped(left)).toEqual({ ...left, refused: null });
    const field = typed(at("09:00"));
    expect(departureReasonDropped(field)).toBe(field);
  });
});

describe("departureWindowText", () => {
  // Read and written in the same zone, so the bounds come back as they are wherever this runs.

  it("names each bound's day and time", () => {
    expect(departureWindowText(WINDOW)).toEqual({
      firstDay: "Sat, Dec 19",
      firstTime: "00:00",
      lastDay: "Mon, Jan 4",
      lastTime: "00:00",
    });
  });
});

describe("departureHint", () => {
  it("names the window for a time outside it", () => {
    expect(departureHint({ ...UNTOUCHED, refused: "outside" }, WINDOW, t)).toBe(
      "That time is outside the forecast, so the departure stays as it was. Choose one from Sat, Dec 19, 00:00 to Mon, Jan 4, 00:00.",
    );
  });

  it("says a date that isn't whole was put back", () => {
    expect(departureHint({ ...UNTOUCHED, refused: "incomplete" }, WINDOW, t)).toBe(
      "That isn't a whole date and time, so the departure stays as it was.",
    );
  });

  it("says nothing until something is put back", () => {
    expect(departureHint(UNTOUCHED, WINDOW, t)).toBeNull();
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
    const rows = stopRows(stops, times, { days, hours: forecast }, t, "UTC");
    expect(rows.map((row) => [row.name, row.country, row.km, row.time])).toEqual([
      ["Zagreb", "Croatia", "0 km", "22:00"],
      ["Km 150", "Slovenia", "150 km", "23:23"],
      ["Ljubljana", "Slovenia", "140 km", "00:00"],
    ]);
    expect(rows.map((row) => row.chosen)).toEqual([true, false, false]);
    const via = [stop("via", "Novo Mesto", 70, 3000), stop("night", "Lyon", 90, 4000)];
    expect(stopRows(via, null, null, t).map((row) => row.chosen)).toEqual([true, true]);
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
    // "m" alone would read as a distance beside the km.
    expect(stopRows(high, null, null, t)[0]?.altitude).toEqual({
      text: "1,370 m alt.",
      label: "Road altitude 1,370 m",
    });
    expect(stopRows(stops, null, null, t).map((row) => row.altitude)).toEqual([null, null, null]);
  });

  it("shows no chance of rain where the forecast gives none", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[{ ...weather(departure), precipitationProbability: null }]];
    const [row] = stopRows(stops.slice(0, 1), times, { days, hours }, t, "UTC");
    expect(row?.weather).toMatchObject({ rain: "0.4 mm", chance: null });
  });

  it("shows the weather without the rain where the forecast gives no amount", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[{ ...weather(departure), precipitation: null }]];
    const [row] = stopRows(stops.slice(0, 1), times, { days, hours }, t, "UTC");
    expect(row?.weather).toMatchObject({ condition: "Slight rain", rain: null });
  });

  it("says an hour left out of the answer has no forecast, not that it lies beyond", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };
    const hours = [[weather(departure - 3_600_000), weather(departure + 3_600_000)]];
    const [row] = stopRows(stops.slice(0, 1), times, { days, hours }, t, "UTC");
    expect(row).toMatchObject({ weather: null, note: "No forecast for this hour" });
  });

  it("names each stop's town button for its forecast", () => {
    expect(stopRows(stops, null, null, t).map((row) => row.townLabel)).toEqual([
      "Forecast for Zagreb",
      "Forecast for Km 150",
      "Forecast for Ljubljana",
    ]);
  });

  it("shows no weather while the forecast loads", () => {
    const rows = stopRows(stops, times, null, t, "UTC");
    expect(rows.every((row) => row.weather === null && row.note === null)).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it("keeps a stop's row id when the stops before it change, and tells a town's passes apart", () => {
    const [start, mark, town] = stopRows(stops, null, null, t);
    const [, again] = stopRows([stops[0] as Stop, stops[2] as Stop], null, null, t);
    expect(again?.id).toBe(town?.id);
    const back = stopRows([...stops, stop("town", "Ljubljana", 280, 9000)], null, null, t);
    expect(new Set(back.map((row) => row.id)).size).toBe(4);
    expect([start?.id, mark?.id]).not.toContain(town?.id);
  });

  describe("highlights", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-21T23:00Z") };
    const one = (overrides: Partial<TimedWeather>, ticked: Parameters<typeof stopRows>[5]) =>
      stopRows(
        stops.slice(0, 1),
        times,
        { days, hours: [[{ ...weather(departure), ...overrides }]] },
        t,
        "UTC",
        ticked,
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
      const untimed = stopRows(stops, null, { days, hours }, t, "UTC", ["rain"]);
      expect(untimed.map((row) => row.highlight)).toEqual([null, null, null]);
      const past = stopRows(stops, times, { days, hours }, t, "UTC", ["rain"]);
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
      const rows = stopRows(stops, withNight, { days, hours }, t, "UTC", ["rain", "fog"]);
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
    const rows = stopRows(stops, null, { days, hours }, t, "UTC");
    expect(rows.map((row) => [row.name, row.country, row.km, row.chosen])).toEqual([
      ["Zagreb", "Croatia", "0 km", true],
      ["Km 150", "Slovenia", "150 km", false],
      ["Ljubljana", "Slovenia", "140 km", false],
    ]);
    expect(
      rows.every((row) => row.time === null && row.weather === null && row.note === null),
    ).toBe(true);
  });
});

describe("canHighlight", () => {
  it("offers the checkboxes while loading, then only with some weather to colour", () => {
    const shown = [{ weather: null }, { weather: {} }];
    const none = [{ weather: null }, { weather: null }];
    expect(canHighlight("loading", none)).toBe(true);
    expect(canHighlight("done", shown)).toBe(true);
    expect(canHighlight("done", none)).toBe(false);
    expect(canHighlight("failed", shown)).toBe(false);
  });
});

describe("highlightOptions", () => {
  it("gives a checkbox per kind, in order, ticked as chosen", () => {
    expect(highlightOptions(["snow", "heat"], t)).toEqual([
      { type: "rain", label: "Rain", checked: false },
      { type: "snow", label: "Snow", checked: true },
      { type: "ice", label: "Ice", checked: false },
      { type: "wind", label: "Strong wind", checked: false },
      { type: "fog", label: "Fog", checked: false },
      { type: "heat", label: "Heat", checked: true },
    ]);
  });
});

describe("driveNote", () => {
  it("names the hours each day and the time the car leaves each morning", () => {
    const departure = Date.parse("2026-12-19T08:00:00Z");
    expect(driveNote([4, 8.5, 3], [], departure, t, "UTC")).toBe(
      "Drives 4 h, 8.5 h, 3 h a day, each day leaving at 08:00.",
    );
    expect(driveNote([], [], departure, t, "UTC")).toBeNull();
  });

  it("names the chosen nights first, the hours or driving without stops after", () => {
    const departure = Date.parse("2026-12-19T08:00:00Z");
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

describe("dayOneDeparture", () => {
  it("moves the departure being edited within its date, not the one shown", () => {
    // The field holds the 21st, the address still the 20th.
    expect(dayOneDeparture("07:30", "2026-12-21T09:00", "2026-12-20T09:00")).toBe(
      "2026-12-21T07:30",
    );
    expect(dayOneDeparture("07:30", null, "2026-12-20T09:00")).toBe("2026-12-20T07:30");
  });

  it("is null when the departure being edited is already at that time", () => {
    expect(dayOneDeparture("09:00", "2026-12-21T09:00", "2026-12-20T07:30")).toBeNull();
    expect(dayOneDeparture("09:00", null, "2026-12-20T09:00")).toBeNull();
  });

  it("is null for a time that isn't HH:MM", () => {
    expect(dayOneDeparture("9", null, "2026-12-20T09:00")).toBeNull();
  });
});

describe("leaveAtWith", () => {
  it("sets a later day's time by its number, dropping trailing blanks", () => {
    expect(leaveAtWith([], 3, "06:00", null, 4)).toEqual([null, "06:00"]);
    expect(leaveAtWith([null, "06:00"], 3, null, null, 4)).toEqual([]);
    expect(leaveAtWith(["07:00"], 3, "06:00", null, 4)).toEqual(["07:00", "06:00"]);
  });

  it("keeps the stored departure's time of day as blank, so the day follows the departure", () => {
    expect(leaveAtWith(["07:00"], 2, "10:00", "2026-12-20T10:00", 4)).toEqual([]);
    expect(leaveAtWith([], 2, "10:00", null, 4)).toEqual(["10:00"]);
  });

  it("drops the times of days past the trip's, as they would move to another stretch", () => {
    // Days 4 and 5 kept from when the trip was longer; it has 3 days now.
    expect(leaveAtWith(["07:00", null, "05:00", "09:00"], 2, "06:00", null, 3)).toEqual(["06:00"]);
  });

  it("changes nothing for a time that isn't HH:MM", () => {
    expect(leaveAtWith(["07:00"], 2, "7 am", null, 4)).toEqual(["07:00"]);
    expect(leaveAtWith(["07:00"], 3, "24:00", null, 4)).toEqual(["07:00"]);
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

  it("arrives at a night's stop and leaves it the next morning", () => {
    const opening = townOpening(stops[2] as Stop, 2, times, t, null);
    expect(opening.marks).toEqual([
      { kind: "arrive", at: departure + 4 * 3_600_000 },
      { kind: "leave", at: Date.parse("2026-12-20T08:00:00Z") },
    ]);
  });

  it("marks nothing without a departure", () => {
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
