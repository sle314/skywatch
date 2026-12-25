import { afterEach, describe, expect, it, vi } from "vitest";
import { createDaysStore } from "@/forecast/days-store";
import { memoryStorage } from "@/shared/storage.fixture";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("daysStore", () => {
  it("keeps the days set, and reads 10 for nothing stored or a number out of range", () => {
    const storage = memoryStorage();
    const store = createDaysStore(() => storage, null);
    expect(store.getSnapshot()).toBe(10);
    store.set(4);
    expect(createDaysStore(() => storage, null).getSnapshot()).toBe(4);
    storage.items.set("weather-days", "40");
    expect(createDaysStore(() => storage, null).getSnapshot()).toBe(10);
  });

  it("still changes the days for the page when storage refuses the write", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = createDaysStore(
      () => ({
        getItem: () => null,
        setItem: () => {
          throw new DOMException("Full.", "QuotaExceededError");
        },
      }),
      null,
    );
    store.set(6);
    expect(store.getSnapshot()).toBe(6);
    expect(warn).toHaveBeenCalledWith("days_save_failed", expect.any(Object));
  });
});
