import type { DraftBasis, RouteDraft } from "@/accounts/route-draft-store";
import { HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";

/** Why a route draft action refused: an address that isn't one, one past `MAX_ROUTE_ADDRESS`,
 * the store unreachable, or more calls than `ROUTE_DRAFT_LIMITS` allows. */
export type RouteDraftError = "invalid" | "tooLong" | "unavailable" | "rateLimited";

/** What every route draft action answers: signed out (nothing read or written), the account's
 * draft as the call left it (null for none), why it refused, or a clash: the account no longer
 * holds the draft a save was based on, `draft` being what it holds now. Signed in, `account` is
 * the account's fingerprint, never the owner id. */
export type RouteDraftAnswer =
  | { signedIn: false }
  | { signedIn: true; account: string; ok: true; draft: RouteDraft | null }
  | { signedIn: true; account: string; ok: false; error: RouteDraftError }
  | { signedIn: true; account: string; ok: false; error: "clash"; draft: RouteDraft | null };

/** Calls one account may make per window, counted per server instance and apart from the lists',
 * so a long planning session never stops lists saving. */
export const ROUTE_DRAFT_LIMITS = { reads: 300, writes: 600, windowMs: HOUR_MS };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A save's basis as a browser sent it, or null when it isn't one: a revision must be a uuid, as
 * the store compares it as one. */
export function basisOf(value: unknown): DraftBasis | null {
  if (value === "replace") return value;
  if (!isRecord(value)) return null;
  const { revision } = value;
  if (revision === null) return { revision };
  return typeof revision === "string" && UUID.test(revision) ? { revision } : null;
}
