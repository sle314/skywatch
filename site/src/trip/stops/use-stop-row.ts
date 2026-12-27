import { useId, useState } from "react";

/** Whether a stop's row shows its details, closed at first; each row keeps its own. Details that
 * empty out close, so they don't spring open when a part comes back to them. */
export function useStopRow(hasDetails: boolean) {
  const [open, setOpen] = useState(false);
  if (open && !hasDetails) setOpen(false);
  return { open, toggle: () => setOpen((shown) => !shown), detailsId: useId() };
}
