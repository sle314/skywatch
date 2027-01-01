import type { DraftBasis } from "@/accounts/route-draft-store";

/** An account's compared trips as `comparisonValue` writes them, and the revision its last write
 * gave it. */
export type RouteComparison = { comparison: string; revision: string };

/** Why a store refused: the value fails `checkedComparison`, or the store can't be reached. */
export type RouteComparisonStoreError = "invalid" | "unavailable";

/** A store's answer: the comparison as the call left it (null for none), why it refused, or a
 * clash: the account no longer holds what the write was based on, and `comparison` is what it
 * holds now. */
export type ComparisonResult =
  | { ok: true; comparison: RouteComparison | null }
  | { ok: false; error: RouteComparisonStoreError }
  | { ok: false; error: "clash"; comparison: RouteComparison | null };

/** Where each account's one comparison is kept, every call scoped to `owner`, with the route
 * draft's revision rules. A stored value that no longer reads is answered as none. */
export interface RouteComparisonStore {
  get(owner: string): Promise<ComparisonResult>;
  /** Writes `value` as `checkedComparison` rebuilds it over the one `basis` names. */
  save(owner: string, value: string, basis: DraftBasis): Promise<ComparisonResult>;
  /** Deletes the comparison `basis` names (Stop comparing); none stored is no clash. */
  remove(owner: string, basis: DraftBasis): Promise<ComparisonResult>;
}
