import { afterEach, describe, expect, it, vi } from "vitest";
import { createCitiesStore } from "@/cities/cities-store";
import type { CityStorage } from "@/cities/city-lists";

const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7, day: 2 };

function memoryStorage(): CityStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

const refusing: CityStorage = {
  getItem: () => null,
  setItem: () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("citiesStore", () => {
  it("loads what is stored once and gives the same trip until it changes", () => {
    const storage = memoryStorage();
    storage.items.set("weather-cities", JSON.stringify([lisbon]));
    const store = createCitiesStore(() => storage, null);
    const first = store.getSnapshot();
    expect(first).toEqual({ cities: [lisbon] });
    expect(store.getSnapshot()).toBe(first);
  });

  it("notifies this tab's listeners and stores the change", () => {
    const storage = memoryStorage();
    const store = createCitiesStore(() => storage, null);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set({ cities: [lisbon, oslo], start: "2026-12-25" });
    expect(listener).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toEqual({ cities: [lisbon, oslo], start: "2026-12-25" });
    expect(JSON.parse(storage.items.get("weather-cities") ?? "")).toEqual({
      cities: [lisbon, oslo],
      start: "2026-12-25",
    });
    expect(createCitiesStore(() => storage, null).getSnapshot()).toEqual({
      cities: [lisbon, oslo],
      start: "2026-12-25",
    });
    unsubscribe();
    store.set({ cities: [] });
    expect(listener).toHaveBeenCalledOnce();
  });

  it("keeps working when storage refuses the change or is blocked", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const storage of [() => refusing, () => null]) {
      const store = createCitiesStore(storage, null);
      const listener = vi.fn();
      store.subscribe(listener);
      store.set({ cities: [lisbon] });
      expect(listener).toHaveBeenCalledOnce();
      expect(store.getSnapshot()).toEqual({ cities: [lisbon] });
    }
  });

  it("takes another tab's change, and keeps the same trip when the stored text is the same", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = createCitiesStore(() => storage, events);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ cities: [lisbon] });
    const mine = store.getSnapshot();

    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toBe(mine);
    expect(listener).toHaveBeenCalledOnce();

    storage.items.set("weather-cities", JSON.stringify({ cities: [oslo], start: "2026-12-25" }));
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toEqual({ cities: [oslo], start: "2026-12-25" });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("keeps the list the trip came from, stored and from another tab", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const list = { id: "trip", stamp: "abc" };
    const store = createCitiesStore(() => storage, events);
    store.subscribe(() => {});
    store.set({ cities: [lisbon], list });
    expect(JSON.parse(storage.items.get("weather-cities") ?? "")).toEqual({
      cities: [lisbon],
      list,
    });
    expect(createCitiesStore(() => storage, null).getSnapshot()).toEqual({
      cities: [lisbon],
      list,
    });

    const other = { id: "other", stamp: "def" };
    storage.items.set(
      "weather-cities",
      JSON.stringify({ cities: [oslo], start: "2026-12-25", list: other }),
    );
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toEqual({ cities: [oslo], start: "2026-12-25", list: other });
  });

  it("keeps a change storage refused when another key changes", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
    const events = new EventTarget();
    const store = createCitiesStore(() => storage, events);
    store.subscribe(() => {});
    store.set({ cities: [lisbon] });
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toEqual({ cities: [lisbon] });
  });

  it("keeps a change storage refused before anything was read, over the older stored trip", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.items.set("weather-cities", JSON.stringify([oslo]));
    storage.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
    const events = new EventTarget();
    const store = createCitiesStore(() => storage, events);
    store.set({ cities: [lisbon] });
    store.subscribe(() => {});
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toEqual({ cities: [lisbon] });
  });

  it("drops a stored first day once no place has a day of its own", () => {
    const storage = memoryStorage();
    storage.items.set("weather-cities", JSON.stringify({ cities: [lisbon], start: "2026-12-25" }));
    expect(createCitiesStore(() => storage, null).getSnapshot()).toEqual({ cities: [lisbon] });
  });

  it("serves one constant empty trip to the server", () => {
    const store = createCitiesStore(() => null, null);
    expect(store.getServerSnapshot()).toBe(store.getServerSnapshot());
    expect(store.getServerSnapshot()).toEqual({ cities: [] });
  });
});
