import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import { accountLists, saveAccountList } from "@/accounts/list-actions";
import { memoryListStore } from "@/accounts/memory-list-store";
import { type MemoryRevisionStore, memoryRevisionStore } from "@/accounts/memory-revision-store";
import { ROUTE_DRAFT } from "@/accounts/revision-kinds";
import {
  ROUTE_DRAFT_LIMITS,
  type RouteDraftAnswer,
  type RouteDraftError,
} from "@/accounts/route-draft";
import * as actions from "@/accounts/route-draft-actions";
import { accountRouteDraft, saveAccountRouteDraft } from "@/accounts/route-draft-actions";
import { serverListStore } from "@/accounts/server-list-store";
import { serverRouteDraftStore } from "@/accounts/server-revision-stores";
import { currentOwner } from "@/accounts/session";
import { MAX_ROUTE_ADDRESS } from "@/trip/save-list/list-route";

vi.mock("@/accounts/session", () => ({ currentOwner: vi.fn() }));
vi.mock("@/accounts/server-revision-stores", () => ({
  serverRouteDraftStore: vi.fn(),
  serverRouteComparisonStore: vi.fn(),
}));
vi.mock("@/accounts/server-list-store", () => ({ serverListStore: vi.fn() }));

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const trip = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();
const other = new URLSearchParams({ from: LISBON, drive: "4" }).toString();
const NONE = { revision: null };

let store: MemoryRevisionStore;
// Each test signs in as a new owner, as the actions' rate limits live as long as the module.
let signedInAs: string;
let owners = 0;

function signIn(as: string) {
  signedInAs = as;
  vi.mocked(currentOwner).mockResolvedValue(as);
}

const SECRET = "test-secret";
const account = () => accountFingerprint(signedInAs, SECRET);

const refusal = (error: RouteDraftError): RouteDraftAnswer => ({
  signedIn: true,
  account: account(),
  ok: false,
  error,
});

/** The draft of an answer that should have succeeded. */
function draftOf(result: RouteDraftAnswer) {
  if (!result.signedIn || !result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result.draft;
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  store = memoryRevisionStore(ROUTE_DRAFT);
  vi.mocked(serverRouteDraftStore).mockReturnValue(store);
  vi.mocked(serverListStore).mockReturnValue(memoryListStore());
  owners += 1;
  signIn(`google:${owners}`);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("signed out", () => {
  it("answers signedIn: false from every action, touching no store", async () => {
    vi.mocked(currentOwner).mockResolvedValue(null);
    const spies = [vi.spyOn(store, "get"), vi.spyOn(store, "save"), vi.spyOn(store, "remove")];
    vi.mocked(serverRouteDraftStore).mockClear();
    // Every export, so an action added without the check fails here.
    const exported = Object.values(actions);
    expect(exported.length).toBe(2);
    for (const action of exported) {
      expect(await action(trip, account(), "replace")).toEqual({ signedIn: false });
      expect(await action(null, account(), NONE)).toEqual({ signedIn: false });
    }
    expect(serverRouteDraftStore).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("another account than the page shows", () => {
  it("refuses a save as signed out, touching no store", async () => {
    const pageShows = account();
    signIn("google:another-tab");
    const spies = [vi.spyOn(store, "save"), vi.spyOn(store, "remove")];
    for (const expected of [pageShows, null, 7, "", "x".repeat(10_000)]) {
      expect(await saveAccountRouteDraft(trip, expected, NONE)).toEqual({ signedIn: false });
      expect(await saveAccountRouteDraft(null, expected, NONE)).toEqual({ signedIn: false });
    }
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    // A read names no account: the page compares the answer's fingerprint instead.
    expect(draftOf(await accountRouteDraft())).toBeNull();
  });
});

describe("the draft", () => {
  it("saves, reads back and deletes the signed-in owner's draft only", async () => {
    await store.save("google:other", trip, NONE);
    expect(draftOf(await accountRouteDraft())).toBeNull();
    const address = `to=${LISBON}&from=${ZAGREB}`;
    const saved = draftOf(await saveAccountRouteDraft(address, account(), NONE));
    expect(saved).toEqual({ address: trip, revision: expect.any(String) });
    expect(draftOf(await accountRouteDraft())).toEqual(saved);
    const basis = { revision: saved?.revision ?? null };
    expect(draftOf(await saveAccountRouteDraft(null, account(), basis))).toBeNull();
    expect(draftOf(await accountRouteDraft())).toBeNull();
    expect(await store.get("google:other")).toEqual({
      ok: true,
      held: { value: trip, revision: expect.any(String) },
    });
  });

  it("answers only the declared fields, never the owner id", async () => {
    vi.spyOn(store, "get").mockResolvedValue({
      ok: true,
      held: { value: trip, revision: "r1", owner: signedInAs } as never,
    });
    const answer = await accountRouteDraft();
    expect(answer).toEqual({
      signedIn: true,
      account: account(),
      ok: true,
      draft: { address: trip, revision: "r1" },
    });
    expect(JSON.stringify(answer)).not.toContain(signedInAs);
  });

  it("refuses what isn't a draft, storing nothing", async () => {
    for (const input of [undefined, 7, {}, [trip], "", "spacing=75", "from=nowhere"]) {
      expect(await saveAccountRouteDraft(input, account(), NONE)).toEqual(refusal("invalid"));
    }
    expect(draftOf(await accountRouteDraft())).toBeNull();
  });

  it("refuses a basis that isn't one, storing and deleting nothing", async () => {
    const saved = draftOf(await saveAccountRouteDraft(trip, account(), NONE));
    const bases = [undefined, null, "", "keep", 7, {}, { revision: 7 }, { revision: "r1" }];
    for (const basedOn of [...bases, { revision: `${saved?.revision}x` }]) {
      expect(await saveAccountRouteDraft(trip, account(), basedOn)).toEqual(refusal("invalid"));
      expect(await saveAccountRouteDraft(null, account(), basedOn)).toEqual(refusal("invalid"));
    }
    expect(draftOf(await accountRouteDraft())).toEqual(saved);
  });

  it("answers a clash with what the account holds now, writing nothing", async () => {
    const first = draftOf(await saveAccountRouteDraft(trip, account(), NONE));
    const basis = { revision: first?.revision ?? null };
    const newer = draftOf(await saveAccountRouteDraft(other, account(), basis));
    const clash = { signedIn: true, account: account(), ok: false, error: "clash", draft: newer };
    expect(await saveAccountRouteDraft(trip, account(), basis)).toEqual(clash);
    expect(await saveAccountRouteDraft(null, account(), basis)).toEqual(clash);
    expect(await saveAccountRouteDraft(trip, account(), NONE)).toEqual(clash);
    expect(draftOf(await accountRouteDraft())).toEqual(newer);
    expect(draftOf(await saveAccountRouteDraft(trip, account(), "replace"))?.address).toBe(trip);
  });

  it("says a draft is too long apart from invalid, as given or once written", async () => {
    const padded = `${trip}&x=${"a".repeat(MAX_ROUTE_ADDRESS)}`;
    expect(await saveAccountRouteDraft(padded, account(), NONE)).toEqual(refusal("tooLong"));
    const wide = `${trip}&via=${"語".repeat(Math.floor(MAX_ROUTE_ADDRESS / 2))},Japan,35,139`;
    expect(await saveAccountRouteDraft(wide, account(), NONE)).toEqual(refusal("tooLong"));
    expect(draftOf(await accountRouteDraft())).toBeNull();
  });
});

describe("store answers", () => {
  it("passes an unreachable store on", async () => {
    store.setUnavailable(true);
    expect(await accountRouteDraft()).toEqual(refusal("unavailable"));
    expect(await saveAccountRouteDraft(trip, account(), NONE)).toEqual(refusal("unavailable"));
    expect(await saveAccountRouteDraft(null, account(), NONE)).toEqual(refusal("unavailable"));
  });

  it("answers unavailable when the store throws, logging no address", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(store, "save").mockRejectedValue(new Error("boom"));
    expect(await saveAccountRouteDraft(trip, account(), NONE)).toEqual(refusal("unavailable"));
    expect(error).toHaveBeenCalledWith("account_route_draft_action_failed", {
      action: "save",
      error: "boom",
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain("Zagreb");
  });

  it("answers unavailable, logged, with no store", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(serverRouteDraftStore).mockReturnValue(null);
    expect(await accountRouteDraft()).toEqual(refusal("unavailable"));
    expect(error).toHaveBeenCalledWith("account_route_draft_store_missing", { action: "read" });
  });
});

describe("limits", () => {
  it("allows each owner a number of writes an hour, apart from reads and the lists'", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let count = 0; count < ROUTE_DRAFT_LIMITS.writes; count += 1) {
      draftOf(await saveAccountRouteDraft(null, account(), NONE));
    }
    expect(await saveAccountRouteDraft(trip, account(), NONE)).toEqual(refusal("rateLimited"));
    expect(warn).toHaveBeenCalledWith("account_route_draft_rate_limited", { action: "save" });
    draftOf(await accountRouteDraft());
    const list = {
      id: "a",
      name: "Trip",
      cities: [{ id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 }],
    };
    expect(await saveAccountList(list, account())).toMatchObject({ ok: true });
    signIn("google:someone-else");
    draftOf(await saveAccountRouteDraft(trip, account(), NONE));
  });

  it("allows each owner a number of reads an hour, apart from the lists'", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let count = 0; count < ROUTE_DRAFT_LIMITS.reads; count += 1) {
      draftOf(await accountRouteDraft());
    }
    expect(await accountRouteDraft()).toEqual(refusal("rateLimited"));
    draftOf(await saveAccountRouteDraft(trip, account(), NONE));
    expect(await accountLists()).toMatchObject({ ok: true });
  });
});
