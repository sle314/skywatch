import { useId, useRef, useState } from "react";

/** Whether a stop's row shows its details and its coming days, each closed at first; each row
 * keeps its own. Details that empty out close, so they don't spring open when a part comes back
 * to them. */
export function useStopRow(hasDetails: boolean) {
  const [open, setOpen] = useState(false);
  const [daysOpen, setDaysOpen] = useState(false);
  const detailsId = useId();
  const daysId = useId();
  const daysToggle = useRef<HTMLButtonElement>(null);
  if (open && !hasDetails) setOpen(false);
  return {
    open,
    toggle: () => setOpen((shown) => !shown),
    detailsId,
    daysOpen,
    toggleDays: () => setDaysOpen((shown) => !shown),
    daysId,
    daysToggle,
    daysToggleNow: () => daysToggle.current,
  };
}
