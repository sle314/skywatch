import { useLayoutEffect, useRef, useState } from "react";
import { tabStorage } from "@/shared/page-storage";
import { loadTrip } from "@/trip/address/trip-storage";
import { causeOf, newId, type SelectStep, syncStep } from "@/trip/comparison/comparison.helpers";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { comparisonStore } from "@/trip/comparison/comparison-store";

/** Select steps kept for Back and Forward over them. */
const KEPT_STEPS = 20;

/** Keeps the compared trips in step with the trip the route view shows (`keptTrip`): the one
 * place that changes them when it changes, by the cause marked where the change started. A layout
 * effect, so no frame shows a trip twice. */
export function useComparisonSync(keptTrip: string | null, now: Date) {
  // On a fresh mount, the trip this tab showed last, read before the view keeps the new one: an
  // opening that mounted the view still keeps the trip it replaced.
  const [initial] = useState(() => loadTrip(tabStorage()));
  const previous = useRef(initial);
  const steps = useRef<SelectStep[]>([]);
  useLayoutEffect(() => {
    const before = previous.current;
    if (keptTrip === before) return;
    const mark = comparisonMarks.peek();
    const { comparison } = comparisonStore.getSnapshot();
    const options = { now, makeId: newId };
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
    const cause = causeOf(mark, keptTrip, steps.current, now);
    comparisonMarks.clear();
    previous.current = keptTrip;
    const step = syncStep(cause, comparison, before, keptTrip, options);
    const { replaced } = step;
    // The new trip has its places: its column is no longer the empty one New trip left.
    const next =
      before === null && step.comparison.newTripFrom !== undefined
        ? { ...step.comparison, newTripFrom: undefined }
        : step.comparison;
    if (cause.kind === "select" && before !== null) {
      steps.current = [...steps.current, { before, after: keptTrip }].slice(-KEPT_STEPS);
    }
    if (replaced !== null) {
      comparisonStore.set(comparison, {
        kind: "replaced",
        trip: replaced,
        column: comparison.selectedAt,
      });
    } else if (next !== comparison) comparisonStore.set(next);
  }, [keptTrip, now]);
}
