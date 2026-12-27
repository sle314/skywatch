import { useId, useState } from "react";

/** Whether a stop's row shows its details, closed at first; each row keeps its own. */
export function useStopRow() {
  const [open, setOpen] = useState(false);
  return { open, toggle: () => setOpen((shown) => !shown), detailsId: useId() };
}
