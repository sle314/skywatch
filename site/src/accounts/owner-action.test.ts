import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import {
  ANY_ACCOUNT,
  type OwnerRefusal,
  ownerActions,
  ownerLimiters,
} from "@/accounts/owner-action";
import { currentOwner } from "@/accounts/session";

vi.mock("@/accounts/session", () => ({ currentOwner: vi.fn() }));

type Outcome = { ok: true; value: string } | { ok: false; error: OwnerRefusal };
type Answer = { signedIn: true; account: string; outcome: Outcome };

const SECRET = "test-secret";
const OWNER = "google:owner";
const account = () => accountFingerprint(OWNER, SECRET);

const events = { rateLimited: "test_limited", storeMissing: "test_missing", failed: "test_failed" };

const limits = { reads: 2, writes: 2, windowMs: 60_000 };
const limiters = () => ownerLimiters(limits);

function family(store: { name: string } | null) {
  return ownerActions({
    store: () => store,
    limiters: limiters(),
    events,
    answer: (account, outcome: Outcome): Answer => ({ signedIn: true, account, outcome }),
    refused: (error): Outcome => ({ ok: false, error }),
  });
}

const store = { name: "fake" };
const answered = (outcome: Outcome): Answer => ({ signedIn: true, account: account(), outcome });

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  vi.mocked(currentOwner).mockResolvedValue(OWNER);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("ownerActions", () => {
  it("runs for the signed-in owner with the store, answering for their account", async () => {
    const run = vi.fn(async (found: { name: string }, owner: string) => ({
      ok: true as const,
      value: `${found.name}:${owner}`,
    }));
    const { asOwner } = family(store);
    expect(await asOwner("read", "reads", ANY_ACCOUNT, run)).toEqual(
      answered({ ok: true, value: `fake:${OWNER}` }),
    );
  });

  it("answers signed out and runs nothing without an owner", async () => {
    vi.mocked(currentOwner).mockResolvedValue(null);
    const getStore = vi.fn(() => store);
    const { asOwner } = ownerActions({
      store: getStore,
      limiters: limiters(),
      events,
      answer: (account, outcome: Outcome): Answer => ({ signedIn: true, account, outcome }),
      refused: (error): Outcome => ({ ok: false, error }),
    });
    const run = vi.fn();
    expect(await asOwner("read", "reads", ANY_ACCOUNT, run)).toEqual({ signedIn: false });
    expect(run).not.toHaveBeenCalled();
    expect(getStore).not.toHaveBeenCalled();
  });

  it("answers a write for another account than the page shows as signed out", async () => {
    const run = vi.fn();
    const { asOwner } = family(store);
    for (const expected of ["someone-else", null, undefined, 7, ""]) {
      expect(await asOwner("save", "writes", expected, run)).toEqual({ signedIn: false });
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("answers unavailable, logged, when there is no store", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const run = vi.fn();
    const { asOwner } = family(null);
    expect(await asOwner("save", "writes", account(), run)).toEqual(
      answered({ ok: false, error: "unavailable" }),
    );
    expect(error).toHaveBeenCalledWith("test_missing", { action: "save" });
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses past the limiter's allowance, logged, running nothing more", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const run = vi.fn(async () => ({ ok: true as const, value: "done" }));
    const { asOwner } = family(store);
    await asOwner("save", "writes", account(), run);
    await asOwner("save", "writes", account(), run);
    expect(await asOwner("save", "writes", account(), run)).toEqual(
      answered({ ok: false, error: "rateLimited" }),
    );
    expect(run).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("test_limited", { action: "save" });
  });

  it("answers unavailable, logging only the message, when the run throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { asOwner } = family(store);
    const answer = await asOwner("read", "reads", ANY_ACCOUNT, async () => {
      throw new Error("boom");
    });
    expect(answer).toEqual(answered({ ok: false, error: "unavailable" }));
    expect(error).toHaveBeenCalledWith("test_failed", { action: "read", error: "boom" });
  });

  it("counts withinLimit calls per owner", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { withinLimit } = family(store);
    expect(await withinLimit("move", "writes", "a")).toBe(true);
    expect(await withinLimit("move", "writes", "a")).toBe(true);
    expect(await withinLimit("move", "writes", "a")).toBe(false);
    expect(await withinLimit("move", "writes", "b")).toBe(true);
  });
});
