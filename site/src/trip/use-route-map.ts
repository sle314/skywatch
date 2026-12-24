import { type MouseEvent, useEffect, useRef, useState } from "react";

/** Whether the map's code is still on its way, drawn, or failed to load. */
export type MapLoad = "loading" | "shown" | "failed";

/** Tells the map's region, once mounted, how its code loaded. */
export function useLoadOutcome(
  onLoad: (outcome: Exclude<MapLoad, "loading">) => void,
  outcome: Exclude<MapLoad, "loading">,
) {
  useEffect(() => onLoad(outcome), [onLoad, outcome]);
}

/** The stand-in for a canvas whose code failed to load, telling the map's region so. */
export function useMapUnavailable(onLoad: (outcome: Exclude<MapLoad, "loading">) => void) {
  useLoadOutcome(onLoad, "failed");
}

/** The map's region: "Skip the map" moves focus past it without touching the address, as a hash
 * would add a history entry the town dialog's Back would count; and how the map's code loads. */
export function useRouteMap() {
  const endRef = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<MapLoad>("loading");
  return {
    endRef,
    load,
    setLoad,
    skipMap: (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      endRef.current?.focus();
    },
  };
}
