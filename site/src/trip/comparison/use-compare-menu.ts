import { useLayoutEffect, useRef, useState } from "react";
import { viewTabId } from "@/trip/views/route-views.helpers";

const refusedId = (key: string) => `compare-${key}-refused`;
const FULL_ID = "compare-full";
/** How long after an add the Trips tab may still appear and take focus. */
const SHOW_TRIPS_MS = 2000;

/** Whether the Compare menu is open, and its items wrapped to close it and, once trips are added,
 * bring the Trips tab into view with focus, so the result shows on a phone too. */
export function useCompareMenu<
  Item extends { key: string; run: () => void; showsTrips: boolean; refused: string | null },
>(items: Item[], full: string | null) {
  const [open, setOpen] = useState(false);
  // When trips were added, so a tab that never opens doesn't take focus later on.
  const addedAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (addedAt.current === null) return;
    if (Date.now() - addedAt.current > SHOW_TRIPS_MS) {
      addedAt.current = null;
      return;
    }
    const tab = document.getElementById(viewTabId("trips"));
    if (!tab) return;
    addedAt.current = null;
    tab.scrollIntoView({ block: "nearest" });
    tab.focus();
  });
  return {
    open,
    setOpen,
    full: full ? { id: FULL_ID, text: full } : null,
    items: items.map((item) => ({
      ...item,
      refusedId: item.refused ? refusedId(item.key) : full ? FULL_ID : null,
      note: item.refused ? { id: refusedId(item.key), text: item.refused } : null,
      run: (): void => {
        setOpen(false);
        addedAt.current = item.showsTrips ? Date.now() : null;
        item.run();
      },
    })),
  };
}
