import { describe, expect, it } from "vitest";
import {
  addTrips,
  type Comparison,
  causeOf,
  columns,
  departureState,
  movedToNextDay,
  NO_COMPARISON,
  newTripOrigin,
  pinned,
  removeEntry,
  restoreStopped,
  selectShownCopy,
  shownNeighbour,
  syncStep,
  undoRemove,
  waitingSearches,
  withoutTrip,
} from "@/trip/comparison/comparison.helpers";

const now = new Date(2026, 11, 19, 9, 30);
const trip = (depart: string, extra = "") =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}${extra}`;
const a = trip("2026-12-19T10:00");
const b = trip("2026-12-20T10:00");
const c = trip("2026-12-21T10:00");
const d = trip("2026-12-22T10:00");

let ids = 0;
const options = { now, makeId: () => `id-${++ids}` };
const comparing = (others: string[], selectedAt = 0): Comparison => ({
  others: others.map((each, index) => ({ id: `c${index}`, trip: each })),
  selectedAt,
  selectedId: "shown",
});
const tripsOf = (comparison: Comparison, selected: string | null) =>
  columns(comparison, selected).map((column) =>
    column.selected ? `*${column.trip}` : column.trip,
  );

describe("pinned", () => {
  it("fixes a timed trip leaving now to the next full hour, and keeps an untimed one untimed", () => {
    const leavingNow = "from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13";
    expect(pinned(leavingNow, now)).toBe(`${leavingNow}&depart=2026-12-19T10%3A00`);
    expect(pinned(`${leavingNow}&depart=none`, now)).toBe(`${leavingNow}&depart=none`);
  });
});

describe("adding and removing trips", () => {
  it("adds after the last column, leaving out duplicates unless copies, up to five trips", () => {
    const one = addTrips(NO_COMPARISON, a, [b, a, b], options);
    expect(tripsOf(one, a)).toEqual([`*${a}`, b]);
    const copies = addTrips(one, a, [a, a, a, a], { ...options, copy: true });
    expect(copies.others).toHaveLength(4);
    // A new trip's empty column doesn't count toward the five.
    expect(addTrips(comparing([a, b, c]), null, [d], options).others).toHaveLength(4);
  });

  it("puts a removed trip back where it stood, unless it would be a duplicate", () => {
    const start = comparing([b, c], 1);
    const { comparison, removed } = removeEntry(start, "c0");
    expect(tripsOf(comparison, a)).toEqual([`*${a}`, c]);
    if (!removed) throw new Error("nothing removed");
    const back = undoRemove(comparison, a, removed, now);
    expect(back && tripsOf(back, a)).toEqual([b, `*${a}`, c]);
    expect(undoRemove(comparison, b, removed, now)).toBeNull();
  });

  it("drops a column holding the trip shown now, as Undo after Stop comparing puts the rest back", () => {
    expect(tripsOf(withoutTrip(comparing([a, b], 2), b, now), c)).toEqual([a, `*${c}`]);
  });
});

describe("selectShownCopy", () => {
  it("moves only the outline to a column holding a copy of the trip shown", () => {
    const moved = selectShownCopy(comparing([a], 1), "c0", a, now);
    expect(tripsOf(moved, a)).toEqual([`*${a}`, a]);
    expect(moved.selectedId).toBe("c0");
  });
});

describe("syncStep", () => {
  it("leaves the columns alone on a form edit or the account's trip", () => {
    const start = comparing([b]);
    expect(syncStep({ kind: "edit" }, start, a, c, options).comparison).toBe(start);
    expect(syncStep({ kind: "account" }, start, a, c, options).comparison).toBe(start);
  });

  it("keeps New trip's trip where it stood and puts the empty column last", () => {
    const start = comparing([b], 0);
    const cause = { kind: "newTrip" as const, carried: a, keep: true };
    const { comparison } = syncStep(cause, start, a, null, options);
    expect(tripsOf(comparison, null)).toEqual([a, b, "*null"]);
    const without = syncStep({ ...cause, keep: false }, start, a, null, options).comparison;
    expect(without).toBe(start);
    const full = comparing([b, c, d, trip("2026-12-23T10:00")], 0);
    expect(syncStep(cause, full, a, null, options).comparison).toBe(full);
  });

  it("moves only the outline on Select: the trip shown before keeps its place", () => {
    const start = comparing([b, c], 0);
    const { comparison } = syncStep({ kind: "select", id: "c1" }, start, a, c, options);
    expect(tripsOf(comparison, c)).toEqual([a, b, `*${c}`]);
    expect(comparison.selectedId).toBe("c1");
    // From a new trip's empty column, nothing is kept in its place.
    const empty = comparing([a, b], 2);
    expect(
      tripsOf(syncStep({ kind: "select", id: "c0" }, empty, null, a, options).comparison, a),
    ).toEqual([`*${a}`, b]);
  });

  it("keeps the trip an opening replaced, or says it couldn't for want of room", () => {
    const kept = syncStep({ kind: "opened" }, comparing([b]), a, c, options);
    expect(tripsOf(kept.comparison, c)).toEqual([a, `*${c}`, b]);
    const full = comparing([b, c, d, trip("2026-12-23T10:00")]);
    const opened = syncStep({ kind: "opened" }, full, a, trip("2026-12-24T10:00"), options);
    expect(opened).toEqual({
      comparison: full,
      undo: { kind: "replaced", trip: a, column: full.selectedAt },
    });
    // Opening a trip a column holds selects that column.
    const match = syncStep({ kind: "opened" }, comparing([b]), a, b, options).comparison;
    expect(tripsOf(match, b)).toEqual([a, `*${b}`]);
  });

  it("selects a column Back or Forward lands on, keeping the trip left, and else changes nothing", () => {
    const afterSelect = comparing([a], 1);
    const back = syncStep({ kind: "unmarked" }, afterSelect, b, a, options).comparison;
    expect(tripsOf(back, a)).toEqual([`*${a}`, b]);
    const elsewhere = syncStep({ kind: "unmarked" }, afterSelect, b, c, options);
    expect(elsewhere.comparison).toBe(afterSelect);
    // Back to a column just removed keeps the trip it was compared with.
    const removed = { ...options, removed: c };
    const toRemoved = syncStep({ kind: "unmarked" }, afterSelect, b, c, removed);
    expect(tripsOf(toRemoved.comparison, c)).toEqual([a, b, `*${c}`]);
  });
});

describe("a stale departure", () => {
  it("tells a trip already left or past the forecast, and moves it to the next possible day", () => {
    expect(departureState(trip("2026-12-19T10:00"), now)).toBe("ahead");
    expect(departureState(trip("2026-12-19T09:00"), now)).toBe("started");
    expect(departureState(trip("2026-12-17T10:00"), now)).toBe("left");
    expect(departureState(trip("2027-02-01T10:00"), now)).toBe("beyond");
    expect(movedToNextDay(trip("2026-12-17T08:00"), now)).toBe(trip("2026-12-20T08:00"));
    expect(movedToNextDay(trip("2026-12-17T11:00"), now)).toBe(trip("2026-12-19T11:00"));
    const held = [trip("2026-12-20T08:00")];
    expect(movedToNextDay(trip("2026-12-17T08:00"), now, held)).toBe(trip("2026-12-21T08:00"));
  });
});

describe("causeOf", () => {
  it("takes a mark that names another trip as no mark, so a stale one can't eat a later change", () => {
    expect(causeOf({ kind: "edit", trip: a }, a, now)).toEqual({ kind: "edit" });
    expect(causeOf({ kind: "edit", trip: a }, c, now)).toEqual({ kind: "unmarked" });
    expect(causeOf({ kind: "select", expected: b, id: "c0" }, b, now)).toEqual({
      kind: "select",
      id: "c0",
    });
    expect(causeOf({ kind: "opened", trip: c }, c, now)).toEqual({ kind: "opened" });
    expect(causeOf({ kind: "opened", trip: a }, c, now)).toEqual({ kind: "unmarked" });
  });
});

describe("New trip's column", () => {
  it("goes back to the trip New trip kept, the column before the empty one", () => {
    const start = comparing([a, c], 1);
    const cause = { kind: "newTrip" as const, carried: b, keep: true };
    const { comparison } = syncStep(cause, start, b, null, options);
    expect(tripsOf(comparison, null)).toEqual([a, b, c, "*null"]);
    expect(newTripOrigin(comparison)?.trip).toBe(b);
    expect(newTripOrigin(NO_COMPARISON)).toBeNull();
  });
});

describe("waitingSearches", () => {
  it("counts the trips waiting for routes and one search per set of places", () => {
    const rome = "from=Rome%2CItaly%2C41.89%2C12.51&to=Lisbon%2CPortugal%2C38.72%2C-9.13";
    const waiting = comparing([b, c, rome]);
    const held = () => false;
    expect(waitingSearches(waiting, null, { searchAllowed: false, held })).toEqual({
      trips: 3,
      searches: 2,
    });
    expect(waitingSearches(waiting, null, { searchAllowed: true, held })).toEqual({
      trips: 0,
      searches: 0,
    });
  });
});

describe("removing the trip shown, and Use this trip", () => {
  it("shows the next column in its place, else the one before, and Undo puts it back", () => {
    const middle = comparing([a, c], 1);
    expect(shownNeighbour(middle)).toEqual({ id: "c1", trip: c });
    expect(shownNeighbour(comparing([a], 1))?.trip).toBe(a);
    const step = syncStep({ kind: "select", id: "c1", after: "remove" }, middle, b, c, options);
    expect(tripsOf(step.comparison, c)).toEqual([a, `*${c}`]);
    const back =
      step.undo?.kind === "removed" && undoRemove(step.comparison, c, step.undo.removed, now);
    expect(back && tripsOf(back, c)).toEqual([a, b, `*${c}`]);
  });

  it("ends comparing on Use, and Undo after Back keeps both trips", () => {
    const step = syncStep(
      { kind: "select", id: "c1", after: "use" },
      comparing([a, c], 1),
      b,
      c,
      options,
    );
    expect(step.comparison).toEqual(NO_COMPARISON);
    expect(step.undo).toMatchObject({ kind: "stopped", shown: c });
    const stopped = step.undo?.kind === "stopped" ? step.undo.comparison : NO_COMPARISON;
    const restored = (kept: string, from = stopped) => restoreStopped(from, c, kept, options);
    expect(tripsOf(restored(c).comparison, c)).toEqual([a, b, `*${c}`]);
    // Back showed b again: its column is selected and c keeps one.
    expect(tripsOf(restored(b).comparison, b)).toEqual([a, `*${b}`, c]);
    // Another trip opened since, with no room left: c is let go with an Undo, as an opening would.
    const full = comparing([a, b, d, trip("2026-12-23T10:00")], 2);
    const e = trip("2026-12-24T10:00");
    expect(restored(e, full)).toEqual({
      comparison: full,
      undo: { kind: "replaced", trip: c, column: 2 },
    });
  });
});
