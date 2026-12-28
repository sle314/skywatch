import { useState } from "react";
import type { Loaded } from "@/shared/loaded.helpers";
import { canHighlight } from "@/trip/stops/highlight-view.helpers";

interface HighlightsTrip {
  townsLoading: boolean;
  forecastStatus: Loaded<unknown, unknown>["status"];
  rows: readonly { weather: unknown }[];
  hasStops: boolean;
  hasRoute: boolean;
  timed: boolean;
}

/** Whether the highlight checkboxes show: only a timed trip's rows show weather to colour. While
 * the towns reload they stay as they were, shown or not, so the tabs under them hold still; on a
 * route's first load, with nothing to go by yet, they show. */
export function useHeldHighlights({
  townsLoading,
  forecastStatus,
  rows,
  hasStops,
  hasRoute,
  timed,
}: HighlightsTrip) {
  const settled = townsLoading ? null : hasStops && canHighlight(forecastStatus, rows);
  const [held, setHeld] = useState<boolean | null>(null);
  const nextHeld = hasRoute ? (settled ?? held) : null;
  if (nextHeld !== held) setHeld(nextHeld);
  return timed && (settled ?? held ?? true);
}
