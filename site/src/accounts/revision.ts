import { isRecord } from "@/shared/json";

/** A value an account keeps one of (the route draft, the compared trips), with the revision its
 * last write gave it. */
export type Revisioned = { value: string; revision: string };

/** What a write is based on: the revision the browser last had from the account (null: the
 * account held none), written only while the account still holds that; or `replace`, written
 * over whatever it holds. */
export type RevisionBasis = { revision: string | null } | "replace";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A save's basis as a browser sent it, or null when it isn't one: a revision must be a uuid, as
 * the store compares it as one. */
export function basisOf(value: unknown): RevisionBasis | null {
  if (value === "replace") return value;
  if (!isRecord(value)) return null;
  const { revision } = value;
  if (revision === null) return { revision };
  return typeof revision === "string" && UUID.test(revision) ? { revision } : null;
}
