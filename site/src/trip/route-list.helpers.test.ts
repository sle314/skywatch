import { afterEach, describe, expect, it, vi } from "vitest";
import { ListTooLongError, saveCityList } from "@/cities/city-lists";
import { checkedList, MAX_LIST_CITIES, type SavedCityList } from "@/cities/list-validation";
import { placesStamp } from "@/cities/working-trip";
import { laterDate } from "@/i18n/format";
import {
  calendarDays,
  defaultListName,
  listDeparture,
  listNights,
  listRouteHref,
  listRouteOf,
  listRouteOpening,
  listRoutePlaces,
  routeListCities,
  routeListDraft,
  savedDeparture,
} from "@/trip/route-list.helpers";
import type { Stop } from "@/trip/stops";
import { everyStopBetween } from "@/trip/stops.fixture";
import { dayTimeline } from "@/trip/timeline";
import {
  departureInstant,
  departureInWindow,
  departureWindow,
  parseTrip,
  type TripSettings,
  tripQuery,
} from "@/trip/trip-url";

const zagreb = {
  id: "45.81444-15.97798",
  name: "Zagreb",
  country: "Croatia",
  latitude: 45.81444,
  longitude: 15.97798,
};
const milan = {
  id: "45.46-9.19",
  name: "Milan",
  country: "Italy",
  latitude: 45.46,
  longitude: 9.19,
};
const lisbon = {
  id: "38.71667--9.13333",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.71667,
  longitude: -9.13333,
};

const HOUR = 3600;

const stop = (
  kind: Stop["kind"],
  id: string,
  name: string,
  countryCode: string,
  hours: number,
): Stop => ({
  id,
  kind,
  name,
  countryCode,
  latitude: 45,
  longitude: 14,
  km: hours * 100,
  seconds: hours * HOUR,
  altitude: null,
});

describe("calendarDays", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("counts the days from the departure's date, across midnight", () => {
    // Leaving Sat 19 Dec 2026 22:00 in Zagreb (21:00Z).
    const departure = Date.UTC(2026, 11, 19, 21);
    const arrivals = [0, 1.5, 2.5, 26.5].map((hours) => departure + hours * HOUR * 1000);
    expect(calendarDays(arrivals, departure, "Europe/Zagreb")).toEqual([0, 0, 1, 2]);
  });

  it("keeps counting across the end of a month and a year", () => {
    // Leaving Thu 31 Dec 2026 10:00 in Zagreb (09:00Z); a day-of-month difference goes negative.
    const departure = Date.UTC(2026, 11, 31, 9);
    const arrivals = [13.5, 15, 40].map((hours) => departure + hours * HOUR * 1000);
    expect(calendarDays(arrivals, departure, "Europe/Zagreb")).toEqual([0, 1, 2]);
  });

  it("counts a 23-hour day as one when the clocks go forward", () => {
    // Zagreb skips from 02:00 to 03:00 on Sun 28 Mar 2027. Leaving Sat 27 Mar 00:00 CET
    // (Fri 23:00Z) and arriving Mon 29 Mar 00:30 CEST (Sun 22:30Z), 47.5 h later, is two days
    // on, which floor(47.5 h / 24 h), the gap between local midnights over 24 h, and local
    // midnight + n × 24 h (Mon 01:00 CEST) would all make one.
    vi.stubEnv("TZ", "Europe/Zagreb");
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(timeZone).toBe("Europe/Zagreb");
    const departure = Date.UTC(2027, 2, 26, 23);
    const arrival = Date.UTC(2027, 2, 28, 22, 30);
    expect(arrival - departure).toBe(47.5 * HOUR * 1000);
    expect(calendarDays([departure, arrival], departure, timeZone)).toEqual([0, 2]);
  });
});

describe("routeListCities", () => {
  const places = { from: zagreb, vias: [milan], to: lisbon };

  it("lists the named stops in order, the trip's own places as themselves", () => {
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 1),
      stop("mark", "km-200", "", "IT", 2),
      {
        ...stop("via", "via-0", "Milan", "IT", 3),
        latitude: milan.latitude,
        longitude: milan.longitude,
      },
      stop("end", "end", "Lisbon", "PT", 4),
    ];
    const cities = routeListCities(stops, places, [0, 0, 0, 1, 1]);
    expect(cities).toEqual([
      zagreb,
      { id: "town-1", name: "Ljubljana", country: "Slovenia", latitude: 45, longitude: 14 },
      { ...milan, day: 1 },
      { ...lisbon, day: 1 },
    ]);
  });

  it("gives a place met again its own id, so each visit keeps its day", () => {
    // Zagreb → Milan and back, past Ljubljana both ways.
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 1),
      {
        ...stop("via", "via-0", "Milan", "IT", 3),
        latitude: milan.latitude,
        longitude: milan.longitude,
      },
      stop("town", "town-1", "Ljubljana", "SI", 5),
      stop("end", "end", "Zagreb", "HR", 6),
    ];
    const roundTrip = { from: zagreb, vias: [milan], to: zagreb };
    const ids = routeListCities(stops, roundTrip, [0, 0, 0, 1, 1]).map((city) => [
      city.id,
      city.day,
    ]);
    expect(ids).toEqual([
      [zagreb.id, undefined],
      ["town-1", undefined],
      [milan.id, undefined],
      ["town-1~2", 1],
      [`${zagreb.id}~2`, 1],
    ]);
  });

  it("keeps a chosen night's own stop as the place picked, on its day", () => {
    const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45, longitude: 14 };
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("night", "night-45-14", "Lyon", "FR", 1),
      stop("end", "end", "Lisbon", "PT", 2),
    ];
    const withNight = { ...places, nights: [{ place: lyon, leg: 0 }] };
    expect(routeListCities(stops, withNight, [0, 0, 1])).toEqual([
      zagreb,
      lyon,
      { ...lisbon, day: 1 },
    ]);
  });

  it("puts a place reached past a list's last day on that day, not the first", () => {
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 1),
      stop("end", "end", "Lisbon", "PT", 2),
    ];
    const days = routeListCities(stops, places, [0, 99, 130]).map((city) => city.day);
    expect(days).toEqual([undefined, 99, 99]);
  });
});

describe("routeListDraft", () => {
  const stops = [
    stop("start", "start", "Zagreb", "HR", 0),
    stop("town", "town-1", "Ljubljana", "SI", 2),
    stop("end", "end", "Lisbon", "PT", 26),
  ];
  const places = { from: zagreb, vias: [], to: lisbon };

  it("starts a timed trip's list on the departure's date, each place on its day", () => {
    // Leaving Sat 19 Dec 2026 10:00 in Zagreb.
    const timeline = dayTimeline(stops, []);
    const draft = routeListDraft(
      stops,
      places,
      timeline,
      Date.UTC(2026, 11, 19, 9),
      "Europe/Zagreb",
    );
    expect(draft.name).toBe("Zagreb → Lisbon");
    expect(draft.start).toBe("2026-12-19");
    expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 1]);
  });

  it("puts every place of a trip without a departure on the first day, with no first date", () => {
    const draft = routeListDraft(stops, places, dayTimeline(stops, []), null, "Europe/Zagreb");
    expect(draft.start).toBeUndefined();
    expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 0]);
  });

  it("keeps a slow trip's late places on the list's last day", () => {
    // Half an hour a day past a town every half hour: town k is reached on day k − 1.
    const slow = [
      stop("start", "start", "Zagreb", "HR", 0),
      ...Array.from({ length: 120 }, (_, k) =>
        stop("town", `town-${k + 1}`, `Town ${k + 1}`, "SI", (k + 1) / 2),
      ),
    ];
    const draft = routeListDraft(slow, places, dayTimeline(slow, everyStopBetween(slow)), null);
    const days = draft.cities.map((city) => city.day ?? 0);
    expect(days.slice(99, 102)).toEqual([98, 99, 99]);
    expect(days.at(-1)).toBe(99);
  });

  it(`can't be saved with more than ${MAX_LIST_CITIES} towns`, () => {
    const long = [
      stop("start", "start", "Zagreb", "HR", 0),
      ...Array.from({ length: MAX_LIST_CITIES - 1 }, (_, k) =>
        stop("town", `town-${k + 1}`, `Town ${k + 1}`, "SI", k + 1),
      ),
      stop("end", "end", "Lisbon", "PT", MAX_LIST_CITIES),
    ];
    const draft = routeListDraft(long, places, dayTimeline(long, []), null);
    expect(draft.cities).toHaveLength(MAX_LIST_CITIES + 1);
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
    expect(() => saveCityList(storage, draft)).toThrow(ListTooLongError);
    expect(items.size).toBe(0);
  });

  describe("driving 8 h a day", () => {
    afterEach(() => vi.unstubAllEnvs());
    // A night at Bled, 7 h on (Sun 01:00 leaving Sat 18:00); the next day leaves Bled Sun 18:00.
    const driven = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 3),
      stop("town", "town-2", "Bled", "SI", 7),
      stop("town", "town-3", "Graz", "AT", 9),
      stop("end", "end", "Lisbon", "PT", 14),
    ];

    it("puts a timed trip's places on their calendar days, past midnight on the next", () => {
      vi.stubEnv("TZ", "Europe/Zagreb");
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Leaving Sat 19 Dec 2026 18:00 in Zagreb (17:00Z): Ljubljana Sat 21:00, Bled Sun 01:00,
      // Graz Sun 20:00, Lisbon Mon 01:00.
      const draft = routeListDraft(
        driven,
        places,
        dayTimeline(driven, [2]),
        Date.UTC(2026, 11, 19, 17),
        timeZone,
      );
      expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 1, 1, 2]);
      // Day 2 leaving at 08:00 instead reaches Graz Sun 10:00 and Lisbon Sun 15:00.
      const early = routeListDraft(
        driven,
        places,
        dayTimeline(driven, [2]),
        Date.UTC(2026, 11, 19, 17),
        timeZone,
        ["08:00"],
      );
      expect(early.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 1, 1, 1]);
    });

    it("puts an untimed trip's places on their days of driving", () => {
      const draft = routeListDraft(driven, places, dayTimeline(driven, [2]), null);
      expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 0, 1, 1]);
    });
  });
});

describe("defaultListName", () => {
  it("names the list from the start to the destination", () => {
    expect(defaultListName({ from: zagreb, vias: [milan], to: lisbon })).toBe("Zagreb → Lisbon");
  });
});

describe("opening a list as a route", () => {
  const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
  const madrid = { id: "m", name: "Madrid", country: "Spain", latitude: 40.42, longitude: -3.7 };
  // 09:20 in the tests' own time zone: the route would leave at 10:00 by default.
  const now = new Date(2026, 11, 19, 9, 20);
  const routeOf = (href: string | null) => {
    expect(href?.startsWith("/?")).toBe(true);
    return parseTrip(new URLSearchParams(href?.slice("/?".length)));
  };
  const names = (nights: { place: { name: string } }[]) => nights.map(({ place }) => place.name);

  it("ends each day but the last at its last place, from the first place to the last", () => {
    const cities = [zagreb, milan, lyon, { ...madrid, day: 1 }, { ...lisbon, day: 2 }];
    const trip = routeOf(listRouteHref({ id: "l", name: "Trip", cities }, now));
    expect(trip.from?.name).toBe("Zagreb");
    expect(trip.to?.name).toBe("Lisbon");
    expect(trip.vias).toEqual([]);
    expect(names(trip.nights)).toEqual(["Lyon", "Madrid"]);
    expect(trip.nights.every((night) => night.leg === 0)).toBe(true);
  });

  it("chooses no night for a list of one day, and opens no route for one place", () => {
    expect(listNights([zagreb, milan, lisbon])).toEqual([]);
    expect(
      routeOf(listRouteHref({ id: "l", name: "Trip", cities: [zagreb, lisbon] }, now)).nights,
    ).toEqual([]);
    expect(listRouteHref({ id: "l", name: "One", cities: [zagreb] }, now)).toBeNull();
  });

  it("takes each day's last place in the list's order when the days are out of order", () => {
    const cities = [
      zagreb,
      { ...milan, day: 1 },
      { ...lyon, day: 0 },
      { ...madrid, day: 1 },
      { ...lisbon, day: 2 },
    ];
    expect(names(listNights(cities))).toEqual(["Lyon", "Madrid"]);
  });

  it("leaves out a night at the start or the destination", () => {
    // Day 1 is the start alone; the last day is shared with the day before's last place.
    const cities = [
      zagreb,
      { ...milan, day: 1 },
      { ...lisbon, day: 1 },
      { ...lisbon, id: "x", day: 2 },
    ];
    expect(listNights(cities)).toEqual([]);
  });

  describe("a round trip, its last place its first", () => {
    const ljubljana = {
      id: "lj",
      name: "Ljubljana",
      country: "Slovenia",
      latitude: 46.05,
      longitude: 14.51,
    };
    const again = (city: typeof zagreb, day: number) => ({ ...city, id: `${city.id}~2`, day });
    const nightsOf = (nights: { place: { name: string }; leg: number }[]) =>
      nights.map((night) => [night.place.name, night.leg]);

    it("turns back at the place farthest from the start, its later nights on the way back", () => {
      // Out by Ljubljana and Milan to Lyon, back by Milan and Ljubljana: each pass a night.
      const cities = [
        zagreb,
        ljubljana,
        milan,
        { ...lyon, day: 1 },
        again(milan, 1),
        again(ljubljana, 2),
        again(zagreb, 3),
      ];
      expect(listRoutePlaces(cities)).toEqual({ from: zagreb, vias: [cities[3]], to: cities[6] });
      const trip = routeOf(listRouteHref({ id: "l", name: "Loop", cities }, now));
      expect(trip.from?.name).toBe("Zagreb");
      expect(trip.vias.map((via) => via.name)).toEqual(["Lyon"]);
      expect(trip.to?.name).toBe("Zagreb");
      expect(nightsOf(trip.nights)).toEqual([
        ["Milan", 0],
        ["Milan", 1],
        ["Ljubljana", 1],
      ]);
    });

    it("keeps a night at the place it turns back at, on the way out", () => {
      const cities = [zagreb, milan, lyon, again(milan, 1), again(zagreb, 2)];
      expect(nightsOf(listNights(cities, [lyon]))).toEqual([
        ["Lyon", 0],
        ["Milan", 1],
      ]);
    });

    it("counts a namesake a few km off as the start", () => {
      const namesake = { ...zagreb, id: "z", latitude: 45.83, longitude: 15.99, day: 1 };
      expect(listRoutePlaces([zagreb, milan, namesake])).toEqual({
        from: zagreb,
        vias: [milan],
        to: namesake,
      });
    });

    it("opens no route with nowhere to turn back at", () => {
      const cities = [zagreb, again(zagreb, 1)];
      expect(listRoutePlaces(cities)).toBeNull();
      expect(listRouteHref({ id: "l", name: "Home", cities }, now)).toBeNull();
    });
  });

  describe("through several places to pass", () => {
    const town = (name: string, latitude: number, longitude: number, day = 0) => ({
      id: name,
      name,
      country: "",
      latitude,
      longitude,
      ...(day > 0 ? { day } : {}),
    });
    const legsOf = (nights: { place: { name: string }; leg: number }[]) =>
      nights.map((night) => [night.place.name, night.leg]);

    it("puts a night after each place to pass on the leg after it", () => {
      const first = town("Ljubljana", 46.05, 14.51);
      const second = town("Nice", 43.7, 7.27, 1);
      const third = town("Barcelona", 41.39, 2.17, 2);
      const cities = [
        zagreb,
        first,
        town("Verona", 45.44, 10.99),
        second,
        town("Montpellier", 43.61, 3.88, 1),
        third,
        town("Zaragoza", 41.65, -0.89, 2),
        { ...lisbon, day: 3 },
      ];
      expect(legsOf(listNights(cities, [first, second, third]))).toEqual([
        ["Verona", 1],
        ["Montpellier", 2],
        ["Zaragoza", 3],
      ]);
    });

    it("keeps a night at a place to pass on the leg that reaches it", () => {
      const nice = town("Nice", 43.7, 7.27, 1);
      const lyonDay2 = { ...lyon, day: 2 };
      const cities = [zagreb, milan, nice, lyonDay2, { ...lisbon, day: 2 }];
      expect(legsOf(listNights(cities, [milan, nice, lyonDay2]))).toEqual([
        ["Milan", 0],
        ["Nice", 1],
      ]);
    });

    it("gives a place met on two legs a night on each", () => {
      const turn = { ...lyon, day: 1 };
      const cities = [
        zagreb,
        milan,
        turn,
        { ...milan, id: "milan~2", day: 2 },
        { ...zagreb, id: "z~2", day: 3 },
      ];
      expect(legsOf(listNights(cities, [turn]))).toEqual([
        ["Milan", 0],
        ["Lyon", 0],
        ["Milan", 1],
      ]);
    });

    it("finds a place to pass by its spot, not as the list's own entry", () => {
      const cities = [zagreb, lyon, { ...madrid, day: 0 }, { ...lisbon, day: 1 }];
      expect(legsOf(listNights(cities, [{ ...lyon }]))).toEqual([["Madrid", 1]]);
    });

    it("counts no leg when a place to pass isn't held, or is held before the one before", () => {
      const cities = [zagreb, lyon, { ...madrid, day: 0 }, { ...lisbon, day: 1 }];
      expect(legsOf(listNights(cities, [town("Nice", 43.7, 7.27), lyon]))).toEqual([["Madrid", 0]]);
      const lyonDay1 = { ...lyon, day: 1 };
      const late = [zagreb, milan, lyonDay1, { ...lisbon, day: 1 }];
      expect(legsOf(listNights(late, [lyonDay1, milan]))).toEqual([["Milan", 0]]);
    });
  });

  it("leaves on the list's first day at the default hour, or by default when it is not ahead", () => {
    expect(listDeparture("2026-12-23", now)).toBe("2026-12-23T10:00");
    expect(listDeparture("2026-12-19", now)).toBeNull();
    expect(listDeparture("2026-12-01", now)).toBeNull();
    expect(listDeparture(undefined, now)).toBeNull();
    const cities = [zagreb, { ...lisbon, day: 1 }];
    const ahead = routeOf(listRouteHref({ id: "l", name: "T", cities, start: "2026-12-23" }, now));
    expect(ahead.depart).toBe("2026-12-23T10:00");
    expect(ahead.timed).toBe(true);
    const past = routeOf(listRouteHref({ id: "l", name: "T", cities, start: "2026-12-01" }, now));
    expect(past.depart).toBeNull();
    expect(past.timed).toBe(true);
  });

  it("moves a first day past the forecast back to the last day it reaches at that hour", () => {
    const { max } = departureWindow(now);
    const depart = listDeparture("2027-02-01", now);
    expect(depart).not.toBeNull();
    expect(departureInWindow(depart, departureWindow(now))).toBe(true);
    expect(depart?.slice(11)).toBe("10:00");
    // A day later would be past the forecast's last hour.
    expect(`${laterDate(depart?.slice(0, 10) ?? "", 1)}T10:00` > max).toBe(true);
    const cities = [zagreb, { ...lisbon, day: 1 }];
    const far = routeOf(listRouteHref({ id: "l", name: "T", cities, start: "2027-02-01" }, now));
    expect(far.depart).toBe(depart);
  });
});

describe("a route's settings in its list", () => {
  const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
  const madrid = { id: "m", name: "Madrid", country: "Spain", latitude: 40.42, longitude: -3.7 };
  const nice = { id: "n", name: "Nice", country: "France", latitude: 43.7, longitude: 7.27 };
  // 09:20 in the tests' own time zone: the route would leave at 10:00 by default.
  const now = new Date(2026, 11, 19, 9, 20);
  const routeOf = (href: string | null) => {
    expect(href?.startsWith("/?")).toBe(true);
    return parseTrip(new URLSearchParams(href?.slice("/?".length)));
  };
  const legsOf = (nights: { place: { name: string }; leg: number }[]) =>
    nights.map((night) => [night.place.name, night.leg]);

  const shown: TripSettings = {
    from: zagreb,
    vias: [milan, lyon],
    to: lisbon,
    timed: true,
    depart: null,
    spacing: 75,
    route: 1,
    drive: [4, 8],
    nights: [
      { place: milan, leg: 0 },
      { place: lyon, leg: 1 },
      { place: madrid, leg: 2 },
    ],
    leaveAt: [null, "07:00"],
  };
  const departure = departureInstant("2026-12-21T08:00") ?? 0;
  const cities = [zagreb, milan, { ...lyon, day: 1 }, { ...madrid, day: 2 }, { ...lisbon, day: 3 }];
  const places = { start: "2026-12-21", cities };
  const saved = (list: Omit<SavedCityList, "id" | "name"> = places): SavedCityList => {
    const route = listRouteOf(shown, departure, ["rain", "fog"], list);
    if (!route) throw new Error("no settings");
    const checked = checkedList({ ...list, id: "l", name: "Trip", route });
    if (!checked.ok || !checked.list.route) throw new Error("not a list");
    return { ...checked.list, route: checked.list.route };
  };

  describe("listRouteOf", () => {
    it("keeps the trip as shown, leaving at the departure used, stamped with the list's places", () => {
      const route = listRouteOf(shown, departure, ["fog", "rain"], places);
      expect(route?.stamp).toBe(placesStamp(places));
      expect(route?.highlights).toEqual(["rain", "fog"]);
      expect(route?.address).toBe(tripQuery({ ...shown, depart: "2026-12-21T08:00" }));
    });

    it("keeps an untimed trip untimed, and no ticks when none are", () => {
      const route = listRouteOf(shown, null, [], places);
      expect(new URLSearchParams(route?.address).get("depart")).toBe("none");
      expect(route && "highlights" in route).toBe(false);
    });

    it("keeps the route chosen as it is handed, the one the towns came from", () => {
      const route = listRouteOf({ ...shown, route: 0 }, departure, [], places);
      expect(new URLSearchParams(route?.address).has("route")).toBe(false);
    });

    it("keeps no settings too long to keep", () => {
      const far = { ...lisbon, name: "語".repeat(2000) };
      expect(listRouteOf({ ...shown, to: far }, departure, [], places)).toBeNull();
    });

    it("is added to a route's list, as null when too long", () => {
      const stops = [
        stop("start", "start", "Zagreb", "HR", 0),
        stop("end", "end", "Lisbon", "PT", 2),
      ];
      const routePlaces = { from: zagreb, vias: [], to: lisbon };
      const timeline = dayTimeline(stops, []);
      const keep = { shown: { ...shown, vias: [], nights: [] }, ticked: [] };
      const draft = routeListDraft(stops, routePlaces, timeline, departure, undefined, [], keep);
      expect(draft.route?.stamp).toBe(placesStamp(draft));
      expect(routeListDraft(stops, routePlaces, timeline, departure).route).toBeUndefined();
      const far = { ...lisbon, name: "語".repeat(2000) };
      const tooLong = { ...keep, shown: { ...keep.shown, to: far } };
      expect(
        routeListDraft(stops, routePlaces, timeline, departure, undefined, [], tooLong).route,
      ).toBeNull();
    });
  });

  describe("savedDeparture", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("keeps a departure within the forecast", () => {
      expect(savedDeparture("2026-12-21T08:00", now)).toBe("2026-12-21T08:00");
    });

    it("moves one past the forecast to the last day it reaches at that time of day", () => {
      const window = departureWindow(now);
      const moved = savedDeparture("2027-02-01T06:00", now);
      expect(departureInWindow(moved, window)).toBe(true);
      expect(moved.slice(11)).toBe("06:00");
      expect(`${laterDate(moved.slice(0, 10), 1)}T06:00` > window.max).toBe(true);
    });

    it("moves one whose date has gone to the next time that time of day comes", () => {
      expect(savedDeparture("2026-12-01T06:00", now)).toBe("2026-12-20T06:00");
      expect(savedDeparture("2026-12-01T22:00", now)).toBe("2026-12-19T22:00");
    });

    it("moves one earlier today, or before the next full hour, to that time tomorrow", () => {
      const evening = new Date(2026, 11, 19, 20, 0);
      expect(savedDeparture("2026-12-19T08:00", evening)).toBe("2026-12-20T08:00");
      expect(savedDeparture("2026-12-19T20:30", evening)).toBe("2026-12-20T20:30");
      expect(savedDeparture("2026-12-19T21:00", evening)).toBe("2026-12-19T21:00");
    });

    it("moves one from yesterday evening west of Greenwich, where the forecast still holds it", () => {
      vi.stubEnv("TZ", "America/New_York");
      const morning = new Date(2026, 11, 19, 9, 20);
      expect(departureInWindow("2026-12-18T20:00", departureWindow(morning))).toBe(true);
      expect(savedDeparture("2026-12-18T20:00", morning)).toBe("2026-12-19T20:00");
      expect(savedDeparture("2026-12-18T08:00", morning)).toBe("2026-12-20T08:00");
    });
  });

  describe("opening a list whose places are as saved", () => {
    it("gives back every setting", () => {
      const trip = routeOf(listRouteHref(saved(), now));
      expect(trip.vias.map((via) => via.name)).toEqual(["Milan", "Lyon"]);
      expect(legsOf(trip.nights)).toEqual([
        ["Milan", 0],
        ["Lyon", 1],
        ["Madrid", 2],
      ]);
      expect(trip).toMatchObject({
        depart: "2026-12-21T08:00",
        spacing: 75,
        route: 1,
        drive: [4, 8],
        leaveAt: [null, "07:00"],
      });
    });

    it("keeps an untimed route untimed", () => {
      const route = listRouteOf(shown, null, [], { cities });
      const list = { id: "l", name: "Trip", cities, ...(route ? { route } : {}) };
      expect(routeOf(listRouteHref(list, now)).timed).toBe(false);
    });

    it("ticks the weather it kept, and leaves the ticks alone for a list that kept none", () => {
      expect(listRouteOpening(saved(), now)?.highlights).toEqual(["rain", "fog"]);
      const route = listRouteOf(shown, departure, [], places);
      const plain = { ...places, id: "l", name: "Trip", ...(route ? { route } : {}) };
      expect(listRouteOpening(plain, now)?.highlights).toBeNull();
      expect(listRouteOpening({ id: "l", name: "Trip", cities }, now)?.highlights).toBeNull();
    });

    it("ticks nothing for a list updated with nothing ticked", () => {
      const route = listRouteOf(shown, departure, [], places);
      if (!route) throw new Error("no settings");
      const unticked = { ...places, id: "l", name: "Trip", route: { ...route, highlights: [] } };
      expect(listRouteOpening(unticked, now)?.highlights).toEqual([]);
    });
  });

  describe("opening a list edited since its route was saved", () => {
    it("takes its places and days, the places to pass it still holds and the other settings", () => {
      const list = {
        ...saved(),
        cities: [zagreb, milan, { ...madrid, day: 1 }, { ...lisbon, day: 2 }],
      };
      const trip = routeOf(listRouteHref(list, now));
      expect(trip.vias.map((via) => via.name)).toEqual(["Milan"]);
      expect(legsOf(trip.nights)).toEqual([
        ["Milan", 0],
        ["Madrid", 1],
      ]);
      expect(trip).toMatchObject({
        depart: "2026-12-21T08:00",
        spacing: 75,
        route: 0,
        drive: [4, 8],
        leaveAt: [null, "07:00"],
      });
    });

    it("puts a night after the second place to pass still held on the leg after it", () => {
      const edited = [
        zagreb,
        milan,
        { ...nice, day: 0 },
        { ...lyon, day: 1 },
        { ...madrid, day: 2 },
      ];
      const list = { ...saved(), cities: [...edited, { ...lisbon, day: 3 }] };
      const trip = routeOf(listRouteHref(list, now));
      expect(trip.vias.map((via) => via.name)).toEqual(["Milan", "Lyon"]);
      expect(legsOf(trip.nights)).toEqual([
        ["Nice", 1],
        ["Lyon", 1],
        ["Madrid", 2],
      ]);
    });

    it("takes the fallback when only the first day changed, leaving on the new day", () => {
      const trip = routeOf(listRouteHref({ ...saved(), start: "2026-12-22" }, now));
      expect(trip.route).toBe(0);
      expect(trip.depart).toBe("2026-12-22T08:00");
    });

    it("moves the departure into the forecast as a saved one is", () => {
      const window = departureWindow(now);
      const lastDay = window.max.slice(0, 10);
      const late = { ...shown, vias: [] };
      const route = listRouteOf(late, departureInstant("2026-12-21T23:30") ?? 0, [], places);
      if (!route) throw new Error("no settings");
      const edited = { id: "l", name: "T", cities: [zagreb, { ...lisbon, day: 1 }], route };
      const atEnd = routeOf(listRouteHref({ ...edited, start: lastDay }, now)).depart;
      expect(departureInWindow(atEnd, window)).toBe(true);
      expect(atEnd?.slice(11)).toBe("23:30");
      const gone = routeOf(listRouteHref({ ...edited, start: "2026-12-01" }, now)).depart;
      expect(gone).toBe("2026-12-19T23:30");
    });

    it("opens an untimed route timed once the list was given a first day", () => {
      const route = listRouteOf(shown, null, [], { cities });
      const untimed = { id: "l", name: "Trip", cities, ...(route ? { route } : {}) };
      expect(routeOf(listRouteHref({ ...untimed, start: "2026-12-22" }, now))).toMatchObject({
        timed: true,
        depart: "2026-12-22T10:00",
      });
      const edited = { ...untimed, cities: [zagreb, milan, { ...lisbon, day: 1 }] };
      expect(routeOf(listRouteHref(edited, now)).timed).toBe(false);
    });

    it("guesses a round trip's turn when none of its places to pass is held", () => {
      const loop = [zagreb, { ...lyon, day: 1 }, { ...zagreb, id: "z~2", day: 2 }];
      const trip = routeOf(listRouteHref({ ...saved(), cities: loop }, now));
      expect(trip.vias.map((via) => via.name)).toEqual(["Lyon"]);
    });
  });

  describe("opening a list without settings", () => {
    it("opens as lists always have", () => {
      const lists = [
        { id: "1", name: "Straight", cities: [zagreb, milan, lisbon] },
        {
          id: "2",
          name: "Days",
          cities: [zagreb, milan, { ...lyon, day: 1 }, { ...lisbon, day: 2 }],
        },
        {
          id: "3",
          name: "Round",
          cities: [
            zagreb,
            milan,
            { ...lyon, day: 1 },
            { ...milan, id: "m~2", day: 1 },
            { ...zagreb, id: "z~2", day: 2 },
          ],
        },
        {
          id: "4",
          name: "Late",
          cities: [zagreb, { ...milan, day: 1 }, { ...lisbon, day: 1 }],
          start: "2026-12-19",
        },
        {
          id: "5",
          name: "Past",
          cities: [zagreb, { ...lyon, day: 1 }, { ...lisbon, day: 2 }],
          start: "2026-12-01",
        },
        {
          id: "6",
          name: "Ahead",
          cities: [zagreb, { ...lyon, day: 1 }, { ...lisbon, day: 2 }],
          start: "2026-12-23",
        },
      ];
      // Recorded from the code before lists kept their route's settings.
      expect(lists.map((list) => listRouteHref(list, now))).toEqual([
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333",
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333&night=Milan%2CItaly%2C45.46%2C9.19&night=Lyon%2CFrance%2C45.76%2C4.83",
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&via=Lyon%2CFrance%2C45.76%2C4.83&to=Zagreb%2CCroatia%2C45.81444%2C15.97798&night=Milan%2CItaly%2C45.46%2C9.19&night=Milan%2CItaly%2C45.46%2C9.19%2C2",
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333",
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333&night=Lyon%2CFrance%2C45.76%2C4.83",
        "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333&depart=2026-12-23T10%3A00&night=Lyon%2CFrance%2C45.76%2C4.83",
      ]);
    });
  });
});
