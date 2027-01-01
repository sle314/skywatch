import { beforeEach, expect, it } from "vitest";
import type { RevisionBasis, Revisioned } from "@/accounts/revision";
import type { RevisionResult, RevisionStore } from "@/accounts/revision-store";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const tripA = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();
const tripB = new URLSearchParams({ from: LISBON, drive: "4" }).toString();
const compared = (trip: string) =>
  new URLSearchParams([
    ["with", trip],
    ["at", "0"],
  ]).toString();

/** Two values of a kind, and one as a browser might send it with what the store keeps of it. */
export interface RevisionSamples {
  first: string;
  second: string;
  sent: string;
  kept: string;
}

export const DRAFT_SAMPLES: RevisionSamples = {
  first: tripA,
  second: tripB,
  sent: `to=${LISBON}&from=${ZAGREB}&zoom=3`,
  kept: tripA,
};

export const COMPARISON_SAMPLES: RevisionSamples = {
  first: compared(tripA),
  second: compared(tripB),
  sent: compared(`to=${LISBON}&from=${ZAGREB}&zoom=3`),
  kept: compared(tripA),
};

const NONE: RevisionBasis = { revision: null };
const UNSEEN = "6f1c1a52-0000-4000-8000-000000000000";
const on = (held: Revisioned): RevisionBasis => ({ revision: held.revision });
const clash = (held: Revisioned | null): RevisionResult => ({ ok: false, error: "clash", held });

/** The value of an answer that should have succeeded. */
function answerOf(result: RevisionResult): Revisioned | null {
  if (!result.ok) throw new Error(`store_refused: ${result.error}`);
  return result.held;
}

/** The value of an answer that should hold one. */
function heldOf(result: RevisionResult): Revisioned {
  const held = answerOf(result);
  if (!held) throw new Error("value_missing");
  return held;
}

/**
 * The behaviour every `RevisionStore` shares, run inside a test file's `describe` with a kind's
 * samples, a function that makes an empty store, one that stores an owner a value that doesn't
 * read as its kind, and one that tells whether anything is stored for an owner. Being unreachable is left to
 * each store's own tests.
 */
export function revisionStoreContract<Store extends RevisionStore>(
  samples: RevisionSamples,
  makeStore: () => Store | Promise<Store>,
  putUnreadable: (store: Store, owner: string) => void | Promise<void>,
  storesAny: (store: Store, owner: string) => boolean | Promise<boolean>,
) {
  const { first: valueA, second: valueB } = samples;
  let store: Store;
  beforeEach(async () => {
    store = await makeStore();
  });

  it("starts with no value", async () => {
    expect(answerOf(await store.get("alice"))).toBeNull();
  });

  it("gives back a saved value as its kind keeps it, with a revision", async () => {
    const saved = heldOf(await store.save("alice", samples.sent, NONE));
    expect(saved).toEqual({ value: samples.kept, revision: expect.any(String) });
    expect(saved.revision.length).toBeGreaterThan(0);
    expect(answerOf(await store.get("alice"))).toEqual(saved);
  });

  it("writes over the value a save is based on, under a new revision each time", async () => {
    const first = heldOf(await store.save("alice", valueA, NONE));
    const same = heldOf(await store.save("alice", valueA, on(first)));
    expect(same.revision).not.toBe(first.revision);
    const replaced = heldOf(await store.save("alice", valueB, on(same)));
    expect(replaced.value).toBe(valueB);
    expect([first.revision, same.revision]).not.toContain(replaced.revision);
    expect(answerOf(await store.get("alice"))).toEqual(replaced);
  });

  it("answers a clash with the value held now when it changed since, writing nothing", async () => {
    const first = heldOf(await store.save("alice", valueA, NONE));
    const newer = heldOf(await store.save("alice", valueB, on(first)));
    expect(await store.save("alice", valueA, on(first))).toEqual(clash(newer));
    expect(await store.save("alice", valueA, { revision: UNSEEN })).toEqual(clash(newer));
    expect(await store.save("alice", valueA, NONE)).toEqual(clash(newer));
    expect(answerOf(await store.get("alice"))).toEqual(newer);
  });

  it("answers a clash with none when the value a save is based on was deleted", async () => {
    const first = heldOf(await store.save("alice", valueA, NONE));
    await store.remove("alice", on(first));
    expect(await store.save("alice", valueB, on(first))).toEqual(clash(null));
    expect(answerOf(await store.get("alice"))).toBeNull();
  });

  it("writes a value just chosen over whatever is held", async () => {
    heldOf(await store.save("alice", valueA, NONE));
    const chosen = heldOf(await store.save("alice", valueB, "replace"));
    expect(chosen.value).toBe(valueB);
    expect(answerOf(await store.get("alice"))).toEqual(chosen);
    await store.remove("alice", "replace");
    expect(heldOf(await store.save("alice", valueA, "replace")).value).toBe(valueA);
  });

  it("deletes the value a removal is based on, keeping nothing, and saves a new one after", async () => {
    const saved = heldOf(await store.save("alice", valueA, NONE));
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, held: null });
    expect(answerOf(await store.get("alice"))).toBeNull();
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, held: null });
    expect(await store.remove("alice", NONE)).toEqual({ ok: true, held: null });
    expect(heldOf(await store.save("alice", valueB, NONE)).value).toBe(valueB);
  });

  it("keeps a value changed since the one a removal is based on, answering a clash", async () => {
    const first = heldOf(await store.save("alice", valueA, NONE));
    const newer = heldOf(await store.save("alice", valueB, on(first)));
    expect(await store.remove("alice", on(first))).toEqual(clash(newer));
    expect(await store.remove("alice", NONE)).toEqual(clash(newer));
    expect(answerOf(await store.get("alice"))).toEqual(newer);
    expect(await store.remove("alice", "replace")).toEqual({ ok: true, held: null });
    expect(answerOf(await store.get("alice"))).toBeNull();
  });

  it("keeps each owner's value apart", async () => {
    const alice = heldOf(await store.save("alice", valueA, NONE));
    const bob = heldOf(await store.save("bob", valueB, NONE));
    expect(answerOf(await store.get("alice"))?.value).toBe(valueA);
    expect(await store.save("bob", valueA, on(alice))).toEqual(clash(bob));
    await store.remove("bob", on(bob));
    expect(answerOf(await store.get("alice"))).toEqual(alice);
    expect(answerOf(await store.get("bob"))).toBeNull();
  });

  it("refuses a value that isn't of its kind before its basis, keeping the one stored", async () => {
    const saved = heldOf(await store.save("alice", valueA, NONE));
    for (const basis of [on(saved), NONE, { revision: UNSEEN }, "replace"] as const) {
      expect(await store.save("alice", "spacing=75", basis)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
    expect(answerOf(await store.get("alice"))).toEqual(saved);
  });

  it("answers a stored value it can't read as none, which a save based on none replaces", async () => {
    await putUnreadable(store, "alice");
    expect(answerOf(await store.get("alice"))).toBeNull();
    expect(await store.save("alice", valueA, { revision: UNSEEN })).toEqual(clash(null));
    expect(await store.remove("alice", { revision: UNSEEN })).toEqual({ ok: true, held: null });
    expect(heldOf(await store.save("alice", valueA, NONE)).value).toBe(valueA);
  });

  it("deletes a stored value it can't read on any removal", async () => {
    for (const basis of [NONE, { revision: UNSEEN }, "replace"] as const) {
      await putUnreadable(store, "alice");
      expect(await store.remove("alice", basis)).toEqual({ ok: true, held: null });
      expect(await storesAny(store, "alice")).toBe(false);
    }
  });
}
