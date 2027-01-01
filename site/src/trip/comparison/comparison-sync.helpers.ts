import type { RouteComparison } from "@/accounts/route-comparison-store";
import { isRecord } from "@/shared/json";
import { checkedComparison } from "@/trip/comparison/comparison-value";

/** The comparison last confirmed with an account (null: none), beside the tab's and the
 * browser's. */
export interface ComparisonRecord {
  account: string;
  revision: string | null;
  value: string | null;
}

export const isComparisonRecord = (value: unknown): value is ComparisonRecord =>
  isRecord(value) &&
  typeof value.account === "string" &&
  (value.revision === null || typeof value.revision === "string") &&
  (value.value === null || typeof value.value === "string");

/** A value as the account would keep it, so the tab's and the account's compare as equal. */
export function keptValue(value: string | null): string | null {
  if (value === null) return null;
  const checked = checkedComparison(value);
  return checked.ok ? checked.value : value;
}

/** What opening the route view signed in does with the account's comparison (`held`):
 * - `confirm`: the two agree, so only the record is written;
 * - `take`: this tab is in step and unchanged, or has no comparison, so the account's replaces it;
 * - `send`: this tab changed since it was in step, so its comparison is sent;
 * - `keep`: this tab holds its own and was never in step with this account: kept, unsent until its
 *   next change, which replaces the account's unless that changed again since;
 * - `none`: neither holds one. */
export function comparisonOpening({
  value,
  record,
  account,
  held,
}: {
  value: string | null;
  record: ComparisonRecord | null;
  account: string;
  held: RouteComparison | null;
}): "confirm" | "take" | "send" | "keep" | "none" {
  const mine = keptValue(value);
  const theirs = held?.comparison ?? null;
  if (mine === theirs) return mine === null && record?.account !== account ? "none" : "confirm";
  if (record?.account === account) return mine === keptValue(record.value) ? "take" : "send";
  return mine === null ? "take" : "keep";
}
