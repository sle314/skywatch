import { afterEach, describe, expect, it, vi } from "vitest";
import { createCompareLayoutStore } from "@/forecast/compare-layout-store";

const KEY = "weather-compare-layout";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("compareLayoutStore", () => {
  it("is full when nothing is stored, and on the server", () => {
    const store = createCompareLayoutStore(memoryStorage, null);
    expect(store.getSnapshot()).toBe("full");
    expect(store.getServerSnapshot()).toBe("full");
  });

  it("stores a set layout", () => {
    const storage = memoryStorage();
    const store = createCompareLayoutStore(() => storage, null);
    store.set("compact");
    expect(store.getSnapshot()).toBe("compact");
    expect(storage.items.get(KEY)).toBe("compact");
  });

  it("takes another tab's change", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = createCompareLayoutStore(() => storage, events);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getSnapshot()).toBe("full");
    storage.items.set(KEY, "compact");
    events.dispatchEvent(new Event("storage"));
    expect(listener).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toBe("compact");
  });

  it("reads a stored junk value as full without a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.items.set(KEY, "grid");
    expect(createCompareLayoutStore(() => storage, null).getSnapshot()).toBe("full");
    expect(warn).not.toHaveBeenCalled();
  });

  it("reads full when storage can't be read, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = createCompareLayoutStore(
      () => ({
        getItem: () => {
          throw new DOMException("Blocked.", "SecurityError");
        },
        setItem: () => {},
      }),
      null,
    );
    expect(store.getSnapshot()).toBe("full");
    expect(warn).toHaveBeenCalledWith("compare_layout_read_failed", expect.any(Object));
  });
});
