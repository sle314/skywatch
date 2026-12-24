import { afterEach, describe, expect, it, vi } from "vitest";
import { listStamp } from "@/cities/working-trip";
import { keptQueryOf } from "@/trip/draft-sync.helpers";
import { keepTieFor, loadTie, retie, saveTie, tieHolds, tieTo } from "@/trip/route-list-tie";
import { holdUnsearched, type TripStorage } from "@/trip/trip-storage";

const KEY = "weather-trip-list";
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const list = { id: "l", name: "Trip", cities: [lisbon], start: "2026-12-21" };
const ends = "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13";
const throughOslo = `${ends.split("&")[0]}&via=Oslo%2CNorway%2C59.91%2C10.75&${ends.split("&")[1]}`;

function memoryStorage(): TripStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the route's tie to its list", () => {
  it("ties to the list as it is, the ticks in their order", () => {
    expect(tieTo(list, "2026-12-21", ["fog", "rain"], `${ends}&drive=4`)).toEqual({
      id: "l",
      stamp: listStamp(list),
      openedStart: "2026-12-21",
      openedTicks: ["rain", "fog"],
      places: ends,
      opened: true,
    });
  });

  it("is kept in the tab and forgotten for null", () => {
    const storage = memoryStorage();
    const tie = tieTo(list, null, [], null);
    saveTie(storage, tie);
    expect(loadTie(storage)).toEqual(tie);
    saveTie(storage, null);
    expect(loadTie(storage)).toBeNull();
    expect(loadTie(null)).toBeNull();
  });

  it("drops a value it can't read", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    for (const text of [
      "not json",
      JSON.stringify({ id: "l", stamp: "x", openedStart: "someday", openedTicks: [] }),
      JSON.stringify({ id: "l", stamp: "x", openedStart: null, openedTicks: ["lava"] }),
      JSON.stringify({ id: "", stamp: "x", openedStart: null, openedTicks: [], places: "" }),
      JSON.stringify({ id: "l", stamp: "x", openedStart: null, openedTicks: [] }),
      JSON.stringify({ id: "l", stamp: "x", openedStart: null, openedTicks: [], places: "" }),
    ]) {
      storage.items.set(KEY, text);
      expect(loadTie(storage)).toBeNull();
    }
  });

  it("carries on when the browser refuses to keep it", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const refusing: TripStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {},
    };
    saveTie(refusing, tieTo(list, null, [], null));
    expect(console.warn).toHaveBeenCalledWith("route_list_tie_save_failed", { error: "full" });
  });
});

describe("the tie on opening the route view", () => {
  const tie = tieTo(list, null, [], `${ends}&drive=4`);

  it("holds on the places tied, those the tab keeps, or an address naming none", () => {
    expect(tieHolds(tie, `${ends}&drive=8`, null)).toBe(true);
    expect(tieHolds(tie, throughOslo, throughOslo)).toBe(true);
    expect(tieHolds(tie, null, null)).toBe(true);
  });

  it("is forgotten on other places a link or Back opened", () => {
    const storage = memoryStorage();
    saveTie(storage, tie);
    keepTieFor(storage, `${ends}&drive=8`);
    expect(loadTie(storage)).toEqual(tie);
    storage.items.set("weather-trip", ends);
    keepTieFor(storage, throughOslo);
    expect(loadTie(storage)).toBeNull();
  });
});

describe("the tie when the account's draft replaces the trip", () => {
  it("holds for the same places, and is forgotten for others, places waiting for Find routes too", () => {
    const storage = memoryStorage();
    const tie = tieTo(list, null, [], ends);
    saveTie(storage, tie);
    storage.items.set("weather-trip", ends);
    keepTieFor(storage, keptQueryOf(holdUnsearched(`${ends}&drive=8`, () => false)));
    expect(loadTie(storage)).toEqual(tie);
    keepTieFor(storage, keptQueryOf(holdUnsearched(throughOslo, () => false)));
    expect(loadTie(storage)).toBeNull();
  });
});

describe("the tie when another tab changes the ticks", () => {
  it("takes them as the ticks it opened with, and keeps no tie it hasn't", () => {
    const storage = memoryStorage();
    retie(storage, ["rain"]);
    expect(loadTie(storage)).toBeNull();
    const tie = tieTo(list, null, ["rain"], ends);
    saveTie(storage, tie);
    retie(storage, ["fog", "rain"]);
    expect(loadTie(storage)).toEqual({ ...tie, openedTicks: ["rain", "fog"] });
  });
});
