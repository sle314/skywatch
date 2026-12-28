import { afterEach, describe, expect, it, vi } from "vitest";
import { checkedList, type SavedCityList } from "@/cities/list-validation";
import { placesStamp } from "@/cities/working-trip";
import { laterDate } from "@/i18n/format";
import {
  departureInstant,
  departureInWindow,
  departureWindow,
  parseTrip,
  type TripSettings,
  tripQuery,
} from "@/trip/address/trip-url";
import { dayTimeline } from "@/trip/days/timeline";
import {
  calendarDays,
  defaultListName,
  listDeparture,
  listNights,
  listRouteHref,
  listRouteOf,
  listRouteOpening,
  routeListCities,
  routeListDraft,
  savedDeparture,
} from "@/trip/save-list/route-list.helpers";
import type { Stop } from "@/trip/stops/stops";
import { everyStopBetween } from "@/trip/stops/stops.fixture";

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

  it("counts a 23-hour day as one when the clocks go forward, and days across a year's end", () => {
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
    // Thu 31 Dec 10:00 CET, then 23:30, Fri 01:00 and Sat 02:00.
    const newYearsEve = Date.UTC(2026, 11, 31, 9);
    const hours = [13.5, 15, 40].map((hour) => newYearsEve + hour * HOUR * 1000);
    expect(calendarDays(hours, newYearsEve, timeZone)).toEqual([0, 1, 2]);
  });
});

describe("routeListCities", () => {
  const places = { from: zagreb, vias: [milan], to: lisbon };

  it("lists the named stops in order, the trip's own places and chosen nights as themselves", () => {
    const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45, longitude: 14 };
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 1),
      stop("mark", "km-200", "", "IT", 2),
      {
        ...stop("via", "via-0", "Milan", "IT", 3),
        latitude: milan.latitude,
        longitude: milan.longitude,
      },
      stop("night", "night-45-14", "Lyon", "FR", 4),
      stop("end", "end", "Lisbon", "PT", 5),
    ];
    const withNight = { ...places, nights: [{ place: lyon, leg: 1 }] };
    const cities = routeListCities(stops, withNight, [0, 0, 0, 1, 1, 1]);
    expect(cities).toEqual([
      zagreb,
      { id: "town-1", name: "Ljubljana", country: "Slovenia", latitude: 45, longitude: 14 },
      { ...milan, day: 1 },
      { ...lyon, day: 1 },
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
});

describe("routeListDraft", () => {
  const places = { from: zagreb, vias: [], to: lisbon };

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

    it("starts a timed trip's list on the departure's date, past midnight on the next day", () => {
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
      expect(draft.name).toBe("Zagreb → Lisbon");
      expect(defaultListName({ from: zagreb, vias: [milan], to: lisbon })).toBe("Zagreb → Lisbon");
      expect(draft.start).toBe("2026-12-19");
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

    it("puts an untimed trip's places on their days of driving, with no first date", () => {
      const draft = routeListDraft(driven, places, dayTimeline(driven, [2]), null);
      expect(draft.start).toBeUndefined();
      expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 0, 1, 1]);
    });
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

  it("ends each day but the last at its last place in the list's order, never at the start or destination, and opens no route for one place", () => {
    const cities = [zagreb, milan, lyon, { ...madrid, day: 1 }, { ...lisbon, day: 2 }];
    const trip = routeOf(listRouteHref({ id: "l", name: "Trip", cities }, now));
    expect(trip.from?.name).toBe("Zagreb");
    expect(trip.to?.name).toBe("Lisbon");
    expect(trip.vias).toEqual([]);
    expect(names(trip.nights)).toEqual(["Lyon", "Madrid"]);
    expect(trip.nights.every((night) => night.leg === 0)).toBe(true);
    const outOfOrder = [
      zagreb,
      { ...milan, day: 1 },
      { ...lyon, day: 0 },
      { ...madrid, day: 1 },
      { ...lisbon, day: 2 },
    ];
    expect(names(listNights(outOfOrder))).toEqual(["Lyon", "Madrid"]);
    // Day 0 ends at the start; day 1 ends at the destination, which the last day reaches again.
    const atEnds = [
      zagreb,
      { ...milan, day: 1 },
      { ...lisbon, day: 1 },
      { ...lisbon, id: "x", day: 2 },
    ];
    expect(listNights(atEnds)).toEqual([]);
    expect(listRouteHref({ id: "l", name: "One", cities: [zagreb] }, now)).toBeNull();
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

  it("moves a first day or a saved departure past the forecast back to the last day it reaches at that hour", () => {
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
    // A saved departure past the forecast keeps its own time of day.
    const moved = savedDeparture("2027-02-01T06:00", now);
    expect(departureInWindow(moved, departureWindow(now))).toBe(true);
    expect(moved.slice(11)).toBe("06:00");
    expect(`${laterDate(moved.slice(0, 10), 1)}T06:00` > max).toBe(true);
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

    it("keeps an untimed trip untimed, opened again too, and no ticks when none are", () => {
      const route = listRouteOf(shown, null, [], places);
      expect(new URLSearchParams(route?.address).get("depart")).toBe("none");
      expect(route && "highlights" in route).toBe(false);
      const list = { id: "l", name: "Trip", ...places, ...(route ? { route } : {}) };
      expect(routeOf(listRouteHref(list, now)).timed).toBe(false);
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

    it("keeps a departure within the forecast, moving one whose time has gone to its next", () => {
      expect(savedDeparture("2026-12-21T08:00", now)).toBe("2026-12-21T08:00");
      expect(savedDeparture("2026-12-01T06:00", now)).toBe("2026-12-20T06:00");
      expect(savedDeparture("2026-12-01T22:00", now)).toBe("2026-12-19T22:00");
      // Earlier today, or before the next full hour: that time tomorrow.
      const evening = new Date(2026, 11, 19, 20, 0);
      expect(savedDeparture("2026-12-19T08:00", evening)).toBe("2026-12-20T08:00");
      expect(savedDeparture("2026-12-19T20:30", evening)).toBe("2026-12-20T20:30");
      expect(savedDeparture("2026-12-19T21:00", evening)).toBe("2026-12-19T21:00");
    });
  });

  describe("opening a list whose places are as saved", () => {
    it("gives back every setting and the weather it kept, leaving the ticks alone if it kept none", () => {
      const opening = listRouteOpening(saved(), now);
      expect(opening?.highlights).toEqual(["rain", "fog"]);
      expect(listRouteOpening({ id: "l", name: "Trip", cities }, now)?.highlights).toBeNull();
      const trip = routeOf(opening?.href ?? null);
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

    it("leaves on a new first day at the saved hour, moved into the forecast as a saved one is", () => {
      const moved = routeOf(listRouteHref({ ...saved(), start: "2026-12-22" }, now));
      expect(moved.route).toBe(0);
      expect(moved.depart).toBe("2026-12-22T08:00");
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
