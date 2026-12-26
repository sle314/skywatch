import type { DraftResult, RouteDraft, RouteDraftStore } from "@/accounts/route-draft-store";
import { checkedDraft } from "@/trip/sync/trip-draft";

/** An in-memory `RouteDraftStore` for tests, which can be made unreachable to test that path. */
export interface MemoryRouteDraftStore extends RouteDraftStore {
  setUnavailable(unavailable: boolean): void;
  /** Stores a draft for `owner` whose address can't be read, as a database row might hold. */
  putUnreadable(owner: string): void;
  /** Whether anything is stored for `owner`, read or not. */
  storesAny(owner: string): boolean;
}

const UNAVAILABLE: DraftResult = { ok: false, error: "unavailable" };

export function memoryRouteDraftStore(): MemoryRouteDraftStore {
  const drafts = new Map<string, RouteDraft>();
  let unavailable = false;

  const readable = (owner: string): RouteDraft | null => {
    const draft = drafts.get(owner);
    return draft && checkedDraft(draft.address).ok ? { ...draft } : null;
  };
  const answer = (owner: string): DraftResult => ({ ok: true, draft: readable(owner) });
  const clash = (owner: string): DraftResult => ({
    ok: false,
    error: "clash",
    draft: readable(owner),
  });
  /** Whether the stored draft is the one a write based on `revision` names: an unreadable one
   * counts as none. */
  const holds = (owner: string, revision: string | null) =>
    (readable(owner)?.revision ?? null) === revision;

  return {
    setUnavailable(next) {
      unavailable = next;
    },
    putUnreadable(owner) {
      drafts.set(owner, { address: "spacing=75", revision: crypto.randomUUID() });
    },
    storesAny(owner) {
      return drafts.has(owner);
    },
    async get(owner) {
      return unavailable ? UNAVAILABLE : answer(owner);
    },
    async save(owner, input, basis) {
      if (unavailable) return UNAVAILABLE;
      const checked = checkedDraft(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      if (basis !== "replace" && !holds(owner, basis.revision)) return clash(owner);
      drafts.set(owner, { address: checked.address, revision: crypto.randomUUID() });
      return answer(owner);
    },
    async remove(owner, basis) {
      if (unavailable) return UNAVAILABLE;
      if (basis !== "replace" && readable(owner) && !holds(owner, basis.revision)) {
        return clash(owner);
      }
      drafts.delete(owner);
      return { ok: true, draft: null };
    },
  };
}
