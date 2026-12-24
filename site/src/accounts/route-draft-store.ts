/** An account's trip being planned: the route view's address query, and the revision its last
 * write gave it. */
export type RouteDraft = { address: string; revision: string };

/** What a write is based on: the revision of the draft the browser last had from the account
 * (null: the account held none), written only while the account still holds that; or `replace`,
 * for a trip just chosen, written over whatever it holds. */
export type DraftBasis = { revision: string | null } | "replace";

/** Why a store refused: the address fails `checkedDraft`, or the store can't be reached. */
export type RouteDraftStoreError = "invalid" | "unavailable";

/** A store's answer: the draft as the call left it (null for none), why it refused, or a clash:
 * the account no longer holds what the write was based on, and `draft` is what it holds now. */
export type DraftResult =
  | { ok: true; draft: RouteDraft | null }
  | { ok: false; error: RouteDraftStoreError }
  | { ok: false; error: "clash"; draft: RouteDraft | null };

/** Where each account's one route draft is kept, every call scoped to `owner`. A stored address
 * that no longer reads as a draft is answered as none. */
export interface RouteDraftStore {
  get(owner: string): Promise<DraftResult>;
  /** Writes `address` as `checkedDraft` writes it (which `save` runs first) over the draft
   * `basis` names, under a new revision. */
  save(owner: string, address: string, basis: DraftBasis): Promise<DraftResult>;
  /** Deletes the draft `basis` names (New trip), keeping nothing of it; none stored is no clash. */
  remove(owner: string, basis: DraftBasis): Promise<DraftResult>;
}
