import { useEffect, useEffectEvent, useState } from "react";
import { errorMessage } from "@/shared/error-message";
import {
  type Loaded,
  loadedState,
  type Outcome,
  refreshIn,
  type Settled,
} from "@/shared/loaded.helpers";

/** Calls `refresh` every `refreshMs` while the page is shown, and once on being shown if one
 * fell due while hidden. Returns what stops it. */
function refreshWhileShown(refresh: () => void, refreshMs: number): () => void {
  let refreshed = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refreshWhenDue = () => {
    clearTimeout(timer);
    const hidden = document.visibilityState === "hidden";
    const wait = refreshIn(hidden, Date.now() - refreshed, refreshMs);
    if (wait === null) return;
    if (wait === 0) {
      refreshed = Date.now();
      refresh();
    }
    timer = setTimeout(refreshWhenDue, wait || refreshMs);
  };
  timer = setTimeout(refreshWhenDue, refreshMs);
  document.addEventListener("visibilitychange", refreshWhenDue);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", refreshWhenDue);
  };
}

/** Loads whatever `key` stands for, again whenever it changes or on retry; idle while the key
 * is null. `load` should keep its own cache, as a key seen before loads again, and may stop
 * once its signal aborts, when the key changes, a retry starts or the view goes. With
 * `refreshMs`, it loads again that often while the key stays and the page is shown, and a
 * failed refresh keeps what is shown. A `load` that throws fails as `unavailable`. */
export function useLoaded<T, E>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<Outcome<T, E>>,
  { refreshMs }: { refreshMs?: number } = {},
): Loaded<T, E | "unavailable"> & { retry: () => void } {
  const [settled, setSettled] = useState<Settled<T, E | "unavailable"> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const run = useEffectEvent(load);

  useEffect(() => {
    if (key === null) return;
    const superseded = new AbortController();
    const settle = (refresh: boolean) =>
      run(superseded.signal)
        .catch((error: unknown): Outcome<T, "unavailable"> => {
          console.error("load_threw", {
            error: errorMessage(error),
          });
          return { ok: false, error: "unavailable" };
        })
        .then((outcome) => {
          if (superseded.signal.aborted) return;
          if (outcome.ok || !refresh) setSettled({ key, attempt, outcome });
        });
    void settle(false);
    const stopRefreshing = refreshMs ? refreshWhileShown(() => void settle(true), refreshMs) : null;
    return () => {
      superseded.abort();
      stopRefreshing?.();
    };
  }, [key, attempt, refreshMs]);

  const retry = () => setAttempt((count) => count + 1);
  return { ...loadedState(key, attempt, settled), retry };
}
