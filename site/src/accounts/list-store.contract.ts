import { beforeEach, describe, expect, it } from "vitest";
import type { ListStore, ListsResult } from "@/accounts/list-store";
import { checked } from "@/cities/checked-list.fixture";
import type { SavedCityList } from "@/cities/list-validation";
import { MAX_LISTS } from "@/cities/list-validation";

const lisbon = {
  id: "38.7-9.1",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.7,
  longitude: -9.1,
};
const oslo = { id: "59.9-10.7", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

const list = (id: string, name = `List ${id}`): SavedCityList => ({ id, name, cities: [lisbon] });

/** The lists of an answer that should have succeeded. */
function listsOf(result: ListsResult): SavedCityList[] {
  if (!result.ok) throw new Error(`store_refused: ${result.error}`);
  return result.lists;
}

const ids = (result: ListsResult) => listsOf(result).map((entry) => entry.id);

/**
 * The behaviour every `ListStore` shares, run inside a test file's `describe` with a function
 * that makes an empty store. What a store can't be made to do on demand (be unreachable) is
 * left to its own tests.
 */
export function listStoreContract(makeStore: () => ListStore | Promise<ListStore>) {
  let store: ListStore;
  beforeEach(async () => {
    store = await makeStore();
  });
  const save = (owner: string, list: SavedCityList) => store.save(owner, checked(list));

  it("starts empty", async () => {
    expect(listsOf(await store.all("alice"))).toEqual([]);
  });

  it("gives back a saved list as it was saved, with its days and first day", async () => {
    const trip: SavedCityList = {
      id: "a",
      name: "Trip",
      cities: [lisbon, { ...oslo, day: 3 }],
      start: "2027-03-28",
    };
    expect(listsOf(await save("alice", trip))).toEqual([trip]);
    expect(listsOf(await store.all("alice"))).toEqual([trip]);
    const plain = list("b");
    await save("alice", plain);
    const [, read] = listsOf(await store.all("alice"));
    expect(read).toEqual(plain);
    expect(read && "start" in read).toBe(false);
  });

  it("keeps lists in saved order: a new id last, a replaced one in its place", async () => {
    for (const id of ["a", "b", "c"]) await save("alice", list(id));
    const replaced = { ...list("a", "Renamed"), cities: [oslo, lisbon], start: "2027-01-02" };
    expect(ids(await save("alice", replaced))).toEqual(["a", "b", "c"]);
    expect(listsOf(await store.all("alice"))[0]).toEqual(replaced);
    expect(ids(await store.remove("alice", "b"))).toEqual(["a", "c"]);
    expect(ids(await save("alice", list("b")))).toEqual(["a", "c", "b"]);
  });

  it("refuses a name another list has, in any case, and changes nothing", async () => {
    await save("alice", list("a", "Trip"));
    await save("alice", list("b", "Other"));
    expect(await save("alice", list("c", "TRIP"))).toEqual({ ok: false, error: "duplicate" });
    expect(await save("alice", list("b", "trip"))).toEqual({ ok: false, error: "duplicate" });
    expect(listsOf(await store.all("alice"))).toEqual([list("a", "Trip"), list("b", "Other")]);
    expect(ids(await save("alice", list("a", "TRIP")))).toEqual(["a", "b"]);
  });

  it("compares names by `nameKey`, as the browser and `mergeLists` do, not by its own folding", async () => {
    await save("alice", list("a", "Zürich"));
    expect(await save("alice", list("b", "ZÜRICH"))).toEqual({
      ok: false,
      error: "duplicate",
    });
    expect(await save("alice", list("e", "Zu\u0308rich"))).toEqual({
      ok: false,
      error: "duplicate",
    });
    // Final sigma: JavaScript lowers "ΟΔΟΣ" to "οδος", Postgres `lower()` to "οδοσ".
    await save("alice", list("c", "ΟΔΟΣ"));
    expect(ids(await save("alice", list("d", "οδοσ")))).toEqual(["a", "c", "d"]);
  });

  it("lets only one of two saves made at once take a name", async () => {
    const results = await Promise.all([
      save("alice", list("a", "Trip")),
      save("alice", list("b", "trip")),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(listsOf(await store.all("alice"))).toHaveLength(1);
  });

  it("lets only one of two new lists saved at once take the last place", async () => {
    for (let index = 0; index < MAX_LISTS - 1; index += 1) {
      await save("alice", list(String(index)));
    }
    const results = await Promise.all([save("alice", list("x")), save("alice", list("y"))]);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: "tooMany" }]);
    expect(listsOf(await store.all("alice"))).toHaveLength(MAX_LISTS);
  });

  it(`holds at most ${MAX_LISTS} lists, though one of them can still be replaced`, async () => {
    for (let index = 0; index < MAX_LISTS; index += 1) {
      listsOf(await save("alice", list(String(index))));
    }
    expect(await save("alice", list("new"))).toEqual({ ok: false, error: "tooMany" });
    const replaced = { ...list("7"), cities: [oslo] };
    expect(listsOf(await save("alice", replaced))).toHaveLength(MAX_LISTS);
    await store.remove("alice", "0");
    expect(ids(await save("alice", list("new"))).at(-1)).toBe("new");
  });

  it(`answers a taken name before the limit, at ${MAX_LISTS} lists`, async () => {
    await save("alice", list("trip", "Trip"));
    for (let index = 1; index < MAX_LISTS; index += 1) await save("alice", list(String(index)));
    expect(await save("alice", list("new", "trip"))).toEqual({ ok: false, error: "duplicate" });
    expect(listsOf(await store.all("alice"))).toHaveLength(MAX_LISTS);
  });

  it("leaves the lists as they are when deleting an id that isn't there", async () => {
    await save("alice", list("a"));
    expect(ids(await store.remove("alice", "missing"))).toEqual(["a"]);
  });

  it("keeps each owner's lists apart", async () => {
    await save("alice", list("a", "Trip"));
    expect(listsOf(await store.all("bob"))).toEqual([]);
    // Bob's list with Alice's id and name is his own; hers is neither read nor replaced.
    const bobs = { ...list("a", "Trip"), cities: [oslo] };
    expect(listsOf(await save("bob", bobs))).toEqual([bobs]);
    expect(listsOf(await store.all("alice"))).toEqual([list("a", "Trip")]);
    expect(listsOf(await store.remove("bob", "a"))).toEqual([]);
    expect(listsOf(await store.remove("carol", "a"))).toEqual([]);
    expect(listsOf(await store.all("alice"))).toEqual([list("a", "Trip")]);
  });

  it("counts the limit per owner", async () => {
    for (let index = 0; index < MAX_LISTS; index += 1) await save("alice", list(String(index)));
    expect(ids(await save("bob", list("new")))).toEqual(["new"]);
  });

  it("checks a list itself, as a spread copy of a checked list keeps the type", async () => {
    const forged = { ...checked(list("a")), name: "Trip\0" };
    expect(await store.save("alice", forged)).toEqual({ ok: false, error: "invalid" });
    expect(listsOf(await store.all("alice"))).toEqual([]);
  });

  it("is not changed by changes to a list given or given back", async () => {
    const trip = list("a");
    await save("alice", trip);
    trip.name = "Changed";
    trip.cities.push(oslo);
    const [read] = listsOf(await store.all("alice"));
    if (read) read.cities.length = 0;
    expect(listsOf(await store.all("alice"))).toEqual([list("a")]);
  });

  describe("route settings", () => {
    const route = {
      address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
      stamp: "abc",
      highlights: ["rain" as const, "fog" as const],
    };
    const trip = list("a", "Trip");
    const first = async (result: ListsResult) => listsOf(result)[0];

    it("are saved with a list and read back, never by another owner", async () => {
      expect(await first(await save("alice", { ...trip, route }))).toEqual({ ...trip, route });
      expect(await first(await store.all("alice"))).toEqual({ ...trip, route });
      await save("bob", { ...trip, name: "Bob's" });
      expect(await first(await store.all("bob"))).toEqual({ ...trip, name: "Bob's" });
    });

    it("stay through a save that doesn't mention them", async () => {
      await save("alice", { ...trip, route });
      await save("alice", { ...trip, name: "Renamed", cities: [oslo] });
      expect(await first(await store.all("alice"))).toEqual({
        ...trip,
        name: "Renamed",
        cities: [oslo],
        route,
      });
    });

    it("are cleared by null and replaced by others", async () => {
      await save("alice", { ...trip, route });
      const other = { address: route.address, stamp: "def" };
      expect((await first(await save("alice", { ...trip, route: other })))?.route).toEqual(other);
      expect(await first(await store.save("alice", checked({ ...trip, route: null })))).toEqual(
        trip,
      );
      expect(await first(await store.all("alice"))).toEqual(trip);
    });
  });
}
