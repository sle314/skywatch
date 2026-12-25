import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RouteDraftAnswer } from "@/accounts/route-draft";
import type { DraftBasis, RouteDraft } from "@/accounts/route-draft-store";
import { markSignInTab } from "@/accounts/sign-in-tab";
import { createSignedInStore, type SignedInStore } from "@/accounts/signed-in-store";
import { createDraftSync, type DraftView, type RouteDraftActions } from "@/trip/draft-sync";
import { keptForm } from "@/trip/draft-sync.helpers";
import type { TripStorage } from "@/trip/trip-storage";

// The real actions would load the sign-in library; every test hands in fakes.
vi.mock("@/accounts/route-draft-actions", () => ({
  accountRouteDraft: vi.fn(),
  saveAccountRouteDraft: vi.fn(),
}));

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const trip = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();
const other = new URLSearchParams({ from: LISBON, drive: "4" }).toString();
const third = new URLSearchParams({ from: ZAGREB, drive: "6" }).toString();

const A = "account-a";
const B = "account-b";
const IN_STEP_KEY = "weather-trip-account";

function memoryStorage(): TripStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

/** A fake account: one draft per fingerprint, a new revision on every write, each write landing
 * only over the draft it is based on, as the store's. */
function fakeAccount() {
  const drafts = new Map<string, RouteDraft>();
  let revisions = 0;
  let signedInAs: string | null = A;
  let failure: "unavailable" | "invalid" | "throw" | null = null;
  const saved: (string | null)[] = [];
  const bases: DraftBasis[] = [];
  let reads = 0;

  const actions: RouteDraftActions = {
    accountRouteDraft: vi.fn(async (): Promise<RouteDraftAnswer> => {
      reads += 1;
      if (failure === "throw") throw new Error("offline");
      if (signedInAs === null) return { signedIn: false } as const;
      return {
        signedIn: true,
        account: signedInAs,
        ok: true,
        draft: drafts.get(signedInAs) ?? null,
      };
    }),
    saveAccountRouteDraft: vi.fn(async (address: unknown, account: unknown, basedOn: unknown) => {
      saved.push(address as string | null);
      bases.push(basedOn as DraftBasis);
      if (failure === "throw") throw new Error("offline");
      if (signedInAs === null || account !== signedInAs) return { signedIn: false } as const;
      if (failure)
        return { signedIn: true, account: signedInAs, ok: false, error: failure } as const;
      const held = drafts.get(signedInAs) ?? null;
      const basis = basedOn as DraftBasis;
      const clash = basis !== "replace" && (held?.revision ?? null) !== basis.revision;
      if (clash && !(address === null && held === null)) {
        return {
          signedIn: true,
          account: signedInAs,
          ok: false,
          error: "clash",
          draft: held,
        } as const;
      }
      if (address === null) drafts.delete(signedInAs);
      else write(signedInAs, address as string);
      const draft = drafts.get(signedInAs) ?? null;
      return { signedIn: true, account: signedInAs, ok: true, draft } satisfies RouteDraftAnswer;
    }),
  };
  function write(account: string, address: string) {
    revisions += 1;
    drafts.set(account, { address, revision: `r${revisions}` });
  }
  return {
    actions,
    drafts,
    saved,
    bases,
    reads: () => reads,
    signInAs: (account: string | null) => {
      signedInAs = account;
    },
    fail: (next: typeof failure) => {
      failure = next;
    },
    /** A write by another device. */
    writeElsewhere: write,
  };
}

let account: ReturnType<typeof fakeAccount>;
let tab: ReturnType<typeof memoryStorage>;
let browser: ReturnType<typeof memoryStorage>;
let signedIn: SignedInStore;
let retryOnReturn: () => void = () => {};

function makeSync() {
  return createDraftSync(account.actions, signedIn, () => ({ tab, browser }), {
    delayMs: 1000,
    retryDelaysMs: [5_000, 30_000],
    onReturn: (retry) => {
      retryOnReturn = retry;
    },
  });
}

/** The record beside the tab's trip, checked to match the browser's. */
function inStep() {
  const read = (store: ReturnType<typeof memoryStorage>) =>
    JSON.parse(store.items.get(IN_STEP_KEY) ?? "null");
  expect(read(browser)).toEqual(read(tab));
  return read(tab);
}
const setInStep = (
  revision: string | null,
  query: string | null,
  of = A,
  stores = [tab, browser],
) => {
  for (const store of stores) {
    store.items.set(IN_STEP_KEY, JSON.stringify({ account: of, revision, query }));
  }
};

/** A route view showing `shown`, recording what the sync did to it. */
function fakeView(shown: string | null) {
  const view = {
    trip: shown,
    hidden: false,
    picked: false,
    adopted: [] as string[],
    cleared: 0,
  };
  const api: DraftView = {
    shown: () => view.trip,
    hidden: () => view.hidden,
    picked: () => view.picked,
    adopt: (address) => {
      view.adopted.push(address);
      view.trip = address;
      return address;
    },
    clear: () => {
      view.cleared += 1;
      view.trip = null;
    },
  };
  return { view, api };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  account = fakeAccount();
  tab = memoryStorage();
  browser = memoryStorage();
  signedIn = createSignedInStore();
  signedIn.publish(A);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("signed out", () => {
  it("reads and sends nothing, the trip staying in the browser", async () => {
    signedIn.publish(null);
    const session = makeSync().session(false, trip, true);
    await session.open(fakeView(trip).api);
    session.note(other);
    session.note(null, true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(account.reads()).toBe(0);
    expect(account.saved).toEqual([]);
    expect(tab.items.size + browser.items.size).toBe(0);
  });

  it("drops the records, so a change made signed out isn't sent on signing in again", async () => {
    setInStep("r1", trip);
    account.writeElsewhere(A, trip);
    const sync = makeSync();
    signedIn.publish(null);
    expect(tab.items.size + browser.items.size).toBe(0);
    signedIn.publish(A);
    const session = sync.session(false, third, true);
    await session.open(fakeView(third).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([]);
  });

  it("drops the records when the page opens signed out", () => {
    setInStep("r1", trip);
    signedIn.publish(null);
    makeSync();
    expect(tab.items.size + browser.items.size).toBe(0);
  });

  it("forgets the mark of a Sign in cancelled or failed", () => {
    signedIn = createSignedInStore();
    markSignInTab(trip, tab);
    makeSync();
    signedIn.publish(null);
    expect(tab.items.size).toBe(0);
  });

  it("drops records another tab wrote since, whenever the trip is kept or cleared", () => {
    const sync = makeSync();
    signedIn.publish(null);
    setInStep("r1", trip);
    sync.tripKept();
    expect(tab.items.size + browser.items.size).toBe(0);
  });
});

describe("changes while signed in", () => {
  it("sends the last of a burst a second after it, then records it as in step", async () => {
    const session = makeSync().session(false, trip, true);
    session.note(other);
    session.note(third);
    await vi.advanceTimersByTimeAsync(999);
    expect(account.saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(account.saved).toEqual([third]);
    expect(inStep()).toEqual({ account: A, revision: "r1", query: third });
  });

  it("goes on when the browser's storage refuses the record", async () => {
    browser.setItem = () => {
      throw new Error("quota");
    };
    const session = makeSync().session(false, trip, true);
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(console.warn).toHaveBeenCalledWith("route_draft_storage_failed", { error: "quota" });
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([other, third]);
    expect(JSON.parse(tab.items.get(IN_STEP_KEY) ?? "null")).toEqual({
      account: A,
      revision: "r2",
      query: third,
    });
  });

  it("sends nothing for the kept query it opened on, nor a null passing by", async () => {
    const session = makeSync().session(false, trip, true);
    session.note(`to=${LISBON}&from=${ZAGREB}&zoom=3`);
    session.note(null);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(account.saved).toEqual([]);
  });

  it("deletes the account's trip on New trip", async () => {
    account.writeElsewhere(A, trip);
    setInStep("r1", trip);
    const session = makeSync().session(false, trip, true);
    session.note(null, true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([null]);
    expect(account.drafts.has(A)).toBe(false);
    expect(inStep()).toEqual({ account: A, revision: null, query: null });
  });

  it("makes one call at a time, a change made meanwhile sent after it", async () => {
    let release: () => void = () => {};
    const save = account.actions.saveAccountRouteDraft;
    account.actions.saveAccountRouteDraft = vi.fn(async (address, to, basedOn) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return save(address, to, basedOn);
    });
    const session = makeSync().session(false, trip, true);
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.actions.saveAccountRouteDraft).toHaveBeenCalledTimes(1);
    release();
    await vi.advanceTimersByTimeAsync(0);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(account.saved).toEqual([other, third]);
    expect(inStep()?.query).toBe(third);
  });

  it("tries a failed write again after a pause, and at once when the page comes back", async () => {
    account.fail("throw");
    const session = makeSync().session(false, trip, true);
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(account.saved).toEqual([other, other]);
    account.fail("unavailable");
    retryOnReturn();
    await vi.advanceTimersByTimeAsync(0);
    expect(account.saved).toHaveLength(3);
    expect(inStep()).toBeNull();
    account.fail(null);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(account.saved).toHaveLength(4);
    expect(inStep()).toEqual({ account: A, revision: "r1", query: other });
  });

  it("drops a write the account refuses, and never sends one too long to keep", async () => {
    account.fail("invalid");
    const session = makeSync().session(false, trip, true);
    session.note(other);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(account.saved).toEqual([other]);
    expect(console.warn).toHaveBeenCalledWith("route_draft_refused", { error: "invalid" });
    session.note(`${trip}&x=1&via=${"語".repeat(3000)},Japan,35,139`);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(account.saved).toEqual([other]);
  });

  it("expires the page, dropping the write, when the account answers for no one or another", async () => {
    const session = makeSync().session(false, trip, true);
    account.signInAs(B);
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(signedIn.getSnapshot()).toBe("expired");
    session.note(third);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(account.saved).toEqual([other]);
    expect(inStep()).toBeNull();
  });
});

describe("opening the route view signed in", () => {
  it("adopts the account's newer draft over a trip untouched since in step", async () => {
    setInStep("r0", trip);
    account.writeElsewhere(A, other);
    const { view, api } = fakeView(trip);
    const session = makeSync().session(false, trip, true);
    await session.open(api);
    expect(view.adopted).toEqual([other]);
    expect(inStep()).toEqual({ account: A, revision: "r1", query: other });
    // The adopted trip noted by the view is no change to send.
    session.note(other);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(account.saved).toEqual([]);
  });

  it("reads once per view", async () => {
    const session = makeSync().session(false, trip, true);
    await session.open(fakeView(trip).api);
    await session.open(fakeView(trip).api);
    expect(account.reads()).toBe(1);
  });

  it("clears a trip untouched since in step when another device pressed New trip", async () => {
    setInStep("r0", trip);
    const { view, api } = fakeView(trip);
    await makeSync().session(false, trip, true).open(api);
    expect(view.cleared).toBe(1);
    expect(inStep()).toEqual({ account: A, revision: null, query: null });
  });

  it("sends a change never confirmed, made before the page closed or while signed out", async () => {
    account.writeElsewhere(A, trip);
    setInStep("r1", trip);
    const { view, api } = fakeView(third);
    await makeSync().session(false, third, true).open(api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(view.adopted).toEqual([]);
    expect(account.saved).toEqual([third]);
  });

  it("sends a trip just chosen without reading, never adopting over it", async () => {
    account.writeElsewhere(A, other);
    const { view, api } = fakeView(trip);
    await makeSync().session(true, trip, true).open(api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.reads()).toBe(0);
    expect(view.adopted).toEqual([]);
    expect(account.saved).toEqual([trip]);
  });

  it("leaves a trip with no record or another account's alone, and fills an empty view", async () => {
    setInStep("r9", trip, B);
    account.writeElsewhere(A, other);
    const left = fakeView(trip);
    await makeSync().session(false, trip, true).open(left.api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(left.view.adopted).toEqual([]);
    tab.items.clear();
    browser.items.clear();
    await makeSync().session(false, trip, true).open(fakeView(trip).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([]);
    const empty = fakeView(null);
    await makeSync().session(false, null, true).open(empty.api);
    expect(empty.view.adopted).toEqual([other]);
  });

  it("decides nothing on a failed read or a hidden view, and opens again at the next showing", async () => {
    setInStep("r0", trip);
    account.writeElsewhere(A, other);
    account.fail("throw");
    const { view, api } = fakeView(trip);
    const session = makeSync().session(false, trip, true);
    await session.open(api);
    account.fail(null);
    view.hidden = true;
    await session.open(api);
    expect(view.adopted).toEqual([]);
    view.hidden = false;
    await session.open(api);
    expect(view.adopted).toEqual([other]);
  });

  it("adopts nothing over a change made during the read", async () => {
    setInStep("r0", trip);
    account.writeElsewhere(A, other);
    const { view, api } = fakeView(trip);
    const session = makeSync().session(false, trip, true);
    const opening = session.open(api);
    session.note(third);
    view.trip = third;
    await opening;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(view.adopted).toEqual([]);
    expect(account.saved).toEqual([third]);
  });

  it("adopts or clears nothing over places picked but not searched", async () => {
    setInStep("r0", trip);
    account.writeElsewhere(A, other);
    const { view, api } = fakeView(trip);
    view.picked = true;
    await makeSync().session(false, trip, true).open(api);
    const empty = fakeView(null);
    empty.view.picked = true;
    tab.items.clear();
    await makeSync().session(false, null, true).open(empty.api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect([view.adopted, empty.view.adopted]).toEqual([[], []]);
    expect(account.saved).toEqual([]);
  });

  it("sends nothing for a kept trip the view brought back after it opened", async () => {
    setInStep("r1", trip);
    account.writeElsewhere(A, trip);
    const session = makeSync().session(false, trip, true);
    await session.open(fakeView(trip).api);
    session.rebase(third);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([]);
  });

  it("keeps the trip a signed-in page saves in step", () => {
    setInStep("r1", trip);
    makeSync().tripKept();
    expect(inStep()).toEqual({ account: A, revision: "r1", query: trip });
  });

  it("takes the Sign in mark even when a change made during the read decides", async () => {
    markSignInTab(trip, tab);
    const session = makeSync().session(false, trip, true);
    const opening = session.open(fakeView(trip).api);
    session.note(third);
    await opening;
    expect(tab.items.has("weather-sign-in-tab")).toBe(false);
  });

  it("sets aside a record it can't read, as none", async () => {
    tab.items.set(IN_STEP_KEY, "not json");
    await makeSync().session(false, trip, true).open(fakeView(trip).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(console.warn).toHaveBeenCalledWith("route_draft_in_step_unreadable", { length: 8 });
    expect(tab.items.has(IN_STEP_KEY)).toBe(false);
    expect(account.saved).toEqual([]);
  });

  it("sends a trip with no record from the tab Sign in was pressed from, once", async () => {
    account.writeElsewhere(A, other);
    markSignInTab(trip, tab);
    await makeSync().session(false, trip, true).open(fakeView(trip).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([trip]);
    expect(inStep()).toEqual({ account: A, revision: "r2", query: trip });
    setInStep("r9", third, B);
    await makeSync().session(false, third, true).open(fakeView(third).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([trip]);
  });

  it("sends nothing on signing in when the tab's trip changed since Sign in, or isn't the tab's", async () => {
    markSignInTab(other, tab);
    await makeSync().session(false, trip, true).open(fakeView(trip).api);
    markSignInTab(trip, tab);
    await makeSync().session(false, trip, false).open(fakeView(trip).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([]);
  });

  it("sends a trip that isn't the account's once it is changed here", async () => {
    setInStep("r9", trip, B);
    const session = makeSync().session(false, trip, true);
    await session.open(fakeView(trip).api);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([third]);
  });

  it("compares a tab's trip with its own record, a new tab's with the browser's", async () => {
    // Another tab confirmed `third` since this tab last confirmed `trip`.
    setInStep("r0", trip, A, [tab]);
    account.writeElsewhere(A, third);
    setInStep("r1", third, A, [browser]);
    const restored = fakeView(trip);
    await makeSync().session(false, trip, true).open(restored.api);
    expect(restored.view.adopted).toEqual([third]);
    tab.items.clear();
    account.writeElsewhere(A, other);
    const fresh = fakeView(third);
    await makeSync().session(false, third, false).open(fresh.api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fresh.view.adopted).toEqual([other]);
    expect(account.saved).toEqual([]);
  });

  it("gives a new tab the browser's record with its trip, for the tab's later openings", async () => {
    setInStep("r0", trip, A, [browser]);
    makeSync().session(false, trip, false);
    expect(inStep()).toEqual({ account: A, revision: "r0", query: trip });
    account.writeElsewhere(A, other);
    const later = fakeView(trip);
    await makeSync().session(false, trip, true).open(later.api);
    expect(later.view.adopted).toEqual([other]);
  });
});

describe("New trip on a trip that isn't the account's", () => {
  it("drops it here alone, then shows the account's trip", async () => {
    setInStep("r9", trip, B);
    account.writeElsewhere(A, other);
    const { view, api } = fakeView(trip);
    const session = makeSync().session(false, trip, true);
    await session.open(api);
    view.trip = null;
    session.note(null, true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([]);
    expect(account.drafts.get(A)?.address).toBe(other);
    expect(view.adopted).toEqual([other]);
  });
});

describe("a clash with another device's change", () => {
  /** A view on `trip` in step with the account at r1, then changed to `other` on another device. */
  async function changedElsewhere(shown = trip) {
    account.writeElsewhere(A, trip);
    setInStep("r1", trip);
    const sync = makeSync();
    const { view, api } = fakeView(shown);
    const session = sync.session(false, shown, true);
    await session.open(api);
    account.writeElsewhere(A, other);
    return { sync, session, view };
  }

  it("bases each write on the revision last confirmed", async () => {
    account.writeElsewhere(A, trip);
    setInStep("r1", trip);
    const session = makeSync().session(false, trip, true);
    await session.open(fakeView(trip).api);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases).toEqual([{ revision: "r1" }, { revision: "r2" }]);
    expect(inStep()).toEqual({ account: A, revision: "r3", query: other });
  });

  it("holds a change made over a newer trip, sending nothing more until the person chooses", async () => {
    const { sync, session } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sync.clash.getSnapshot()).toEqual({
      account: A,
      draft: { address: other, revision: "r2" },
    });
    session.note(`${third}&spacing=75`);
    retryOnReturn();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(account.saved).toEqual([third]);
    expect(inStep()).toEqual({ account: A, revision: "r1", query: trip });
  });

  it("keeps this trip: sends the latest change over the account's trip, then edits go on", async () => {
    const { sync, session } = await changedElsewhere();
    const listener = vi.fn();
    sync.clash.subscribe(listener);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    session.note(`${third}&spacing=75`);
    session.keepMine();
    expect(sync.clash.getSnapshot()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(account.bases.at(-1)).toEqual({ revision: "r2" });
    expect(account.drafts.get(A)?.address).toBe(keptForm(`${third}&spacing=75`));
    session.note(trip);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases.at(-1)).toEqual({ revision: "r3" });
    expect(inStep()).toEqual({ account: A, revision: "r4", query: trip });
  });

  it("uses the other: shows the account's trip, dropping the change made here", async () => {
    const { sync, session, view } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    session.note(`${third}&spacing=75`);
    session.useOther();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(sync.clash.getSnapshot()).toBeNull();
    expect(view.adopted).toEqual([other]);
    expect(account.saved).toEqual([third]);
    expect(inStep()).toEqual({ account: A, revision: "r2", query: other });
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.saved).toEqual([third]);
  });

  it("confirms quietly when the other device made the same change", async () => {
    const { sync, session } = await changedElsewhere();
    session.note(other);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sync.clash.getSnapshot()).toBeNull();
    expect(inStep()).toEqual({ account: A, revision: "r2", query: other });
  });

  it("asks at opening, writing nothing, when both changed since in step", async () => {
    account.writeElsewhere(A, other);
    setInStep("r0", trip);
    const sync = makeSync();
    const { view, api } = fakeView(third);
    await sync.session(false, third, true).open(api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sync.clash.getSnapshot()).toEqual({
      account: A,
      draft: { address: other, revision: "r1" },
    });
    expect(account.saved).toEqual([]);
    expect(view.adopted).toEqual([]);
    expect(inStep()).toEqual({ account: A, revision: "r0", query: trip });
  });

  it("finds the clash again after a reload, as nothing of it is kept", async () => {
    const { session } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    const reloaded = makeSync();
    await reloaded.session(false, third, true).open(fakeView(third).api);
    expect(reloaded.clash.getSnapshot()).toEqual({
      account: A,
      draft: { address: other, revision: "r2" },
    });
  });

  it("asks over a New trip pressed here, deleting on keep or showing the other", async () => {
    const kept = await changedElsewhere();
    kept.session.note(null, true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(kept.sync.clash.getSnapshot()?.draft?.address).toBe(other);
    kept.session.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(account.drafts.has(A)).toBe(false);
    expect(account.bases.at(-1)).toEqual({ revision: "r2" });

    account.drafts.clear();
    const used = await changedElsewhere();
    used.view.trip = null;
    used.session.note(null, true);
    await vi.advanceTimersByTimeAsync(1_000);
    used.session.useOther();
    expect(used.view.adopted).toEqual([other]);
    expect(account.drafts.get(A)?.address).toBe(other);
  });

  it("says when another device cleared the trip, keeping or clearing it here", async () => {
    const kept = await changedElsewhere();
    account.drafts.delete(A);
    kept.session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(kept.sync.clash.getSnapshot()).toEqual({ account: A, draft: null });
    kept.session.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(account.bases.at(-1)).toEqual({ revision: null });
    expect(account.drafts.get(A)?.address).toBe(third);

    const cleared = await changedElsewhere();
    account.drafts.delete(A);
    cleared.session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    cleared.session.useOther();
    expect(cleared.view.cleared).toBe(1);
    expect(inStep()).toEqual({ account: A, revision: null, query: null });
  });

  it("asks again when the account changed once more before this trip was kept", async () => {
    const { sync, session } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    account.writeElsewhere(A, trip);
    session.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(sync.clash.getSnapshot()).toEqual({
      account: A,
      draft: { address: trip, revision: "r3" },
    });
    session.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(account.drafts.get(A)?.address).toBe(third);
  });

  it("lets a later opening that settles the trip drop the question", async () => {
    const linked = await changedElsewhere();
    linked.session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    await linked.sync.session(true, trip, true).open(fakeView(trip).api);
    expect(linked.sync.clash.getSnapshot()).toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases.at(-1)).toBe("replace");
    expect(account.drafts.get(A)?.address).toBe(trip);

    account.drafts.clear();
    const restored = await changedElsewhere();
    restored.session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    const { view, api } = fakeView(trip);
    await restored.sync.session(false, trip, true).open(api);
    expect(restored.sync.clash.getSnapshot()).toBeNull();
    expect(view.adopted).toEqual([other]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(account.saved).toEqual([third, trip, third]);
  });

  it("asks again at a later opening that finds the same clash", async () => {
    const { sync, session } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    setInStep("r1", trip);
    await sync.session(false, third, true).open(fakeView(third).api);
    expect(sync.clash.getSnapshot()).toEqual({
      account: A,
      draft: { address: other, revision: "r2" },
    });
  });

  it("forgets the clash once signed out", async () => {
    const { sync, session } = await changedElsewhere();
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    signedIn.publish(null);
    expect(sync.clash.getSnapshot()).toBeNull();
  });

  it("writes a trip just chosen over whatever the account holds, a change before it is sent too", async () => {
    account.writeElsewhere(A, other);
    const session = makeSync().session(true, trip, true);
    await session.open(fakeView(trip).api);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases).toEqual(["replace"]);
    session.note(trip);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases).toEqual(["replace", { revision: "r2" }]);
  });

  it("writes a trip chosen into a view kept alive over whatever the account holds", async () => {
    const { sync, session } = await changedElsewhere();
    session.choose(third);
    session.note(third);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases).toEqual(["replace"]);
    expect(sync.clash.getSnapshot()).toBeNull();
    expect(inStep()).toEqual({ account: A, revision: "r3", query: keptForm(third) });
  });

  it("opens a view a trip was chosen into before it opened without reading", async () => {
    account.writeElsewhere(A, other);
    setInStep("r0", trip);
    const sync = makeSync();
    const session = sync.session(false, trip, true);
    session.choose(third);
    await session.open(fakeView(third).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.reads()).toBe(0);
    expect(account.bases).toEqual(["replace"]);
    expect(sync.clash.getSnapshot()).toBeNull();
  });

  it("bases a trip sent from the tab Sign in was pressed from on the draft the opening read", async () => {
    account.writeElsewhere(A, other);
    markSignInTab(trip, tab);
    await makeSync().session(false, trip, true).open(fakeView(trip).api);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.bases).toEqual([{ revision: "r1" }]);
  });
});
