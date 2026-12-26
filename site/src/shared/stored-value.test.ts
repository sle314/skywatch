import { afterEach, describe, expect, it, vi } from "vitest";
import { isRecord } from "@/shared/json";
import { memoryStorage, refusingStorage } from "@/shared/storage.fixture";
import { storedValue } from "@/shared/stored-value";

const KEY = "test-value";
const value = storedValue<{ name: string }>({
  key: KEY,
  isValue: (read): read is { name: string } => isRecord(read) && typeof read.name === "string",
  logEvents: { readFailed: "test_read_failed", saveFailed: "test_save_failed" },
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("storedValue", () => {
  it("keeps a value, and forgets it for null", () => {
    const storage = memoryStorage();
    value.save(storage, { name: "Oslo" });
    expect(value.load(storage)).toEqual({ name: "Oslo" });
    value.save(storage, null);
    expect(storage.items.has(KEY)).toBe(false);
    expect(value.load(storage)).toBeNull();
  });

  it("drops a value it can't read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const text of ["{not json", '{"name":1}']) {
      const storage = memoryStorage({ [KEY]: text });
      expect(value.load(storage)).toBeNull();
      expect(storage.items.has(KEY)).toBe(false);
    }
    expect(warn).toHaveBeenCalledWith("stored_value_unreadable", { key: KEY });
  });

  it("only logs when the browser refuses storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(value.load(null)).toBeNull();
    expect(value.load(refusingStorage)).toBeNull();
    expect(() => value.save(refusingStorage, { name: "Oslo" })).not.toThrow();
    expect(warn).toHaveBeenCalledWith("test_read_failed", { error: "The operation is insecure." });
    expect(warn).toHaveBeenCalledWith("test_save_failed", {
      error: "The quota has been exceeded.",
    });
  });
});
