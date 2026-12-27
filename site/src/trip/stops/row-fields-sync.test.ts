import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PreferencesAnswer } from "@/accounts/preferences";
import { createSignedInStore, type SignedInStore } from "@/accounts/signed-in-store";
import { memoryStorage } from "@/shared/storage.fixture";
import { createStoredChoice } from "@/shared/stored-choice";
import {
  DEFAULT_ROW_CHOICE,
  parseRowChoice,
  type RowChoice,
  toggleField,
} from "@/trip/stops/row-fields";
import { createRowFieldsStore, type RowFieldsStore } from "@/trip/stops/row-fields-store";
import { createRowFieldsSync, type PreferencesActions } from "@/trip/stops/row-fields-sync";

vi.mock("@/accounts/preferences-actions", () => ({
  accountPreferences: vi.fn(),
  saveAccountPreferences: vi.fn(),
}));

const ACCOUNT = "fingerprint";
const windOnRow = toggleField(DEFAULT_ROW_CHOICE, "wind");
const held = (rowFields?: RowChoice): PreferencesAnswer => ({
  signedIn: true,
  account: ACCOUNT,
  ok: true,
  preferences: rowFields ? { rowFields } : {},
});

let store: RowFieldsStore;
let signedIn: SignedInStore;
let actions: {
  accountPreferences: ReturnType<typeof vi.fn>;
  saveAccountPreferences: ReturnType<typeof vi.fn>;
};

function start(read: Promise<PreferencesAnswer> | PreferencesAnswer = held()) {
  actions.accountPreferences.mockReturnValue(Promise.resolve(read));
  createRowFieldsSync({
    store,
    signedIn,
    actions: actions as PreferencesActions,
    delayMs: 10,
  }).start();
}

const sent = () => actions.saveAccountPreferences.mock.calls.map(([body]) => body);

beforeEach(() => {
  vi.useFakeTimers();
  const storage = memoryStorage();
  store = createRowFieldsStore(
    createStoredChoice({
      key: "row-fields",
      parse: parseRowChoice,
      format: JSON.stringify,
      empty: DEFAULT_ROW_CHOICE,
      logEvents: { readFailed: "read", saveFailed: "save" },
      storage: () => storage,
      events: null,
    }),
  );
  signedIn = createSignedInStore();
  actions = {
    accountPreferences: vi.fn(),
    saveAccountPreferences: vi.fn(async () => held(store.getSnapshot())),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe("row fields sync", () => {
  it("takes the account's choice once signed in, reading it only once", async () => {
    start(held(windOnRow));
    signedIn.publish(ACCOUNT);
    await vi.runAllTimersAsync();
    expect(store.getSnapshot()).toEqual(windOnRow);
    signedIn.publish(null);
    signedIn.publish(ACCOUNT);
    await vi.runAllTimersAsync();
    expect(actions.accountPreferences).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
  });

  it("sends this browser's own choice to an account holding none, the usual one never", async () => {
    store.adopt(windOnRow);
    signedIn.publish(ACCOUNT);
    start(held());
    await vi.runAllTimersAsync();
    expect(sent()).toEqual([{ rowFields: windOnRow }]);
  });

  it("leaves an account holding none alone while this browser has the usual choice", async () => {
    signedIn.publish(ACCOUNT);
    start(held());
    await vi.runAllTimersAsync();
    expect(sent()).toEqual([]);
  });

  it("sends a tick made before the account's read rather than taking the account's", async () => {
    start(held(DEFAULT_ROW_CHOICE));
    // Before the header says who is signed in: nothing is sent until the read.
    store.toggle("wind");
    await vi.runAllTimersAsync();
    expect(sent()).toEqual([]);
    signedIn.publish(ACCOUNT);
    await vi.runAllTimersAsync();
    expect(store.getSnapshot()).toEqual(windOnRow);
    expect(sent()).toEqual([{ rowFields: windOnRow }]);
  });

  it("keeps a tick made during the account's read, sending it once", async () => {
    let answer: (value: PreferencesAnswer) => void = () => {};
    signedIn.publish(ACCOUNT);
    start(new Promise<PreferencesAnswer>((resolve) => (answer = resolve)));
    store.toggle("wind");
    answer(held(DEFAULT_ROW_CHOICE));
    await vi.runAllTimersAsync();
    expect(store.getSnapshot()).toEqual(windOnRow);
    expect(sent()).toEqual([{ rowFields: windOnRow }]);
  });

  it("sends a run of ticks once, and expires the page on an answer for another account", async () => {
    signedIn.publish(ACCOUNT);
    start(held());
    await vi.runAllTimersAsync();
    store.toggle("wind");
    store.toggle("altitude");
    store.toggle("chance");
    await vi.runAllTimersAsync();
    expect(sent()).toEqual([{ rowFields: store.getSnapshot() }]);
    actions.saveAccountPreferences.mockResolvedValue({ ...held(), account: "other" });
    store.toggle("wind");
    await vi.runAllTimersAsync();
    expect(signedIn.getSnapshot()).toBe("expired");
    // Expired, nothing more is sent.
    store.toggle("wind");
    await vi.runAllTimersAsync();
    expect(actions.saveAccountPreferences).toHaveBeenCalledTimes(2);
  });

  it("sends again once a send in flight returns, with the latest choice", async () => {
    signedIn.publish(ACCOUNT);
    start(held());
    await vi.runAllTimersAsync();
    let answer: (value: PreferencesAnswer) => void = () => {};
    actions.saveAccountPreferences.mockReturnValueOnce(
      new Promise<PreferencesAnswer>((resolve) => (answer = resolve)),
    );
    store.toggle("wind");
    await vi.runAllTimersAsync();
    store.toggle("altitude");
    await vi.runAllTimersAsync();
    answer(held());
    await vi.runAllTimersAsync();
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toEqual({ rowFields: store.getSnapshot() });
  });
});
