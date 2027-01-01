import type { RevisionKind } from "@/accounts/revision-store";
import { checkedComparison } from "@/trip/comparison/comparison-value";
import { checkedDraft } from "@/trip/sync/trip-draft";

/** The trip being planned: the route view's address query. */
export const ROUTE_DRAFT: RevisionKind = {
  check: (value) => {
    const checked = checkedDraft(value);
    return checked.ok ? checked.address : null;
  },
  table: "route_drafts",
  column: "address",
  event: "route_draft",
};

/** The trips compared beside it. */
export const ROUTE_COMPARISON: RevisionKind = {
  check: (value) => {
    const checked = checkedComparison(value);
    return checked.ok ? checked.value : null;
  },
  table: "route_comparisons",
  column: "value",
  event: "route_comparison",
};
