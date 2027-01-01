import type { Revisioned } from "@/accounts/revision";
import type { RevisionKind, RevisionResult, RevisionStore } from "@/accounts/revision-store";

/** An in-memory `RevisionStore` for tests, which can be made unreachable to test that path. */
export interface MemoryRevisionStore extends RevisionStore {
  setUnavailable(unavailable: boolean): void;
  /** Stores a value for `owner` that doesn't read as its kind, as a database row might hold. */
  putUnreadable(owner: string): void;
  /** Whether anything is stored for `owner`, read or not. */
  storesAny(owner: string): boolean;
}

const UNAVAILABLE: RevisionResult = { ok: false, error: "unavailable" };

export function memoryRevisionStore(kind: Pick<RevisionKind, "check">): MemoryRevisionStore {
  const values = new Map<string, Revisioned>();
  let unavailable = false;

  const readable = (owner: string): Revisioned | null => {
    const stored = values.get(owner);
    return stored && kind.check(stored.value) !== null ? { ...stored } : null;
  };
  const answer = (owner: string): RevisionResult => ({ ok: true, held: readable(owner) });
  const clash = (owner: string): RevisionResult => ({
    ok: false,
    error: "clash",
    held: readable(owner),
  });
  /** Whether the stored value is the one a write based on `revision` names: an unreadable one
   * counts as none. */
  const holds = (owner: string, revision: string | null) =>
    (readable(owner)?.revision ?? null) === revision;

  return {
    setUnavailable(next) {
      unavailable = next;
    },
    putUnreadable(owner) {
      values.set(owner, { value: "spacing=75", revision: crypto.randomUUID() });
    },
    storesAny(owner) {
      return values.has(owner);
    },
    async get(owner) {
      return unavailable ? UNAVAILABLE : answer(owner);
    },
    async save(owner, input, basis) {
      if (unavailable) return UNAVAILABLE;
      const value = kind.check(input);
      if (value === null) return { ok: false, error: "invalid" };
      if (basis !== "replace" && !holds(owner, basis.revision)) return clash(owner);
      values.set(owner, { value, revision: crypto.randomUUID() });
      return answer(owner);
    },
    async remove(owner, basis) {
      if (unavailable) return UNAVAILABLE;
      if (basis !== "replace" && readable(owner) && !holds(owner, basis.revision)) {
        return clash(owner);
      }
      values.delete(owner);
      return { ok: true, held: null };
    },
  };
}
