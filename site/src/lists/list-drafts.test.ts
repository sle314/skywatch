import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type DraftStorage,
  draftIds,
  dropDraftHere,
  keepDraft,
  keptDraft,
} from "@/lists/list-drafts";

const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const base = { name: "Trip", cities: [lisbon] };
const draft = { name: "Holiday", cities: [lisbon], start: "2026-12-21" };
const browser = { place: "browser", account: null } as const;
const account = { place: "account", account: "fingerprint" } as const;

function memoryStorage(): DraftStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const refusing: DraftStorage = {
  getItem: () => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
  setItem: () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  },
  removeItem: () => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("list drafts", () => {
  it("are kept per list id until dropped", () => {
    const storage = memoryStorage();
    keepDraft(storage, "a", { where: browser, base, draft });
    keepDraft(storage, "b", { where: browser, base, draft: base });
    expect(keptDraft(storage, "a", browser)?.draft).toEqual(draft);
    expect(draftIds(storage, browser)).toEqual(new Set(["a", "b"]));
    keepDraft(storage, "a", null);
    expect(keptDraft(storage, "a", browser)).toBeNull();
    expect(draftIds(storage, browser)).toEqual(new Set(["b"]));
  });

  it("from another place or account are ignored and dropped", () => {
    const storage = memoryStorage();
    keepDraft(storage, "a", { where: account, base, draft });
    expect(draftIds(storage, browser)).toEqual(new Set());
    expect(keptDraft(storage, "a", { ...account, account: "other" })).toBeNull();
    expect(keptDraft(storage, "a", account)).toBeNull();
  });

  it("are dropped as gone only where they were kept", () => {
    const storage = memoryStorage();
    keepDraft(storage, "a", { where: account, base, draft });
    dropDraftHere(storage, "a", browser);
    dropDraftHere(storage, "a", { ...account, account: "other" });
    expect(keptDraft(storage, "a", account)?.draft).toEqual(draft);
    dropDraftHere(storage, "a", account);
    expect(keptDraft(storage, "a", account)).toBeNull();
  });

  it("are found only by their own id, never by Object's members", () => {
    const storage = memoryStorage();
    for (const id of ["constructor", "__proto__", "toString"]) {
      expect(keptDraft(storage, id, browser)).toBeNull();
      dropDraftHere(storage, id, browser);
    }
    keepDraft(storage, "a", { where: browser, base, draft });
    for (const id of ["constructor", "__proto__"]) {
      expect(keptDraft(storage, id, browser)).toBeNull();
      dropDraftHere(storage, id, browser);
      keepDraft(storage, id, { where: browser, base, draft });
      expect(keptDraft(storage, id, browser)?.draft).toEqual(draft);
    }
    expect(draftIds(storage, browser)).toEqual(new Set(["a", "constructor", "__proto__"]));
  });

  it("start empty when what is stored can't be read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem("weather-list-drafts", JSON.stringify({ a: { where: browser } }));
    expect(keptDraft(storage, "a", browser)).toBeNull();
    expect(warn).toHaveBeenCalledWith("stored_value_unreadable", { key: "weather-list-drafts" });
    keepDraft(storage, "b", { where: browser, base, draft });
    expect(draftIds(storage, browser)).toEqual(new Set(["b"]));
  });

  it("are only lost when the browser refuses storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(keptDraft(null, "a", browser)).toBeNull();
    expect(keptDraft(refusing, "a", browser)).toBeNull();
    expect(() => keepDraft(refusing, "a", { where: browser, base, draft })).not.toThrow();
    expect(warn).toHaveBeenCalledWith("list_drafts_load_failed", {
      error: "The operation is insecure.",
    });
  });
});
