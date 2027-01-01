import { useLayoutEffect, useRef, useState } from "react";
import { tabStorage } from "@/shared/page-storage";
import { loadTrip } from "@/trip/address/trip-storage";
import { causeOf, newId, syncStep } from "@/trip/comparison/comparison.helpers";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { comparisonStore } from "@/trip/comparison/comparison-store";

/** Keeps the compared trips in step with the trip the route view shows (`keptTrip`): the one
 * place that changes them when it changes, by the cause marked where the change started. A layout
 * effect, so no frame shows a trip twice. */
export function useComparisonSync(keptTrip: string | null, now: Date) {
  // On a fresh mount, the trip this tab showed last, read before the view keeps the new one: an
  // opening that mounted the view still keeps the trip it replaced.
  const [initial] = useState(() => loadTrip(tabStorage()));
  const previous = useRef(initial);
  useLayoutEffect(() => {
    const before = previous.current;
    if (keptTrip === before) return;
    const mark = comparisonMarks.peek();
    const { comparison, undo } = comparisonStore.getSnapshot();
    const removed = undo?.kind === "removed" ? undo.removed.entry.trip : null;
    const options = { now, makeId: newId, removed };
    if (mark?.kind === "newTrip") {
      // New trip empties the view in steps (the waiting places go before the address does).
      if (keptTrip !== null) return;
      comparisonMarks.clear();
      previous.current = null;
      const next = syncStep(mark, comparison, before, null, options).comparison;
      if (next !== comparison) comparisonStore.set(next);
      return;
    }
    // A trip only passes through nothing while a restore brings it back.
    if (keptTrip === null) return;
    const cause = causeOf(mark, keptTrip, now);
    comparisonMarks.clear();
    previous.current = keptTrip;
    const step = syncStep(cause, comparison, before, keptTrip, options);
    // The new trip has its places: its column is no longer the empty one New trip left.
    const next =
      before === null && step.comparison.newTripFrom !== undefined
        ? { ...step.comparison, newTripFrom: undefined }
        : step.comparison;
    if (step.undo) comparisonStore.set(next, step.undo);
    else if (next !== comparison) comparisonStore.set(next);
  }, [keptTrip, now]);
}
