import { type Comparison, MAX_TRIPS, pinned } from "@/trip/comparison/comparison.helpers";
import { MAX_ROUTE_ADDRESS } from "@/trip/save-list/list-route";
import { checkedDraft } from "@/trip/sync/trip-draft";

// A comparison as an account keeps it: the other columns in order, each a trip's address query,
// and where the selected column sits, as `with=<trip>&with=…&at=<n>`.

const WITH = "with";
const AT = "at";

export type ComparisonProblem = "invalid" | "tooLong";

export type CheckedComparison =
  { ok: true; value: string } | { ok: false; problem: ComparisonProblem };

/** The comparison as the account keeps it; null when there is none to keep. */
export function comparisonValue(comparison: Comparison): string | null {
  if (comparison.others.length === 0) return null;
  const params = new URLSearchParams();
  for (const { trip } of comparison.others) params.append(WITH, trip);
  params.set(AT, String(Math.min(comparison.selectedAt, comparison.others.length)));
  return params.toString();
}

/** `value` as an account can keep it, rebuilt: within `MAX_ROUTE_ADDRESS`, one to four trips each
 * passing the route draft's check and holding no comparison keys of its own, exactly one `at`
 * from 0 to their count, and nothing else. The trips are counted before any is read. */
export function checkedComparison(value: unknown): CheckedComparison {
  const invalid = { ok: false, problem: "invalid" } as const;
  if (typeof value !== "string") return invalid;
  if (value.length > MAX_ROUTE_ADDRESS) return { ok: false, problem: "tooLong" };
  const params = new URLSearchParams(value);
  const keys = [...params.keys()];
  if (keys.some((key) => key !== WITH && key !== AT)) return invalid;
  const trips = params.getAll(WITH);
  const ats = params.getAll(AT);
  if (trips.length < 1 || trips.length > MAX_TRIPS - 1 || ats.length !== 1) return invalid;
  const at = Number(ats[0]);
  if (!Number.isInteger(at) || at < 0 || at > trips.length || ats[0] !== String(at)) return invalid;
  const rebuilt = new URLSearchParams();
  for (const trip of trips) {
    const inner = new URLSearchParams(trip);
    if (inner.has(WITH) || inner.has(AT)) return invalid;
    const checked = checkedDraft(trip);
    if (!checked.ok)
      return checked.problem === "tooLong" ? { ok: false, problem: "tooLong" } : invalid;
    rebuilt.append(WITH, checked.address);
  }
  rebuilt.set(AT, String(at));
  const text = rebuilt.toString();
  return text.length > MAX_ROUTE_ADDRESS
    ? { ok: false, problem: "tooLong" }
    : { ok: true, value: text };
}

/** The comparison an account keeps, with fresh ids and pinned trips; null when it doesn't read. */
export function parseComparison(
  value: string,
  { makeId, now, selectedId }: { makeId: () => string; now: Date; selectedId: string },
): Comparison | null {
  const checked = checkedComparison(value);
  if (!checked.ok) return null;
  const params = new URLSearchParams(checked.value);
  const others = params.getAll(WITH).map((trip) => ({ id: makeId(), trip: pinned(trip, now) }));
  const selectedAt = Math.min(Number(params.get(AT)), others.length);
  return { others, selectedAt, selectedId };
}
