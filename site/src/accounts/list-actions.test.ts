import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import {
  ACCOUNT_LIST_LIMITS,
  type AccountListError,
  type AccountListsAnswer,
} from "@/accounts/account-lists";
import * as actions from "@/accounts/list-actions";
import {
  accountLists,
  deleteAccountList,
  moveBrowserList,
  saveAccountList,
} from "@/accounts/list-actions";
import { type MemoryListStore, memoryListStore } from "@/accounts/memory-list-store";
import { serverListStore } from "@/accounts/server-list-store";
import { currentOwner } from "@/accounts/session";
import { checked } from "@/cities/checked-list.fixture";
import type { SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_CITIES } from "@/cities/list-validation";

vi.mock("@/accounts/session", () => ({ currentOwner: vi.fn() }));
vi.mock("@/accounts/server-list-store", () => ({ serverListStore: vi.fn() }));

const lisbon = {
  id: "38.7-9.1",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.7,
  longitude: -9.1,
};
const oslo = { id: "59.9-10.7", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

const trip: SavedCityList = { id: "trip", name: "Trip", cities: [lisbon] };

let store: MemoryListStore;
// Each test signs in as a new owner, as the actions' rate limits live as long as the module.
let owner: string;
let owners = 0;

// Who the mocked session is for, which a later `signIn` can change mid-test.
let signedInAs: string;

function signIn(as: string) {
  signedInAs = as;
  vi.mocked(currentOwner).mockResolvedValue(as);
}

const SECRET = "test-secret";

/** The signed-in owner's fingerprint, as the actions answer it and a page sends it back. */
const account = () => accountFingerprint(signedInAs, SECRET);

const refusal = (error: AccountListError): AccountListsAnswer => ({
  signedIn: true,
  account: account(),
  ok: false,
  error,
});

/** The lists of an answer that should have succeeded. */
function listsOf(result: AccountListsAnswer): SavedCityList[] {
  if (!result.signedIn || !result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result.lists;
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  store = memoryListStore();
  vi.mocked(serverListStore).mockReturnValue(store);
  owners += 1;
  owner = `google:${owners}`;
  signIn(owner);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("signed out", () => {
  it("answers signedIn: false from every action, touching no store", async () => {
    vi.mocked(currentOwner).mockResolvedValue(null);
    const spies = [vi.spyOn(store, "all"), vi.spyOn(store, "save"), vi.spyOn(store, "remove")];
    vi.mocked(serverListStore).mockClear();
    // Every export, so an action added without the check fails here.
    const exported = Object.values(actions);
    expect(exported.length).toBe(4);
    for (const action of exported) {
      expect(await action(trip, account())).toEqual({ signedIn: false });
    }
    expect(serverListStore).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("another account than the page shows", () => {
  it("refuses every write as signed out, touching no store", async () => {
    const pageShows = account();
    // Signed in to another account since, in another tab.
    signIn("google:another-tab");
    const spies = [vi.spyOn(store, "all"), vi.spyOn(store, "save"), vi.spyOn(store, "remove")];
    for (const expected of [pageShows, null, 7, "", "x".repeat(10_000)]) {
      expect(await saveAccountList(trip, expected)).toEqual({ signedIn: false });
      expect(await deleteAccountList("trip", expected)).toEqual({ signedIn: false });
      expect(await moveBrowserList(trip, expected)).toEqual({ signedIn: false });
    }
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    // Reads name no account: the page compares the answer's fingerprint instead.
    expect(listsOf(await accountLists())).toEqual([]);
  });
});

describe("owner scoping", () => {
  it("reads, replaces and deletes only the signed-in owner's lists", async () => {
    await store.save("google:other", checked(trip));
    expect(listsOf(await accountLists())).toEqual([]);

    // The same id saved by this owner is its own list, not a change to the other's.
    listsOf(await saveAccountList({ ...trip, name: "Mine" }, account()));
    listsOf(await deleteAccountList("trip", account()));
    const other = await store.all("google:other");
    expect(other).toEqual({ ok: true, lists: [trip] });
    expect(listsOf(await accountLists())).toEqual([]);
  });

  it("answers the lists and the account's fingerprint only, no owner id", async () => {
    const result = await saveAccountList(trip, account());
    expect(result).toEqual({ signedIn: true, account: account(), ok: true, lists: [trip] });
    expect(JSON.stringify(result)).not.toContain(owner);
  });

  it("tells one account's answers from another's", async () => {
    const first = account();
    expect(await accountLists()).toMatchObject({ account: first });
    signIn("google:someone-else");
    expect(account()).not.toBe(first);
    expect(await accountLists()).toMatchObject({ account: account() });
  });
});

describe("input", () => {
  it("refuses what isn't a list, storing nothing", async () => {
    const bad: unknown[] = [
      null,
      "trip",
      42,
      [],
      { ...trip, id: 7 },
      { ...trip, name: "" },
      { ...trip, name: "x".repeat(10_000) },
      { ...trip, id: "x".repeat(10_000) },
      { ...trip, cities: [] },
      { ...trip, cities: [{ ...lisbon, name: "x".repeat(100_000) }] },
      { ...trip, cities: [{ ...lisbon, latitude: "38.7" }] },
      { ...trip, start: null },
      { ...trip, start: "2027-02-30" },
    ];
    for (const input of bad) {
      expect(await saveAccountList(input, account())).toEqual(refusal("invalid"));
      expect(await moveBrowserList(input, account())).toEqual(refusal("invalid"));
    }
    expect(listsOf(await accountLists())).toEqual([]);
  });

  it("says a list is too long apart from invalid", async () => {
    const cities = Array.from({ length: MAX_LIST_CITIES + 1 }, (_, index) => ({
      ...lisbon,
      id: `c${index}`,
    }));
    expect(await saveAccountList({ ...trip, cities }, account())).toEqual(refusal("tooLong"));
  });

  it("stores only the fields a list has", async () => {
    const extra = { ...trip, owner: "google:other", cities: [{ ...lisbon, note: "x" }] };
    expect(listsOf(await saveAccountList(extra, account()))).toEqual([trip]);
    expect(listsOf(await accountLists())).toEqual([trip]);
  });

  it("refuses an id to delete that can't be one", async () => {
    for (const id of [null, 7, "", "x".repeat(65), "a\0", "\uD800", { id: "trip" }]) {
      expect(await deleteAccountList(id, account())).toEqual(refusal("invalid"));
    }
  });
});

describe("store answers", () => {
  it("passes a taken name, the list cap and an unreachable store on", async () => {
    listsOf(await saveAccountList(trip, account()));
    expect(await saveAccountList({ ...trip, id: "other", name: "TRIP" }, account())).toEqual(
      refusal("duplicate"),
    );
    store.setUnavailable(true);
    expect(await accountLists()).toEqual(refusal("unavailable"));
  });

  it("answers unavailable, not a throw, when the store throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(store, "all").mockRejectedValue(new Error("boom"));
    expect(await accountLists()).toEqual(refusal("unavailable"));
    expect(error).toHaveBeenCalledWith("account_list_action_failed", {
      action: "read",
      error: "boom",
    });
  });
});

describe("limits", () => {
  it("allows each owner a number of writes an hour", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let count = 0; count < ACCOUNT_LIST_LIMITS.writes; count += 1) {
      listsOf(await deleteAccountList("none", account()));
    }
    expect(await saveAccountList(trip, account())).toEqual(refusal("rateLimited"));
    expect(warn).toHaveBeenCalledWith("account_list_rate_limited", { action: "save" });
    // Reads count apart, and another owner has an allowance of their own.
    listsOf(await accountLists());
    signIn("google:someone-else");
    listsOf(await saveAccountList(trip, account()));
  });

  it("counts a move as a read, and as a write only when it saves", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    listsOf(await saveAccountList(trip, account()));
    for (let count = 1; count < ACCOUNT_LIST_LIMITS.writes; count += 1) {
      listsOf(await deleteAccountList("none", account()));
    }
    // The writes are spent, yet a list the account already holds still moves.
    expect(listsOf(await moveBrowserList(trip, account()))).toEqual([trip]);
    expect(await moveBrowserList({ id: "new", name: "New", cities: [oslo] }, account())).toEqual(
      refusal("rateLimited"),
    );
    expect(warn).toHaveBeenCalledWith("account_list_rate_limited", { action: "move" });
    expect(listsOf(await accountLists())).toEqual([trip]);
  });

  it("refuses a move once the reads are spent", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let count = 0; count < ACCOUNT_LIST_LIMITS.reads; count += 1) {
      listsOf(await accountLists());
    }
    expect(await moveBrowserList(trip, account())).toEqual(refusal("rateLimited"));
  });

  it("allows each owner a number of reads an hour", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let count = 0; count < ACCOUNT_LIST_LIMITS.reads; count += 1) {
      listsOf(await accountLists());
    }
    expect(await accountLists()).toEqual(refusal("rateLimited"));
  });
});

describe("moveBrowserList", () => {
  it("saves a list the account doesn't have", async () => {
    expect(listsOf(await moveBrowserList(trip, account()))).toEqual([trip]);
  });

  it("counts identical content as moved, saving nothing", async () => {
    listsOf(await saveAccountList(trip, account()));
    const save = vi.spyOn(store, "save");
    expect(
      listsOf(await moveBrowserList({ ...trip, cities: [{ ...lisbon, day: 0 }] }, account())),
    ).toEqual([trip]);
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps both when the same id holds other content", async () => {
    listsOf(await saveAccountList(trip, account()));
    const lists = listsOf(await moveBrowserList({ ...trip, cities: [oslo] }, account()));
    expect(lists).toHaveLength(2);
    expect(lists[0]).toEqual(trip);
    expect(lists[1]).toMatchObject({ name: "Trip (2)", cities: [oslo] });
    expect(lists[1]?.id).not.toBe("trip");
  });

  it("leaves one list when a move whose answer was lost is retried", async () => {
    // The first move found "Trip" taken by other places and saved the browser's as "Trip (2)".
    listsOf(await saveAccountList({ id: "account", name: "Trip", cities: [oslo] }, account()));
    const browser = { ...trip, cities: [lisbon, oslo] };
    listsOf(await moveBrowserList(browser, account()));
    // Its answer never reached the browser, which still holds "Trip" and sends it again.
    const lists = listsOf(await moveBrowserList(browser, account()));
    expect(lists.map((list) => list.name)).toEqual(["Trip", "Trip (2)"]);
  });

  it("passes the account's cap on", async () => {
    vi.spyOn(store, "save").mockResolvedValue({ ok: false, error: "tooMany" });
    expect(await moveBrowserList(trip, account())).toEqual(refusal("tooMany"));
  });

  it("answers unavailable when the account's lists can't be read", async () => {
    store.setUnavailable(true);
    expect(await moveBrowserList(trip, account())).toEqual(refusal("unavailable"));
  });
});
