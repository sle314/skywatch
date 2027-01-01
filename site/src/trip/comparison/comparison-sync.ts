import type { RouteComparisonAnswer } from "@/accounts/route-comparison";
import {
  accountRouteComparison,
  saveAccountRouteComparison,
} from "@/accounts/route-comparison-actions";
import type { RouteComparison } from "@/accounts/route-comparison-store";
import type { DraftBasis } from "@/accounts/route-draft-store";
import { type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import { errorMessage } from "@/shared/error-message";
import { type KeyStorage, pageStorage, tabStorage } from "@/shared/page-storage";
import { storedValue } from "@/shared/stored-value";
import { type Comparison, NO_COMPARISON, newId } from "@/trip/comparison/comparison.helpers";
import { comparisonStore } from "@/trip/comparison/comparison-store";
import {
  type ComparisonRecord,
  comparisonOpening,
  isComparisonRecord,
  keptValue,
} from "@/trip/comparison/comparison-sync.helpers";
import {
  checkedComparison,
  comparisonValue,
  parseComparison,
} from "@/trip/comparison/comparison-value";
import { DRAFT_RETRY_DELAYS_MS, DRAFT_SEND_DELAY_MS } from "@/trip/sync/draft-sync";

const record = storedValue<ComparisonRecord>({
  key: "weather-comparison-account",
  isValue: isComparisonRecord,
  logEvents: {
    readFailed: "comparison_record_storage_failed",
    saveFailed: "comparison_record_storage_failed",
  },
});

export interface RouteComparisonActions {
  accountRouteComparison: () => Promise<RouteComparisonAnswer>;
  saveAccountRouteComparison: (
    value: unknown,
    account: unknown,
    basedOn: unknown,
  ) => Promise<RouteComparisonAnswer>;
}

/** What the sync reads and changes: the compared trips, as `comparisonStore` holds them. */
export interface ComparisonHolder {
  subscribe: (listener: () => void) => () => void;
  comparison: () => Comparison;
  /** Whether the comparison came from the browser's copy, whose record then comes with it. */
  fromBrowser: () => boolean;
  /** Shows the account's comparison, `undo` putting back the one it replaced. */
  take: (comparison: Comparison, replaced: Comparison | null) => void;
}

export interface ComparisonSyncOptions {
  delayMs?: number;
  retryDelaysMs?: readonly number[];
  onReturn?: (retry: () => void) => void;
  now?: () => Date;
}

/** Keeps the compared trips in step with the signed-in account, beside the route draft's sync:
 * each change is sent a second after the last, one call at a time, a failed one tried again after
 * a pause; the route view's opening reads the account's once (`comparisonOpening`). A record of
 * the value last confirmed with which account sits beside the tab's and the browser's copy, so a
 * change never sent is told apart and sent at the next opening. A write made over another
 * device's newer one comes back a clash: the account's is taken, the one here kept for Undo.
 * Signed out, unknown or expired, nothing is read or sent. Never throws. */
export function createComparisonSync(
  actions: RouteComparisonActions,
  signedIn: Pick<SignedInStore, "subscribe" | "getSnapshot" | "account" | "expire">,
  stores: () => { tab: KeyStorage | null; browser: KeyStorage | null },
  holder: ComparisonHolder,
  {
    delayMs = DRAFT_SEND_DELAY_MS,
    retryDelaysMs = DRAFT_RETRY_DELAYS_MS,
    onReturn,
    now = () => new Date(),
  }: ComparisonSyncOptions = {},
) {
  const current = () => (signedIn.getSnapshot() === "signedIn" ? signedIn.account() : null);
  const valueHere = () => keptValue(comparisonValue(holder.comparison()));

  function writeRecords(next: ComparisonRecord | null): void {
    const { tab, browser } = stores();
    record.save(tab, next);
    record.save(browser, next);
  }
  const mark = () => record.load(stores().tab);

  /** The revision the opening read, for a write from a tab with no record of this account. */
  let seen: { account: string; revision: string | null } | null = null;
  let opened = false;
  /** Whether the opening's read has settled, so changes may be sent. */
  let settled = false;
  /** Changes made here, so one made during the opening's read is sent, not overruled. */
  let changes = 0;
  let unsent: { account: string; value: string | null } | null = null;
  /** The value last sent, confirmed or taken here, so only a change made here is sent. */
  let lastValue: string | null = null;

  function confirmed(account: string, held: RouteComparison | null): void {
    lastValue = held?.comparison ?? null;
    writeRecords({ account, revision: held?.revision ?? null, value: lastValue });
  }

  /** Shows the account's comparison (none: no columns), confirmed as this tab's; `clash` keeps
   * this tab's for Undo even when empty, so a Stop comparing that clashed can be made again. */
  function take(account: string, held: RouteComparison | null, clash: boolean): void {
    unsent = null;
    const before = holder.comparison();
    const selectedId = before.selectedId;
    const next = held
      ? (parseComparison(held.comparison, { makeId: newId, now: now(), selectedId }) ?? null)
      : { ...NO_COMPARISON, selectedId };
    confirmed(account, held);
    if (!next) return;
    // Before the holder tells its listeners, so taking it is never sent back.
    lastValue = keptValue(comparisonValue(next));
    holder.take(next, clash || before.others.length > 0 ? before : null);
  }

  const signedOut = () => {
    const state = signedIn.getSnapshot();
    return state === "signedOut" || state === "expired";
  };
  function forgetWhenSignedOut(): void {
    if (!signedOut()) return;
    writeRecords(null);
    seen = null;
    opened = false;
    settled = false;
  }
  signedIn.subscribe(forgetWhenSignedOut);
  forgetWhenSignedOut();

  function forAccount(answer: RouteComparisonAnswer, account: string) {
    if (answer.signedIn && answer.account === account) return answer;
    signedIn.expire();
    return null;
  }

  function basisFor(account: string): DraftBasis {
    const held = mark();
    if (held?.account === account) return { revision: held.revision };
    return { revision: seen?.account === account ? seen.revision : null };
  }

  async function sendOnce(): Promise<"done" | "failed"> {
    const write = unsent;
    if (!write) return "done";
    const drop = () => {
      if (unsent === write) unsent = null;
    };
    if (current() !== write.account) {
      drop();
      return "done";
    }
    let answer: RouteComparisonAnswer;
    try {
      answer = await actions.saveAccountRouteComparison(
        write.value,
        write.account,
        basisFor(write.account),
      );
    } catch (error) {
      console.warn("comparison_call_failed", { error: errorMessage(error) });
      return "failed";
    }
    const mine = forAccount(answer, write.account);
    if (mine?.ok) confirmed(write.account, mine.comparison);
    else if (mine?.error === "clash") {
      // A change made since goes with the rest of this tab's, which Undo puts back.
      if (mine.comparison?.comparison === write.value) confirmed(write.account, mine.comparison);
      else take(write.account, mine.comparison, true);
      return "done";
    } else if (mine?.error === "invalid" || mine?.error === "tooLong") {
      console.warn("comparison_refused", { error: mine.error });
    } else if (mine) return "failed";
    drop();
    return "done";
  }

  let sending: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;

  function send(): Promise<void> {
    if (sending) return sending;
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
    sending = (async () => {
      let sent: "done" | "failed";
      do sent = await sendOnce();
      while (sent === "done" && unsent);
      if (sent === "failed") {
        const wait = retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)];
        failures += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void send();
        }, wait);
      } else failures = 0;
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  onReturn?.(() => {
    if (retryTimer !== null) void send();
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  function queue(account: string, value: string | null): void {
    const checked = value === null ? null : checkedComparison(value);
    if (checked && !checked.ok) {
      console.warn("comparison_refused", { error: checked.problem });
      return;
    }
    unsent = { account, value };
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void send();
    }, delayMs);
  }

  holder.subscribe(() => {
    const value = valueHere();
    if (value === lastValue) return;
    lastValue = value;
    changes += 1;
    const account = current();
    if (account && settled) queue(account, value);
  });

  return {
    /** Once per page while signed in, again after a failed read or one made while hidden: reads
     * the account's comparison and takes, sends, keeps or confirms this tab's. */
    async open(hidden: () => boolean): Promise<void> {
      const account = current();
      if (opened || !account) return;
      opened = true;
      const { tab, browser } = stores();
      if (holder.fromBrowser() && !mark()) record.save(tab, record.load(browser));
      const before = changes;
      let held: RouteComparison | null;
      try {
        const answer = forAccount(await actions.accountRouteComparison(), account);
        if (!answer?.ok) {
          if (answer) console.warn("comparison_read_refused", { error: answer.error });
          opened = false;
          return;
        }
        held = answer.comparison;
      } catch (error) {
        console.warn("comparison_call_failed", { error: errorMessage(error) });
        opened = false;
        return;
      }
      if (hidden() || current() !== account) {
        opened = false;
        return;
      }
      seen = { account, revision: held?.revision ?? null };
      settled = true;
      const value = valueHere();
      lastValue = value;
      // A change made during the read is this tab's to send, based on the revision just read.
      if (changes !== before) {
        queue(account, value);
        return;
      }
      const step = comparisonOpening({ value, record: mark(), account, held });
      if (step === "take") take(account, held, false);
      else if (step === "send") queue(account, value);
      else if (step === "confirm") confirmed(account, held);
    },
  };
}

function onReturn(retry: () => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retry();
  });
}

export const comparisonSync = createComparisonSync(
  { accountRouteComparison, saveAccountRouteComparison },
  signedInStore,
  () => ({ tab: tabStorage(), browser: pageStorage() }),
  {
    subscribe: comparisonStore.subscribe,
    comparison: () => comparisonStore.getSnapshot().comparison,
    fromBrowser: comparisonStore.fromBrowser,
    take: (comparison, replaced) =>
      comparisonStore.seed(comparison, replaced && { kind: "account", comparison: replaced }),
  },
  { onReturn },
);
