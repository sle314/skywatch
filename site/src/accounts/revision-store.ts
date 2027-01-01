import type { RevisionBasis, Revisioned } from "@/accounts/revision";

/** A store's answer: the value as the call left it (null for none), why it refused (a value its
 * kind doesn't read, or the store unreachable), or a clash: the account no longer holds what the
 * write was based on, and `held` is what it holds now. */
export type RevisionResult =
  | { ok: true; held: Revisioned | null }
  | { ok: false; error: "invalid" | "unavailable" }
  | { ok: false; error: "clash"; held: Revisioned | null };

/** Where each account's one value of a kind is kept, every call scoped to `owner`. A stored value
 * that no longer reads as its kind is answered as none. */
export interface RevisionStore {
  get(owner: string): Promise<RevisionResult>;
  /** Writes `value` as its kind's check rebuilds it (which `save` runs first) over the one
   * `basis` names, under a new revision. */
  save(owner: string, value: string, basis: RevisionBasis): Promise<RevisionResult>;
  /** Deletes the value `basis` names, keeping nothing of it; none stored is no clash. */
  remove(owner: string, basis: RevisionBasis): Promise<RevisionResult>;
}

/** One kind of value an account keeps: how it is checked, its table and column, and its log
 * events, spelled out so each can be searched for. */
export interface RevisionKind {
  /** The value as it is kept, or null when it doesn't read as this kind. */
  check: (value: unknown) => string | null;
  table: string;
  column: string;
  events: { columns: string; unreadable: string; failed: string; unreachable: string };
}
