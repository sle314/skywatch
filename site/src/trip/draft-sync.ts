import type { RouteDraftAnswer } from "@/accounts/route-draft";
import { accountRouteDraft, saveAccountRouteDraft } from "@/accounts/route-draft-actions";
import type { RouteDraft } from "@/accounts/route-draft-store";
import { takeSignInTab } from "@/accounts/sign-in-tab";
import { type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import { pageStorage, tabStorage } from "@/shared/page-storage";
import {
  type InStep,
  isChange,
  keptForm,
  openingStep,
  readInStep,
} from "@/trip/draft-sync.helpers";
import { checkedDraft } from "@/trip/trip-draft";
import type { TripStorage, TripStores } from "@/trip/trip-storage";

const IN_STEP_KEY = "weather-trip-account";

/** How long after the last change a draft is sent, so a burst of changes costs one write. */
const DRAFT_SEND_DELAY_MS = 1000;

/** How long a failed write waits before it is tried again, the last wait repeating. */
const DRAFT_RETRY_DELAYS_MS: readonly number[] = [5_000, 30_000, 120_000];

/** The route draft actions, as the server exports them; tests hand in fakes. */
export interface RouteDraftActions {
  accountRouteDraft: () => Promise<RouteDraftAnswer>;
  saveAccountRouteDraft: (
    address: unknown,
    account: unknown,
    basedOn: unknown,
  ) => Promise<RouteDraftAnswer>;
}

/** What the sync needs of the route view it opened in. */
export interface DraftView {
  /** The kept query on screen now, or null for none. */
  shown: () => string | null;
  hidden: () => boolean;
  /** Whether places picked in the fields over the trip shown wait for Find routes. */
  picked: () => boolean;
  /** Shows the account's draft as a kept trip comes back, answering the query the view then keeps. */
  adopt: (address: string) => string;
  /** Drops the trip on screen, as another device's New trip did. */
  clear: () => void;
}

export interface DraftSyncOptions {
  delayMs?: number;
  retryDelaysMs?: readonly number[];
  /** Registers `retry`, which sends a failed write at once rather than at its next retry. */
  onReturn?: (retry: () => void) => void;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Keeps the trip being planned in step with the signed-in account: each change is sent a second
 * after the last one, one call at a time, a failed one tried again after a pause and when the
 * page comes back online or into view; opening the route view reads the account's draft once
 * (`openingStep`). Beside each kept trip (the tab's and the browser's) is a record of the trip
 * last confirmed with which account (`InStep`): a change never sent is told apart from it at the
 * next opening, and sent then.
 * Signed out, unknown or expired, nothing is read or sent. Never throws. */
export function createDraftSync(
  actions: RouteDraftActions,
  signedIn: Pick<SignedInStore, "subscribe" | "getSnapshot" | "account" | "expire">,
  stores: () => TripStores,
  {
    delayMs = DRAFT_SEND_DELAY_MS,
    retryDelaysMs = DRAFT_RETRY_DELAYS_MS,
    onReturn,
  }: DraftSyncOptions = {},
) {
  /** The account to sync with now, or null when nobody is signed in. */
  const current = () => (signedIn.getSnapshot() === "signedIn" ? signedIn.account() : null);

  function inStep(storage: TripStorage | null): InStep | null {
    try {
      const text = storage?.getItem(IN_STEP_KEY) ?? null;
      const read = readInStep(text);
      if (read === null && text !== null) {
        console.warn("route_draft_in_step_unreadable", { length: text.length });
        storage?.removeItem(IN_STEP_KEY);
      }
      return read;
    } catch (error) {
      console.warn("route_draft_storage_failed", { error: message(error) });
      return null;
    }
  }

  function copyBrowserRecord(): void {
    const { tab, browser } = stores();
    const record = inStep(browser);
    try {
      if (record === null) tab?.removeItem(IN_STEP_KEY);
      else tab?.setItem(IN_STEP_KEY, JSON.stringify(record));
    } catch (error) {
      console.warn("route_draft_storage_failed", { error: message(error) });
    }
  }

  /** Records that the trip kept in this tab and browser, `query`, is the account's draft `draft`. */
  function confirmed(account: string, draft: RouteDraft | null, query: string | null): void {
    const value: InStep = { account, revision: draft?.revision ?? null, query };
    const { tab, browser } = stores();
    for (const storage of [tab, browser]) {
      try {
        storage?.setItem(IN_STEP_KEY, JSON.stringify(value));
      } catch (error) {
        console.warn("route_draft_storage_failed", { error: message(error) });
      }
    }
  }

  const signedOut = () => {
    const state = signedIn.getSnapshot();
    return state === "signedOut" || state === "expired";
  };

  function dropRecords(): void {
    const { tab, browser } = stores();
    for (const storage of [tab, browser]) {
      try {
        storage?.removeItem(IN_STEP_KEY);
      } catch (error) {
        console.warn("route_draft_storage_failed", { error: message(error) });
      }
    }
  }

  /** Drops the records once signed out, so a change made from then on (by anyone using this
   * browser) is never sent to the account that was signed in, and the mark of a Sign in that was
   * cancelled or failed. */
  function forgetWhenSignedOut(): void {
    if (!signedOut()) return;
    dropRecords();
    takeSignInTab(stores().tab);
  }
  signedIn.subscribe(forgetWhenSignedOut);
  forgetWhenSignedOut();

  /** The answer when it is for `account`; else null, the page expired as signed out elsewhere. */
  function forAccount(answer: RouteDraftAnswer, account: string) {
    if (answer.signedIn && answer.account === account) return answer;
    signedIn.expire();
    return null;
  }

  /** The latest change not yet confirmed: null for a New trip's delete. */
  let unsent: { account: string; address: string | null } | null = null;

  /** Sends `unsent`; "failed" when it is still to send. */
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
    let answer: RouteDraftAnswer;
    try {
      answer = await actions.saveAccountRouteDraft(write.address, write.account, "replace");
    } catch (error) {
      // Offline, or a page left open across a deploy.
      console.warn("route_draft_call_failed", { error: message(error) });
      return "failed";
    }
    const mine = forAccount(answer, write.account);
    if (mine?.ok) confirmed(write.account, mine.draft, mine.draft?.address ?? null);
    else if (mine?.error === "invalid" || mine?.error === "tooLong") {
      console.warn("route_draft_refused", { error: mine.error });
    } else if (mine) return "failed";
    drop();
    return "done";
  }

  let sending: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;

  function cancelRetry(): void {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry(): void {
    const wait = retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)];
    failures += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void send();
    }, wait);
  }

  /** Sends the latest change, one call in flight: one made meanwhile goes after it. */
  function send(): Promise<void> {
    if (sending) return sending;
    cancelRetry();
    sending = (async () => {
      let sent: "done" | "failed";
      do sent = await sendOnce();
      while (sent === "done" && unsent);
      if (sent === "failed") scheduleRetry();
      else failures = 0;
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  onReturn?.(() => {
    if (retryTimer !== null) void send();
  });

  let timer: ReturnType<typeof setTimeout> | null = null;

  /** Sends `address` (null deletes the draft) to `account` after the pause. */
  function queue(account: string, address: string | null): void {
    if (address !== null) {
      const checked = checkedDraft(address);
      if (!checked.ok) {
        console.warn("route_draft_refused", { error: checked.problem });
        return;
      }
    }
    unsent = { account, address };
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void send();
    }, delayMs);
  }

  /** The account's draft, or "failed" when it couldn't be read. */
  async function readDraft(account: string): Promise<RouteDraft | null | "failed"> {
    try {
      const answer = forAccount(await actions.accountRouteDraft(), account);
      if (answer?.ok) return answer.draft;
      if (answer) console.warn("route_draft_read_refused", { error: answer.error });
    } catch (error) {
      console.warn("route_draft_call_failed", { error: message(error) });
    }
    return "failed";
  }

  return {
    /** The sync for one route view, opened on a trip just chosen (`chosen`: a link, a list opened
     * as a route) or not, whose kept query was `baseline`, kept in this tab before it opened
     * (`fromTab`) or brought from the browser's, its record with it. */
    session(chosen: boolean, baseline: string | null, fromTab: boolean) {
      // The tab now keeps the browser's trip, so it keeps that trip's record too.
      if (!fromTab) copyBrowserRecord();
      let lastNoted = baseline === null ? null : keptForm(baseline);
      let changes = 0;
      let opened = false;
      let lastView: DraftView | null = null;
      // Whether the trip on screen is this account's: sent, confirmed or adopted in this view.
      let ours = false;
      const record = () => inStep(stores().tab);

      /** Once per view, when signed in: reads the account's draft and adopts, clears, sends or
       * leaves the trip on screen. A failed read, or a view hidden meanwhile, decides nothing:
       * the next showing opens again. */
      async function open(view: DraftView): Promise<void> {
        lastView = view;
        const account = current();
        if (opened || !account) return;
        opened = true;
        const before = changes;
        const draft = chosen ? null : await readDraft(account);
        if (draft === "failed" || view.hidden() || current() !== account) {
          opened = false;
          return;
        }
        const signingIn = takeSignInTab(stores().tab);
        // A change made during the read is on its way already.
        if (changes !== before) return;
        const shown = view.shown();
        const mark = record();
        const step = openingStep({
          chosen,
          signingIn: fromTab ? signingIn : null,
          picked: view.picked(),
          shown,
          draft,
          inStep: mark,
          account,
          now: Date.now(),
        });
        ours ||= step !== "none" || mark?.account === account;
        if (step === "send") queue(account, shown);
        else if (step === "confirm") confirmed(account, draft, shown);
        else if (step === "adopt" && draft) {
          lastNoted = keptForm(view.adopt(draft.address));
          confirmed(account, draft, lastNoted);
        } else if (step === "clear") {
          lastNoted = null;
          view.clear();
          confirmed(account, null, null);
        }
      }

      return {
        /** The view's kept query changed (`forgetting`: to null by New trip). A change made here
         * makes the trip this account's; New trip on one that isn't drops it here alone, and the
         * empty view then takes the account's draft. */
        note(query: string | null, forgetting = false): void {
          const kept = query === null ? null : keptForm(query);
          if (!isChange(lastNoted, kept, forgetting)) return;
          lastNoted = kept;
          changes += 1;
          const account = current();
          if (!account) return;
          if (kept !== null || ours || record()?.account === account) {
            ours = true;
            queue(account, kept);
          } else if (lastView) {
            opened = false;
            void open(lastView);
          }
        },
        /** The view brought the kept trip back as `query` after it opened: not a change made
         * here, so not sent; the next opening decides. */
        rebase(query: string | null): void {
          lastNoted = query === null ? null : keptForm(query);
        },
        open,
      };
    },
    /** The kept trip was just saved or cleared: with nobody signed in, the records no longer stand
     * for it (another tab may have written them since this page saw it was signed out). */
    tripKept(): void {
      if (signedOut()) dropRecords();
    },
  };
}

/** Retries a failed write as soon as the browser is back online or the page back in view. */
function onReturn(retry: () => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retry();
  });
}

export const draftSync = createDraftSync(
  { accountRouteDraft, saveAccountRouteDraft },
  signedInStore,
  () => ({ tab: tabStorage(), browser: pageStorage() }),
  { onReturn },
);
