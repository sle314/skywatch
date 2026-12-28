import { errorMessage } from "@/shared/error-message";
import { FAILED, type Fetched } from "@/weather/open-meteo";

/** How long a fetched forecast is reused; Open-Meteo updates its models about hourly. */
export const FRESH_MS = 10 * 60 * 1000;

/** A request on its way or answered, with how many callers still want it while it is on its way:
 * called off once none does. */
export interface Request {
  wanted: number;
  settled: boolean;
  calledOff: AbortController;
}

export const newRequest = (): Request => ({
  wanted: 0,
  settled: false,
  calledOff: new AbortController(),
});

/** Hands `answer` to `settle`, a throw logged and settled as a failure. */
export function settleAnswer<T>(
  answer: Promise<Fetched<T>>,
  settle: (result: Fetched<T>) => Fetched<T>,
): Promise<Fetched<T>> {
  return answer.then(settle, (error: unknown) => {
    console.error("forecast_load_threw", {
      error: errorMessage(error),
    });
    return settle(FAILED);
  });
}

/** Counts a caller in until its `signal` aborts (a caller without one wants it for good); the
 * last to leave before the answer runs `onCalledOff`, so the next caller asks afresh, and calls
 * the request off, freeing its slots. */
export function want(request: Request, signal: AbortSignal | undefined, onCalledOff: () => void) {
  if (request.settled) return;
  request.wanted++;
  const leave = () => {
    request.wanted--;
    if (request.wanted > 0 || request.settled) return;
    onCalledOff();
    request.calledOff.abort();
  };
  if (signal?.aborted) leave();
  else signal?.addEventListener("abort", leave, { once: true });
}

/** Drops answered entries older than `fresh`, then the least recently used answered ones beyond
 * `room` (a map's order is its use order); one still on its way has callers waiting for it, so
 * it stays. */
export function makeRoom<E extends { at: number; request: Request }>(
  entries: Map<string, E>,
  now: number,
  room: number,
  fresh = FRESH_MS,
) {
  for (const [key, entry] of entries) {
    if (entry.request.settled && now - entry.at >= fresh) entries.delete(key);
  }
  let excess = entries.size - room;
  for (const [key, entry] of entries) {
    if (excess <= 0) return;
    if (!entry.request.settled) continue;
    entries.delete(key);
    excess--;
  }
}
