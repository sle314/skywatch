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
  events: {
    columns: "route_draft_row_columns",
    unreadable: "route_draft_row_unreadable",
    failed: "route_draft_store_failed",
    unreachable: "route_draft_store_unreachable",
  },
};

/** The trips compared beside it. */
export const ROUTE_COMPARISON: RevisionKind = {
  check: (value) => {
    const checked = checkedComparison(value);
    return checked.ok ? checked.value : null;
  },
  table: "route_comparisons",
  column: "value",
  events: {
    columns: "route_comparison_row_columns",
    unreadable: "route_comparison_row_unreadable",
    failed: "route_comparison_store_failed",
    unreachable: "route_comparison_store_unreachable",
  },
};
