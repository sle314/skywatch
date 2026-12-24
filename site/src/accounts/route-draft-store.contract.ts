import { beforeEach, expect, it } from "vitest";
import type {
  DraftBasis,
  DraftResult,
  RouteDraft,
  RouteDraftStore,
} from "@/accounts/route-draft-store";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const trip = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();
const other = new URLSearchParams({ from: LISBON, drive: "4" }).toString();

const NONE: DraftBasis = { revision: null };
const UNSEEN = "6f1c1a52-0000-4000-8000-000000000000";
const on = (draft: RouteDraft): DraftBasis => ({ revision: draft.revision });
const clash = (draft: RouteDraft | null): DraftResult => ({ ok: false, error: "clash", draft });

/** The draft of an answer that should have succeeded. */
function draftOf(result: DraftResult): RouteDraft | null {
  if (!result.ok) throw new Error(`store_refused: ${result.error}`);
  return result.draft;
}

/** The draft of an answer that should hold one. */
function heldDraft(result: DraftResult): RouteDraft {
  const draft = draftOf(result);
  if (!draft) throw new Error("draft_missing");
  return draft;
}

/**
 * The behaviour every `RouteDraftStore` shares, run inside a test file's `describe` with a
 * function that makes an empty store, one that stores an owner a draft whose address can't be
 * read, and one that tells whether anything is stored for an owner. Being unreachable is left to
 * each store's own tests.
 */
export function routeDraftStoreContract<Store extends RouteDraftStore>(
  makeStore: () => Store | Promise<Store>,
  putUnreadable: (store: Store, owner: string) => void | Promise<void>,
  storesAny: (store: Store, owner: string) => boolean | Promise<boolean>,
) {
  let store: Store;
  beforeEach(async () => {
    store = await makeStore();
  });

  it("starts with no draft", async () => {
    expect(draftOf(await store.get("alice"))).toBeNull();
  });

  it("gives back a saved draft as `tripQuery` writes it, with a revision", async () => {
    const saved = heldDraft(await store.save("alice", `to=${LISBON}&from=${ZAGREB}&zoom=3`, NONE));
    expect(saved).toEqual({ address: trip, revision: expect.any(String) });
    expect(saved.revision.length).toBeGreaterThan(0);
    expect(draftOf(await store.get("alice"))).toEqual(saved);
  });

  it("writes over the draft a save is based on, under a new revision each time", async () => {
    const first = heldDraft(await store.save("alice", trip, NONE));
    const same = heldDraft(await store.save("alice", trip, on(first)));
    expect(same.revision).not.toBe(first.revision);
    const replaced = heldDraft(await store.save("alice", other, on(same)));
    expect(replaced.address).toBe(other);
    expect([first.revision, same.revision]).not.toContain(replaced.revision);
    expect(draftOf(await store.get("alice"))).toEqual(replaced);
  });

  it("answers a clash with the draft held now when it changed since, writing nothing", async () => {
    const first = heldDraft(await store.save("alice", trip, NONE));
    const newer = heldDraft(await store.save("alice", other, on(first)));
    expect(await store.save("alice", trip, on(first))).toEqual(clash(newer));
    expect(await store.save("alice", trip, { revision: UNSEEN })).toEqual(clash(newer));
    expect(await store.save("alice", trip, NONE)).toEqual(clash(newer));
    expect(draftOf(await store.get("alice"))).toEqual(newer);
  });

  it("answers a clash with none when the draft a save is based on was deleted", async () => {
    const first = heldDraft(await store.save("alice", trip, NONE));
    await store.remove("alice", on(first));
    expect(await store.save("alice", other, on(first))).toEqual(clash(null));
    expect(draftOf(await store.get("alice"))).toBeNull();
  });

  it("writes a trip just chosen over whatever is held", async () => {
    heldDraft(await store.save("alice", trip, NONE));
    const chosen = heldDraft(await store.save("alice", other, "replace"));
    expect(chosen.address).toBe(other);
    expect(draftOf(await store.get("alice"))).toEqual(chosen);
    await store.remove("alice", "replace");
    expect(heldDraft(await store.save("alice", trip, "replace")).address).toBe(trip);
  });

  it("deletes the draft a removal is based on, keeping nothing, and saves a new one after", async () => {
    const saved = heldDraft(await store.save("alice", trip, NONE));
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, draft: null });
    expect(draftOf(await store.get("alice"))).toBeNull();
    expect(await store.remove("alice", on(saved))).toEqual({ ok: true, draft: null });
    expect(await store.remove("alice", NONE)).toEqual({ ok: true, draft: null });
    expect(heldDraft(await store.save("alice", other, NONE)).address).toBe(other);
  });

  it("keeps a draft changed since the one a removal is based on, answering a clash", async () => {
    const first = heldDraft(await store.save("alice", trip, NONE));
    const newer = heldDraft(await store.save("alice", other, on(first)));
    expect(await store.remove("alice", on(first))).toEqual(clash(newer));
    expect(await store.remove("alice", NONE)).toEqual(clash(newer));
    expect(draftOf(await store.get("alice"))).toEqual(newer);
    expect(await store.remove("alice", "replace")).toEqual({ ok: true, draft: null });
    expect(draftOf(await store.get("alice"))).toBeNull();
  });

  it("keeps each owner's draft apart", async () => {
    const alice = heldDraft(await store.save("alice", trip, NONE));
    const bob = heldDraft(await store.save("bob", other, NONE));
    expect(draftOf(await store.get("alice"))?.address).toBe(trip);
    expect(await store.save("bob", trip, on(alice))).toEqual(clash(bob));
    await store.remove("bob", on(bob));
    expect(draftOf(await store.get("alice"))).toEqual(alice);
    expect(draftOf(await store.get("bob"))).toBeNull();
  });

  it("refuses an address that isn't a draft before its basis, keeping the one stored", async () => {
    const saved = heldDraft(await store.save("alice", trip, NONE));
    for (const basis of [on(saved), NONE, { revision: UNSEEN }, "replace"] as const) {
      expect(await store.save("alice", "spacing=75", basis)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
    expect(draftOf(await store.get("alice"))).toEqual(saved);
  });

  it("answers a stored draft it can't read as none, which a save based on none replaces", async () => {
    await putUnreadable(store, "alice");
    expect(draftOf(await store.get("alice"))).toBeNull();
    expect(await store.save("alice", trip, { revision: UNSEEN })).toEqual(clash(null));
    expect(await store.remove("alice", { revision: UNSEEN })).toEqual({ ok: true, draft: null });
    expect(heldDraft(await store.save("alice", trip, NONE)).address).toBe(trip);
  });

  it("deletes a stored draft it can't read on any removal", async () => {
    for (const basis of [NONE, { revision: UNSEEN }, "replace"] as const) {
      await putUnreadable(store, "alice");
      expect(await store.remove("alice", basis)).toEqual({ ok: true, draft: null });
      expect(await storesAny(store, "alice")).toBe(false);
    }
  });
}
