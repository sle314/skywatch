import { afterEach, describe, expect, it, vi } from "vitest";
import { createHighlightsStore } from "@/weather/highlights-store";

const KEY = "weather-highlights";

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

describe("highlightsStore", () => {
  it("holds nothing when nothing is stored, and nothing on the server", () => {
    const store = createHighlightsStore(memoryStorage, null);
    expect(store.getSnapshot()).toEqual([]);
    expect(store.getServerSnapshot()).toEqual([]);
  });

  it("reads the stored ticks, and unreadable text as none", () => {
    const storage = memoryStorage();
    storage.items.set(KEY, "fog,rain");
    expect(createHighlightsStore(() => storage, null).getSnapshot()).toEqual(["rain", "fog"]);
    storage.items.set(KEY, "{not a list}");
    expect(createHighlightsStore(() => storage, null).getSnapshot()).toEqual([]);
  });

  it("stores a toggle and notifies, a new list each change and the same one between", () => {
    const storage = memoryStorage();
    const store = createHighlightsStore(() => storage, null);
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.getSnapshot();
    expect(store.getSnapshot()).toBe(before);
    store.toggle("snow");
    const ticked = store.getSnapshot();
    expect(ticked).toEqual(["snow"]);
    expect(ticked).not.toBe(before);
    expect(store.getSnapshot()).toBe(ticked);
    expect(storage.items.get(KEY)).toBe("snow");
    store.toggle("rain");
    expect(store.getSnapshot()).toEqual(["rain", "snow"]);
    store.toggle("snow");
    expect(store.getSnapshot()).toEqual(["rain"]);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("sets a whole list, doing nothing when it is the same", () => {
    const storage = memoryStorage();
    const store = createHighlightsStore(() => storage, null);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set(["heat", "wind"]);
    const ticked = store.getSnapshot();
    expect(ticked).toEqual(["wind", "heat"]);
    store.set(["wind", "heat"]);
    expect(store.getSnapshot()).toBe(ticked);
    expect(listener).toHaveBeenCalledOnce();
  });

  it("loads before the first toggle, so it adds to what is stored", () => {
    const storage = memoryStorage();
    storage.items.set(KEY, "rain");
    const store = createHighlightsStore(() => storage, null);
    store.toggle("fog");
    expect(store.getSnapshot()).toEqual(["rain", "fog"]);
    expect(storage.items.get(KEY)).toBe("rain,fog");
  });

  it("takes another tab's change, and keeps the same list when the stored text is the same", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = createHighlightsStore(() => storage, events);
    const listener = vi.fn();
    store.subscribe(listener);
    store.toggle("rain");
    const mine = store.getSnapshot();
    listener.mockClear();

    events.dispatchEvent(new Event("storage"));
    expect(listener).not.toHaveBeenCalled();
    expect(store.getSnapshot()).toBe(mine);

    storage.items.set(KEY, "rain,ice");
    events.dispatchEvent(new Event("storage"));
    expect(listener).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toEqual(["rain", "ice"]);
  });

  it("tells of another tab's change, but not of this page's own", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = createHighlightsStore(() => storage, events);
    const outside = vi.fn();
    const stop = store.onOutsideChange(outside);
    store.subscribe(() => {});
    store.toggle("rain");
    store.set(["fog"]);
    expect(outside).not.toHaveBeenCalled();

    storage.items.set(KEY, "rain,ice");
    events.dispatchEvent(new Event("storage"));
    expect(outside).toHaveBeenCalledExactlyOnceWith(["rain", "ice"]);
    stop();
    storage.items.set(KEY, "ice");
    events.dispatchEvent(new Event("storage"));
    expect(outside).toHaveBeenCalledOnce();
  });

  it("keeps the change for the page when storage refuses it, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = {
      ...memoryStorage(),
      setItem: () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      },
    };
    storage.items.set(KEY, "rain");
    const events = new EventTarget();
    const store = createHighlightsStore(() => storage, events);
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.getSnapshot();
    store.toggle("fog");
    expect(listener).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toEqual(["rain", "fog"]);
    expect(store.getSnapshot()).not.toBe(before);
    expect(warn).toHaveBeenCalledWith("highlights_save_failed", expect.any(Object));

    // Storage still holds "rain": an event leaving it so doesn't put it back.
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toEqual(["rain", "fog"]);
  });

  it("reads none when storage can't be read, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = createHighlightsStore(
      () => ({
        getItem: () => {
          throw new DOMException("Blocked.", "SecurityError");
        },
        setItem: () => {},
      }),
      null,
    );
    expect(store.getSnapshot()).toEqual([]);
    expect(warn).toHaveBeenCalledWith("highlights_read_failed", expect.any(Object));
  });
});
