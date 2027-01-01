import { beforeEach, expect, it } from "vitest";
import type {
  ComparisonResult,
  RouteComparison,
  RouteComparisonStore,
} from "@/accounts/route-comparison-store";
import type { DraftBasis } from "@/accounts/route-draft-store";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const kept = (trip: string) =>
  new URLSearchParams([
    ["with", trip],
    ["at", "0"],
  ]).toString();
const trip = kept(new URLSearchParams({ from: ZAGREB, to: LISBON }).toString());
const other = kept(new URLSearchParams({ from: LISBON, drive: "4" }).toString());

const NONE: DraftBasis = { revision: null };
const UNSEEN = "6f1c1a52-0000-4000-8000-000000000000";
const on = (comparison: RouteComparison): DraftBasis => ({ revision: comparison.revision });
const clash = (comparison: RouteComparison | null): ComparisonResult => ({
  ok: false,
  error: "clash",
  comparison,
});

/** The comparison of an answer that should have succeeded. */
function comparisonOf(result: ComparisonResult): RouteComparison | null {
  if (!result.ok) throw new Error(`store_refused: ${result.error}`);
  return result.comparison;
}

/** The comparison of an answer that should hold one. */
function heldComparison(result: ComparisonResult): RouteComparison {
  const comparison = comparisonOf(result);
  if (!comparison) throw new Error("comparison_missing");
  return comparison;
}

/**
 * The behaviour every `RouteComparisonStore` shares, run inside a test file's `describe` with a
 * function that makes an empty store, one that stores an owner a comparison that can't be
 * read, and one that tells whether anything is stored for an owner. Being unreachable is left to
 * each store's own tests.
 */
export function routeComparisonStoreContract<Store extends RouteComparisonStore>(
  makeStore: () => Store | Promise<Store>,
  putUnreadable: (store: Store, owner: string) => void | Promise<void>,
  storesAny: (store: Store, owner: string) => boolean | Promise<boolean>,
) {
  let store: Store;
  beforeEach(async () => {
    store = await makeStore();
  });

  it("starts with no comparison", async () => {
    expect(comparisonOf(await store.get("alice"))).toBeNull();
  });

  it("gives back a saved comparison as `checkedComparison` rebuilds it, with a revision", async () => {
    const saved = heldComparison(
      await store.save("alice", kept(`to=${LISBON}&from=${ZAGREB}&zoom=3`), NONE),
    );
    expect(saved).toEqual({ comparison: trip, revision: expect.any(String) });
    expect(saved.revision.length).toBeGreaterThan(0);
    expect(comparisonOf(await store.get("alice"))).toEqual(saved);
  });

  it("writes over the comparison a save is based on, under a new revision each time", async () => {
    const first = heldComparison(await store.save("alice", trip, NONE));
    const same = heldComparison(await store.save("alice", trip, on(first)));
    expect(same.revision).not.toBe(first.revision);
    const replaced = heldComparison(await store.save("alice", other, on(same)));
    expect(replaced.comparison).toBe(other);
    expect([first.revision, same.revision]).not.toContain(replaced.revision);
    expect(comparisonOf(await store.get("alice"))).toEqual(replaced);
  });

  it("answers a clash with the comparison held now when it changed since, writing nothing", async () => {
    const first = heldComparison(await store.save("alice", trip, NONE));
    const newer = heldComparison(await store.save("alice", other, on(first)));
    expect(await store.save("alice", trip, on(first))).toEqual(clash(newer));
    expect(await store.save("alice", trip, { revision: UNSEEN })).toEqual(clash(newer));
    expect(await store.save("alice", trip, NONE)).toEqual(clash(newer));
    expect(comparisonOf(await store.get("alice"))).toEqual(newer);
  });

  it("answers a clash with none when the comparison a save is based on was deleted", async () => {
    const first = heldComparison(await store.save("alice", trip, NONE));
    await store.remove("alice", on(first));
    expect(await store.save("alice", other, on(first))).toEqual(clash(null));
    expect(comparisonOf(await store.get("alice"))).toBeNull();
  });

  it("writes a comparison just chosen over whatever is held", async () => {
    heldComparison(await store.save("alice", trip, NONE));
    const chosen = heldComparison(await store.save("alice", other, "replace"));
    expect(chosen.comparison).toBe(other);
    expect(comparisonOf(await store.get("alice"))).toEqual(chosen);
    await store.remove("alice", "replace");
    expect(heldComparison(await store.save("alice", trip, "replace")).comparison).toBe(trip);
  });

  it("deletes the comparison a removal is based on, keeping nothing, and saves a new one after", async () => {
    const saved = heldComparison(await store.save("alice", trip, NONE));
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, comparison: null });
    expect(comparisonOf(await store.get("alice"))).toBeNull();
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, comparison: null });
    expect(await store.remove("alice", NONE)).toEqual({ ok: true, comparison: null });
    expect(heldComparison(await store.save("alice", other, NONE)).comparison).toBe(other);
  });

  it("keeps a comparison changed since the one a removal is based on, answering a clash", async () => {
    const first = heldComparison(await store.save("alice", trip, NONE));
    const newer = heldComparison(await store.save("alice", other, on(first)));
    expect(await store.remove("alice", on(first))).toEqual(clash(newer));
    expect(await store.remove("alice", NONE)).toEqual(clash(newer));
    expect(comparisonOf(await store.get("alice"))).toEqual(newer);
    expect(await store.remove("alice", "replace")).toEqual({ ok: true, comparison: null });
    expect(comparisonOf(await store.get("alice"))).toBeNull();
  });

  it("keeps each owner's comparison apart", async () => {
    const alice = heldComparison(await store.save("alice", trip, NONE));
    const bob = heldComparison(await store.save("bob", other, NONE));
    expect(comparisonOf(await store.get("alice"))?.comparison).toBe(trip);
    expect(await store.save("bob", trip, on(alice))).toEqual(clash(bob));
    await store.remove("bob", on(bob));
    expect(comparisonOf(await store.get("alice"))).toEqual(alice);
    expect(comparisonOf(await store.get("bob"))).toBeNull();
  });

  it("refuses a value that isn't a comparison before its basis, keeping the one stored", async () => {
    const saved = heldComparison(await store.save("alice", trip, NONE));
    for (const basis of [on(saved), NONE, { revision: UNSEEN }, "replace"] as const) {
      expect(await store.save("alice", "spacing=75", basis)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
    expect(comparisonOf(await store.get("alice"))).toEqual(saved);
  });

  it("answers a stored comparison it can't read as none, which a save based on none replaces", async () => {
    await putUnreadable(store, "alice");
    expect(comparisonOf(await store.get("alice"))).toBeNull();
    expect(await store.save("alice", trip, { revision: UNSEEN })).toEqual(clash(null));
    expect(await store.remove("alice", { revision: UNSEEN })).toEqual({
      ok: true,
      comparison: null,
    });
    expect(heldComparison(await store.save("alice", trip, NONE)).comparison).toBe(trip);
  });

  it("deletes a stored comparison it can't read on any removal", async () => {
    for (const basis of [NONE, { revision: UNSEEN }, "replace"] as const) {
      await putUnreadable(store, "alice");
      expect(await store.remove("alice", basis)).toEqual({ ok: true, comparison: null });
      expect(await storesAny(store, "alice")).toBe(false);
    }
  });
}
