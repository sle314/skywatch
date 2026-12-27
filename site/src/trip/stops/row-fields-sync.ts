import type { PreferencesAnswer } from "@/accounts/preferences";
import { accountPreferences, saveAccountPreferences } from "@/accounts/preferences-actions";
import { type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import { errorMessage } from "@/shared/error-message";
import { isDefaultRowChoice } from "@/trip/stops/row-fields";
import { type RowFieldsStore, rowFieldsStore } from "@/trip/stops/row-fields-store";

/** How long after the last tick the choice is sent, so a run of ticks costs one write. */
const SEND_DELAY_MS = 1000;

/** The preferences actions, as the server exports them; tests hand in fakes. */
export interface PreferencesActions {
  accountPreferences: () => Promise<PreferencesAnswer>;
  saveAccountPreferences: (preferences: unknown, account: unknown) => Promise<PreferencesAnswer>;
}

/** Keeps the row choice in step with the signed-in account; the rules are in docs/accounts.md
 * (Preferences actions). */
export function createRowFieldsSync({
  store,
  signedIn,
  actions,
  delayMs = SEND_DELAY_MS,
}: {
  store: RowFieldsStore;
  signedIn: SignedInStore;
  actions: PreferencesActions;
  delayMs?: number;
}) {
  let started = false;
  let read: "waiting" | "reading" | "done" = "waiting";
  let tickedBeforeRead = false;
  let changedDuringRead = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending = false;
  let sendAgain = false;

  const account = () => (signedIn.getSnapshot() === "signedIn" ? signedIn.account() : null);

  /** The answer when it is for `expected`; else null, the page expired as signed out elsewhere. */
  function forAccount(answer: PreferencesAnswer, expected: string) {
    if (answer.signedIn && answer.account === expected) return answer;
    signedIn.expire();
    return null;
  }

  async function send() {
    const expected = account();
    if (!expected) return;
    if (sending) {
      sendAgain = true;
      return;
    }
    sending = true;
    try {
      const answer = forAccount(
        await actions.saveAccountPreferences({ rowFields: store.getSnapshot() }, expected),
        expected,
      );
      if (answer && !answer.ok)
        console.warn("row_fields_account_save_refused", { error: answer.error });
    } catch (error) {
      console.warn("row_fields_account_save_failed", { error: errorMessage(error) });
    } finally {
      sending = false;
    }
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

  async function readAccount(expected: string) {
    read = "reading";
    try {
      const answer = forAccount(await actions.accountPreferences(), expected);
      // Expired or signed in as another meanwhile: this account's choice is no longer the page's.
      if (!answer || account() !== expected) return;
      if (tickedBeforeRead) await sendNow();
      else if (!answer.ok) console.warn("row_fields_account_read_refused", { error: answer.error });
      else if (changedDuringRead) return;
      else if (answer.preferences.rowFields) store.adopt(answer.preferences.rowFields);
      else if (!isDefaultRowChoice(store.getSnapshot())) await send();
    } catch (error) {
      console.warn("row_fields_account_read_failed", { error: errorMessage(error) });
      if (tickedBeforeRead) await sendNow();
    } finally {
      read = "done";
    }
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
      store.onTick(() => {
        if (read === "waiting") tickedBeforeRead = true;
        if (read === "reading") changedDuringRead = true;
        clearTimeout(timer);
        timer = setTimeout(() => void send(), delayMs);
      });
      // Another tab's tick, before or during the read, is newer than the account's choice; that tab
      // sends it.
      store.onOutsideChange(() => {
        if (read !== "done") changedDuringRead = true;
      });
      signedIn.subscribe(onSignedIn);
      // The header may have said who is signed in before this page part started.
      onSignedIn();
    },
  };
}

export const rowFieldsSync = createRowFieldsSync({
  store: rowFieldsStore,
  signedIn: signedInStore,
  actions: { accountPreferences, saveAccountPreferences },
});
