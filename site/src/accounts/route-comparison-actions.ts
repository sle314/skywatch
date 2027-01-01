"use server";

// Every export here is a public POST endpoint: each one checks the session itself, takes its
// arguments as `unknown` and answers a typed result, never a thrown error.

import { ANY_ACCOUNT, ownerActions, ownerLimiters } from "@/accounts/owner-action";
import {
  ROUTE_COMPARISON_LIMITS,
  type RouteComparisonAnswer,
  type RouteComparisonError,
} from "@/accounts/route-comparison";
import type { ComparisonResult, RouteComparison } from "@/accounts/route-comparison-store";
import { basisOf } from "@/accounts/route-draft";
import { serverRouteComparisonStore } from "@/accounts/server-route-comparison-store";
import { checkedComparison } from "@/trip/comparison/comparison-value";

type Outcome = ComparisonResult | { ok: false; error: RouteComparisonError };

const refused = (error: RouteComparisonError): Outcome => ({ ok: false, error });

const { asOwner } = ownerActions({
  store: serverRouteComparisonStore,
  limiters: ownerLimiters(ROUTE_COMPARISON_LIMITS),
  events: {
    rateLimited: "account_route_comparison_rate_limited",
    storeMissing: "account_route_comparison_store_missing",
    failed: "account_route_comparison_action_failed",
  },
  answer: (account, outcome: Outcome): RouteComparisonAnswer => {
    const fields = (comparison: RouteComparison | null) =>
      comparison && { comparison: comparison.comparison, revision: comparison.revision };
    if (outcome.ok)
      return { signedIn: true, account, ok: true, comparison: fields(outcome.comparison) };
    if (outcome.error === "clash") {
      return {
        signedIn: true,
        account,
        ok: false,
        error: "clash",
        comparison: fields(outcome.comparison),
      };
    }
    return { signedIn: true, account, ok: false, error: outcome.error };
  },
  refused,
});

/** The signed-in person's compared trips, or null for none. */
export async function accountRouteComparison(): Promise<RouteComparisonAnswer> {
  return asOwner("read", "reads", ANY_ACCOUNT, (store, owner) => store.get(owner));
}

/** Writes `value` as the account's compared trips, or deletes them for null (Stop comparing), over
 * the comparison `basedOn` names (`DraftBasis`); answers a clash when the account holds another now. */
export async function saveAccountRouteComparison(
  value: unknown,
  account: unknown,
  basedOn: unknown,
): Promise<RouteComparisonAnswer> {
  return asOwner("save", "writes", account, async (store, owner) => {
    const checked = value === null ? null : checkedComparison(value);
    if (checked && !checked.ok) return refused(checked.problem);
    const basis = basisOf(basedOn);
    if (!basis) return refused("invalid");
    return checked ? store.save(owner, checked.value, basis) : store.remove(owner, basis);
  });
}
