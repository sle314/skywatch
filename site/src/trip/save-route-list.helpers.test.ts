import { describe, expect, it } from "vitest";
import type { CityListDraft } from "@/cities/city-lists";
import type { ListsAnswer } from "@/cities/list-source";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { listStamp, placesStamp } from "@/cities/working-trip";
import { checkedRoute, type ListRoute } from "@/trip/list-route";
import { tieTo } from "@/trip/route-list-tie";
import {
  routeSaveChoice,
  routeUpdateDraft,
  updateLostNote,
  updateOffReasons,
} from "@/trip/save-route-list.helpers";
import type { Highlight } from "@/weather/highlights";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.97 };
const milan = { id: "m", name: "Milan", country: "Italy", latitude: 45.46, longitude: 9.19 };
const lisbon = { id: "l", name: "Lisbon", country: "Portugal", latitude: 38.71, longitude: -9.13 };
const cities: ListCity[] = [zagreb, { ...milan, day: 1 }, { ...lisbon, day: 2 }];
const ends = "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13";

/** Settings leaving at `depart`, with `drive` hours, for the places `cities` from `start`. */
function settings(
  start: string | undefined,
  depart: string,
  { drive = "8", ticked = [] as Highlight[], places = cities } = {},
): ListRoute {
  const address = `${ends}&depart=${encodeURIComponent(depart)}&drive=${drive}`;
  const stamp = placesStamp({ start, cities: places });
  const route = checkedRoute({ address, stamp, highlights: ticked });
  if (!route) throw new Error("no settings");
  return route;
}

/** A list saved from a route leaving on 1 February, beyond the forecast. */
const list: SavedCityList = {
  id: "trip",
  name: "Trip",
  cities,
  start: "2027-02-01",
  route: settings("2027-02-01", "2027-02-01T08:00"),
};
/** The route it opened as, the forecast moving its date to 3 January. */
const draftOn = (start: string, route: Partial<Parameters<typeof settings>[2]> = {}) => ({
  name: "Zagreb → Lisbon",
  cities: route.places ?? cities,
  start,
  route: settings(start, `${start}T08:00`, route),
});
const opened = tieTo(list, "2027-01-03", [], null);
const read = (...lists: SavedCityList[]): ListsAnswer => ({ ok: true, lists });
const choice = (draft: CityListDraft, shown = read(list), tie = opened) =>
  routeSaveChoice(shown, tie, draft, t);

describe("routeSaveChoice", () => {
  it("offers no update without a list the route came from, or that list not found", () => {
    expect(routeSaveChoice(read(list), null, draftOn("2027-01-03"), t)).toBeNull();
    expect(
      choice(draftOn("2027-01-03"), read({ ...list, id: "other", cities: [zagreb, lisbon] })),
    ).toBeNull();
    expect(routeSaveChoice(read(list), opened, null, t)).toBeNull();
  });

  it("finds the list by its id, else the only one holding what it held", () => {
    expect(choice(draftOn("2027-01-03"))?.list.id).toBe("trip");
    expect(choice(draftOn("2027-01-03"), read({ ...list, id: "moved" }))?.list.id).toBe("moved");
    const twins = read({ ...list, id: "a" }, { ...list, id: "b", name: "B" });
    expect(choice(draftOn("2027-01-03"), twins)).toBeNull();
  });

  it("offers no update for a route between other ends than the list's", () => {
    const elsewhere = draftOn("2027-01-03", { places: [zagreb, { ...milan, day: 1 }] });
    expect(choice(elsewhere)).toBeNull();
  });

  it("has nothing to update right after opening, the date the forecast moved kept as the list's", () => {
    const source = choice(draftOn("2027-01-03"));
    expect(source).toMatchObject({
      openedFrom: "savedLists.openedFrom Trip",
      updateLabel: "savedLists.updateNamed Trip",
      unchanged: "savedLists.unchanged Trip",
      changedSince: null,
      confirm: null,
      canUpdate: false,
    });
    expect(source?.draft).toEqual({ name: "Trip", cities, start: "2027-02-01", route: list.route });
  });

  it("keeps the list's date when updating other settings, stamped so the list opens with them", () => {
    const source = choice(draftOn("2027-01-03", { drive: "4" }));
    expect(source?.canUpdate).toBe(true);
    expect(source?.draft.start).toBe("2027-02-01");
    const address = new URLSearchParams(source?.draft.route?.address);
    expect(address.get("depart")).toBe("2027-02-01T08:00");
    expect(address.get("drive")).toBe("4");
    expect(source?.draft.route?.stamp).toBe(placesStamp(list));
  });

  it("saves a new date once the route leaves on another", () => {
    const source = choice(draftOn("2026-12-28"));
    expect(source?.draft.start).toBe("2026-12-28");
    expect(new URLSearchParams(source?.draft.route?.address).get("depart")).toBe(
      "2026-12-28T08:00",
    );
  });

  it("saves the route's date over a first day that has gone", () => {
    const past: SavedCityList = {
      ...list,
      start: "2026-12-01",
      route: settings("2026-12-01", "2026-12-01T08:00"),
    };
    const source = choice(draftOn("2026-12-19"), read(past), tieTo(past, "2026-12-19", [], null));
    expect(source?.draft.start).toBe("2026-12-19");
    expect(new URLSearchParams(source?.draft.route?.address).get("depart")).toBe(
      "2026-12-19T08:00",
    );
    expect(source?.canUpdate).toBe(true);
  });

  it("offers no update for a list without route settings, whose towns were chosen by hand", () => {
    const old: SavedCityList = { id: "old", name: "Old", cities, start: "2027-02-01" };
    expect(choice(draftOn("2027-01-03"), read(old), tieTo(old, "2027-01-03", [], null))).toBeNull();
  });

  it("says it was opened from the list only when it was, not when saved as it", () => {
    const saved = { ...opened, opened: false };
    expect(choice(draftOn("2027-01-03"), read(list), saved)?.openedFrom).toBeNull();
    expect(choice(draftOn("2027-01-03"))?.openedFrom).toBe("savedLists.openedFrom Trip");
  });

  it("takes the date from the list's first day for a list edited since saving", () => {
    const edited = { ...list, cities: [zagreb, { ...milan, day: 2 }, { ...lisbon, day: 3 }] };
    const fromEdited = choice(
      draftOn("2027-01-03"),
      read(edited),
      tieTo(edited, "2027-01-03", [], null),
    );
    expect(fromEdited?.draft.start).toBe("2027-02-01");
  });

  it("warns and confirms when the list changed since the route came from it", () => {
    const changed = { ...list, name: "Trip", cities: [zagreb, lisbon] };
    const source = choice(draftOn("2027-01-03"), read(changed));
    expect(source?.changedSince).toBe("savedLists.changedSince Trip");
    expect(source?.confirm).toBe("savedLists.confirmReplace Trip");
    // Changed since, the route's own date is saved.
    expect(source?.draft.start).toBe("2027-01-03");
  });

  it("turns Update off while the lists shown are those held here", () => {
    const held: ListsAnswer = { ok: true, lists: [list], heldHere: true };
    expect(choice(draftOn("2027-01-03", { drive: "4" }), held)?.canUpdate).toBe(false);
  });

  it("clears the settings when the route's are too long to keep", () => {
    const tooLong = { ...draftOn("2027-01-03"), route: null };
    expect(choice(tooLong)?.draft.route).toBeNull();
    expect(choice(tooLong)?.canUpdate).toBe(true);
  });

  it("keeps a list's ticks until they change after opening", () => {
    // Kept with none, opened in a browser with Rain ticked.
    const tie = tieTo(list, "2027-01-03", ["rain"], null);
    const same = choice(draftOn("2027-01-03", { ticked: ["rain"] }), read(list), tie);
    expect(same?.unchanged).toBe("savedLists.unchanged Trip");
    const more = choice(draftOn("2027-01-03", { ticked: ["rain", "fog"] }), read(list), tie);
    expect(more?.draft.route?.highlights).toEqual(["rain", "fog"]);
  });
});

describe("updateOffReasons", () => {
  it("names every reason Update is off, none without a list to update", () => {
    const unchanged = choice(draftOn("2027-01-03"));
    const changed = choice(draftOn("2027-01-03", { drive: "4" }));
    expect(updateOffReasons(null, false, true, true)).toEqual([]);
    expect(updateOffReasons(changed, true, false, false)).toEqual([]);
    expect(updateOffReasons(unchanged, true, false, false)).toEqual(["unchanged"]);
    expect(updateOffReasons(changed, false, true, false)).toEqual(["held", "busy"]);
    expect(updateOffReasons(changed, true, false, true)).toEqual(["lost"]);
  });
});

describe("updateLostNote", () => {
  it("tells a list deleted from one out of reach or no longer fitting the route", () => {
    const changed = choice(draftOn("2027-01-03", { drive: "4" }));
    const { route: _, ...plain } = list;
    expect(updateLostNote(read(), list.id, null)).toBe("lists.gone");
    const held = (...lists: SavedCityList[]): ListsAnswer => ({ ok: true, lists, heldHere: true });
    expect(updateLostNote(held(list), list.id, changed)).toBe("savedLists.cantReach");
    expect(updateLostNote(held(), list.id, null)).toBe("savedLists.cantReach");
    expect(updateLostNote(read(plain), list.id, null)).toBe("savedLists.noLongerFits");
    expect(updateLostNote(read(list), list.id, changed)).toBeNull();
    expect(updateLostNote({ ok: false, error: "unavailable" }, list.id, null)).toBeNull();
  });
});

describe("routeUpdateDraft", () => {
  it("stores no ticks as none once they were all unticked after opening", () => {
    const tie = tieTo(list, "2027-01-03", ["rain"], null);
    const ticked = {
      ...list,
      route: settings("2027-02-01", "2027-02-01T08:00", { ticked: ["rain"] }),
    };
    const draft = routeUpdateDraft(ticked, tie, draftOn("2027-01-03"));
    expect(draft.route?.highlights).toEqual([]);
    expect(choice(draftOn("2027-01-03"), read(ticked), tie)?.canUpdate).toBe(true);
  });

  it("stamps the settings with the first day kept", () => {
    const draft = routeUpdateDraft(list, opened, draftOn("2027-01-03", { drive: "4" }));
    expect(draft.route?.stamp).toBe(placesStamp({ start: "2027-02-01", cities }));
    expect(listStamp({ ...list, route: draft.route ?? undefined })).not.toBe(listStamp(list));
  });
});
