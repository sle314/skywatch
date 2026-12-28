import { type RefObject, useRef } from "react";
import type { AdviceText } from "@/trip/departure/departure-advice.helpers";
import {
  type DepartureAdviceTrip,
  useDepartureAdvice,
} from "@/trip/departure/use-departure-advice";
import { useFocusHandoff } from "@/trip/use-focus-handoff";

/** The row of tools beside the routes: When to leave?, opening its advice under the row. */
export function useRouteTools(
  {
    advice: trip,
    routesRef,
  }: {
    advice: DepartureAdviceTrip | null;
    routesRef: RefObject<HTMLElement | null>;
  },
  t: AdviceText,
) {
  const advice = useDepartureAdvice(trip, t);

  // When the panel closes under the focus (Leave then, the stops reloading, a new forecast day),
  // focus goes back to When to leave?, or to the routes when the button went with them (routes
  // being found again).
  const adviseRef = useRef<HTMLButtonElement>(null);
  const panelRef = useFocusHandoff(() =>
    advice.asked ? null : (adviseRef.current ?? routesRef.current),
  );

  return {
    advise: {
      ref: adviseRef,
      panelRef,
      expanded: advice.asked,
      // Kept in place while the stops reload, doing nothing, so the row doesn't shift.
      disabled: trip === null,
      press: () => {
        if (trip === null) return;
        if (advice.asked) advice.hide();
        else advice.ask();
      },
    },
    advice: advice.asked ? advice : null,
  };
}
