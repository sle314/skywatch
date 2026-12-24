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

  describe("route settings", () => {
    const oslo = { id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
    const route = {
      address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
      stamp: "abc",
    };
    const trip = { id: "a", name: "Trip", cities: [oslo] };
    const listOf = async (store: ReturnType<typeof memoryListStore>, owner: string) => {
      const answer = await store.all(owner);
      return answer.ok ? answer.lists[0] : undefined;
    };

    it("are saved with a list and read back", async () => {
      const store = memoryListStore();
      await store.save("alice", checked({ ...trip, route }));
      expect(await listOf(store, "alice")).toEqual({ ...trip, route });
      expect(await listOf(store, "bob")).toBeUndefined();
    });

    it("stay through a save that doesn't mention them", async () => {
      const store = memoryListStore();
      await store.save("alice", checked({ ...trip, route }));
      await store.save("alice", checked({ ...trip, name: "Renamed" }));
      await store.save("alice", checked({ ...trip, name: "Again", route: undefined }));
      expect(await listOf(store, "alice")).toEqual({ ...trip, name: "Again", route });
    });

    it("are cleared by null and replaced by others", async () => {
      const store = memoryListStore();
      await store.save("alice", checked({ ...trip, route }));
      const other = { ...route, stamp: "def" };
      await store.save("alice", checked({ ...trip, route: other }));
      expect((await listOf(store, "alice"))?.route).toEqual(other);
      await store.save("alice", checked({ ...trip, route: null }));
      expect(await listOf(store, "alice")).toEqual(trip);
    });
  });
});
