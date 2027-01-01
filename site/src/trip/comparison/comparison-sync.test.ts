import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionBasis } from "@/accounts/revision";
import type { RouteComparison, RouteComparisonAnswer } from "@/accounts/route-comparison";
import { createSignedInStore } from "@/accounts/signed-in-store";
import { memoryStorage } from "@/shared/storage.fixture";
import { type Comparison, NO_COMPARISON } from "@/trip/comparison/comparison.helpers";
import {
  type ComparisonHolder,
  createComparisonSync,
  type RouteComparisonActions,
} from "@/trip/comparison/comparison-sync";
import { comparisonValue } from "@/trip/comparison/comparison-value";

// The real actions would load the sign-in library; every test hands in fakes.
vi.mock("@/accounts/route-comparison-actions", () => ({
  accountRouteComparison: vi.fn(),
  saveAccountRouteComparison: vi.fn(),
}));

const trip = (day: string) =>
  new URLSearchParams({
    from: "Zagreb,Croatia,45.81444,15.97798",
    to: "Lisbon,Portugal,38.71667,-9.13333",
    depart: `2026-12-${day}T10:00`,
  }).toString();
const comparing = (...days: string[]): Comparison => ({
  ...NO_COMPARISON,
  others: days.map((day) => ({ id: day, trip: trip(day) })),
});
const A = "account-a";
const NOW = new Date("2026-12-19T08:00:00Z");

/** One comparison per account, each write landing only over the revision it is based on. */
function fakeAccount(held: Comparison | null) {
  let stored: RouteComparison | null = held && {
    value: comparisonValue(held) ?? "",
    revision: "r0",
  };
  let revisions = 0;
  const bases: RevisionBasis[] = [];
  const actions: RouteComparisonActions = {
    accountRouteComparison: vi.fn(
      async (): Promise<RouteComparisonAnswer> => ({
        signedIn: true,
        account: A,
        ok: true,
        comparison: stored,
      }),
    ),
    saveAccountRouteComparison: vi.fn(async (value: unknown, _account, basedOn: unknown) => {
      const basis = basedOn as RevisionBasis;
      bases.push(basis);
      if (basis === "replace" || basis.revision !== (stored?.revision ?? null)) {
        return {
          signedIn: true,
          account: A,
          ok: false,
          error: "clash",
          comparison: stored,
        } as const;
      }
      revisions += 1;
      stored = value === null ? null : { value: value as string, revision: `r${revisions}` };
      return { signedIn: true, account: A, ok: true, comparison: stored } as const;
    }),
  };
  return {
    actions,
    bases,
    held: () => stored,
    changeElsewhere(comparison: Comparison) {
      revisions += 1;
      stored = { value: comparisonValue(comparison) ?? "", revision: `r${revisions}` };
    },
  };
}

function fakeHolder(start: Comparison, fromBrowser = false) {
  let comparison = start;
  const listeners = new Set<() => void>();
  const undo: (Comparison | null)[] = [];
  const set = (next: Comparison) => {
    comparison = next;
    for (const listener of listeners) listener();
  };
  const holder: ComparisonHolder = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    comparison: () => comparison,
    fromBrowser: () => fromBrowser,
    take(next, replaced) {
      undo.push(replaced);
      set(next);
    },
  };
  return {
    holder,
    set,
    undo,
    days: () => comparison.others.map((entry) => new URLSearchParams(entry.trip).get("depart")),
  };
}

function setUp(
  here: Comparison,
  held: Comparison | null,
  { fromBrowser = false, browser = memoryStorage(), tabStorage = memoryStorage() } = {},
) {
  const account = fakeAccount(held);
  const tab = fakeHolder(here, fromBrowser);
  const signedIn = createSignedInStore();
  signedIn.publish(A);
  const storage = { tab: tabStorage, browser };
  const sync = createComparisonSync(account.actions, signedIn, () => storage, tab.holder, {
    now: () => NOW,
  });
  return { account, tab, signedIn, sync, storage };
}

const depart = (value: string | undefined) =>
  value
    ? new URLSearchParams(value)
        .getAll("with")
        .map((each) => new URLSearchParams(each).get("depart"))
    : [];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("comparison sync", () => {
  it("takes the account's in a tab with none, then sends each change a second after it", async () => {
    const { account, tab, sync } = setUp(NO_COMPARISON, comparing("20"));
    await sync.open(() => false);
    expect(tab.days()).toEqual(["2026-12-20T10:00"]);
    expect(tab.undo).toEqual([null]);
    tab.set(comparing("20", "21"));
    await vi.advanceTimersByTimeAsync(999);
    expect(account.actions.saveAccountRouteComparison).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(depart(account.held()?.value)).toEqual(["2026-12-20T10:00", "2026-12-21T10:00"]);
    expect(account.bases).toEqual([{ revision: "r0" }]);
  });

  it("keeps a tab's own, then replaces the account's with its first change", async () => {
    const { account, tab, sync } = setUp(comparing("22"), comparing("20"));
    await sync.open(() => false);
    expect(tab.days()).toEqual(["2026-12-22T10:00"]);
    expect(account.actions.saveAccountRouteComparison).not.toHaveBeenCalled();
    tab.set(comparing("22", "23"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(depart(account.held()?.value)).toEqual(["2026-12-22T10:00", "2026-12-23T10:00"]);
  });

  it("brings the browser's record into a new tab, so an old comparison there is replaced", async () => {
    const first = setUp(NO_COMPARISON, comparing("20"));
    await first.sync.open(() => false);
    const { browser } = first.storage;
    const held = comparing("20");
    const later = setUp(held, comparing("24"), { fromBrowser: true, browser });
    await later.sync.open(() => false);
    expect(later.tab.days()).toEqual(["2026-12-24T10:00"]);
  });

  it("sends a change made during the opening's read, based on what it read", async () => {
    const { account, tab, sync } = setUp(NO_COMPARISON, comparing("20"));
    const opening = sync.open(() => false);
    tab.set(comparing("22"));
    await opening;
    expect(tab.days()).toEqual(["2026-12-22T10:00"]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(depart(account.held()?.value)).toEqual(["2026-12-22T10:00"]);
    expect(account.bases).toEqual([{ revision: "r0" }]);
  });

  it("still sends a change made during a write after a reload", async () => {
    const { account, tab, sync, storage } = setUp(NO_COMPARISON, comparing("20"));
    await sync.open(() => false);
    const save = vi.mocked(account.actions.saveAccountRouteComparison);
    const landed = save.getMockImplementation();
    let release = () => {};
    save.mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return landed?.(...args) as ReturnType<RouteComparisonActions["saveAccountRouteComparison"]>;
    });
    // The newer change's write never answers: the page reloads while it is out.
    save.mockImplementationOnce(() => new Promise(() => {}));
    tab.set(comparing("21"));
    await vi.advanceTimersByTimeAsync(1_000);
    tab.set(comparing("22"));
    release();
    await vi.advanceTimersByTimeAsync(0);
    const reloaded = setUp(comparing("22"), null, { ...storage, tabStorage: storage.tab });
    reloaded.account.changeElsewhere(comparing("21"));
    await reloaded.sync.open(() => false);
    expect(reloaded.tab.days()).toEqual(["2026-12-22T10:00"]);
  });

  it("takes the account's over a clash, keeping this tab's for Undo", async () => {
    const { account, tab, sync } = setUp(NO_COMPARISON, comparing("20"));
    await sync.open(() => false);
    account.changeElsewhere(comparing("24"));
    const mine = comparing("20", "21");
    tab.set(mine);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tab.days()).toEqual(["2026-12-24T10:00"]);
    expect(tab.undo.at(-1)).toBe(mine);
    tab.set(mine);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(depart(account.held()?.value)).toEqual(["2026-12-20T10:00", "2026-12-21T10:00"]);
  });

  it("saves once when the other device made the same change, and Stop comparing deletes it", async () => {
    const { account, tab, sync } = setUp(NO_COMPARISON, comparing("20"));
    await sync.open(() => false);
    account.changeElsewhere(comparing("20", "21"));
    tab.set(comparing("20", "21"));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(account.actions.saveAccountRouteComparison).toHaveBeenCalledTimes(1);
    expect(tab.undo).toEqual([null]);
    tab.set(NO_COMPARISON);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.held()).toBeNull();
  });

  it("tries a failed read again on the next change, then sends it", async () => {
    const { account, tab, sync } = setUp(NO_COMPARISON, comparing("20"));
    vi.mocked(account.actions.accountRouteComparison).mockResolvedValueOnce({
      signedIn: true,
      account: A,
      ok: false,
      error: "unavailable",
    });
    await sync.open(() => false);
    expect(tab.days()).toEqual([]);
    tab.set(comparing("22"));
    await vi.advanceTimersByTimeAsync(0);
    expect(account.actions.accountRouteComparison).toHaveBeenCalledTimes(2);
    tab.set(comparing("22", "23"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(depart(account.held()?.value)).toEqual(["2026-12-22T10:00", "2026-12-23T10:00"]);
  });

  it("reads and sends nothing signed out, or while the read found the view hidden", async () => {
    const { account, tab, signedIn, sync } = setUp(comparing("22"), comparing("20"));
    await sync.open(() => true);
    expect(tab.days()).toEqual(["2026-12-22T10:00"]);
    signedIn.publish(null);
    await sync.open(() => false);
    tab.set(comparing("22", "23"));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(account.actions.accountRouteComparison).toHaveBeenCalledTimes(1);
    expect(account.actions.saveAccountRouteComparison).not.toHaveBeenCalled();
  });
});
