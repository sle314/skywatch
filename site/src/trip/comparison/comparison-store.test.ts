import { afterEach, describe, expect, it } from "vitest";
import { memoryStorage } from "@/shared/storage.fixture";
import { comparisonStore, resetComparisonStore } from "@/trip/comparison/comparison-store";

const kept = JSON.stringify({
  others: [{ id: "a", trip: "spacing=75" }],
  selectedAt: 1,
  selectedId: "s",
});

afterEach(resetComparisonStore);

describe("comparisonStore", () => {
  it("takes another tab's comparison only when the address names no place", () => {
    comparisonStore.load(
      { tab: memoryStorage(), browser: memoryStorage({ "weather-comparison": kept }) },
      true,
    );
    expect(comparisonStore.comparing()).toBe(false);
    resetComparisonStore();
    comparisonStore.load(
      { tab: memoryStorage(), browser: memoryStorage({ "weather-comparison": kept }) },
      false,
    );
    expect(comparisonStore.getSnapshot()).toMatchObject({ searchAllowed: false, undo: null });
    expect(comparisonStore.comparing()).toBe(true);
  });

  it("keeps each change in the tab and the browser, and a change clears the undo step", () => {
    const stores = { tab: memoryStorage(), browser: memoryStorage() };
    comparisonStore.load(stores, false);
    const comparison = JSON.parse(kept);
    comparisonStore.set(comparison, { kind: "stopped", comparison, shown: null });
    expect(stores.tab.getItem("weather-comparison")).toBe(kept);
    expect(stores.browser.getItem("weather-comparison")).toBe(kept);
    comparisonStore.set(comparison);
    expect(comparisonStore.getSnapshot().undo).toBeNull();
  });

  it("keeps the undo step on an edit within a column, but not the account clash's", () => {
    comparisonStore.load({ tab: memoryStorage(), browser: memoryStorage() }, false);
    const comparison = JSON.parse(kept);
    comparisonStore.set(comparison, { kind: "stopped", comparison, shown: null });
    comparisonStore.edit(comparison);
    expect(comparisonStore.getSnapshot().undo).toMatchObject({ kind: "stopped" });
    comparisonStore.seed(comparison, { kind: "account", comparison });
    comparisonStore.edit(comparison);
    expect(comparisonStore.getSnapshot().undo).toBeNull();
  });
});
