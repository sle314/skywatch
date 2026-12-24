import { describe, expect, it } from "vitest";
import type { ListsAnswer } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { saveChoice } from "@/cities/save-cities.helpers";
import { updateDraft } from "@/cities/saved-lists.helpers";
import { listStamp, tripSavedAs, tripWithCities, type WorkingTrip } from "@/cities/working-trip";
import { compareOpening } from "@/forecast/forecast-workspace.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const today = new Date(2026, 11, 19, 9);
const list: SavedCityList = {
  id: "l",
  name: "Trip",
  cities: [lisbon, { ...oslo, day: 2 }],
  start: "2026-12-21",
};
const read = (...lists: SavedCityList[]): ListsAnswer => ({ ok: true, lists });
const opened = (saved: SavedCityList) => compareOpening(saved, today).trip;

describe("saveChoice", () => {
  it("offers only a new list for cities from no list, or a list not found", () => {
    expect(saveChoice(read(list), { cities: [lisbon] }, t)).toEqual({
      source: null,
      cantReach: null,
    });
    const gone = { cities: [lisbon], list: { id: "gone", stamp: "x" } };
    expect(saveChoice(read(list), gone, t).source).toBeNull();
  });

  it("finds a list a move into the account stored under another id by what it held", () => {
    const held = {
      cities: list.cities,
      start: list.start,
      list: { id: "held", stamp: listStamp(list) },
    };
    const { source } = saveChoice(read({ ...list, id: "moved" }), held, t);
    expect(source?.list.id).toBe("moved");
    expect(source?.changedSince).toBeNull();
  });

  it("finds no list by what it held when two lists hold the same", () => {
    const held = {
      cities: list.cities,
      start: list.start,
      list: { id: "held", stamp: listStamp(list) },
    };
    const twins = read({ ...list, id: "one" }, { ...list, id: "two", name: "Copy" });
    expect(saveChoice(twins, held, t).source).toBeNull();
  });

  it("offers to update the list the cities came from, under its current name", () => {
    const changed = tripWithCities(opened(list), [lisbon], { shown: "2026-12-21", compare: true });
    const renamed = { ...list, name: "Holiday" };
    const { source } = saveChoice(read(renamed), changed, t);
    expect(source).toMatchObject({
      openedFrom: "savedLists.openedFrom Holiday",
      updateLabel: "savedLists.updateNamed Holiday",
      unchanged: null,
      changedSince: null,
      confirm: null,
      canUpdate: true,
    });
  });

  it("has nothing to update right after opening, a past or far first day included", () => {
    for (const start of ["2026-12-21", "2026-12-01", "2027-02-01"]) {
      const saved = { ...list, start };
      const { source } = saveChoice(read(saved), opened(saved), t);
      expect(source?.unchanged).toBe("savedLists.unchanged Trip");
      expect(source?.canUpdate).toBe(false);
    }
  });

  it("keeps a first day beyond the forecast the trip still starts on when updating", () => {
    const far = { ...list, start: "2027-02-01" };
    const trip = opened(far);
    expect(trip.start).not.toBe(far.start);
    const changed = tripWithCities(trip, [{ ...lisbon, day: 1 }, oslo], {
      shown: trip.start ?? "",
      compare: true,
    });
    const { source } = saveChoice(read(far), changed, t);
    expect(source?.canUpdate).toBe(true);
    expect(source?.draft.start).toBe("2027-02-01");
    const stepped = { ...changed, start: "2026-12-22" };
    expect(saveChoice(read(far), stepped, t).source?.draft.start).toBe("2026-12-22");
  });

  it("keeps the day the trip opened on standing for the list's own once the days move on", () => {
    for (const start of ["2026-12-01", "2027-02-01"]) {
      const saved = { ...list, start };
      const trip = compareOpening(saved, new Date(2026, 11, 18, 9)).trip;
      expect(trip.start).not.toBe(opened(saved).start);
      const { source } = saveChoice(read(saved), trip, t);
      expect(source?.unchanged).toBe("savedLists.unchanged Trip");
      const changed = { ...trip, cities: [{ ...lisbon, day: 1 }, oslo] };
      expect(saveChoice(read(saved), changed, t).source?.draft.start).toBe(start);
    }
  });

  it("has nothing to update right after updating a list with a first day beyond the forecast", () => {
    const far = { ...list, start: "2027-02-01" };
    const trip = { ...opened(far), cities: [{ ...lisbon, day: 1 }, oslo] };
    const { source } = saveChoice(read(far), trip, t);
    const updated = { ...far, cities: trip.cities, start: source?.draft.start };
    const tied = tripSavedAs(trip, updated, trip.start);
    expect(updated.start).toBe("2027-02-01");
    expect(tied).not.toBeNull();
    if (tied) expect(saveChoice(read(updated), tied, t).source?.canUpdate).toBe(false);
  });

  it("updates a list changed since with the trip's own first day", () => {
    const far = { ...list, start: "2027-02-01" };
    const trip = opened(far);
    const edited = { ...far, cities: [lisbon] };
    expect(saveChoice(read(edited), trip, t).source?.draft.start).toBe(trip.start);
  });

  it("has nothing to update for a list without days, which keeps its own first day", () => {
    const flat = { ...list, cities: [lisbon, oslo] };
    expect(saveChoice(read(flat), opened(flat), t).source?.canUpdate).toBe(false);
  });

  it("has nothing to update for a list with days and no first day, just opened", () => {
    // An untimed route saved as a list: days, no first day; Compare shows today.
    const untimed = { id: "l", name: "Trip", cities: list.cities };
    const trip = opened(untimed);
    expect(trip.start).toBeUndefined();
    expect(saveChoice(read(untimed), trip, t).source?.canUpdate).toBe(false);
  });

  it("has nothing to update after saving a trip with days and no first day", () => {
    const trip: WorkingTrip = { cities: list.cities };
    const saved = { ...list, start: "2026-12-19" };
    const tied = tripSavedAs(trip, saved);
    expect(tied).not.toBeNull();
    if (tied) expect(saveChoice(read(saved), tied, t).source?.canUpdate).toBe(false);
  });

  it("updates with the trip's own first day, not the day shown", () => {
    const trip = {
      cities: [{ ...lisbon, day: 1 }, oslo],
      list: { id: "l", stamp: listStamp(list) },
    };
    const { source } = saveChoice(read(list), trip, t);
    expect(source?.draft).toEqual(updateDraft(list, trip.cities, undefined));
    expect(source?.draft.start).toBeUndefined();
  });

  it("turns Update off for a list held while the account is out of reach", () => {
    const held: ListsAnswer = { ok: true, lists: [list], heldHere: true };
    const trip = { cities: [lisbon], list: { id: "l", stamp: listStamp(list) } };
    expect(saveChoice(held, trip, t).source?.canUpdate).toBe(false);
  });

  it("says it can't reach the list when the account is out of reach and it isn't held", () => {
    const held: ListsAnswer = { ok: true, lists: [], heldHere: true };
    const trip = { cities: [lisbon], list: { id: "l", stamp: "x" } };
    expect(saveChoice(held, trip, t)).toEqual({
      source: null,
      cantReach: "savedLists.cantReach",
    });
  });

  it("warns and confirms when the list changed since the cities came from it", () => {
    const trip = opened(list);
    const edited = { ...list, cities: [lisbon] };
    expect(saveChoice(read(edited), trip, t).source).toMatchObject({
      changedSince: "savedLists.changedSince Trip",
      confirm: "savedLists.confirmReplace Trip",
      canUpdate: true,
    });
    const renamed = { ...list, name: "Holiday" };
    expect(saveChoice(read(renamed), trip, t).source?.changedSince).toBeNull();
  });
});

describe("saveChoice with route settings", () => {
  const route = { address: "from=a&to=b", stamp: "abc" };
  const routed = { ...list, route };

  it("updates the list leaving its stored settings as they are", () => {
    const changed = tripWithCities(opened(routed), [lisbon], {
      shown: "2026-12-21",
      compare: true,
    });
    const source = saveChoice(read(routed), changed, t).source;
    expect(source?.canUpdate).toBe(true);
    expect(source && "route" in source.draft).toBe(false);
  });

  it("has nothing to update right after opening a list with settings", () => {
    expect(saveChoice(read(routed), opened(routed), t).source?.unchanged).toBe(
      "savedLists.unchanged Trip",
    );
  });
});
