import { afterEach, describe, expect, it, vi } from "vitest";
import { checked } from "@/cities/checked-list.fixture";
import { type CityStorage, DuplicateListNameError, loadSavedCityLists } from "@/cities/city-lists";
import { dropHeld, heldLists, holdList } from "@/cities/held-lists";

const KEY = "weather-saved-city-lists-held";
const lisbon = {
  id: "38.7-9.1",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.7,
  longitude: -9.1,
};
const trip = checked({ id: "trip", name: "Trip", cities: [lisbon] });
const other = checked({ id: "other", name: "Other", cities: [lisbon] });

function memoryStorage(): CityStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("held lists", () => {
  it("are kept per account, apart from this browser's own lists", () => {
    const storage = memoryStorage();
    expect(holdList(storage, "account-a", trip)).toEqual([trip]);
    holdList(storage, "account-b", other);
    expect(heldLists(storage, "account-a")).toEqual([trip]);
    expect(heldLists(storage, "account-b")).toEqual([other]);
    expect(heldLists(storage, "account-c")).toEqual([]);
    expect(loadSavedCityLists(storage)).toEqual([]);
  });

  it("refuse a name already held for the same account only", () => {
    const storage = memoryStorage();
    holdList(storage, "account-a", trip);
    const same = checked({ ...other, name: "TRIP" });
    expect(() => holdList(storage, "account-a", same)).toThrow(DuplicateListNameError);
    expect(holdList(storage, "account-b", same)).toEqual([same]);
  });

  it("are dropped one by one, an account with none left leaving the store", () => {
    const storage = memoryStorage();
    holdList(storage, "account-a", trip);
    holdList(storage, "account-a", other);
    holdList(storage, "account-b", trip);
    expect(dropHeld(storage, "account-a", "trip")).toEqual([other]);
    dropHeld(storage, "account-a", "other");
    expect(JSON.parse(storage.getItem(KEY) ?? "")).toEqual({ "account-b": [trip] });
  });

  it("set aside a stored value that can't be read and start again, so a save works", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem(KEY, "[]");
    expect(heldLists(storage, "account-a")).toEqual([]);
    expect(error).toHaveBeenCalledWith("held_lists_unreadable", { length: 2 });
    expect(storage.getItem(`${KEY}-unreadable`)).toBe("[]");
    expect(holdList(storage, "account-a", trip)).toEqual([trip]);
    storage.setItem(KEY, "{broken");
    expect(holdList(storage, "account-a", other)).toEqual([other]);
    // Only the latest unreadable value is kept.
    expect(storage.getItem(`${KEY}-unreadable`)).toBe("{broken");
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("still start again when the unreadable value can't be set aside", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem(KEY, "[]");
    const setItem = storage.setItem;
    storage.setItem = (key, value) => {
      if (key === `${KEY}-unreadable`) throw new DOMException("full", "QuotaExceededError");
      setItem(key, value);
    };
    expect(holdList(storage, "account-a", trip)).toEqual([trip]);
    expect(warn).toHaveBeenCalledWith("held_lists_not_set_aside", { error: "full" });
  });

  it("skip broken entries and ignore keys an object inherits", () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ "account-a": [{ id: 1 }, trip], "account-b": "x" }));
    expect(heldLists(storage, "account-a")).toEqual([trip]);
    expect(heldLists(storage, "account-b")).toEqual([]);
    expect(heldLists(storage, "toString")).toEqual([]);
  });
});

const route = {
  address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
  stamp: "abc",
};

describe("a held list's route settings", () => {
  it("are kept with it", () => {
    const storage = memoryStorage();
    const routed = checked({ id: "r", name: "Routed", cities: [lisbon], route });
    holdList(storage, "account-a", routed);
    expect(heldLists(storage, "account-a")).toEqual([routed]);
  });

  it("stay as stored on the lists a change leaves, when this version can't read them", () => {
    const storage = memoryStorage();
    const newer = { ...route, address: "" };
    const entry = { id: "r", name: "Routed", cities: [lisbon], route: newer };
    storage.setItem(KEY, JSON.stringify({ "account-a": [entry] }));
    expect(heldLists(storage, "account-a")).toEqual([
      { id: "r", name: "Routed", cities: [lisbon] },
    ]);
    holdList(storage, "account-a", trip);
    expect(JSON.parse(storage.getItem(KEY) ?? "{}")).toEqual({ "account-a": [entry, trip] });
  });

  it("set to null are stored as none", () => {
    const storage = memoryStorage();
    holdList(
      storage,
      "account-a",
      checked({ id: "r", name: "Routed", cities: [lisbon], route: null }),
    );
    expect(heldLists(storage, "account-a")).toEqual([
      { id: "r", name: "Routed", cities: [lisbon] },
    ]);
  });
});
