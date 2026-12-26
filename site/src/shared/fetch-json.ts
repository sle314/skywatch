/** A fetch's outcome: its JSON body, or why there is none. `failed` says which: `status`, a
 * service answering with an error status; `unreadable`, a success whose body isn't JSON (a 204,
 * a proxy's page); `network`, no answer arriving at all (`aborted` when the caller's own signal
 * ended it, rather than the timeout or the network). */
export type FetchedJson =
  | { ok: true; status: number; json: unknown }
  | { ok: false; failed: "status"; status: number; response: Response }
  | { ok: false; failed: "unreadable"; status: number }
  | { ok: false; failed: "network"; aborted: boolean; error: unknown };

/** The caller's signal and the timeout as one. AbortSignal.any is newer than some browsers Next
 * supports (Safari before 17.4), so it is called only when both exist, and only where it is. */
function requestSignal(signal: AbortSignal | null | undefined, timeoutMs: number | undefined) {
  const timeout = timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs);
  if (!signal || !timeout) return signal ?? timeout;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([signal, timeout]);
  const either = new AbortController();
  for (const each of [signal, timeout]) {
    if (each.aborted) either.abort(each.reason);
    else each.addEventListener("abort", () => either.abort(each.reason), { once: true });
  }
  return either.signal;
}

/** Fetches `url` and reads its JSON, never throwing. `timeoutMs` gives up on a slow service; it
 * starts now, so call this only once the request may go. */
export async function fetchJson(
  url: string,
  { timeoutMs, signal, ...init }: RequestInit & { timeoutMs?: number } = {},
): Promise<FetchedJson> {
  try {
    const response = await fetch(url, { ...init, signal: requestSignal(signal, timeoutMs) });
    const { status } = response;
    if (!response.ok) return { ok: false, failed: "status", status, response };
    let json: unknown;
    try {
      json = await response.json();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return { ok: false, failed: "unreadable", status };
    }
    return { ok: true, status, json };
  } catch (error) {
    return { ok: false, failed: "network", aborted: signal?.aborted ?? false, error };
  }
}
