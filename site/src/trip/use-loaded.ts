import { useEffect, useEffectEvent, useState } from "react";
import { type Loaded, loadedState, type Outcome, type Settled } from "@/trip/loaded.helpers";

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
  return { ...loadedState(key, attempt, settled), retry };
}
