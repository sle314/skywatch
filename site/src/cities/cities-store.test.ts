import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "@/shared/storage.fixture";

const KEY = "weather-cities";
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7, day: 2 };

async function loadCities(storage: object) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return (await import("@/cities/cities-store")).citiesStore;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("citiesStore", () => {
  it("keeps the trip with its first day and list, read back on the next page", async () => {
    const storage = memoryStorage();
    const trip = { cities: [lisbon, oslo], start: "2026-12-25", list: { id: "trip", stamp: "a" } };
    (await loadCities(storage)).set(trip);
    expect(JSON.parse(storage.items.get(KEY) ?? "")).toEqual(trip);
    expect((await loadCities(storage)).getSnapshot()).toEqual(trip);
  });

  it("reads the bare list earlier versions stored, dropping a first day no place needs", async () => {
    const bare = memoryStorage({ [KEY]: JSON.stringify([lisbon]) });
    expect((await loadCities(bare)).getSnapshot()).toEqual({ cities: [lisbon] });
    const dated = memoryStorage({
      [KEY]: JSON.stringify({ cities: [lisbon], start: "2026-12-25" }),
    });
    expect((await loadCities(dated)).getSnapshot()).toEqual({ cities: [lisbon] });
  });
});
