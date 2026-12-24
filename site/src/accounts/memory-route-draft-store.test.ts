import { describe, expect, it } from "vitest";
import { memoryRouteDraftStore } from "@/accounts/memory-route-draft-store";
import { routeDraftStoreContract } from "@/accounts/route-draft-store.contract";

describe("memory route draft store", () => {
  routeDraftStoreContract(
    memoryRouteDraftStore,
    (store, owner) => store.putUnreadable(owner),
    (store, owner) => store.storesAny(owner),
  );

  it("answers unavailable while made unreachable, changing nothing", async () => {
    const store = memoryRouteDraftStore();
    const saved = await store.save("alice", "from=Oslo,Norway,59.9,10.7", "replace");
    store.setUnavailable(true);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.get("alice")).toEqual(unavailable);
    expect(await store.save("alice", "from=Rome,Italy,41.9,12.5", "replace")).toEqual(unavailable);
    expect(await store.remove("alice", "replace")).toEqual(unavailable);
    store.setUnavailable(false);
    expect(await store.get("alice")).toEqual(saved);
  });
});
