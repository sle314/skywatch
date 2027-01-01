import type { Revisioned } from "@/accounts/revision";
import { HOUR_MS } from "@/shared/clock";

/** An account's compared trips (`comparisonValue`'s form), and the revision its last write gave
 * it. */
export type RouteComparison = Revisioned;

/** Why a comparison action refused: a value that isn't one, one past `MAX_ROUTE_ADDRESS`, the
 * store unreachable, or more calls than `ROUTE_COMPARISON_LIMITS` allows. */
export type RouteComparisonError = "invalid" | "tooLong" | "unavailable" | "rateLimited";

/** What every comparison action answers, as the route draft's do: signed out (nothing read or
 * written), the account's comparison as the call left it, why it refused, or a clash with what
 * it holds now. Signed in, `account` is the account's fingerprint, never the owner id. */
export type RouteComparisonAnswer =
  | { signedIn: false }
  | { signedIn: true; account: string; ok: true; comparison: RouteComparison | null }
  | { signedIn: true; account: string; ok: false; error: RouteComparisonError }
  | {
      signedIn: true;
      account: string;
      ok: false;
      error: "clash";
      comparison: RouteComparison | null;
    };

/** Calls one account may make per window, counted per server instance and apart from the route
 * draft's and the lists'. */
export const ROUTE_COMPARISON_LIMITS = { reads: 300, writes: 600, windowMs: HOUR_MS };
