import type { RouteDraftAnswer } from "@/accounts/route-draft";
import { accountRouteDraft, saveAccountRouteDraft } from "@/accounts/route-draft-actions";
import type { DraftBasis, RouteDraft } from "@/accounts/route-draft-store";
import { takeSignInTab } from "@/accounts/sign-in-tab";
import { type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import { pageStorage, tabStorage } from "@/shared/page-storage";
import {
  type InStep,
  isChange,
  keptForm,
  openingStep,
  readInStep,
  sameTrip,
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

/** The account's trip changed on another device since this tab was in step with it, while the
 * trip here changed too: `draft` is what the account holds (null: cleared), and nothing is sent
 * until the person chooses. */
export interface DraftClash {
  account: string;
  draft: RouteDraft | null;
}

/** A revision of `account`'s draft (null: none). */
interface Seen {
  account: string;
  revision: string | null;
}

/** Keeps the trip being planned in step with the signed-in account: each change is sent a second
 * after the last one, one call at a time, a failed one tried again after a pause and when the
 * page comes back online or into view; opening the route view reads the account's draft once
 * (`openingStep`). Beside each kept trip (the tab's and the browser's) is a record of the trip
 * last confirmed with which account (`InStep`): a change never sent is told apart from it at the
 * next opening, and sent then. Each write is based on the revision last had from the account, so
 * one made over another device's newer change comes back a clash (`DraftClash`), held until the
 * person keeps this trip or takes the other.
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

  /** The revision the last opening read, for a write on a trip with no record of this account. */
  let seen: Seen | null = null;
  /** The revision the person chose to keep this trip over, until that write is confirmed. */
  let override: Seen | null = null;

  let clash: DraftClash | null = null;
  const clashListeners = new Set<() => void>();
  function setClash(next: DraftClash | null): void {
    if (next === clash) return;
    clash = next;
    if (next) cancelRetry();
    for (const listener of clashListeners) listener();
  }

  /** Records that the trip kept in this tab and browser, `query`, is the account's draft `draft`. */
  function confirmed(account: string, draft: RouteDraft | null, query: string | null): void {
    override = null;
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
    seen = null;
    override = null;
    setClash(null);
  }
  signedIn.subscribe(forgetWhenSignedOut);
  forgetWhenSignedOut();

  /** The answer when it is for `account`; else null, the page expired as signed out elsewhere. */
  function forAccount(answer: RouteDraftAnswer, account: string) {
    if (answer.signedIn && answer.account === account) return answer;
    signedIn.expire();
    return null;
  }

  /** The latest change not yet confirmed: null for a New trip's delete; `replace` for a trip just
   * chosen, written over whatever the account holds. */
  let unsent: { account: string; address: string | null; replace: boolean } | null = null;

  /** What a write to `account` is based on: the revision kept over a clash, else the one the tab
   * was last in step with, else the one the opening read. */
  function basisFor(account: string, replace: boolean): DraftBasis {
    if (replace) return "replace";
    if (override?.account === account) return { revision: override.revision };
    const mark = inStep(stores().tab);
    if (mark?.account === account) return { revision: mark.revision };
    return { revision: seen?.account === account ? seen.revision : null };
  }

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
      const basis = basisFor(write.account, write.replace);
      answer = await actions.saveAccountRouteDraft(write.address, write.account, basis);
    } catch (error) {
      // Offline, or a page left open across a deploy.
      console.warn("route_draft_call_failed", { error: message(error) });
      return "failed";
    }
    const mine = forAccount(answer, write.account);
    if (mine?.ok) confirmed(write.account, mine.draft, mine.draft?.address ?? null);
    else if (mine?.error === "clash") {
      const held = mine.draft;
      // Another device made the same change: nothing to choose between.
      if (!sameTrip(write.address, held?.address ?? null, Date.now())) {
        setClash({ account: write.account, draft: held });
        return "done";
      }
      confirmed(write.account, held, held?.address ?? null);
    } else if (mine?.error === "invalid" || mine?.error === "tooLong") {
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

  /** Sends the latest change, one call in flight: one made meanwhile goes after it. Nothing while a
   * clash waits for the person's choice. */
  function send(): Promise<void> {
    if (sending) return sending;
    if (clash) return Promise.resolve();
    cancelRetry();
    sending = (async () => {
      let sent: "done" | "failed";
      do sent = await sendOnce();
      while (sent === "done" && unsent && !clash);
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

  /** Sends `address` (null deletes the draft) to `account` after the pause; `replace` for a trip
   * just chosen, which a change made to it before it is sent still is. */
  function queue(account: string, address: string | null, replace = false): void {
    if (address !== null) {
      const checked = checkedDraft(address);
      if (!checked.ok) {
        console.warn("route_draft_refused", { error: checked.problem });
        return;
      }
    }
    const replacing = replace || (unsent?.account === account && unsent.replace);
    unsent = { account, address, replace: replacing };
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
      let justChosen = chosen;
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
        const draft = justChosen ? null : await readDraft(account);
        if (draft === "failed" || view.hidden() || current() !== account) {
          opened = false;
          return;
        }
        if (!justChosen) seen = { account, revision: draft?.revision ?? null };
        const signingIn = takeSignInTab(stores().tab);
        // A change made during the read is on its way already.
        if (changes !== before) return;
        const shown = view.shown();
        const mark = record();
        const step = openingStep({
          chosen: justChosen,
          signingIn: fromTab ? signingIn : null,
          picked: view.picked(),
          shown,
          draft,
          inStep: mark,
          account,
          now: Date.now(),
        });
        ours ||= step !== "none" || mark?.account === account;
        // This opening settles where the trip stands, so an earlier view's question no longer does.
        if (step !== "clash") setClash(null);
        if (step === "adopt" || step === "clear") unsent = null;
        if (step === "send") queue(account, shown, chosen);
        else if (step === "clash") setClash({ account, draft });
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
        /** A trip was just chosen into the view after it opened (it was kept alive, hidden): sent
         * over whatever the account holds, as one it opened on. */
        choose(query: string): void {
          justChosen = true;
          lastNoted = keptForm(query);
          changes += 1;
          const account = current();
          if (!account) return;
          ours = true;
          queue(account, lastNoted, true);
        },
        /** The view brought the kept trip back as `query` after it opened: not a change made
         * here, so not sent; the next opening decides. */
        rebase(query: string | null): void {
          lastNoted = query === null ? null : keptForm(query);
        },
        open,
        /** Keeps the trip here over the clash: sends it (the latest change made, else the trip
         * shown; New trip deletes) based on the draft the account holds now. */
        keepMine(): void {
          const held = clash;
          if (!held) return;
          setClash(null);
          if (current() !== held.account) return;
          ours = true;
          override = { account: held.account, revision: held.draft?.revision ?? null };
          const address =
            unsent?.account === held.account ? unsent.address : (lastView?.shown() ?? null);
          unsent = { account: held.account, address, replace: false };
          void send();
        },
        /** Takes the account's trip over the clash, dropping the change made here. */
        useOther(): void {
          const held = clash;
          if (!held) return;
          setClash(null);
          if (unsent?.account === held.account) unsent = null;
          if (current() !== held.account || !lastView) return;
          ours = true;
          if (held.draft) {
            lastNoted = keptForm(lastView.adopt(held.draft.address));
            confirmed(held.account, held.draft, lastNoted);
          } else {
            lastNoted = null;
            lastView.clear();
            confirmed(held.account, null, null);
          }
        },
      };
    },
    /** The clash waiting for the person's choice, for `useSyncExternalStore`. */
    clash: {
      subscribe(listener: () => void) {
        clashListeners.add(listener);
        return () => {
          clashListeners.delete(listener);
        };
      },
      getSnapshot: (): DraftClash | null => clash,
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
