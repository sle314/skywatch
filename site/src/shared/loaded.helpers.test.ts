import { describe, expect, it } from "vitest";
import { loadedState, refreshIn, type Settled } from "@/shared/loaded.helpers";

const settled = (key: string, attempt: number, ok: boolean): Settled<string, string> => ({
  key,
  attempt,
  outcome: ok ? { ok: true, value: `${key} value` } : { ok: false, error: `${key} error` },
});

describe("loadedState", () => {
  it("is idle without a key, and loading before anything arrives", () => {
    expect(loadedState(null, 0, settled("a", 0, true))).toEqual({ status: "idle" });
    expect(loadedState("a", 0, null)).toEqual({ status: "loading" });
  });

  it("shows what arrived for the key and attempt asked", () => {
    expect(loadedState("a", 0, settled("a", 0, true))).toEqual({
      status: "done",
      value: "a value",
    });
    expect(loadedState("a", 1, settled("a", 1, false))).toEqual({
      status: "failed",
      error: "a error",
    });
  });

  it("shows an answer the page holds for a new key at once, but a retry still loads", () => {
    const held = () => ({ ok: true as const, value: "held" });
    expect(loadedState("b", 0, settled("a", 0, true), held)).toEqual({
      status: "done",
      value: "held",
    });
    expect(loadedState("b", 0, settled("a", 0, true), () => undefined)).toEqual({
      status: "loading",
    });
    expect(loadedState("a", 1, settled("a", 0, false), held)).toEqual({ status: "loading" });
  });

  it("treats an answer for another key or an earlier try as stale", () => {
    // The key changed while the old key's answer was on its way.
    expect(loadedState("b", 0, settled("a", 0, true))).toEqual({ status: "loading" });
    // A retry was asked for after a failure.
    expect(loadedState("a", 1, settled("a", 0, false))).toEqual({ status: "loading" });
  });
});

describe("refreshIn", () => {
  it("waits out the rest of the interval while shown, and is due once it has passed", () => {
    expect(refreshIn(false, 4, 10)).toBe(6);
    expect(refreshIn(false, 10, 10)).toBe(0);
    expect(refreshIn(false, 25, 10)).toBe(0);
  });

  it("never refreshes while the page is hidden", () => {
    expect(refreshIn(true, 25, 10)).toBeNull();
  });
});
