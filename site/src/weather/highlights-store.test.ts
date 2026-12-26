import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "@/shared/storage.fixture";

const KEY = "weather-highlights";

async function loadHighlights(storage: object) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return (await import("@/weather/highlights-store")).highlightsStore;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("highlightsStore", () => {
  it("stores a toggle in the highlights' own order, and notifies once per change", async () => {
    const storage = memoryStorage({ [KEY]: "fog" });
    const store = await loadHighlights(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.toggle("rain");
    expect(store.getSnapshot()).toEqual(["rain", "fog"]);
    expect(storage.items.get(KEY)).toBe("rain,fog");
    store.toggle("fog");
    expect(store.getSnapshot()).toEqual(["rain"]);
    store.set(["rain"]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
