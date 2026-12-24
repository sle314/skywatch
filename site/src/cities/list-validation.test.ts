import { describe, expect, it } from "vitest";
import {
  checkedList,
  isIsoDate,
  isListId,
  isSavedList,
  MAX_CITY_ID,
  MAX_LIST_CITIES,
  MAX_LIST_ID,
  MAX_LIST_NAME,
  MAX_PLACE_TEXT,
  nameKey,
  readList,
  storedList,
} from "@/cities/list-validation";

const oslo = { id: "59.9-10.7", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const trip = { id: "a", name: "Trip", cities: [oslo, { ...oslo, id: "2", day: 3 }] };

const problem = (value: unknown) => {
  const checked = checkedList(value);
  return checked.ok ? null : checked.problem;
};

describe("isIsoDate", () => {
  it("knows a real date", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-2-28")).toBe(false);
    expect(isIsoDate(20270228)).toBe(false);
    expect(isIsoDate("0000-01-01")).toBe(false);
    expect(isIsoDate("0001-01-01")).toBe(true);
  });
});

describe("checkedList", () => {
  it("passes a list within every limit, its name trimmed", () => {
    const list = { ...trip, name: "  Trip ", start: "2027-03-28" };
    expect(checkedList(list)).toEqual({ ok: true, list: { ...list, name: "Trip" } });
  });

  it("stores the name with composed accents", () => {
    const checked = checkedList({ ...trip, name: "Zu\u0308rich" });
    expect(checked.ok && checked.list.name).toBe("Z\u00FCrich");
  });

  it("stores only a list's and its places' own fields, and drops a day that can't be one", () => {
    const extra = {
      ...trip,
      owner: "someone",
      cities: [
        { ...oslo, admin: "x", day: 1.5 },
        { ...oslo, id: "2", day: 0 },
      ],
    };
    expect(checkedList(extra)).toEqual({
      ok: true,
      list: { id: "a", name: "Trip", cities: [oslo, { ...oslo, id: "2" }] },
    });
  });

  it("refuses anything that isn't a list", () => {
    for (const value of [
      null,
      "Trip",
      [],
      { ...trip, id: "" },
      { ...trip, id: 7 },
      { ...trip, name: " " },
      { ...trip, name: ["Trip"] },
      { ...trip, cities: [] },
      { ...trip, cities: "Oslo" },
      { ...trip, cities: [{ ...oslo, latitude: 91 }] },
      { ...trip, cities: [{ ...oslo, name: 5 }] },
      { ...trip, start: "2027-02-30" },
      { ...trip, start: null },
      { ...trip, start: "0000-01-01" },
      { ...trip, id: "a\0" },
      { ...trip, name: "Trip \uD83D" },
      { ...trip, cities: [{ ...oslo, name: "Oslo\0" }] },
      { ...trip, cities: [{ ...oslo, country: "\uDE97Norway" }] },
    ]) {
      expect(problem(value)).toBe("invalid");
    }
  });

  it("keeps a whole emoji and refuses a lost half, even where `isWellFormed` is missing", () => {
    const descriptor = Object.getOwnPropertyDescriptor(String.prototype, "isWellFormed");
    Reflect.deleteProperty(String.prototype, "isWellFormed");
    try {
      expect(
        problem({ ...trip, name: "Trip 🚗", cities: [{ ...oslo, name: "Oslo 🌧" }] }),
      ).toBeNull();
      for (const text of ["\uDE97\uD83D", "🚗\uD83D", "a\uDE97"]) {
        expect(problem({ ...trip, name: text })).toBe("invalid");
      }
    } finally {
      if (descriptor) Object.defineProperty(String.prototype, "isWellFormed", descriptor);
    }
  });

  it("refuses text past its limit", () => {
    const long = (length: number) => "x".repeat(length);
    expect(problem({ ...trip, id: long(MAX_LIST_ID) })).toBeNull();
    expect(problem({ ...trip, id: long(MAX_LIST_ID + 1) })).toBe("invalid");
    expect(problem({ ...trip, name: long(MAX_LIST_NAME + 1) })).toBe("invalid");
    expect(problem({ ...trip, cities: [{ ...oslo, id: long(MAX_CITY_ID) }] })).toBeNull();
    expect(problem({ ...trip, cities: [{ ...oslo, id: long(MAX_CITY_ID + 1) }] })).toBe("invalid");
    for (const field of ["name", "country"]) {
      expect(problem({ ...trip, cities: [{ ...oslo, [field]: long(MAX_PLACE_TEXT) }] })).toBeNull();
      expect(problem({ ...trip, cities: [{ ...oslo, [field]: long(MAX_PLACE_TEXT + 1) }] })).toBe(
        "invalid",
      );
    }
  });

  it(`says a list of more than ${MAX_LIST_CITIES} places is too long`, () => {
    const places = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...oslo, id: String(index) }));
    expect(problem({ ...trip, cities: places(MAX_LIST_CITIES) })).toBeNull();
    expect(problem({ ...trip, cities: places(MAX_LIST_CITIES + 1) })).toBe("tooLong");
    const bad = places(MAX_LIST_CITIES + 1).with(0, { ...oslo, name: "Oslo\0" });
    expect(problem({ ...trip, cities: bad })).toBe("tooLong");
  });
});

describe("isSavedList", () => {
  it("reads a list past the limits for new lists, as older lists may be", () => {
    const old = {
      id: "x".repeat(MAX_LIST_ID + 1),
      name: "Old",
      cities: Array.from({ length: MAX_LIST_CITIES + 1 }, (_, index) => ({
        ...oslo,
        id: `${index}`.padStart(MAX_CITY_ID + 1, "0"),
        name: "x".repeat(MAX_PLACE_TEXT + 1),
      })),
    };
    expect(isSavedList(old)).toBe(true);
    expect(problem(old)).toBe("invalid");
  });
});

describe("nameKey", () => {
  it("is the same for names equal in any case or with accents composed or not", () => {
    expect(nameKey("ZU\u0308RICH")).toBe(nameKey("Z\u00FCrich"));
    expect(nameKey("Trip")).not.toBe(nameKey("Trap"));
  });
});

describe("isListId", () => {
  it("is a non-empty string within the limit that a database can store", () => {
    expect(isListId("a")).toBe(true);
    expect(isListId("x".repeat(MAX_LIST_ID))).toBe(true);
    for (const id of ["", "x".repeat(MAX_LIST_ID + 1), "a\0", "\uD800", 5]) {
      expect(isListId(id)).toBe(false);
    }
  });
});

const route = {
  address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
  stamp: "abc",
  highlights: ["rain" as const],
};

describe("a list's route settings", () => {
  it("are kept when they can be written, and make the list invalid when not", () => {
    expect(checkedList({ ...trip, route })).toEqual({ ok: true, list: { ...trip, route } });
    expect(problem({ ...trip, route: { ...route, stamp: "" } })).toBe("invalid");
    expect(problem({ ...trip, route: "settings" })).toBe("invalid");
  });

  it("keep null, which clears them, and leave out a key set to undefined", () => {
    expect(checkedList({ ...trip, route: null })).toEqual({
      ok: true,
      list: { ...trip, route: null },
    });
    const left = checkedList({ ...trip, route: undefined });
    expect(left.ok && "route" in left.list).toBe(false);
  });

  it("are dropped on reading when no save would take them, never the list", () => {
    expect(readList({ ...trip, route })).toEqual({ ...trip, route });
    expect(readList({ ...trip, route: { ...route, address: "to=x" } })).toEqual(trip);
    expect(isSavedList({ ...trip, route: "settings" })).toBe(true);
  });

  it("are stored as written: cleared by null, kept from the stored list when not mentioned", () => {
    const other = { ...route, stamp: "def" };
    expect(storedList({ ...trip, route: null }, route)).toEqual(trip);
    expect(storedList(trip, route)).toEqual({ ...trip, route });
    expect(storedList({ ...trip, route: other }, route)).toEqual({ ...trip, route: other });
    expect(storedList(trip, undefined)).toEqual(trip);
  });
});
