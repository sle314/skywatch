import { useEffect, useEffectEvent, useState } from "react";
import { type Loaded, loadedState, type Outcome, type Settled } from "@/shared/loaded.helpers";

/** Loads whatever `key` stands for, again whenever it changes or on retry; idle while the key
 * is null. `load` should keep its own cache, as a key seen before loads again. With
 * `refreshMs`, it loads again that often while the key stays, and a failed refresh keeps what
 * is shown. */
export function useLoaded<T, E>(
  key: string | null,
  load: () => Promise<Outcome<T, E>>,
  { refreshMs }: { refreshMs?: number } = {},
): Loaded<T, E> & { retry: () => void } {
  const [settled, setSettled] = useState<Settled<T, E> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const run = useEffectEvent(load);

  useEffect(() => {
    if (key === null) return;
    let live = true;
    const settle = (refresh: boolean) =>
      run().then((outcome) => {
        if (live && (outcome.ok || !refresh)) setSettled({ key, attempt, outcome });
      });
    void settle(false);
    const timer = refreshMs ? setInterval(() => void settle(true), refreshMs) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [key, attempt, refreshMs]);

  const retry = () => setAttempt((count) => count + 1);
  return { ...loadedState(key, attempt, settled), retry };
}
