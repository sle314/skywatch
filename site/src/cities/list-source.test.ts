import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountListError, AccountListsAnswer } from "@/accounts/account-lists";
import { createSignedInStore, type SignedInStore } from "@/accounts/signed-in-store";
import { loadSavedCityLists, saveCityList } from "@/cities/city-lists";
import {
  type AccountListActions,
  accountAnswer,
  browserWriteError,
  createListSource,
  listPlace,
} from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_CITIES } from "@/cities/list-validation";
import type { KeyStorage } from "@/shared/page-storage";

// The real actions would load the sign-in library; every test hands in fakes.
vi.mock("@/accounts/list-actions", () => ({
  accountLists: vi.fn(),
  saveAccountList: vi.fn(),
  deleteAccountList: vi.fn(),
  moveBrowserList: vi.fn(),
}));

const lisbon = {
  id: "38.7-9.1",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.7,
  longitude: -9.1,
};
const oslo = { id: "59.9-10.7", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const trip: SavedCityList = { id: "trip", name: "Trip", cities: [lisbon] };
const other: SavedCityList = { id: "other", name: "Other", cities: [oslo] };

function memoryStorage(): KeyStorage & { writes: number } {
  const items = new Map<string, string>();
  return {
    writes: 0,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      this.writes += 1;
      items.set(key, value);
    },
    removeItem: (key) => void items.delete(key),
  };
}

const ACCOUNT = "account-a";

const ok = (lists: SavedCityList[], account = ACCOUNT): AccountListsAnswer => ({
  signedIn: true,
  account,
  ok: true,
  lists,
});

const refusal = (error: AccountListError): AccountListsAnswer => ({
  signedIn: true,
  account: ACCOUNT,
  ok: false,
  error,
});

function fakeActions(): {
  [K in keyof AccountListActions]: ReturnType<typeof vi.fn>;
} & AccountListActions {
  return {
    accountLists: vi.fn(async () => ok([trip])),
    saveAccountList: vi.fn(async (list: unknown) => ok([list as SavedCityList])),
    deleteAccountList: vi.fn(async () => ok([])),
    moveBrowserList: vi.fn(async (list: unknown) => ok([list as SavedCityList])),
  };
}

let actions: ReturnType<typeof fakeActions>;
let signedIn: SignedInStore;
let storage: ReturnType<typeof memoryStorage>;

function source(withStorage: KeyStorage | null = storage) {
  return createListSource(actions, signedIn, () => withStorage);
}

beforeEach(() => {
  actions = fakeActions();
  signedIn = createSignedInStore();
  storage = memoryStorage();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("listPlace", () => {
  it("waits for the header, then picks the account only when signed in", () => {
    expect(listPlace("unknown")).toBe("unknown");
    expect(listPlace("signedIn")).toBe("account");
    expect(listPlace("signedOut")).toBe("browser");
    expect(listPlace("expired")).toBe("browser");
  });
});

describe("before the header says", () => {
  it("reads and writes nowhere", async () => {
    const lists = source();
    const refused = { ok: false, error: "unavailable" };
    expect(await lists.read()).toEqual(refused);
    expect(await lists.create({ name: "Trip", cities: [lisbon] }, "trip")).toEqual(refused);
    expect(await lists.update({ name: "Trip", cities: [lisbon] }, "trip")).toEqual(refused);
    expect(await lists.remove("trip")).toEqual(refused);
    expect(storage.writes).toBe(0);
    for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
  });
});

describe("signed out or accounts off", () => {
  beforeEach(() => signedIn.publish(null));

  it("renames a list in place, refusing another list's name but not its own in another case", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    await lists.create({ name: "Other", cities: [oslo] }, "other");
    expect(await lists.update({ name: "Holiday", cities: [lisbon] }, "trip")).toEqual({
      ok: true,
      lists: [{ ...trip, name: "Holiday" }, other],
    });
    expect(await lists.update({ name: "other", cities: [lisbon] }, "trip")).toEqual({
      ok: false,
      error: "duplicate",
    });
    expect(await lists.update({ name: "OTHER", cities: [oslo] }, "other")).toEqual({
      ok: true,
      lists: [
        { ...trip, name: "Holiday" },
        { ...other, name: "OTHER" },
      ],
    });
  });

  it("reads and writes this browser, calling no action", async () => {
    const lists = source();
    const saved = await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    expect(saved).toEqual({ ok: true, lists: [trip] });
    expect(await lists.update({ name: "Trip", cities: [oslo] }, "trip")).toEqual({
      ok: true,
      lists: [{ ...trip, cities: [oslo] }],
    });
    expect(await lists.read()).toEqual({ ok: true, lists: [{ ...trip, cities: [oslo] }] });
    expect(await lists.remove("trip")).toEqual({ ok: true, lists: [] });
    for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
  });

  it("answers a failure to make a new id as a failed save, not a throw", async () => {
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("crypto.randomUUID is not a function");
    });
    expect(await source().create({ name: "Trip", cities: [lisbon] })).toEqual({
      ok: false,
      error: "storageFailed",
    });
    expect(storage.writes).toBe(0);
  });

  it("answers a taken name and blocked storage as before", async () => {
    saveCityList(storage, { name: "Trip", cities: [lisbon] }, "trip");
    expect(await source().create({ name: "TRIP", cities: [oslo] })).toEqual({
      ok: false,
      error: "duplicate",
    });
    expect(await source(null).create({ name: "New", cities: [oslo] })).toEqual({
      ok: false,
      error: "unreadable",
    });
    expect(await source(null).read()).toEqual({ ok: false, error: "unreadable" });
  });
});

describe("signed in", () => {
  beforeEach(() => signedIn.publish(ACCOUNT));

  it("says which account the lists are kept in, and none once another is published", () => {
    const lists = source();
    expect(lists.where()).toEqual({ place: "account", account: ACCOUNT });
    signedIn.publish("account-b");
    expect(lists.where()).toEqual({ place: "browser", account: null });
  });

  it("names the account the page shows in every write", async () => {
    saveCityList(storage, trip, "trip");
    await source().moveAll([trip]);
    expect(actions.moveBrowserList).toHaveBeenCalledWith(trip, ACCOUNT);
  });

  it("reads and writes the account, never this browser", async () => {
    const lists = source();
    expect(await lists.read()).toEqual({ ok: true, lists: [trip] });
    expect(await lists.update({ name: "Trip", cities: [lisbon] }, "trip")).toEqual({
      ok: true,
      lists: [trip],
    });
    expect(actions.saveAccountList).toHaveBeenCalledWith(trip, ACCOUNT);
    expect(await lists.remove("trip")).toEqual({ ok: true, lists: [] });
    expect(actions.deleteAccountList).toHaveBeenCalledWith("trip", ACCOUNT);
    expect(storage.writes).toBe(0);
  });

  it("answers other failed calls as errors, writing nothing to the browser", async () => {
    actions.saveAccountList.mockResolvedValue(refusal("rateLimited"));
    expect(await source().create({ name: "Trip", cities: [lisbon] })).toEqual({
      ok: false,
      error: "rateLimited",
    });
    actions.deleteAccountList.mockResolvedValue(refusal("unavailable"));
    expect(await source().remove("trip")).toEqual({ ok: false, error: "unavailable" });
    expect(storage.writes).toBe(0);
  });

  it("refuses a list too long without a call", async () => {
    const cities = Array.from({ length: MAX_LIST_CITIES + 1 }, (_, index) => ({
      ...lisbon,
      id: `c${index}`,
    }));
    expect(await source().create({ name: "Long", cities })).toEqual({
      ok: false,
      error: "tooLong",
    });
    expect(actions.saveAccountList).not.toHaveBeenCalled();
  });

  it("flips to signed out when an answer comes for another account, keeping nothing", async () => {
    actions.saveAccountList.mockResolvedValue(ok([trip], "account-b"));
    const lists = source();
    expect(await lists.update({ name: "Trip", cities: [lisbon] }, "trip")).toEqual({
      ok: false,
      error: "signedOut",
    });
    expect(signedIn.getSnapshot()).toBe("expired");
    expect(storage.writes).toBe(0);
  });

  it("answers a failure to make a new id as one, with no call", async () => {
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("crypto.randomUUID is not a function");
    });
    expect(await source().create({ name: "Trip", cities: [lisbon] })).toEqual({
      ok: false,
      error: "unavailable",
    });
    // As the route view hands in the id it failed to make.
    expect(await source().create({ name: "Trip", cities: [lisbon] }, null)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(actions.saveAccountList).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith("list_id_failed", {
      error: "crypto.randomUUID is not a function",
    });
  });

  it("flips to signed out when an action finds the session gone", async () => {
    actions.accountLists.mockResolvedValue({ signedIn: false });
    const lists = source();
    expect(await lists.read()).toEqual({ ok: false, error: "signedOut" });
    expect(signedIn.getSnapshot()).toBe("expired");
    expect(lists.place()).toBe("browser");
  });
});

describe("signed in while the account can't be reached", () => {
  const HELD_KEY = "weather-saved-city-lists-held";
  const held = () => JSON.parse(storage.getItem(HELD_KEY) ?? "{}");

  beforeEach(() => {
    signedIn.publish(ACCOUNT);
    actions.accountLists.mockResolvedValue(refusal("unavailable"));
    actions.saveAccountList.mockResolvedValue(refusal("unavailable"));
    actions.deleteAccountList.mockResolvedValue(refusal("unavailable"));
  });

  it("reads the lists held here for the account, never this browser's own", async () => {
    saveCityList(storage, other, "other");
    expect(await source().read()).toEqual({ ok: true, lists: [], heldHere: true });
    await source().create({ name: "Trip", cities: [lisbon] }, "trip");
    expect(await source().read()).toEqual({ ok: true, lists: [trip], heldHere: true });
    expect(await source(null).read()).toEqual({ ok: false, error: "unavailable" });
  });

  it("holds a new list apart from this browser's lists, also when the call throws", async () => {
    const lists = source();
    expect(await lists.create({ name: "Trip", cities: [lisbon] }, "trip")).toEqual({
      ok: true,
      lists: [trip],
      heldHere: true,
    });
    actions.saveAccountList.mockRejectedValue(new TypeError("Failed to fetch"));
    await lists.create({ name: "Other", cities: [oslo] }, "other");
    expect(loadSavedCityLists(storage)).toEqual([]);
    expect(held()).toEqual({ [ACCOUNT]: [trip, other] });
  });

  it("never shows a held list signed out, nor to another account", async () => {
    await source().create({ name: "Trip", cities: [lisbon] }, "trip");
    signedIn.expire();
    expect(await source().read()).toEqual({ ok: true, lists: [] });
    expect(source().browserLists()).toEqual([]);
    const another = createSignedInStore();
    another.publish("account-b");
    actions.accountLists.mockResolvedValue({ ...refusal("unavailable"), account: "account-b" });
    const lists = createListSource(actions, another, () => storage);
    expect(await lists.read()).toEqual({ ok: true, lists: [], heldHere: true });
  });

  it("checks a held list's name against the account's other held lists only", async () => {
    // A browser list from before signing in doesn't take the name.
    saveCityList(storage, trip, "trip");
    const lists = source();
    expect(await lists.create({ name: "Trip", cities: [oslo] }, "new")).toMatchObject({ ok: true });
    expect(await lists.create({ name: "TRIP", cities: [lisbon] }, "again")).toEqual({
      ok: false,
      error: "duplicate",
    });
    expect(await source(null).create({ name: "Other", cities: [oslo] }, "other")).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("refuses to update or delete an account list, writing nothing to this browser", async () => {
    saveCityList(storage, other, "other");
    const lists = source();
    const before = { lists: loadSavedCityLists(storage), held: held(), writes: storage.writes };
    const refused = { ok: false, error: "unavailable" };
    expect(await lists.update({ name: "Other", cities: [lisbon] }, "other")).toEqual(refused);
    expect(await lists.remove("other")).toEqual(refused);
    expect({ lists: loadSavedCityLists(storage), held: held(), writes: storage.writes }).toEqual(
      before,
    );
  });

  it("drops a held list from the held store alone, with no call", async () => {
    saveCityList(storage, trip, "trip");
    const lists = source();
    await lists.create({ name: "Other", cities: [oslo] }, "other");
    expect(lists.removeHeld("other")).toEqual({ ok: true, lists: [], heldHere: true });
    expect(held()).toEqual({});
    expect(loadSavedCityLists(storage)).toEqual([trip]);
    expect(actions.deleteAccountList).not.toHaveBeenCalled();
  });

  it("moves the held lists into the account at the next read that reaches it", async () => {
    saveCityList(storage, other, "other");
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    actions.accountLists.mockResolvedValue(ok([]));
    expect(await lists.read({ withReport: true })).toEqual({
      ok: true,
      lists: [trip],
      moved: [{ name: "Trip", as: "Trip" }],
      notMoved: [],
    });
    expect(actions.moveBrowserList).toHaveBeenCalledExactlyOnceWith(trip, ACCOUNT);
    // The list from before signing in waits for the visitor's choice.
    expect(loadSavedCityLists(storage)).toEqual([other]);
    expect(held()).toEqual({});
  });

  it("keeps a moved list held when it can't be dropped, to count as moved next time", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    actions.accountLists.mockResolvedValue(ok([]));
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(await lists.read({ withReport: true })).toMatchObject({
      moved: [{ name: "Trip", as: "Trip" }],
    });
    expect(console.warn).toHaveBeenCalledWith("moved_list_not_cleared", { error: "full" });
    expect(held()).toEqual({ [ACCOUNT]: [trip] });
  });

  it("names the list a move renamed, as the account holds it", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    actions.accountLists.mockResolvedValue(ok([{ ...other, name: "Trip" }]));
    actions.moveBrowserList.mockResolvedValueOnce(
      ok([
        { ...other, name: "Trip" },
        { ...trip, name: "Trip (2)" },
      ]),
    );
    expect(await lists.read({ withReport: true })).toMatchObject({
      moved: [{ name: "Trip", as: "Trip (2)" }],
    });
  });

  it("reads once for reads made at once, moving each held list once", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    actions.accountLists.mockResolvedValue(ok([]));
    const [first, second] = await Promise.all([lists.read(), lists.read()]);
    expect(second).toEqual(first);
    expect(actions.accountLists).toHaveBeenCalledTimes(1);
    expect(actions.moveBrowserList).toHaveBeenCalledTimes(1);
  });

  it("goes back to the account for changes once it answers", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    actions.accountLists.mockResolvedValue(ok([]));
    await lists.read({ withReport: true });
    actions.saveAccountList.mockResolvedValue(ok([trip]));
    expect(await lists.update({ name: "Trip", cities: [lisbon] }, "trip")).toEqual({
      ok: true,
      lists: [trip],
    });
  });

  it("moves only the lists held for the account signed in", async () => {
    await source().create({ name: "Trip", cities: [lisbon] }, "trip");
    const another = createSignedInStore();
    another.publish("account-b");
    actions.accountLists.mockResolvedValue(ok([], "account-b"));
    const lists = createListSource(actions, another, () => storage);
    expect(await lists.read({ withReport: true })).toEqual({ ok: true, lists: [] });
    expect(actions.moveBrowserList).not.toHaveBeenCalled();
    expect(held()).toEqual({ [ACCOUNT]: [trip] });
  });

  it.each(["unavailable", "rateLimited", "tooMany", "duplicate"] as const)(
    "keeps a refused held list (%s) for the next read, saying why",
    async (error) => {
      await source().create({ name: "Trip", cities: [lisbon] }, "trip");
      actions.accountLists.mockResolvedValue(ok([]));
      actions.moveBrowserList.mockResolvedValueOnce(refusal(error));
      expect(await source().read({ withReport: true })).toEqual({
        ok: true,
        lists: [],
        moved: [],
        notMoved: [{ id: "trip", name: "Trip", error }],
      });
      expect(held()).toEqual({ [ACCOUNT]: [trip] });
      expect(console.warn).toHaveBeenCalledWith("held_list_not_moved", { error });
    },
  );

  it("moves the rest after a list refused for that list alone", async () => {
    const lists = source();
    await lists.create({ name: "Trip", cities: [lisbon] }, "trip");
    await lists.create({ name: "Other", cities: [oslo] }, "other");
    actions.accountLists.mockResolvedValue(ok([]));
    actions.moveBrowserList
      .mockResolvedValueOnce(refusal("invalid"))
      .mockResolvedValueOnce(ok([other]));
    expect(await lists.read({ withReport: true })).toMatchObject({
      lists: [other],
      moved: [{ name: "Other" }],
    });
    expect(held()).toEqual({ [ACCOUNT]: [trip] });
  });
});

describe("moveHeldOnLoad", () => {
  beforeEach(() => signedIn.publish(ACCOUNT));

  async function holdTrip() {
    actions.saveAccountList.mockResolvedValueOnce(refusal("unavailable"));
    await source().create({ name: "Trip", cities: [lisbon] }, "trip");
  }

  it("moves the held lists once per page load, without a dialog", async () => {
    await holdTrip();
    actions.accountLists.mockResolvedValue(ok([]));
    const lists = source();
    await lists.moveHeldOnLoad();
    await lists.moveHeldOnLoad();
    expect(actions.accountLists).toHaveBeenCalledTimes(1);
    expect(actions.moveBrowserList).toHaveBeenCalledExactlyOnceWith(trip, ACCOUNT);
    expect(storage.getItem("weather-saved-city-lists-held")).toBe("{}");
  });

  it("makes no call when nothing is held, or when not signed in", async () => {
    await source().moveHeldOnLoad();
    await holdTrip();
    signedIn.expire();
    await source().moveHeldOnLoad();
    for (const action of [actions.accountLists, actions.moveBrowserList]) {
      expect(action).not.toHaveBeenCalled();
    }
  });

  it("leaves the move's report to the Lists page's read, not a plain one", async () => {
    await holdTrip();
    actions.accountLists.mockResolvedValue(ok([]));
    const lists = source();
    // A plain read that starts the move answers the lists alone.
    expect(await lists.read()).toEqual({ ok: true, lists: [trip] });
    expect(await lists.read({ withReport: true })).toMatchObject({
      moved: [{ name: "Trip", as: "Trip" }],
    });
    // Told once.
    expect(await lists.read({ withReport: true })).toEqual({ ok: true, lists: [] });
  });

  it("gives a read with the report joining a plain one the report, once", async () => {
    await holdTrip();
    actions.accountLists.mockResolvedValue(ok([]));
    const lists = source();
    const [plain, reported] = await Promise.all([lists.read(), lists.read({ withReport: true })]);
    expect(plain).toEqual({ ok: true, lists: [trip] });
    expect(reported).toMatchObject({ moved: [{ name: "Trip", as: "Trip" }] });
  });

  it("keeps what the move did for the next read alone, renames and refusals included", async () => {
    // That read tries the refused list again, reporting it as found then.
    await holdTrip();
    actions.saveAccountList.mockResolvedValueOnce(refusal("unavailable"));
    await source().create({ name: "Other", cities: [oslo] }, "other");
    actions.accountLists.mockResolvedValue(ok([{ ...other, id: "mine", name: "Trip" }]));
    actions.moveBrowserList
      .mockResolvedValueOnce(ok([{ ...trip, name: "Trip (2)" }]))
      .mockResolvedValue(refusal("invalid"));
    const lists = source();
    await lists.moveHeldOnLoad();
    const report = {
      moved: [{ name: "Trip", as: "Trip (2)" }],
      notMoved: [{ id: "other", name: "Other", error: "invalid" }],
    };
    expect(await lists.read({ withReport: true })).toMatchObject(report);
    // Told once: the next read reports only its own try.
    expect(await lists.read({ withReport: true })).toMatchObject({
      moved: [],
      notMoved: report.notMoved,
    });
    actions.moveBrowserList.mockClear();
    expect(lists.removeHeld("other")).toMatchObject({ ok: true });
    expect(await lists.read({ withReport: true })).toEqual({
      ok: true,
      lists: [{ ...other, id: "mine", name: "Trip" }],
    });
  });

  it("removes a held list the account refused, while it answers", async () => {
    await holdTrip();
    actions.accountLists.mockResolvedValue(ok([]));
    actions.moveBrowserList.mockResolvedValue(refusal("invalid"));
    const lists = source();
    await lists.moveHeldOnLoad();
    expect(lists.removeHeld("trip")).toEqual({ ok: true, lists: [], heldHere: true });
    expect(storage.getItem("weather-saved-city-lists-held")).toBe("{}");
  });

  it("moves nothing for an answer from another account, which ends the session", async () => {
    await holdTrip();
    actions.accountLists.mockResolvedValue(ok([], "account-b"));
    await source().moveHeldOnLoad();
    expect(actions.moveBrowserList).not.toHaveBeenCalled();
    expect(signedIn.getSnapshot()).toBe("expired");
  });
});

describe("moveAll", () => {
  beforeEach(() => signedIn.publish(ACCOUNT));

  it("clears each moved list from the browser, the identical and the changed alike", async () => {
    saveCityList(storage, trip, "trip");
    saveCityList(storage, other, "other");
    // The account already holds Trip's content (nothing saved), and keeps Other beside its own.
    actions.moveBrowserList
      .mockResolvedValueOnce(ok([trip]))
      .mockResolvedValueOnce(ok([trip, { ...other, id: "new", name: "Other (2)" }]));
    const outcome = await source().moveAll([trip, other]);
    expect(outcome).toEqual({
      moved: 2,
      lists: [trip, { ...other, id: "new", name: "Other (2)" }],
      refused: [],
    });
    expect(loadSavedCityLists(storage)).toEqual([]);
  });

  it("leaves a refused list in the browser with its reason, and moves the rest", async () => {
    saveCityList(storage, trip, "trip");
    saveCityList(storage, other, "other");
    actions.moveBrowserList.mockResolvedValueOnce(refusal("invalid"));
    const outcome = await source().moveAll([trip, other]);
    expect(outcome.moved).toBe(1);
    expect(outcome.refused).toEqual([{ list: trip, error: "invalid" }]);
    expect(loadSavedCityLists(storage)).toEqual([trip]);
  });

  it("moves each list as stored when its turn comes, skipping one deleted meanwhile", async () => {
    saveCityList(storage, { ...trip, cities: [lisbon, oslo] }, "trip");
    const outcome = await source().moveAll([trip, other]);
    expect(actions.moveBrowserList).toHaveBeenCalledTimes(1);
    expect(actions.moveBrowserList).toHaveBeenCalledWith(
      { ...trip, cities: [lisbon, oslo] },
      ACCOUNT,
    );
    expect(outcome).toMatchObject({ moved: 1, refused: [] });
    expect(loadSavedCityLists(storage)).toEqual([]);
  });

  it("keeps a list changed in another tab while it moved", async () => {
    saveCityList(storage, trip, "trip");
    saveCityList(storage, other, "other");
    const replaced = { ...trip, cities: [oslo] };
    // Another tab edits each list during its call: Trip's places, then Other's name alone.
    const edits = [replaced, { ...other, name: "Other trip" }];
    actions.moveBrowserList.mockImplementation(async (list: unknown) => {
      const edit = edits.shift();
      if (edit) saveCityList(storage, edit, edit.id);
      return ok([list as SavedCityList]);
    });
    const outcome = await source().moveAll([trip, other]);
    expect(outcome.moved).toBe(2);
    expect(actions.moveBrowserList).toHaveBeenNthCalledWith(2, other, ACCOUNT);
    expect(loadSavedCityLists(storage)).toEqual([replaced]);
  });

  it("refuses the move when the browser's lists can't be read", async () => {
    storage.setItem("weather-saved-city-lists", "{not json");
    const outcome = await source().moveAll([trip]);
    expect(outcome.refused).toEqual([{ list: trip, error: "unreadable" }]);
    expect(actions.moveBrowserList).not.toHaveBeenCalled();
  });

  it("refuses an older list past a limit without a call", async () => {
    const cities = Array.from({ length: MAX_LIST_CITIES + 1 }, (_, index) => ({
      ...lisbon,
      id: `c${index}`,
    }));
    const long = { id: "long", name: "Long", cities };
    // Saved before the limit, so written here past the save's own check.
    storage.setItem("weather-saved-city-lists", JSON.stringify([long]));
    const outcome = await source().moveAll([long]);
    expect(outcome.refused).toEqual([{ list: long, error: "tooLong" }]);
    expect(actions.moveBrowserList).not.toHaveBeenCalled();
  });

  it.each(["unavailable", "rateLimited", "tooMany"] as const)(
    "stops at the first list the account can't take for any list (%s)",
    async (error) => {
      saveCityList(storage, trip, "trip");
      saveCityList(storage, other, "other");
      actions.moveBrowserList.mockResolvedValue(refusal(error));
      const outcome = await source().moveAll([trip, other]);
      expect(outcome.refused).toEqual([{ list: trip, error }]);
      expect(actions.moveBrowserList).toHaveBeenCalledTimes(1);
    },
  );
});

describe("accountAnswer", () => {
  it("passes on an answer for the account the page started with", () => {
    expect(accountAnswer(ok([trip]), ACCOUNT)).toEqual({ ok: true, lists: [trip] });
    expect(accountAnswer(refusal("tooMany"), ACCOUNT)).toEqual({ ok: false, error: "tooMany" });
  });

  it("answers signedOut for no session, another account, or a page that had none", () => {
    const signedOut = { ok: false, error: "signedOut" };
    expect(accountAnswer({ signedIn: false }, ACCOUNT)).toEqual(signedOut);
    expect(accountAnswer(ok([trip], "account-b"), ACCOUNT)).toEqual(signedOut);
    expect(accountAnswer(refusal("tooMany"), null)).toEqual(signedOut);
  });
});

describe("browserWriteError", () => {
  it("logs only the failures a viewer can't act on", async () => {
    const { DuplicateListNameError, InvalidListError, ListTooLongError } = await import(
      "@/cities/city-lists"
    );
    expect(browserWriteError(new DuplicateListNameError())).toBe("duplicate");
    expect(browserWriteError(new ListTooLongError())).toBe("tooLong");
    expect(console.warn).not.toHaveBeenCalled();
    expect(browserWriteError(new InvalidListError())).toBe("invalid");
    expect(console.warn).toHaveBeenCalledWith("city_list_write_failed", {
      error: "invalid_city_list",
    });
    expect(browserWriteError(new DOMException("full", "QuotaExceededError"))).toBe("storageFailed");
  });
});
