import { describe, expect, it } from "vitest";
import {
  listStamp,
  loadedTrip,
  placesStamp,
  steppedTrip,
  tripOf,
  tripSavedAs,
  tripStart,
  tripWithCities,
  tripWithDay,
  tripWithoutDays,
} from "@/cities/working-trip";

const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const list = { id: "l", name: "Trip", cities: [lisbon, { ...oslo, day: 2 }], start: "2026-12-25" };

// The forecast's days from Sat 2026-12-19: up to 2027-01-03.
const reachable = Array.from({ length: 16 }, (_, day) =>
  new Date(Date.UTC(2026, 11, 19 + day)).toISOString().slice(0, 10),
);

describe("working trip", () => {
  const compare = (shown: string) => ({ shown, compare: true });
  const city = (shown: string) => ({ shown, compare: false });

  it("keeps a loaded list's first day on another view, whatever day it shows", () => {
    // Loaded on Compare, then reordered and updated from the single-city view, which shows today.
    const trip = loadedTrip(list, reachable);
    expect(tripStart(trip, city("2026-12-19"))).toBe("2026-12-25");
    const reordered = tripWithCities(trip, trip.cities.toReversed(), city("2026-12-19"));
    expect(reordered.start).toBe("2026-12-25");
    expect(tripStart({ cities: reordered.cities }, city("2026-12-19"))).toBeUndefined();
  });

  it("starts a trip with days on the day the comparison shows, so rows and the saved day agree", () => {
    const trip = loadedTrip(list, reachable);
    expect(tripStart(trip, compare("2026-12-25"))).toBe("2026-12-25");
    // Started 2026-12-01, now past: the comparison shows the trip from today.
    expect(tripStart({ ...trip, start: "2026-12-01" }, compare("2026-12-19"))).toBe("2026-12-19");
    expect(tripStart({ ...trip, start: "2026-12-01" }, city("2026-12-19"))).toBe("2026-12-01");
    // Opened by a ?date=2026-12-21 link: every change on Compare moves the trip to that day.
    const linked = compare("2026-12-21");
    expect(tripWithDay(trip, "a", 1, "2026-12-21").start).toBe("2026-12-21");
    expect(tripWithCities(trip, trip.cities.toReversed(), linked).start).toBe("2026-12-21");
    expect(tripWithCities(trip, [...trip.cities, lisbon], linked).start).toBe("2026-12-21");
  });

  it("drops the first day with the last day", () => {
    const plain = { cities: [lisbon, oslo] };
    expect(tripStart(plain, compare("2026-12-19"))).toBeUndefined();
    expect(tripStart(plain, city("2026-12-19"))).toBeUndefined();
    const trip = tripWithDay(plain, "b", 1, "2026-12-20");
    expect(trip).toEqual({ cities: [lisbon, { ...oslo, day: 1 }], start: "2026-12-20" });
    expect(tripWithDay(trip, "b", 0, "2026-12-20")).toEqual({ cities: [lisbon, oslo] });
    expect(tripWithoutDays(trip)).toEqual({ cities: [lisbon, oslo] });
    expect(tripWithCities(trip, [lisbon], compare("2026-12-20"))).toEqual({ cities: [lisbon] });
  });

  it("opens a trip on a day the comparison can show: a past one today, a far one on its last", () => {
    expect(loadedTrip({ ...list, start: "2026-12-01" }, reachable).start).toBe("2026-12-19");
    expect(loadedTrip({ ...list, start: "2027-02-01" }, reachable).start).toBe("2027-01-03");
    expect(loadedTrip({ ...list, start: "2027-01-03" }, reachable).start).toBe("2027-01-03");
  });

  it("opens a list without days on no first day, whatever it was saved with", () => {
    expect(loadedTrip({ ...list, cities: [lisbon, oslo] }, reachable)).toEqual({
      cities: [lisbon, oslo],
    });
  });

  it("moves the trip with the comparison's day only when it has days", () => {
    const trip = loadedTrip(list, reachable);
    expect(steppedTrip(trip, "2026-12-26").start).toBe("2026-12-26");
    expect(steppedTrip(trip, "2026-12-25")).toBe(trip);
    const plain = { cities: [lisbon] };
    expect(steppedTrip(plain, "2026-12-26")).toBe(plain);
  });
});

describe("the list the trip came from", () => {
  const from = { id: "l", stamp: "abc" };
  const trip = { cities: list.cities, start: "2026-12-25", list: from };
  const shown = { shown: "2026-12-21", compare: true };

  it("is kept by every change to the trip", () => {
    expect(tripWithCities(trip, [...trip.cities, { ...lisbon, id: "c" }], shown).list).toBe(from);
    expect(tripWithCities(trip, [lisbon], shown).list).toBe(from);
    expect(tripWithCities(trip, trip.cities.toReversed(), shown).list).toBe(from);
    expect(tripWithDay(trip, "a", 1, "2026-12-21").list).toBe(from);
    expect(tripWithoutDays(trip).list).toBe(from);
    expect(steppedTrip(trip, "2026-12-26").list).toBe(from);
  });

  it("is dropped with the last city", () => {
    expect(tripWithCities(trip, [], shown)).toEqual({ cities: [] });
    expect(tripOf([], undefined, from)).toEqual({ cities: [] });
  });
});

describe("listStamp", () => {
  it("is the same for the same content, its fields in any order, day 0 or none, any name", () => {
    const reordered = {
      start: list.start,
      cities: [
        { longitude: -9.1, latitude: 38.7, country: "Portugal", name: "Lisbon", id: "a", day: 0 },
        list.cities[1] ?? lisbon,
      ],
    };
    expect(listStamp(reordered)).toBe(listStamp(list));
    const renamed = { ...list, name: "Renamed" };
    expect(listStamp(renamed)).toBe(listStamp(list));
  });

  it("differs for a changed place or first day", () => {
    expect(listStamp({ ...list, cities: [lisbon] })).not.toBe(listStamp(list));
    expect(listStamp({ ...list, start: "2026-12-26" })).not.toBe(listStamp(list));
  });
});

describe("tripSavedAs", () => {
  const saved = { ...list, id: "new" };
  const stamp = { id: "new", stamp: listStamp(saved), tiedStart: "2026-12-25" };

  it("ties a trip whose cities are the list's to it", () => {
    expect(tripSavedAs({ cities: list.cities, start: "2026-12-25" }, saved)).toEqual({
      cities: list.cities,
      start: "2026-12-25",
      list: stamp,
    });
  });

  it("keeps a start stepped meanwhile, tied to the start it was saved from", () => {
    const stepped = tripSavedAs({ cities: list.cities, start: "2026-12-27" }, saved, "2026-12-20");
    expect(stepped?.start).toBe("2026-12-27");
    expect(stepped?.list).toEqual({ ...stamp, tiedStart: "2026-12-20" });
  });

  it("takes the list's first day for a trip with days and none", () => {
    expect(tripSavedAs({ cities: list.cities }, saved)?.start).toBe("2026-12-25");
  });

  it("is null when the cities changed meanwhile", () => {
    expect(tripSavedAs({ cities: [lisbon] }, saved)).toBeNull();
  });
});

const route = {
  address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
  stamp: "abc",
  highlights: ["rain" as const],
};

describe("stamps and route settings", () => {
  it("keep a list's stamp without settings as it always was", () => {
    expect(listStamp(list)).toBe("1sc85yo");
  });

  it("stamp a list's places apart from its settings", () => {
    const routed = { ...list, route };
    expect(placesStamp(routed)).toBe(listStamp(list));
    expect(listStamp(routed)).not.toBe(listStamp(list));
    expect(placesStamp({ ...list, start: "2026-12-26" })).not.toBe(placesStamp(list));
  });
});
