import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addCity,
  clearDays,
  DuplicateListNameError,
  deleteCityList,
  hasDays,
  InvalidListError,
  ListTooLongError,
  loadSavedCityLists,
  moveCity,
  recallCityList,
  removeCity,
  reverseCities,
  SavedListsUnreadableError,
  saveCityList,
  setCityDay,
  storedTrip,
} from "@/cities/city-lists";
import type { ListCity } from "@/cities/list-validation";
import { MAX_LIST_CITIES } from "@/cities/list-validation";
import { updateDraft } from "@/cities/saved-lists.helpers";
import type { KeyStorage } from "@/shared/page-storage";
import type { City } from "@/weather/types";

const cities: City[] = ["London", "Paris", "Rome"].map((name, i) => ({
  id: String(i),
  name,
  country: "",
  latitude: i,
  longitude: i,
}));
const [london, paris, rome] = cities as [City, City, City];

afterEach(() => {
  vi.restoreAllMocks();
});

function memoryStorage(): KeyStorage & { items: Map<string, string>; full: boolean } {
  const items = new Map<string, string>();
  return {
    items,
    full: false,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw new Error("Full");
      items.set(key, value);
    },
    removeItem: (key) => void items.delete(key),
  };
}

describe("city order", () => {
  it("reverses cities without changing the original list or city details", () => {
    expect(reverseCities(cities)).toEqual([rome, paris, london]);
    expect(cities.map((city) => city.name)).toEqual(["London", "Paris", "Rome"]);
  });

  it("restores the outbound order when reversed twice", () => {
    expect(reverseCities(reverseCities(cities))).toEqual(cities);
  });

  it("moves a city to another's place, either way", () => {
    expect(moveCity(cities, "0", "2")).toEqual([paris, rome, london]);
    expect(moveCity(cities, "2", "0")).toEqual([rome, london, paris]);
    expect(moveCity(cities, "0", "missing")).toBe(cities);
  });

  it("adds a city once and removes it", () => {
    expect(addCity([london], paris)).toEqual([london, paris]);
    expect(addCity([london], { ...london })).toEqual([london]);
    expect(removeCity(cities, "1")).toEqual([london, rome]);
  });
});

describe("days", () => {
  const trip: ListCity[] = [london, { ...paris, day: 1 }, { ...rome, day: 3 }];

  it("sets a place's day, keeping day 0 as no day", () => {
    const set = setCityDay(cities, "1", 2);
    expect(set[1]).toEqual({ ...paris, day: 2 });
    expect(setCityDay(set, "1", 0)[1]).toEqual(paris);
    expect(setCityDay(cities, "1", 100)).toBe(cities);
    expect(setCityDay(cities, "1", 1.5)).toBe(cities);
  });

  it("clears every day", () => {
    expect(hasDays(trip)).toBe(true);
    expect(clearDays(trip)).toEqual(cities);
    expect(hasDays(clearDays(trip))).toBe(false);
    expect(clearDays(cities)).toBe(cities);
  });

  it("mirrors days when reversing, so the return trip starts on day 0", () => {
    expect(reverseCities(trip)).toEqual([rome, { ...paris, day: 2 }, { ...london, day: 3 }]);
    expect(reverseCities(reverseCities(trip))).toEqual(trip);
  });

  it("keeps days through moving, adding and removing", () => {
    expect(moveCity(trip, "2", "0")[0]).toEqual({ ...rome, day: 3 });
    expect(removeCity(trip, "0")).toEqual([
      { ...paris, day: 1 },
      { ...rome, day: 3 },
    ]);
  });
});

describe("current cities", () => {
  it("round-trips and drops anything unreadable", () => {
    const trip = { cities, start: "2026-12-25" };
    expect(storedTrip(JSON.stringify(trip))).toEqual(trip);
    expect(storedTrip(JSON.stringify({ cities, start: "2026-02-30" }))).toEqual({ cities });
    expect(storedTrip(JSON.stringify({ cities: [london, { name: "No id" }] }))).toEqual({
      cities: [london],
    });
    expect(storedTrip(null)).toEqual({ cities: [] });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(storedTrip("not json")).toEqual({ cities: [] });
    expect(storedTrip(JSON.stringify({ start: "2026-12-25" }))).toEqual({ cities: [] });
  });

  it("reads the list the trip came from only with a list id and a stamp", () => {
    const list = { id: "trip", stamp: "abc" };
    expect(storedTrip(JSON.stringify({ cities: [london], list }))).toEqual({
      cities: [london],
      list,
    });
    expect(
      storedTrip(JSON.stringify({ cities: [london], list: { id: "", stamp: "abc" } })),
    ).toEqual({
      cities: [london],
    });
    expect(storedTrip(JSON.stringify({ cities: [london], list: { id: "trip" } }))).toEqual({
      cities: [london],
    });
    expect(storedTrip(JSON.stringify({ cities: [london] }))).toEqual({ cities: [london] });
    const tied = { ...list, tiedStart: "2026-12-25" };
    expect(storedTrip(JSON.stringify({ cities: [london], list: tied }))).toEqual({
      cities: [london],
      list: tied,
    });
    expect(
      storedTrip(JSON.stringify({ cities: [london], list: { ...list, tiedStart: "soon" } })),
    ).toEqual({ cities: [london], list });
  });

  it("drops a city whose coordinates can't be a place on Earth", () => {
    const stored = [
      london,
      { ...paris, latitude: 95 },
      { ...paris, longitude: -181 },
      { ...rome, latitude: "1" },
    ];
    expect(storedTrip(JSON.stringify(stored))).toEqual({ cities: [london] });
  });

  it("reads the bare list of cities earlier versions stored", () => {
    expect(storedTrip(JSON.stringify(cities))).toEqual({ cities });
  });

  it("keeps days and drops one that can't be a day, not its city", () => {
    const stored = [
      { ...london, day: 2 },
      { ...paris, day: 100 },
      { ...rome, day: "3" },
      { ...rome, id: "4", day: -1 },
      { ...rome, id: "5", day: 0 },
    ];
    expect(storedTrip(JSON.stringify(stored)).cities).toEqual([
      { ...london, day: 2 },
      paris,
      rome,
      { ...rome, id: "4" },
      { ...rome, id: "5" },
    ]);
  });
});

describe("saved lists", () => {
  let storage: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it("stores multiple named lists and recalls their exact city order later", () => {
    saveCityList(storage, { name: "Outbound", cities });
    saveCityList(storage, { name: "Return", cities: reverseCities(cities) });
    const saved = loadSavedCityLists(storage) ?? [];
    expect(saved.map((list) => list.name)).toEqual(["Outbound", "Return"]);
    expect(saved[0] && recallCityList(saved[0])).toEqual(cities);
    expect(saved[1] && recallCityList(saved[1])).toEqual([rome, paris, london]);
  });

  it("keeps saved lists unchanged when recalled cities are changed", () => {
    const [saved] = saveCityList(storage, { name: "Trip", cities });
    if (!saved) throw new Error("not saved");
    const recalled = recallCityList(saved);
    if (recalled[0]) recalled[0].name = "Changed";
    recalled.reverse();
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(cities);
    expect(saved.cities).toEqual(cities);
  });

  it("updates only the chosen list and can delete it without deleting another", () => {
    const [first] = saveCityList(storage, { name: "Trip", cities });
    if (!first) throw new Error("not saved");
    saveCityList(storage, { name: "Other", cities: [london] });
    saveCityList(storage, { name: "Trip", cities: reverseCities(cities) }, first.id);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(reverseCities(cities));
    expect(deleteCityList(storage, first.id).map((list) => list.name)).toEqual(["Other"]);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual([london]);
  });

  it("rejects empty lists and duplicate names without overwriting a saved trip", () => {
    saveCityList(storage, { name: "Trip", cities });
    expect(() => saveCityList(storage, { name: "trip", cities: reverseCities(cities) })).toThrow(
      DuplicateListNameError,
    );
    expect(() => saveCityList(storage, { name: "Empty", cities: [] })).toThrow(InvalidListError);
    expect(() => saveCityList(storage, { name: "  ", cities })).toThrow(InvalidListError);
    expect(() => saveCityList(storage, { name: "x".repeat(81), cities })).toThrow(InvalidListError);
    expect(loadSavedCityLists(storage)).toHaveLength(1);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(cities);
  });

  it("refuses a new list named as another with accents written composed or decomposed", () => {
    saveCityList(storage, { name: "Zürich", cities });
    expect(() => saveCityList(storage, { name: "ZU\u0308RICH", cities })).toThrow(
      DuplicateListNameError,
    );
  });

  it("still updates two older lists named alike except for composed or decomposed accents", () => {
    const composed = { id: "a", name: "Café", cities };
    const decomposed = { id: "b", name: "Cafe\u0301", cities };
    storage.items.set("weather-saved-city-lists", JSON.stringify([composed, decomposed]));
    saveCityList(storage, { name: decomposed.name, cities: [rome] }, "b");
    saveCityList(storage, { name: "Café", cities: [paris] }, "b");
    saveCityList(storage, { name: composed.name, cities: [london] }, "a");
    expect(loadSavedCityLists(storage)?.map((list) => [list.name, list.cities])).toEqual([
      ["Café", [london]],
      ["Café", [paris]],
    ]);
  });

  it("refuses an update taking another list's name, as before", () => {
    saveCityList(storage, { name: "Trip", cities }, "a");
    saveCityList(storage, { name: "Other", cities }, "b");
    expect(() => saveCityList(storage, { name: "TRIP", cities }, "b")).toThrow(
      DuplicateListNameError,
    );
    expect(loadSavedCityLists(storage)?.map((list) => list.name)).toEqual(["Trip", "Other"]);
  });

  it("keeps each place's day and the list's first day", () => {
    const trip: ListCity[] = [london, { ...paris, day: 2 }];
    saveCityList(storage, { name: "Trip", cities: trip, start: "2026-12-19" });
    const [saved] = loadSavedCityLists(storage) ?? [];
    expect(saved?.start).toBe("2026-12-19");
    expect(saved && recallCityList(saved)).toEqual(trip);
    expect(() => saveCityList(storage, { name: "Bad", cities: trip, start: "2026-02-30" })).toThrow(
      InvalidListError,
    );
  });

  it("reads a list with a bad first day or day, dropping only those", () => {
    const stored = {
      id: "a",
      name: "Trip",
      cities: [
        { ...london, day: 1.5 },
        { ...paris, day: 4 },
      ],
      start: "19/12/2026",
    };
    storage.items.set("weather-saved-city-lists", JSON.stringify([stored]));
    expect(loadSavedCityLists(storage)).toEqual([
      { id: "a", name: "Trip", cities: [london, { ...paris, day: 4 }] },
    ]);
  });

  it(`refuses a new list of more than ${MAX_LIST_CITIES} places, writing nothing`, () => {
    const places = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...london, id: String(index) }));
    saveCityList(storage, { name: "Full", cities: places(MAX_LIST_CITIES) });
    expect(() =>
      saveCityList(storage, { name: "Long", cities: places(MAX_LIST_CITIES + 1) }),
    ).toThrow(ListTooLongError);
    const withBadPlace = places(MAX_LIST_CITIES + 1).with(0, { ...london, name: "London\0" });
    expect(() => saveCityList(storage, { name: "Bad", cities: withBadPlace })).toThrow(
      ListTooLongError,
    );
    expect(loadSavedCityLists(storage)?.map((list) => list.name)).toEqual(["Full"]);
  });

  it("still reads and deletes a list stored before the limits, past them", () => {
    const old = {
      id: "old",
      name: "Old",
      cities: Array.from({ length: MAX_LIST_CITIES + 1 }, (_, index) => ({
        ...london,
        id: `${index}`,
      })),
    };
    storage.items.set("weather-saved-city-lists", JSON.stringify([old]));
    expect(loadSavedCityLists(storage)).toEqual([old]);
    expect(deleteCityList(storage, "old")).toEqual([]);
  });

  it("trims names", () => {
    expect(saveCityList(storage, { name: "  Trip  ", cities })[0]?.name).toBe("Trip");
  });

  it("skips an unreadable list, warning once for it, and keeps the others when saving", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [trip] = saveCityList(storage, { name: "Trip", cities });
    const broken = { id: "broken", name: "", cities: [] };
    storage.items.set("weather-saved-city-lists", JSON.stringify([trip, broken]));
    expect(loadSavedCityLists(storage)).toEqual([trip]);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("saved_list_invalid", { index: 1 });
    saveCityList(storage, { name: "Other", cities: [london] });
    expect(loadSavedCityLists(storage)?.map((list) => list.name)).toEqual(["Trip", "Other"]);
  });

  it("writes an unreadable list back unchanged when another is saved or deleted", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [trip] = saveCityList(storage, { name: "Trip", cities });
    if (!trip) throw new Error("not saved");
    const broken = { id: "broken", name: "", cities: [] };
    const noId = { name: "No id" };
    storage.items.set("weather-saved-city-lists", JSON.stringify([broken, trip, noId]));
    const stored = () => JSON.parse(storage.items.get("weather-saved-city-lists") ?? "[]");

    const [other] = saveCityList(storage, { name: "Other", cities: [london] }).slice(-1);
    saveCityList(storage, { name: "Trip", cities: [rome] }, trip.id);
    expect(stored()).toEqual([broken, { ...trip, cities: [rome] }, noId, other]);

    expect(deleteCityList(storage, trip.id)).toEqual([other]);
    expect(stored()).toEqual([broken, noId, other]);
  });

  it("never writes over stored lists it can't parse", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    storage.items.set("weather-saved-city-lists", "invalid");
    expect(loadSavedCityLists(storage)).toBeNull();
    expect(warn).toHaveBeenCalledWith("stored_value_unreadable", {
      key: "weather-saved-city-lists",
    });
    expect(() => saveCityList(storage, { name: "Trip", cities })).toThrow(
      SavedListsUnreadableError,
    );
    expect(() => deleteCityList(storage, "any")).toThrow(SavedListsUnreadableError);
    storage.items.set("weather-saved-city-lists", "{}");
    expect(loadSavedCityLists(storage)).toBeNull();
    expect(() => saveCityList(storage, { name: "Trip", cities })).toThrow(
      SavedListsUnreadableError,
    );
    expect(storage.items.get("weather-saved-city-lists")).toBe("{}");
  });

  it("reports storage failures", () => {
    storage.full = true;
    expect(() => saveCityList(storage, { name: "Trip", cities })).toThrow("Full");
  });
});

const route = {
  address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
  stamp: "abc",
  highlights: ["rain" as const],
};

describe("a saved list's route settings", () => {
  let storage: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it("are stored with the list and read back", () => {
    saveCityList(storage, { name: "Trip", cities, route }, "t");
    expect(loadSavedCityLists(storage)?.[0]?.route).toEqual(route);
  });

  it("stay through an update built by updateDraft", () => {
    const [saved] = saveCityList(storage, { name: "Trip", cities, route }, "t");
    if (!saved) throw new Error("not saved");
    saveCityList(storage, updateDraft(saved, reverseCities(cities)), "t");
    expect(loadSavedCityLists(storage)?.[0]).toMatchObject({
      cities: reverseCities(cities),
      route,
    });
  });

  it("stay through an update that doesn't mention them, or sets them to undefined", () => {
    saveCityList(storage, { name: "Trip", cities, route }, "t");
    saveCityList(storage, { name: "Trip", cities: [london] }, "t");
    expect(loadSavedCityLists(storage)?.[0]?.route).toEqual(route);
    saveCityList(storage, { name: "Trip", cities: [london], route: undefined }, "t");
    expect(loadSavedCityLists(storage)?.[0]?.route).toEqual(route);
  });

  it("stay as stored through an update that doesn't mention them, when this version can't read them", () => {
    const newer = { ...route, address: "", from: "a newer version" };
    const entry = { id: "t", name: "Trip", cities, route: newer };
    storage.setItem("weather-saved-city-lists", JSON.stringify([entry]));
    expect(loadSavedCityLists(storage)?.[0]?.route).toBeUndefined();
    const [list] = saveCityList(storage, { name: "Trip", cities: [london] }, "t");
    expect(list && "route" in list).toBe(false);
    const stored = JSON.parse(storage.items.get("weather-saved-city-lists") ?? "[]");
    expect(stored).toEqual([{ id: "t", name: "Trip", cities: [london], route: newer }]);
  });

  it("are cleared by null, leaving no key behind", () => {
    saveCityList(storage, { name: "Trip", cities, route }, "t");
    const [list] = saveCityList(storage, { name: "Trip", cities, route: null }, "t");
    expect(list && "route" in list).toBe(false);
    expect(storage.items.get("weather-saved-city-lists")).not.toContain("route");
    expect(loadSavedCityLists(storage)?.[0]?.route).toBeUndefined();
  });
});
