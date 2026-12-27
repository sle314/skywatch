import { expect, it } from "vitest";
import type { PreferencesStore } from "@/accounts/preferences-store";
import { DEFAULT_ROW_CHOICE, toggleField } from "@/trip/stops/row-fields";

const windOnRow = toggleField(DEFAULT_ROW_CHOICE, "wind");

/**
 * The behaviour every `PreferencesStore` shares, run inside a test file's `describe` with a
 * function that makes an empty store and one that stores a value as is for an owner, as another
 * version might have written it. Being unreachable is left to each store's own tests.
 */
export function preferencesStoreContract<Store extends PreferencesStore>(
  makeStore: () => Store | Promise<Store>,
  putRaw: (store: Store, owner: string, value: unknown) => void | Promise<void>,
) {
  it("keeps each owner's preferences apart, none before the first save", async () => {
    const store = await makeStore();
    expect(await store.get("alice")).toEqual({ ok: true, preferences: {} });
    const saved = { ok: true, preferences: { rowFields: windOnRow } };
    expect(await store.save("alice", { rowFields: windOnRow })).toEqual(saved);
    expect(await store.get("alice")).toEqual(saved);
    expect(await store.get("bob")).toEqual({ ok: true, preferences: {} });
  });

  it("reads past what it can't, a save then storing over it", async () => {
    const store = await makeStore();
    // As another version might have stored it.
    await putRaw(store, "alice", { later: true, rowFields: "unreadable" });
    expect(await store.get("alice")).toEqual({ ok: true, preferences: {} });
    await store.save("alice", { rowFields: windOnRow });
    expect(await store.get("alice")).toEqual({ ok: true, preferences: { rowFields: windOnRow } });
  });
}
