import { describe, expect, it } from "vitest";
import { loadedState, type Settled } from "@/shared/loaded.helpers";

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

  it("treats an answer for another key or an earlier try as stale", () => {
    // The key changed while the old key's answer was on its way.
    expect(loadedState("b", 0, settled("a", 0, true))).toEqual({ status: "loading" });
    // A retry was asked for after a failure.
    expect(loadedState("a", 1, settled("a", 0, false))).toEqual({ status: "loading" });
  });
});
