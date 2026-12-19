import { useEffect, useEffectEvent, useState } from "react";

export type Outcome<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type Loaded<T, E> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; error: E }
  | { status: "done"; value: T };

type Settled<T, E> = { key: string; attempt: number; outcome: Outcome<T, E> };

/** Loads whatever `key` stands for, again whenever it changes or on retry; idle while the key
 * is null. `load` should keep its own cache, as a key seen before loads again. */
export function useLoaded<T, E>(
  key: string | null,
  load: () => Promise<Outcome<T, E>>,
): Loaded<T, E> & { retry: () => void } {
  const [settled, setSettled] = useState<Settled<T, E> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const run = useEffectEvent(load);

  useEffect(() => {
    if (key === null) return;
    let live = true;
    void run().then((outcome) => {
      if (live) setSettled({ key, attempt, outcome });
    });
    return () => {
      live = false;
    };
  }, [key, attempt]);

  const retry = () => setAttempt((count) => count + 1);
  if (key === null) return { status: "idle", retry };
  if (!settled || settled.key !== key || settled.attempt !== attempt) {
    return { status: "loading", retry };
  }
  const { outcome } = settled;
  return outcome.ok
    ? { status: "done", value: outcome.value, retry }
    : { status: "failed", error: outcome.error, retry };
}
