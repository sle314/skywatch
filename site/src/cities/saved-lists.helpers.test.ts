import { describe, expect, it, vi } from "vitest";
import {
  answerHere,
  browserListsNote,
  heldMovedNotes,
  heldNote,
  isFromHere,
  keptNote,
  listDraft,
  listErrorText,
  rereadHere,
  savedListsView,
  savedText,
  showsHeld,
  thrownAnswer,
  updateDraft,
  whileBusy,
  withoutHeld,
} from "@/cities/saved-lists.helpers";
import { loadedTrip, tripStart } from "@/cities/working-trip";

describe("savedListsView", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;

  it("sums up each list's route in order", () => {
    const cities = ["Lisbon", "Porto"].map((name, i) => ({
      id: String(i),
      name,
      country: "",
      latitude: 0,
      longitude: 0,
    }));
    const [row] = savedListsView([{ id: "a", name: "Trip", cities }], t);
    expect(row?.summary).toBe('savedLists.summary {"count":2,"days":1,"route":"Lisbon → Porto"}');
  });

  it("says how many days a list with days runs over", () => {
    const cities = ["Lisbon", "Porto"].map((name, i) => ({
      id: String(i),
      name,
      country: "",
      latitude: 0,
      longitude: 0,
      day: i * 2,
    }));
    const [row] = savedListsView([{ id: "a", name: "Trip", cities }], t);
    expect(row?.summary).toBe(
      'savedLists.summaryDays {"count":2,"days":3,"route":"Lisbon → Porto"}',
    );
  });
});

describe("listDraft", () => {
  const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };

  it("keeps the trip's first day only when it has one", () => {
    expect(listDraft("Trip", [city], undefined)).toEqual({ name: "Trip", cities: [city] });
    expect(listDraft("Trip", [{ ...city, day: 1 }], "2026-12-21")).toEqual({
      name: "Trip",
      cities: [{ ...city, day: 1 }],
      start: "2026-12-21",
    });
  });
});

describe("updateDraft", () => {
  const city = { id: "a", name: "A", country: "", latitude: 0, longitude: 0 };
  const reachable = ["2026-12-20", "2026-12-31", "2027-01-04"];

  it("keeps the departure of a route reached within its first day", () => {
    const route = { id: "r", name: "Route", cities: [city], start: "2026-12-31" };
    const trip = loadedTrip(route, reachable);
    const start = tripStart(trip, { shown: "2026-12-31", compare: true });
    expect(start).toBeUndefined();
    expect(updateDraft(route, trip.cities, start)).toEqual({
      name: "Route",
      cities: [city],
      start: "2026-12-31",
    });
  });

  it("goes by the trip's own first day once it has days", () => {
    const list = { id: "r", name: "Route", cities: [city], start: "2026-12-31" };
    const days = [{ ...city, day: 1 }];
    expect(updateDraft(list, days, "2026-12-21")).toMatchObject({ start: "2026-12-21" });
    expect(updateDraft(list, days, undefined)).toEqual({ name: "Route", cities: days });
  });
});

describe("listErrorText", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;

  it("names each reason, with the limit where there is one", () => {
    expect(listErrorText("duplicate", t)).toBe("savedLists.duplicate");
    expect(listErrorText("tooLong", t)).toBe('savedLists.tooLong {"max":250}');
    expect(listErrorText("tooMany", t)).toBe('savedLists.tooMany {"max":100}');
    expect(listErrorText("unavailable", t)).toBe("savedLists.unavailable");
    expect(listErrorText("signedOut", t)).toBe("savedLists.signedOut");
    expect(listErrorText("storageFailed", t)).toBe("savedLists.storageFailed");
  });
});

describe("keptNote", () => {
  const t = (key: string) => key;

  it("says where the lists are, or that it isn't known yet", () => {
    expect(keptNote("account", false, t)).toEqual({
      text: "savedLists.keptInAccount",
      failed: false,
    });
    expect(keptNote("browser", false, t)).toEqual({
      text: "savedLists.keptInBrowser",
      failed: false,
    });
    expect(keptNote("unknown", false, t)).toEqual({
      text: "savedLists.keptNowhereYet",
      failed: false,
    });
  });

  it("fails once the check has taken too long, and only while it is still unknown", () => {
    expect(keptNote("unknown", true, t)).toEqual({
      text: "savedLists.keptCheckFailed",
      failed: true,
    });
    expect(keptNote("account", true, t)).toEqual({
      text: "savedLists.keptInAccount",
      failed: false,
    });
  });
});

describe("answers from where lists were kept", () => {
  const accountA = { place: "account" as const, account: "account-a" };
  const browser = { place: "browser" as const, account: null };
  const fromAccount = { ...accountA, answer: { ok: true as const, lists: [] } };

  it("drops an answer from before the place changed: a move or slow read the session expired in", () => {
    expect(isFromHere(fromAccount, browser)).toBe(false);
    expect(isFromHere({ place: "unknown", account: null }, accountA)).toBe(false);
  });

  it("drops an answer from another account, so its lists are never copied into this one", () => {
    expect(isFromHere(fromAccount, { ...accountA, account: "account-b" })).toBe(false);
    expect(answerHere(fromAccount, { ...accountA, account: "account-b" })).toBeNull();
  });

  it("keeps an answer from where lists are still kept", () => {
    expect(isFromHere(fromAccount, accountA)).toBe(true);
    expect(answerHere(fromAccount, accountA)).toBe(fromAccount.answer);
  });

  it("shows an answer from elsewhere as still loading", () => {
    expect(answerHere(fromAccount, browser)).toBeNull();
    expect(answerHere(null, accountA)).toBeNull();
  });

  it("gives a change the read made again, failed or not, only while lists stay where it was viewed", () => {
    const failed = { ...accountA, answer: { ok: false as const, error: "unavailable" as const } };
    expect(rereadHere(accountA, fromAccount, accountA)).toBe(fromAccount.answer);
    expect(rereadHere(accountA, failed, accountA)).toBe(failed.answer);
    // The session found expired during the read: the edit must not land in this browser.
    expect(rereadHere(accountA, fromAccount, browser)).toBeNull();
    // Already expired when the read started, which then read this browser's lists.
    expect(rereadHere(accountA, { ...browser, answer: fromAccount.answer }, browser)).toBeNull();
  });
});

describe("thrownAnswer", () => {
  it("logs a call that threw and answers a failure for where the lists are kept", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(thrownAnswer(new TypeError("boom"), "account")).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(thrownAnswer("odd", "browser")).toEqual({ ok: false, error: "storageFailed" });
    expect(error).toHaveBeenCalledWith("saved_lists_call_threw", { error: "boom" });
    expect(error).toHaveBeenCalledWith("saved_lists_call_threw", { error: "odd" });
    error.mockRestore();
  });
});

describe("browserListsNote", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;
  const list = listDraft("Coast", []);
  const saved = [{ ...list, id: "a" }];

  it("offers to move the lists left in this browser when signed in", () => {
    expect(browserListsNote("account", saved, false, t)).toEqual({
      move: { label: 'savedLists.browserLists {"count":1}' },
      unreadable: null,
    });
    expect(browserListsNote("account", [], false, t)).toEqual({ move: null, unreadable: null });
  });

  it("says when they can't be read, rather than showing none", () => {
    expect(browserListsNote("account", null, false, t)).toEqual({
      move: null,
      unreadable: "savedLists.unreadable",
    });
  });

  it("says nothing when the lists shown are this browser's, or where they are kept isn't known", () => {
    expect(browserListsNote("browser", null, false, t)).toEqual({ move: null, unreadable: null });
    expect(browserListsNote("unknown", saved, false, t)).toEqual({ move: null, unreadable: null });
  });

  it("offers nothing while the account can't be reached, as the lists shown are these", () => {
    expect(browserListsNote("account", saved, true, t)).toEqual({ move: null, unreadable: null });
  });
});

describe("lists held in this browser", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}${values ? ` ${JSON.stringify(values)}` : ""}`;
  const lists = [{ ...listDraft("Coast", []), id: "a" }];

  it("are named as this browser's while the account can't be reached", () => {
    expect(heldNote({ ok: true, lists, heldHere: true }, t)).toBe("savedLists.heldHere");
    expect(heldNote({ ok: true, lists }, t)).toBeNull();
    expect(heldNote({ ok: false, error: "unavailable" }, t)).toBeNull();
    expect(heldNote(null, t)).toBeNull();
  });

  it("are counted once moved, naming any renamed, and offered for removal while still held", () => {
    const alps = { id: "alps", name: "Alps", error: "tooMany" as const };
    expect(
      heldMovedNotes(
        {
          ok: true,
          lists,
          moved: [
            { name: "Coast", as: "Coast" },
            { name: "Trip", as: "Trip (2)" },
          ],
          notMoved: [alps],
        },
        t,
      ),
    ).toEqual({
      notes: [
        'savedLists.heldMoved {"count":2}',
        'savedLists.heldRenamed {"name":"Trip","as":"Trip (2)"}',
      ],
      kept: [
        {
          list: alps,
          text: 'savedLists.heldNotMoved {"name":"Alps","reason":"savedLists.tooMany {\\"max\\":100}"}',
          removeLabel: 'savedLists.removeHeld {"name":"Alps"}',
        },
      ],
    });
    const none = { notes: [], kept: [] };
    expect(heldMovedNotes({ ok: true, lists, moved: [], notMoved: [] }, t)).toEqual(none);
    expect(heldMovedNotes({ ok: true, lists }, t)).toEqual(none);
    expect(heldMovedNotes(null, t)).toEqual(none);
  });

  it("drop a removed held list's note, and its row where the held lists are shown", () => {
    const alps = { id: "alps", name: "Alps", error: "tooMany" as const };
    const coast = { id: "coast", name: "Coast", error: "invalid" as const };
    const reached = { ok: true as const, lists, notMoved: [alps, coast] };
    expect(withoutHeld(reached, "alps", [])).toEqual({ ok: true, lists, notMoved: [coast] });
    const heldHere = { ...reached, heldHere: true as const };
    expect(withoutHeld(heldHere, "alps", [])).toEqual({
      ok: true,
      lists: [],
      heldHere: true,
      notMoved: [coast],
    });
    const failed = { ok: false as const, error: "unavailable" as const };
    expect(withoutHeld(failed, "alps", [])).toBe(failed);
  });

  it("are shown only for an answer held here, which turns off Update", () => {
    expect(showsHeld({ ok: true, lists, heldHere: true })).toBe(true);
    expect(showsHeld({ ok: true, lists })).toBe(false);
    expect(showsHeld({ ok: false, error: "unavailable" })).toBe(false);
    expect(showsHeld(null)).toBe(false);
  });

  it("say a new list was kept here when the account couldn't take it", () => {
    expect(savedText({ ok: true, lists, heldHere: true }, "Coast", t)).toBe(
      'savedLists.savedHere {"name":"Coast"}',
    );
    expect(savedText({ ok: true, lists }, "Coast", t)).toBe('savedLists.saved {"name":"Coast"}');
  });
});

describe("a save answered from elsewhere", () => {
  it("is dropped, a session found expired included, so the route dialog shows nothing of it", () => {
    const fromAccount = {
      place: "account" as const,
      account: "account-a",
      answer: { ok: false as const, error: "signedOut" as const },
    };
    expect(answerHere(fromAccount, { place: "browser", account: null })).toBeNull();
  });
});

describe("whileBusy", () => {
  it("stays busy until the run settles, so no read starts during it, failed or not", async () => {
    const states: boolean[] = [];
    const setBusy = (busy: boolean) => states.push(busy);
    let finish = (_value: string) => {};
    const running = whileBusy(setBusy, () => new Promise<string>((done) => (finish = done)));
    expect(states).toEqual([true]);
    finish("saved");
    await expect(running).resolves.toBe("saved");
    expect(states).toEqual([true, false]);
    await expect(whileBusy(setBusy, () => Promise.reject(new Error("down")))).rejects.toThrow();
    expect(states).toEqual([true, false, true, false]);
  });
});

describe("drafts and route settings", () => {
  const lisbonCity = {
    id: "a",
    name: "Lisbon",
    country: "Portugal",
    latitude: 38.7,
    longitude: -9.1,
  };
  const route = { address: "from=a&to=b", stamp: "abc" };
  const saved = { id: "l", name: "Trip", cities: [lisbonCity], route };

  it("leave the stored settings to stay, and put none into a new list", () => {
    expect("route" in updateDraft(saved, [lisbonCity])).toBe(false);
    expect("route" in updateDraft({ id: "l", name: "Trip", cities: [lisbonCity] }, [])).toBe(false);
    expect("route" in listDraft("Trip", [lisbonCity])).toBe(false);
  });
});
