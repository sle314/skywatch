import type {
  ComparisonResult,
  RouteComparison,
  RouteComparisonStore,
} from "@/accounts/route-comparison-store";
import { checkedComparison } from "@/trip/comparison/comparison-value";

/** An in-memory `RouteComparisonStore` for tests, which can be made unreachable to test that path. */
export interface MemoryRouteComparisonStore extends RouteComparisonStore {
  setUnavailable(unavailable: boolean): void;
  /** Stores a comparison for `owner` whose value can't be read, as a database row might hold. */
  putUnreadable(owner: string): void;
  /** Whether anything is stored for `owner`, read or not. */
  storesAny(owner: string): boolean;
}

const UNAVAILABLE: ComparisonResult = { ok: false, error: "unavailable" };

export function memoryRouteComparisonStore(): MemoryRouteComparisonStore {
  const comparisons = new Map<string, RouteComparison>();
  let unavailable = false;

  const readable = (owner: string): RouteComparison | null => {
    const comparison = comparisons.get(owner);
    return comparison && checkedComparison(comparison.comparison).ok ? { ...comparison } : null;
  };
  const answer = (owner: string): ComparisonResult => ({ ok: true, comparison: readable(owner) });
  const clash = (owner: string): ComparisonResult => ({
    ok: false,
    error: "clash",
    comparison: readable(owner),
  });
  /** Whether the stored comparison is the one a write based on `revision` names: an unreadable one
   * counts as none. */
  const holds = (owner: string, revision: string | null) =>
    (readable(owner)?.revision ?? null) === revision;

  return {
    setUnavailable(next) {
      unavailable = next;
    },
    putUnreadable(owner) {
      comparisons.set(owner, { comparison: "spacing=75", revision: crypto.randomUUID() });
    },
    storesAny(owner) {
      return comparisons.has(owner);
    },
    async get(owner) {
      return unavailable ? UNAVAILABLE : answer(owner);
    },
    async save(owner, input, basis) {
      if (unavailable) return UNAVAILABLE;
      const checked = checkedComparison(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      if (basis !== "replace" && !holds(owner, basis.revision)) return clash(owner);
      comparisons.set(owner, { comparison: checked.value, revision: crypto.randomUUID() });
      return answer(owner);
    },
    async remove(owner, basis) {
      if (unavailable) return UNAVAILABLE;
      if (basis !== "replace" && readable(owner) && !holds(owner, basis.revision)) {
        return clash(owner);
      }
      comparisons.delete(owner);
      return { ok: true, comparison: null };
    },
  };
}
