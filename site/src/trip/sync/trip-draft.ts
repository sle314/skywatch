import { holdsTrip, parseTrip, tripQuery } from "@/trip/address/trip-url";
import { MAX_ROUTE_ADDRESS } from "@/trip/save-list/list-route";

export type DraftProblem = "invalid" | "tooLong";

export type CheckedDraft = { ok: true; address: string } | { ok: false; problem: DraftProblem };

/** `value` as a trip being planned can be kept in an account: the route view's address query as
 * `tripQuery` writes it, naming at least one place, within `MAX_ROUTE_ADDRESS` as given and once
 * written (`tripQuery` percent-encodes non-Latin names, which can grow them ninefold). */
export function checkedDraft(value: unknown): CheckedDraft {
  if (typeof value !== "string") return { ok: false, problem: "invalid" };
  if (value.length > MAX_ROUTE_ADDRESS) return { ok: false, problem: "tooLong" };
  const settings = parseTrip(new URLSearchParams(value));
  if (!holdsTrip(settings)) return { ok: false, problem: "invalid" };
  const address = tripQuery(settings);
  if (address.length > MAX_ROUTE_ADDRESS) return { ok: false, problem: "tooLong" };
  return { ok: true, address };
}
