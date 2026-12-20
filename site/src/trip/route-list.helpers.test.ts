import { afterEach, describe, expect, it, vi } from "vitest";
import { ListTooLongError, saveCityList } from "@/cities/city-lists";
import { MAX_LIST_CITIES } from "@/cities/list-validation";
import {
  calendarDays,
  defaultListName,
  routeListCities,
  routeListDraft,
} from "@/trip/route-list.helpers";
import type { Stop } from "@/trip/stops";
import { driveDays } from "@/trip/timeline";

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
  const places = { from: zagreb, via: milan, to: lisbon };

  it("lists the named stops in order, the trip's own places as themselves", () => {
    const stops = [
      stop("start", "start", "Zagreb", "HR", 0),
      stop("town", "town-1", "Ljubljana", "SI", 1),
      stop("mark", "km-200", "", "IT", 2),
      stop("via", "via", "Milan", "IT", 3),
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
      stop("via", "via", "Milan", "IT", 3),
      stop("town", "town-1", "Ljubljana", "SI", 5),
      stop("end", "end", "Zagreb", "HR", 6),
    ];
    const roundTrip = { from: zagreb, via: milan, to: zagreb };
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
    const withNight = { ...places, nights: [{ place: lyon, back: false }] };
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
  const places = { from: zagreb, via: null, to: lisbon };

  it("starts a timed trip's list on the departure's date, each place on its day", () => {
    // Leaving Sat 19 Dec 2026 10:00 in Zagreb.
    const timeline = driveDays(stops, []);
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
    const draft = routeListDraft(stops, places, driveDays(stops, []), null, "Europe/Zagreb");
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
    const draft = routeListDraft(slow, places, driveDays(slow, [0.5]), null);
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
    const draft = routeListDraft(long, places, driveDays(long, []), null);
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
    // A night at Bled, 7 h on (Sun 01:00 leaving Sat 18:00), as Graz at 9 h is past 8 h + 10%;
    // the next day leaves Bled Sun 18:00.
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
        driveDays(driven, [8]),
        Date.UTC(2026, 11, 19, 17),
        timeZone,
      );
      expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 1, 1, 2]);
    });

    it("puts an untimed trip's places on their days of driving", () => {
      const draft = routeListDraft(driven, places, driveDays(driven, [8]), null);
      expect(draft.cities.map((city) => city.day ?? 0)).toEqual([0, 0, 0, 1, 1]);
    });
  });
});

describe("defaultListName", () => {
  it("names the list from the start to the destination", () => {
    expect(defaultListName({ from: zagreb, via: milan, to: lisbon })).toBe("Zagreb → Lisbon");
  });
});
