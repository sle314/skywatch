import { useEffect, useRef } from "react";

/** Refs for the first picked-out hour, scrolled into view when the day opens or it changes. */
export function useDayDetail(hour: number | null) {
  // Every hour is drawn twice, a list for phones and a table for wider screens, one of them
  // hidden; scrolling the hidden one does nothing. A hidden element has no boxes (and
  // `checkVisibility` is missing before Safari 17.4).
  const item = useRef<HTMLLIElement>(null);
  const row = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (hour === null) return;
    const shown = [item.current, row.current].find(
      (element) => element && element.getClientRects().length > 0,
    );
    shown?.scrollIntoView({ block: "center" });
  }, [hour]);
  return { item, row };
}
