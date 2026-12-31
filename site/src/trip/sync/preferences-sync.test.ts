import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Preferences, PreferencesAnswer } from "@/accounts/preferences";
import { createSignedInStore, type SignedInStore } from "@/accounts/signed-in-store";
import { memoryStorage } from "@/shared/storage.fixture";
import { createStoredChoice } from "@/shared/stored-choice";
import { tickedChoice } from "@/shared/ticked-choice";
import { type Breaks, DEFAULT_BREAKS, isDefaultBreaks, parseBreaks } from "@/trip/days/breaks";
import type { BreaksStore } from "@/trip/days/breaks-store";
import {
  DEFAULT_ROW_CHOICE,
  isDefaultRowChoice,
  parseRowChoice,
  type RowChoice,
  toggleField,
} from "@/trip/stops/row-fields";
import type { RowFieldsStore } from "@/trip/stops/row-fields-store";
import { createPreferencesSync, type PreferencesActions } from "@/trip/sync/preferences-sync";
import { HIGHLIGHTS, type Highlight, highlightsParam, parseHighlights } from "@/weather/highlights";
import type { HighlightsStore } from "@/weather/highlights-store";

vi.mock("@/accounts/preferences-actions", () => ({
  accountPreferences: vi.fn(),
  saveAccountPreferences: vi.fn(),
}));

const ACCOUNT = "fingerprint";
const windOnRow = toggleField(DEFAULT_ROW_CHOICE, "wind");
const answer = (preferences: Preferences): PreferencesAnswer => ({
  signedIn: true,
  account: ACCOUNT,
  ok: true,
  preferences,
});
const held = (rowFields?: RowChoice) => answer(rowFields ? { rowFields } : {});

let store: RowFieldsStore;
let highlights: HighlightsStore;
let breaks: BreaksStore;
let signedIn: SignedInStore;
let actions: {
  accountPreferences: ReturnType<typeof vi.fn>;
  saveAccountPreferences: ReturnType<typeof vi.fn>;
};

function start(read: Promise<PreferencesAnswer> | PreferencesAnswer = held()) {
  actions.accountPreferences.mockReturnValue(Promise.resolve(read));
  createPreferencesSync({
    synced: {
      rowFields: { store, isDefault: isDefaultRowChoice },
      highlights: { store: highlights, isDefault: (ticked) => ticked.length === 0 },
      breaks: { store: breaks, isDefault: isDefaultBreaks },
    },
    signedIn,
    actions: actions as PreferencesActions,
    delayMs: 10,
  }).start();
}

const sent = () => actions.saveAccountPreferences.mock.calls.map(([body]) => body);

beforeEach(() => {
  vi.useFakeTimers();
  const storage = memoryStorage();
  store = tickedChoice(
    createStoredChoice({
      key: "row-fields",
      parse: parseRowChoice,
      format: JSON.stringify,
      empty: DEFAULT_ROW_CHOICE,
      logEvents: { readFailed: "read", saveFailed: "save" },
      storage: () => storage,
      events: null,
    }),
    toggleField,
  );
  breaks = tickedChoice(
    createStoredChoice<Breaks>({
      key: "breaks",
      parse: parseBreaks,
      format: JSON.stringify,
      empty: DEFAULT_BREAKS,
      logEvents: { readFailed: "read", saveFailed: "save" },
      storage: () => storage,
      events: null,
    }),
    (current) => current,
  );
  highlights = tickedChoice(
    createStoredChoice<readonly Highlight[]>({
      key: "highlights",
      parse: parseHighlights,
      format: highlightsParam,
      empty: [],
      logEvents: { readFailed: "read", saveFailed: "save" },
      storage: () => storage,
      events: null,
    }),
    (ticked, type) =>
      ticked.includes(type)
        ? ticked.filter((each) => each !== type)
        : HIGHLIGHTS.filter((each) => each === type || ticked.includes(each)),
  );
  signedIn = createSignedInStore();
  actions = {
    accountPreferences: vi.fn(),
    saveAccountPreferences: vi.fn(async () => held()),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe("preferences sync", () => {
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

  it("takes the account's highlights as it does its row choice", async () => {
    signedIn.publish(ACCOUNT);
    start(answer({ highlights: ["snow"] }));
    await vi.runAllTimersAsync();
    expect(highlights.getSnapshot()).toEqual(["snow"]);
    expect(sent()).toEqual([]);
  });

  it("keeps each preference on its own: takes what the account holds, sends what it lacks", async () => {
    highlights.adopt(["fog"]);
    signedIn.publish(ACCOUNT);
    start(held(windOnRow));
    await vi.runAllTimersAsync();
    expect(store.getSnapshot()).toEqual(windOnRow);
    expect(highlights.getSnapshot()).toEqual(["fog"]);
    expect(sent()).toEqual([{ highlights: ["fog"] }]);
    // A tick sends only what it changed.
    highlights.toggle("rain");
    await vi.runAllTimersAsync();
    expect(sent()[1]).toEqual({ highlights: ["rain", "fog"] });
  });
});
