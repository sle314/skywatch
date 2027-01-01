import type { PreferenceKey, Preferences, PreferencesAnswer } from "@/accounts/preferences";
import { accountPreferences, saveAccountPreferences } from "@/accounts/preferences-actions";
import { type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import { errorMessage } from "@/shared/error-message";
import { tabStorage } from "@/shared/page-storage";
import type { TickedChoice } from "@/shared/ticked-choice";
import { isDefaultBreaks } from "@/trip/days/breaks";
import { breaksStore } from "@/trip/days/breaks-store";
import { retie } from "@/trip/save-list/route-list-tie";
import { isDefaultRowChoice } from "@/trip/stops/row-fields";
import { rowFieldsStore } from "@/trip/stops/row-fields-store";
import { SEND_DELAY_MS } from "@/trip/sync/send-queue";
import { highlightsStore } from "@/weather/highlights-store";

/** How long after the last tick the choices are sent, so a run of ticks costs one write. */

/** The preferences actions, as the server exports them; tests hand in fakes. */
export interface PreferencesActions {
  accountPreferences: () => Promise<PreferencesAnswer>;
  saveAccountPreferences: (preferences: unknown, account: unknown) => Promise<PreferencesAnswer>;
}

/** One preference kept in the account: its browser store, and whether a value is the usual one,
 * which an account holding none shows anyway. */
export interface SyncedPreference<T> {
  store: Pick<TickedChoice<T, never>, "getSnapshot" | "adopt" | "onTick" | "onOutsideChange">;
  isDefault: (value: T) => boolean;
}

export type SyncedPreferences = {
  [Key in PreferenceKey]-?: SyncedPreference<NonNullable<Preferences[Key]>>;
};

/** Keeps each synced choice in step with the signed-in account, each key on its own; the rules
 * are in docs/accounts.md (Preferences actions). */
export function createPreferencesSync({
  synced,
  signedIn,
  actions,
  delayMs = SEND_DELAY_MS,
}: {
  synced: SyncedPreferences;
  signedIn: SignedInStore;
  actions: PreferencesActions;
  delayMs?: number;
}) {
  const keys = Object.keys(synced) as PreferenceKey[];
  let started = false;
  let read: "waiting" | "reading" | "done" = "waiting";
  const tickedBeforeRead = new Set<PreferenceKey>();
  const changedDuringRead = new Set<PreferenceKey>();
  /** Keys ticked since their last send; a failed send leaves them for the next. */
  const unsent = new Set<PreferenceKey>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending = false;
  let sendAgain = false;

  const account = () => (signedIn.getSnapshot() === "signedIn" ? signedIn.account() : null);
  const current = (key: PreferenceKey) => synced[key].store.getSnapshot();

  /** The answer when it is for `expected`; else null, the page expired as signed out elsewhere. */
  function forAccount(answer: PreferencesAnswer, expected: string) {
    if (answer.signedIn && answer.account === expected) return answer;
    signedIn.expire();
    return null;
  }

  async function send() {
    const expected = account();
    if (!expected || unsent.size === 0) return;
    if (sending) {
      sendAgain = true;
      return;
    }
    sending = true;
    const sent = [...unsent];
    unsent.clear();
    let delivered = false;
    try {
      const body = Object.fromEntries(sent.map((key) => [key, current(key)]));
      const answer = forAccount(await actions.saveAccountPreferences(body, expected), expected);
      // Refused as invalid, sending it again would only be refused again, holding back the rest.
      delivered = answer !== null && (answer.ok || answer.error === "invalid");
      if (answer && !answer.ok) console.warn("preferences_save_refused", { error: answer.error });
    } catch (error) {
      console.warn("preferences_save_failed", { error: errorMessage(error) });
    } finally {
      sending = false;
    }
    if (!delivered) for (const key of sent) unsent.add(key);
    if (sendAgain) {
      sendAgain = false;
      await send();
    }
  }

  /** Sends at once, in place of a tick's send still waiting. */
  function sendNow() {
    clearTimeout(timer);
    return send();
  }

  /** Takes each key the account holds unless the visitor's own is newer; seeds the account with
   * this browser's for each it lacks. */
  function settle(held: Preferences) {
    for (const key of keys) {
      if (tickedBeforeRead.has(key) || changedDuringRead.has(key)) continue;
      const { store, isDefault } = synced[key] as SyncedPreference<unknown>;
      const value = held[key];
      if (value !== undefined) store.adopt(value);
      else if (!isDefault(store.getSnapshot())) unsent.add(key);
    }
  }

  async function readAccount(expected: string) {
    read = "reading";
    try {
      const answer = forAccount(await actions.accountPreferences(), expected);
      // Expired or signed in as another meanwhile: this account's choices are no longer the page's.
      if (!answer || account() !== expected) return;
      if (answer.ok) settle(answer.preferences);
      else console.warn("preferences_read_refused", { error: answer.error });
    } catch (error) {
      console.warn("preferences_read_failed", { error: errorMessage(error) });
    } finally {
      read = "done";
    }
    await sendNow();
  }

  function onSignedIn() {
    const expected = account();
    if (read === "waiting" && expected) void readAccount(expected);
  }

  return {
    /** Starts the sync once per page; later calls do nothing. */
    start() {
      if (started) return;
      started = true;
      for (const key of keys) {
        const { store } = synced[key];
        store.onTick(() => {
          if (read === "waiting") tickedBeforeRead.add(key);
          if (read === "reading") changedDuringRead.add(key);
          unsent.add(key);
          clearTimeout(timer);
          timer = setTimeout(() => void send(), delayMs);
        });
        // Another tab's tick, before or during the read, is newer than the account's; that tab
        // sends it.
        store.onOutsideChange(() => {
          if (read !== "done") changedDuringRead.add(key);
        });
      }
      signedIn.subscribe(onSignedIn);
      // The header may have said who is signed in before this page part started.
      onSignedIn();
    },
  };
}

export const preferencesSync = createPreferencesSync({
  synced: {
    rowFields: { store: rowFieldsStore, isDefault: isDefaultRowChoice },
    highlights: {
      store: {
        ...highlightsStore,
        // The account's ticks aren't this tab's change to a list it opened, for Save to write over it.
        adopt(ticked) {
          highlightsStore.adopt(ticked);
          retie(tabStorage(), ticked);
        },
      },
      isDefault: (ticked) => ticked.length === 0,
    },
    breaks: { store: breaksStore, isDefault: isDefaultBreaks },
  },
  signedIn: signedInStore,
  actions: { accountPreferences, saveAccountPreferences },
});
