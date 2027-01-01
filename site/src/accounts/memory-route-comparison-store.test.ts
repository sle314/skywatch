import { describe, expect, it } from "vitest";
import { memoryRouteComparisonStore } from "@/accounts/memory-route-comparison-store";
import { routeComparisonStoreContract } from "@/accounts/route-comparison-store.contract";

describe("memory route comparison store", () => {
  routeComparisonStoreContract(
    memoryRouteComparisonStore,
    (store, owner) => store.putUnreadable(owner),
    (store, owner) => store.storesAny(owner),
  );

  it("answers unavailable while made unreachable, changing nothing", async () => {
    const store = memoryRouteComparisonStore();
    const saved = await store.save(
      "alice",
      "with=from%3DOslo%2CNorway%2C59.9%2C10.7&at=0",
      "replace",
    );
    store.setUnavailable(true);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.get("alice")).toEqual(unavailable);
    expect(
      await store.save("alice", "with=from%3DRome%2CItaly%2C41.9%2C12.5&at=1", "replace"),
    ).toEqual(unavailable);
    expect(await store.remove("alice", "replace")).toEqual(unavailable);
    store.setUnavailable(false);
    expect(await store.get("alice")).toEqual(saved);
  });
});
