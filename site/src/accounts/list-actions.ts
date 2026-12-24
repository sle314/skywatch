"use server";

// Every export here is a public POST endpoint: each one checks the session itself, takes its
// arguments as `unknown` and answers a typed result, never a thrown error.

import {
  ACCOUNT_LIST_LIMITS,
  type AccountListError,
  type AccountListsAnswer,
} from "@/accounts/account-lists";
import type { ListsResult } from "@/accounts/list-store";
import { mergeLists } from "@/accounts/merge-lists";
import { ANY_ACCOUNT, ownerActions } from "@/accounts/owner-action";
import { serverListStore } from "@/accounts/server-list-store";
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

/** What an action's `run` answers: the store's result or a refusal, before the account is added. */
type Outcome = ListsResult | { ok: false; error: AccountListError };

const refused = (error: AccountListError): Outcome => ({ ok: false, error });

const { asOwner, withinLimit } = ownerActions({
  store: serverListStore,
  events: {
    rateLimited: "account_list_rate_limited",
    storeMissing: "account_list_store_missing",
    failed: "account_list_action_failed",
  },
  answer: (account, outcome: Outcome): AccountListsAnswer =>
    outcome.ok
      ? { signedIn: true, account, ok: true, lists: outcome.lists }
      : { signedIn: true, account, ok: false, error: outcome.error },
  refused,
});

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
