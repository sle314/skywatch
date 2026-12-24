import { describe, expect, it } from "vitest";
import { freeName, listContent, mergeLists } from "@/accounts/merge-lists";
import { checked } from "@/cities/checked-list.fixture";
import type { SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_NAME, readList, storedList } from "@/cities/list-validation";

const lisbon = { id: "1", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "2", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

const trip: SavedCityList = {
  id: "b1",
  name: "Trip",
  cities: [lisbon, { ...oslo, day: 2 }],
  start: "2027-03-28",
};
const other: SavedCityList = { id: "a1", name: "Other", cities: [oslo] };
const newId = () => "new";
const merge = (account: SavedCityList[], browser: SavedCityList) =>
  mergeLists(account, checked(browser), newId);

describe("mergeLists", () => {
  it("counts a list the account has with the same id and content as moved", () => {
    expect(merge([other, trip], trip)).toEqual({ moved: true });
  });

  it("compares content whatever order a place's fields come back in", () => {
    const reordered = {
      ...trip,
      cities: trip.cities.map(({ longitude, latitude, country, name, id, day }) => ({
        day,
        longitude,
        latitude,
        country,
        name,
        id,
      })),
    };
    expect(Object.keys(reordered.cities[0] ?? {})[0]).toBe("day");
    expect(merge([reordered], trip)).toEqual({ moved: true });
  });

  it("takes day 0 as no day, and no first day as a null one", () => {
    const plain: SavedCityList = { id: "p", name: "Plain", cities: [lisbon] };
    const zeroDay = { ...plain, cities: [{ ...lisbon, day: 0 }] };
    expect(merge([zeroDay], plain)).toEqual({ moved: true });
    // A database gives an unset date back as null, which the type has no room for.
    const nullStart = JSON.parse(JSON.stringify({ ...plain, start: null }));
    expect(listContent(nullStart)).toBe(listContent(plain));
  });

  it("keeps both when the same id holds other content, the browser's under a new id", () => {
    const changed = { ...trip, cities: [lisbon] };
    expect(merge([trip], changed)).toEqual({
      moved: false,
      list: { ...changed, id: "new", name: "Trip (2)" },
    });
    const otherStart = { ...trip, start: "2027-03-29" };
    expect(merge([trip], otherStart)).toMatchObject({
      moved: false,
      list: { id: "new" },
    });
  });

  it("saves a list the account doesn't have as it is", () => {
    expect(merge([other], trip)).toEqual({ moved: false, list: trip });
  });

  it("gives a name the account has, in any case, the next free number", () => {
    const taken = [
      { ...other, name: "TRIP" },
      { ...other, id: "a2", name: "trip (2)" },
    ];
    expect(merge(taken, trip)).toEqual({
      moved: false,
      list: { ...trip, name: "Trip (3)" },
    });
  });

  it("refuses to make a list `checkedList` wouldn't pass", () => {
    expect(() =>
      mergeLists([trip], checked({ ...trip, cities: [lisbon] }), () => "x".repeat(65)),
    ).toThrow("merged_list_invalid");
  });

  it("counts a move under a new id whose answer was lost as moved when retried", () => {
    const edited = { ...trip, cities: [lisbon] };
    const first = merge([trip], edited);
    if (first.moved) throw new Error("moved");
    expect(first.list).toMatchObject({ id: "new", name: "Trip (2)" });
    expect(merge([trip, storedList(first.list, undefined)], edited)).toEqual({ moved: true });
  });

  it("counts a list another id already holds, under any name, as moved", () => {
    expect(merge([{ ...trip, id: "a9", name: "Spring" }], trip)).toEqual({ moved: true });
  });

  it("counts a move whose answer was lost after a rename as moved when retried", () => {
    const first = merge([{ ...other, name: "Trip" }], trip);
    if (first.moved) throw new Error("moved");
    expect(first.list.name).toBe("Trip (2)");
    const account = [{ ...other, name: "Trip" }, storedList(first.list, undefined)];
    expect(merge(account, trip)).toEqual({ moved: true });
  });
});

describe("freeName", () => {
  it("cuts a long name to fit its number within the limit", () => {
    const long = `${"x".repeat(MAX_LIST_NAME - 3)} yz`;
    const name = freeName([{ ...other, name: long }], long);
    expect(name).toBe(`${"x".repeat(MAX_LIST_NAME - 4)} (2)`);
    expect(name).toHaveLength(MAX_LIST_NAME);
    const spaced = `${"x".repeat(MAX_LIST_NAME - 5)} abcd`;
    expect(freeName([{ ...other, name: spaced }], spaced)).toBe(
      `${"x".repeat(MAX_LIST_NAME - 5)} (2)`,
    );
  });

  it("never cuts an emoji in half", () => {
    const emoji = `${"x".repeat(MAX_LIST_NAME - 5)}🚗 abc`;
    const name = freeName([{ ...other, name: emoji }], emoji);
    expect(name).toBe(`${"x".repeat(MAX_LIST_NAME - 5)} (2)`);
    expect(name.isWellFormed()).toBe(true);
  });

  it("leaves a free name alone", () => {
    expect(freeName([other], "Trip")).toBe("Trip");
  });
});

const route = {
  address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
  stamp: "abc",
  highlights: ["rain" as const],
};

describe("a list's content with route settings", () => {
  it("reads as it always did for a list without them", () => {
    expect(listContent(trip)).toBe(
      '["2027-03-28",[["1","Lisbon","Portugal",38.7,-9.1,0],["2","Oslo","Norway",59.9,10.7,2]]]',
    );
    expect(listContent({ ...trip, route: null })).toBe(listContent(trip));
  });

  it("tells two lists apart that differ only in their settings", () => {
    expect(listContent({ ...trip, route })).not.toBe(listContent(trip));
    expect(listContent({ ...trip, route })).not.toBe(
      listContent({ ...trip, route: { ...route, highlights: [] } }),
    );
    const { highlights: _, ...unticked } = route;
    expect(listContent({ ...trip, route: unticked })).not.toBe(
      listContent({ ...trip, route: { ...route, highlights: [] } }),
    );
    expect(merge([trip], { ...trip, route })).toMatchObject({ moved: false });
  });

  it("moves a list whose stored settings no longer read without them, never refused", () => {
    const read = readList({ ...trip, route: { ...route, address: "to=x" } });
    expect(merge([], read)).toEqual({ moved: false, list: trip });
  });
});
