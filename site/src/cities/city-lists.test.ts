import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addCity,
  type CityStorage,
  DuplicateListNameError,
  deleteCityList,
  loadCities,
  loadSavedCityLists,
  moveCity,
  recallCityList,
  removeCity,
  reverseCities,
  SavedListsUnreadableError,
  saveCities,
  saveCityList,
} from "@/cities/city-lists";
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

function memoryStorage(): CityStorage & { items: Map<string, string>; full: boolean } {
  const items = new Map<string, string>();
  return {
    items,
    full: false,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw new Error("Full");
      items.set(key, value);
    },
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

describe("current cities", () => {
  it("round-trips and drops anything unreadable", () => {
    const storage = memoryStorage();
    saveCities(storage, cities);
    expect(loadCities(storage)).toEqual(cities);
    storage.items.set("weather-cities", JSON.stringify([london, { name: "No id" }]));
    expect(loadCities(storage)).toEqual([london]);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    storage.items.set("weather-cities", "not json");
    expect(loadCities(storage)).toEqual([]);
  });
});

describe("saved lists", () => {
  let storage: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it("stores multiple named lists and recalls their exact city order later", () => {
    saveCityList(storage, "Outbound", cities);
    saveCityList(storage, "Return", reverseCities(cities));
    const saved = loadSavedCityLists(storage) ?? [];
    expect(saved.map((list) => list.name)).toEqual(["Outbound", "Return"]);
    expect(saved[0] && recallCityList(saved[0])).toEqual(cities);
    expect(saved[1] && recallCityList(saved[1])).toEqual([rome, paris, london]);
  });

  it("keeps saved lists unchanged when recalled cities are changed", () => {
    const [saved] = saveCityList(storage, "Trip", cities);
    if (!saved) throw new Error("not saved");
    const recalled = recallCityList(saved);
    if (recalled[0]) recalled[0].name = "Changed";
    recalled.reverse();
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(cities);
    expect(saved.cities).toEqual(cities);
  });

  it("updates only the chosen list and can delete it without deleting another", () => {
    const [first] = saveCityList(storage, "Trip", cities);
    if (!first) throw new Error("not saved");
    saveCityList(storage, "Other", [london]);
    saveCityList(storage, "Trip", reverseCities(cities), first.id);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(reverseCities(cities));
    expect(deleteCityList(storage, first.id).map((list) => list.name)).toEqual(["Other"]);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual([london]);
  });

  it("rejects empty lists and duplicate names without overwriting a saved trip", () => {
    saveCityList(storage, "Trip", cities);
    expect(() => saveCityList(storage, "trip", reverseCities(cities))).toThrow(
      DuplicateListNameError,
    );
    expect(() => saveCityList(storage, "Empty", [])).toThrow();
    expect(() => saveCityList(storage, "  ", cities)).toThrow();
    expect(() => saveCityList(storage, "x".repeat(81), cities)).toThrow();
    expect(loadSavedCityLists(storage)).toHaveLength(1);
    expect(loadSavedCityLists(storage)?.[0]?.cities).toEqual(cities);
  });

  it("trims names", () => {
    expect(saveCityList(storage, "  Trip  ", cities)[0]?.name).toBe("Trip");
  });

  it("skips an unreadable list, warning once for it, and keeps the others when saving", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [trip] = saveCityList(storage, "Trip", cities);
    const broken = { id: "broken", name: "", cities: [] };
    storage.items.set("weather-saved-city-lists", JSON.stringify([trip, broken]));
    expect(loadSavedCityLists(storage)).toEqual([trip]);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("saved_list_invalid", { index: 1 });
    saveCityList(storage, "Other", [london]);
    expect(loadSavedCityLists(storage)?.map((list) => list.name)).toEqual(["Trip", "Other"]);
  });

  it("writes an unreadable list back unchanged when another is saved or deleted", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [trip] = saveCityList(storage, "Trip", cities);
    if (!trip) throw new Error("not saved");
    const broken = { id: "broken", name: "", cities: [] };
    const noId = { name: "No id" };
    storage.items.set("weather-saved-city-lists", JSON.stringify([broken, trip, noId]));
    const stored = () => JSON.parse(storage.items.get("weather-saved-city-lists") ?? "[]");

    const [other] = saveCityList(storage, "Other", [london]).slice(-1);
    saveCityList(storage, "Trip", [rome], trip.id);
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
    expect(() => saveCityList(storage, "Trip", cities)).toThrow(SavedListsUnreadableError);
    expect(() => deleteCityList(storage, "any")).toThrow(SavedListsUnreadableError);
    storage.items.set("weather-saved-city-lists", "{}");
    expect(loadSavedCityLists(storage)).toBeNull();
    expect(() => saveCityList(storage, "Trip", cities)).toThrow(SavedListsUnreadableError);
    expect(storage.items.get("weather-saved-city-lists")).toBe("{}");
  });

  it("reports storage failures", () => {
    storage.full = true;
    expect(() => saveCityList(storage, "Trip", cities)).toThrow("Full");
  });
});
