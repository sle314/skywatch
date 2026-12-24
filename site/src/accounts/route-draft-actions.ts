"use server";

// Every export here is a public POST endpoint: each one checks the session itself, takes its
// arguments as `unknown` and answers a typed result, never a thrown error.

import { ANY_ACCOUNT, ownerActions } from "@/accounts/owner-action";
import {
  basisOf,
  ROUTE_DRAFT_LIMITS,
  type RouteDraftAnswer,
  type RouteDraftError,
} from "@/accounts/route-draft";
import type { DraftResult, RouteDraft } from "@/accounts/route-draft-store";
import { serverRouteDraftStore } from "@/accounts/server-route-draft-store";
import { rateLimiter } from "@/shared/rate-limiter";
import { checkedDraft } from "@/trip/trip-draft";

const reads = rateLimiter({
  limit: ROUTE_DRAFT_LIMITS.reads,
  windowMs: ROUTE_DRAFT_LIMITS.windowMs,
});
const writes = rateLimiter({
  limit: ROUTE_DRAFT_LIMITS.writes,
  windowMs: ROUTE_DRAFT_LIMITS.windowMs,
});

type Outcome = DraftResult | { ok: false; error: RouteDraftError };

const refused = (error: RouteDraftError): Outcome => ({ ok: false, error });

const { asOwner } = ownerActions({
  store: serverRouteDraftStore,
  events: {
    rateLimited: "account_route_draft_rate_limited",
    storeMissing: "account_route_draft_store_missing",
    failed: "account_route_draft_action_failed",
  },
  answer: (account, outcome: Outcome): RouteDraftAnswer => {
    const fields = (draft: RouteDraft | null) =>
      draft && { address: draft.address, revision: draft.revision };
    if (outcome.ok) return { signedIn: true, account, ok: true, draft: fields(outcome.draft) };
    if (outcome.error === "clash") {
      return { signedIn: true, account, ok: false, error: "clash", draft: fields(outcome.draft) };
    }
    return { signedIn: true, account, ok: false, error: outcome.error };
  },
  refused,
});

/** The signed-in person's trip being planned, or null for none. */
export async function accountRouteDraft(): Promise<RouteDraftAnswer> {
  return asOwner("read", reads, ANY_ACCOUNT, (store, owner) => store.get(owner));
}

/** Writes `address` as the account's trip being planned, or deletes it for null (New trip), over
 * the draft `basedOn` names (`DraftBasis`); answers a clash when the account holds another now. */
export async function saveAccountRouteDraft(
  address: unknown,
  account: unknown,
  basedOn: unknown,
): Promise<RouteDraftAnswer> {
  return asOwner("save", writes, account, async (store, owner) => {
    const checked = address === null ? null : checkedDraft(address);
    if (checked && !checked.ok) return refused(checked.problem);
    const basis = basisOf(basedOn);
    if (!basis) return refused("invalid");
    return checked ? store.save(owner, checked.address, basis) : store.remove(owner, basis);
  });
}
