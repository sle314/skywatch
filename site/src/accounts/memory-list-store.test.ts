import { describe, expect, it } from "vitest";
import { listStoreContract } from "@/accounts/list-store.contract";
import { memoryListStore } from "@/accounts/memory-list-store";
import { checked } from "@/cities/checked-list.fixture";

describe("memory list store", () => {
  listStoreContract(memoryListStore);

  it("answers unavailable while made unreachable, changing nothing", async () => {
    const store = memoryListStore();
    const trip = checked({
      id: "a",
      name: "Trip",
      cities: [{ id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 }],
    });
    await store.save("alice", trip);
    store.setUnavailable(true);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.all("alice")).toEqual(unavailable);
    expect(await store.save("alice", checked({ ...trip, id: "b", name: "Other" }))).toEqual(
      unavailable,
    );
    expect(await store.remove("alice", "a")).toEqual(unavailable);
    store.setUnavailable(false);
    expect(await store.all("alice")).toEqual({ ok: true, lists: [trip] });
  });
});
