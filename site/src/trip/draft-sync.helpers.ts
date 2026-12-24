import type { RouteDraft } from "@/accounts/route-draft-store";
import { isRecord, parseJson } from "@/shared/json";
import type { Restore } from "@/trip/trip-storage";
import { parseTrip, restoredQuery, tripQuery } from "@/trip/trip-url";

/** The trip this browser last confirmed with an account (its fingerprint): the draft revision the
 * account then had and the kept query it stands for, both null when the account held none. */
export interface InStep {
  account: string;
  revision: string | null;
  query: string | null;
}

/** A query as the kept trip writes it, so queries differing only in key order, defaults or keys
 * the trip doesn't own compare equal. */
export const keptForm = (query: string): string => tripQuery(parseTrip(new URLSearchParams(query)));

/** The query the route view keeps for a restored trip: its places held out for Find routes put
 * back, as `useKeptTrip` builds it. */
export function keptQueryOf({ query, waiting }: Restore): string {
  return waiting ? tripQuery({ ...parseTrip(new URLSearchParams(query)), ...waiting }) : query;
}

/** Whether two kept queries (null: none) are the same trip once each comes back at `now`, so a
 * departure the restore drops doesn't tell them apart. */
export function sameTrip(a: string | null, b: string | null, now: number): boolean {
  if (a === null || b === null) return a === b;
  return restoredQuery(a, now) === restoredQuery(b, now);
}

/** Whether the route view opens on a link: an `address` naming a place that isn't the tab's own
 * kept trip, which a reload, a restored session or the return from signing in reopen. */
export function opensNewTrip(address: string | null, tab: string | null, now: number): boolean {
  if (address === null) return false;
  return tab === null || !sameTrip(keptForm(address), keptForm(tab), now);
}

/** Whether a kept query noted after `lastNoted` is a change to send. A null kept query is one
 * only from New trip: the Route link or Back empties the address while the restore brings the
 * trip back, passing through null. */
export function isChange(lastNoted: string | null, kept: string | null, forgetting: boolean) {
  if (kept === null && !forgetting) return false;
  return kept !== lastNoted;
}

export type OpeningStep = "adopt" | "clash" | "clear" | "confirm" | "send" | "none";

/** What opening the route view signed in does with the account's `draft`, given the trip `shown`
 * and `inStep`, the tab's record (a new tab's copied from the browser's with its trip).
 * A trip just chosen is sent. A trip untouched since it was in step with this account takes the
 * account's newer draft, or is cleared when another device pressed New trip; one changed here
 * since is sent while the account still holds the draft it was in step with, and is a clash
 * (the person chooses) when the account's changed too. A trip with no record or another account's isn't
 * this account's: left alone, unless it is still the trip this tab showed when Sign in was pressed
 * there (`signingIn`). An empty view takes the account's draft. Places `picked` in the fields but
 * not searched are a change made here, which taking or clearing a draft would throw away: left. */
export function openingStep({
  chosen,
  signingIn,
  picked,
  shown,
  draft,
  inStep,
  account,
  now,
}: {
  chosen: boolean;
  signingIn: string | null;
  picked: boolean;
  shown: string | null;
  draft: RouteDraft | null;
  inStep: InStep | null;
  account: string;
  now: number;
}): OpeningStep {
  // A link none of whose places reads shows nothing, which must not delete the account's trip.
  if (chosen) return shown === null ? "none" : "send";
  if (draft && sameTrip(shown, draft.address, now)) return "confirm";
  if (inStep?.account === account) {
    if (!sameTrip(shown, inStep.query, now)) {
      // New trip here while another device's New trip deleted the draft too: already in step.
      if (shown === null && draft === null) return "confirm";
      return (draft?.revision ?? null) === inStep.revision ? "send" : "clash";
    }
    if ((draft?.revision ?? null) === inStep.revision || picked) return "none";
    return draft ? "adopt" : "clear";
  }
  if (shown === null) return draft && !picked ? "adopt" : "none";
  return signingIn !== null && sameTrip(shown, signingIn, now) ? "send" : "none";
}

/** The trip this browser was last in step with, stored as `text`; null for none, or for a value
 * that can't be read. */
export function readInStep(text: string | null): InStep | null {
  const value = text === null ? null : parseJson(text);
  if (
    !isRecord(value) ||
    typeof value.account !== "string" ||
    !(value.revision === null || typeof value.revision === "string") ||
    !(value.query === null || typeof value.query === "string")
  ) {
    return null;
  }
  return { account: value.account, revision: value.revision, query: value.query };
}

/** The account's draft being shown in place of the trip, and the trips (as `tripQuery` writes
 * them) the address could still show from before: its own when the draft was adopted, and a kept
 * trip whose restore had not landed yet. */
export interface Adopting {
  query: string;
  from: readonly string[];
}

/** Until the address shows the adopted trip, the view's restore guards must not undo it: while
 * the old address still names a place they would drop the adopted trip and its waiting places.
 * Answers the adoption still landing, or null once the address shows it or moved anywhere else
 * (a link, Back), so the guards apply again. */
export function adoptLanding(
  adopting: Adopting | null,
  address: Pick<URLSearchParams, "get" | "getAll" | "has">,
): Adopting | null {
  if (adopting === null) return null;
  const now = tripQuery(parseTrip(address));
  return now !== adopting.query && adopting.from.includes(now) ? adopting : null;
}
