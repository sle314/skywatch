import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";
import {
  type MemoryPreferencesStore,
  memoryPreferencesStore,
} from "@/accounts/memory-preferences-store";
import * as actions from "@/accounts/preferences-actions";
import { accountPreferences, saveAccountPreferences } from "@/accounts/preferences-actions";
import { serverPreferencesStore } from "@/accounts/server-preferences-store";
import { currentOwner } from "@/accounts/session";
import { DEFAULT_ROW_CHOICE, toggleField } from "@/trip/stops/row-fields";

vi.mock("@/accounts/session", () => ({ currentOwner: vi.fn() }));
vi.mock("@/accounts/server-preferences-store", () => ({ serverPreferencesStore: vi.fn() }));

const SECRET = "test-secret";
const windOnRow = { rowFields: toggleField(DEFAULT_ROW_CHOICE, "wind") };
let store: MemoryPreferencesStore;
// Each test signs in as a new owner, as the actions' rate limits live as long as the module.
let signedInAs: string;
let owners = 0;

const account = () => accountFingerprint(signedInAs, SECRET);

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  store = memoryPreferencesStore();
  vi.mocked(serverPreferencesStore).mockReturnValue(store);
  owners += 1;
  signedInAs = `google:${owners}`;
  vi.mocked(currentOwner).mockResolvedValue(signedInAs);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("preferences actions", () => {
  it("answers signedIn: false from every action signed out, touching no store", async () => {
    vi.mocked(currentOwner).mockResolvedValue(null);
    const spies = [vi.spyOn(store, "get"), vi.spyOn(store, "save")];
    vi.mocked(serverPreferencesStore).mockClear();
    // Every export, so an action added without the check fails here.
    const exported = Object.values(actions);
    expect(exported.length).toBe(2);
    for (const action of exported) {
      expect(await action(windOnRow, account())).toEqual({ signedIn: false });
    }
    expect(serverPreferencesStore).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("keeps what the page sends for its own account, and refuses anything else", async () => {
    const answer = (preferences: unknown) => ({
      signedIn: true,
      account: account(),
      ok: true,
      preferences,
    });
    expect(await saveAccountPreferences(windOnRow, account())).toEqual(answer(windOnRow));
    expect(await accountPreferences()).toEqual(answer(windOnRow));
    // A save names only what changed; the rest stays, highlights in their own order.
    const both = { ...windOnRow, highlights: ["rain", "fog"] };
    expect(await saveAccountPreferences({ highlights: ["fog", "rain"] }, account())).toEqual(
      answer(both),
    );
    const breaks = { on: true, everyHours: 4.5, minutes: 20 };
    expect(await saveAccountPreferences({ breaks }, account())).toEqual(
      answer({ ...both, breaks }),
    );
    // Signed in as another since, in another tab.
    expect(await saveAccountPreferences(windOnRow, "another")).toEqual({ signedIn: false });
    const invalid = { signedIn: true, account: account(), ok: false, error: "invalid" };
    for (const bad of [
      null,
      {},
      { rowFields: { row: ["nope"], details: [] } },
      { ...windOnRow, extra: 1 },
      { highlights: ["rain", "rain"] },
      { highlights: ["hail"] },
      { breaks: { on: true, everyHours: 0, minutes: 15 } },
    ]) {
      expect(await saveAccountPreferences(bad, account())).toEqual(invalid);
    }
  });
});
