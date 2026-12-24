import { afterEach, describe, expect, it, vi } from "vitest";
import { createStoredChoice } from "@/shared/stored-choice";

const KEY = "test-choice";
const CHOICES = ["off", "on"] as const;
type Choice = (typeof CHOICES)[number];

const parse = (text: string | null): Choice => (text === "on" ? "on" : "off");

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

type MemoryStorage = ReturnType<typeof memoryStorage>;

function storeOn(storage: MemoryStorage | (() => never), events: EventTarget | null = null) {
  return createStoredChoice<Choice>({
    key: KEY,
    parse,
    format: (value) => value,
    empty: "off",
    logEvents: { readFailed: "choice_read_failed", saveFailed: "choice_save_failed" },
    storage: typeof storage === "function" ? storage : () => storage,
    events,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createStoredChoice", () => {
  it("holds the empty choice when nothing is stored, and on the server", () => {
    const store = storeOn(memoryStorage());
    expect(store.getSnapshot()).toBe("off");
    expect(store.getServerSnapshot()).toBe("off");
  });

  it("reads the stored choice, and unreadable text as empty without a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.items.set(KEY, "on");
    expect(storeOn(storage).getSnapshot()).toBe("on");
    storage.items.set(KEY, "{junk}");
    expect(storeOn(storage).getSnapshot()).toBe("off");
    expect(warn).not.toHaveBeenCalled();
  });

  it("stores a set and notifies, doing nothing when the choice is the same", () => {
    const storage = memoryStorage();
    const store = storeOn(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set("on");
    expect(store.getSnapshot()).toBe("on");
    expect(storage.items.get(KEY)).toBe("on");
    store.set("on");
    expect(listener).toHaveBeenCalledOnce();
  });

  it("takes another tab's change, but tells only of that one", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = storeOn(storage, events);
    const listener = vi.fn();
    const outside = vi.fn();
    store.onOutsideChange(outside);
    store.subscribe(listener);
    store.set("on");
    listener.mockClear();

    events.dispatchEvent(new Event("storage"));
    expect(listener).not.toHaveBeenCalled();

    storage.items.set(KEY, "off");
    events.dispatchEvent(new Event("storage"));
    expect(listener).toHaveBeenCalledOnce();
    expect(outside).toHaveBeenCalledExactlyOnceWith("off");
    expect(store.getSnapshot()).toBe("off");
  });

  it("reads storage again when a page comes back after every one was hidden", () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const store = storeOn(storage, events);
    const stop = store.subscribe(() => {});
    expect(store.getSnapshot()).toBe("off");
    stop();

    storage.items.set(KEY, "on");
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toBe("off");
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getSnapshot()).toBe("on");
    expect(listener).toHaveBeenCalledOnce();
  });

  it("keeps a set for the page when storage refuses it, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = {
      ...memoryStorage(),
      setItem: () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      },
    };
    const events = new EventTarget();
    const store = storeOn(storage, events);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set("on");
    expect(listener).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toBe("on");
    expect(warn).toHaveBeenCalledWith("choice_save_failed", expect.any(Object));

    // Storage still holds nothing: an event leaving it so doesn't put the empty choice back.
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toBe("on");
  });

  it("reads empty when the first read throws, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = storeOn(() => {
      throw new DOMException("Blocked.", "SecurityError");
    });
    expect(store.getSnapshot()).toBe("off");
    expect(warn).toHaveBeenCalledWith("choice_read_failed", expect.any(Object));
  });

  it("keeps the value read before when a later read throws, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.items.set(KEY, "on");
    let blocked = false;
    const events = new EventTarget();
    const store = createStoredChoice<Choice>({
      key: KEY,
      parse,
      format: (value) => value,
      empty: "off",
      logEvents: { readFailed: "choice_read_failed", saveFailed: "choice_save_failed" },
      storage: () => ({
        getItem: (key) => {
          if (blocked) throw new DOMException("Blocked.", "SecurityError");
          return storage.getItem(key);
        },
        setItem: storage.setItem,
      }),
      events,
    });
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    expect(store.getSnapshot()).toBe("on");

    blocked = true;
    events.dispatchEvent(new Event("storage"));
    expect(store.getSnapshot()).toBe("on");
    stop();
    store.subscribe(listener);
    expect(store.getSnapshot()).toBe("on");
    expect(listener).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("choice_read_failed", expect.any(Object));
  });
});
