import { type RefCallback, useEffect, useRef, useState } from "react";

/** Where focus goes from a control that goes away with the night it drops: once the trip has
 * fewer nights (`nights`, how many it has), onto the moon of the stop the night was at while that
 * stop is still listed, else into the search for another night. */
export function useNightFocus(nights: number) {
  const moons = useRef(new Map<string, HTMLButtonElement>());
  const search = useRef<HTMLInputElement>(null);
  const [waiting, setWaiting] = useState<{ row: string | null; nights: number } | null>(null);
  useEffect(() => {
    if (waiting === null || nights === waiting.nights) return;
    if (nights < waiting.nights) {
      const moon = waiting.row === null ? undefined : moons.current.get(waiting.row);
      (moon ?? search.current)?.focus();
    }
    setWaiting(null);
  }, [waiting, nights]);

  return {
    moonRef:
      (row: string): RefCallback<HTMLButtonElement> =>
      (button) => {
        if (!button) return;
        moons.current.set(row, button);
        // A night's stop also opens the next day, under the same id: drop only this one.
        return () => {
          if (moons.current.get(row) === button) moons.current.delete(row);
        };
      },
    searchRef: search,
    /** Moves focus once the nights drop, to the moon on stop row `row` (null: the search). */
    focusAfter: (row: string | null) => setWaiting({ row, nights }),
  };
}
