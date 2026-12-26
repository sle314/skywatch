import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "@/shared/storage.fixture";

async function loadDays(storage: object) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return (await import("@/forecast/days-store")).daysStore;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("daysStore", () => {
  it("keeps the days set, and reads 10 for nothing stored or a number out of range", async () => {
    const storage = memoryStorage();
    const store = await loadDays(storage);
    expect(store.getSnapshot()).toBe(10);
    store.set(4);
    expect((await loadDays(storage)).getSnapshot()).toBe(4);
    storage.items.set("weather-days", "40");
    expect((await loadDays(storage)).getSnapshot()).toBe(10);
  });
});
