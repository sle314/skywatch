export type Outcome<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type Loaded<T, E> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; error: E }
  | { status: "done"; value: T };

/** The last outcome to arrive, with the key and attempt it was loaded for. */
export type Settled<T, E> = { key: string; attempt: number; outcome: Outcome<T, E> };

/** How long until a refresh `refreshMs` after the last one is due (0: now), or null while the
 * page is hidden: nobody sees it then, and each refresh may count against a free API limit. */
export function refreshIn(hidden: boolean, sinceRefresh: number, refreshMs: number): number | null {
  return hidden ? null : Math.max(0, refreshMs - sinceRefresh);
}

/** What to show for `key` on its `attempt`th try: an outcome loaded for another key or an
 * earlier try is stale, so it still counts as loading. */
export function loadedState<T, E>(
  key: string | null,
  attempt: number,
  settled: Settled<T, E> | null,
): Loaded<T, E> {
  if (key === null) return { status: "idle" };
  if (!settled || settled.key !== key || settled.attempt !== attempt) return { status: "loading" };
  const { outcome } = settled;
  return outcome.ok
    ? { status: "done", value: outcome.value }
    : { status: "failed", error: outcome.error };
}
