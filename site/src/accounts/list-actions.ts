"use server";

// Every export here is a public POST endpoint: each one checks the session itself, takes its
// arguments as `unknown` and answers a typed result, never a thrown error.

import { ownerFingerprint } from "@/accounts/account-fingerprint";
import {
  ACCOUNT_LIST_LIMITS,
  type AccountListError,
  type AccountListsAnswer,
} from "@/accounts/account-lists";
import type { ListStore, ListsResult } from "@/accounts/list-store";
import { mergeLists } from "@/accounts/merge-lists";
import { serverListStore } from "@/accounts/server-list-store";
import { currentOwner } from "@/accounts/session";
import { checkedList, isListId } from "@/cities/list-validation";
import { rateLimiter } from "@/shared/rate-limiter";

const reads = rateLimiter({
  limit: ACCOUNT_LIST_LIMITS.reads,
  windowMs: ACCOUNT_LIST_LIMITS.windowMs,
});
const writes = rateLimiter({
  limit: ACCOUNT_LIST_LIMITS.writes,
  windowMs: ACCOUNT_LIST_LIMITS.windowMs,
});

type Limiter = typeof reads;

/** What an action's `run` answers: the store's result or a refusal, before the account is added. */
type Outcome = ListsResult | { ok: false; error: AccountListError };

const SIGNED_OUT: AccountListsAnswer = { signedIn: false };

const refused = (error: AccountListError): Outcome => ({ ok: false, error });

/** The answer for the account with fingerprint `account`, built field by field so nothing else
 * a store hands back reaches the browser. */
const answer = (account: string, outcome: Outcome): AccountListsAnswer =>
  outcome.ok
    ? { signedIn: true, account, ok: true, lists: outcome.lists }
    : { signedIn: true, account, ok: false, error: outcome.error };

/** Counts one call against `limiter`, logging when it is over. */
function withinLimit(action: string, limiter: Limiter, owner: string): boolean {
  if (limiter.allow(owner, Date.now())) return true;
  console.warn("account_list_rate_limited", { action });
  return false;
}

/** A read's expected account: it checks none, as the page compares the answer's itself. */
const ANY_ACCOUNT = Symbol("any account");

/** Runs `run` for the signed-in owner within `limiter`'s allowance; signed out, nothing runs.
 * A write names the account its page shows (`expected`, the fingerprint the header gave it):
 * signed in as another since (in another tab), it is answered as signed out, nothing touched. */
async function asOwner(
  action: string,
  limiter: Limiter,
  expected: unknown,
  run: (store: ListStore, owner: string) => Promise<Outcome>,
): Promise<AccountListsAnswer> {
  const owner = await currentOwner();
  if (!owner) return SIGNED_OUT;
  const account = ownerFingerprint(owner);
  if (expected !== ANY_ACCOUNT && expected !== account) return SIGNED_OUT;
  const store = serverListStore();
  if (!store) {
    // `currentOwner` answers an owner only with every account variable set, the database's too.
    console.error("account_list_store_missing", { action });
    return answer(account, refused("unavailable"));
  }
  if (!withinLimit(action, limiter, owner)) return answer(account, refused("rateLimited"));
  try {
    return answer(account, await run(store, owner));
  } catch (error) {
    console.error("account_list_action_failed", {
      action,
      error: error instanceof Error ? error.message : String(error),
    });
    return answer(account, refused("unavailable"));
  }
}

/** The signed-in person's lists. */
export async function accountLists(): Promise<AccountListsAnswer> {
  return asOwner("read", reads, ANY_ACCOUNT, (store, owner) => store.all(owner));
}

/** Saves a new list into the account, or replaces the one with its id. */
export async function saveAccountList(
  input: unknown,
  account: unknown,
): Promise<AccountListsAnswer> {
  return asOwner("save", writes, account, async (store, owner) => {
    const checked = checkedList(input);
    if (!checked.ok) return refused(checked.problem);
    return store.save(owner, checked.list);
  });
}

/** Deletes the account's list with `id`; an id it doesn't hold leaves the lists as they are. */
export async function deleteAccountList(
  id: unknown,
  account: unknown,
): Promise<AccountListsAnswer> {
  return asOwner("delete", writes, account, async (store, owner) => {
    if (!isListId(id)) return refused("invalid");
    return store.remove(owner, id);
  });
}

/** Moves one browser list into the account: nothing is saved when the account already holds
 * its content, and it is saved under a new id or a free name where the account's lists need
 * one. One list per call, as an action's body is capped at 1 MB. A move counts as a read, and
 * as a write only when it saves, so lists already moved cost none of the writes. */
export async function moveBrowserList(
  input: unknown,
  account: unknown,
): Promise<AccountListsAnswer> {
  return asOwner("move", reads, account, async (store, owner) => {
    const checked = checkedList(input);
    if (!checked.ok) return refused(checked.problem);
    const held = await store.all(owner);
    if (!held.ok) return held;
    const step = mergeLists(held.lists, checked.list);
    if (step.moved) return held;
    if (!withinLimit("move", writes, owner)) return refused("rateLimited");
    return store.save(owner, step.list);
  });
}
