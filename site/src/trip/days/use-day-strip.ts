import { useId, useState } from "react";

/** Whether a day's strip shows its drawing, folded away at first; each day keeps its own. */
export function useDayStrip() {
  const [open, setOpen] = useState(false);
  return { open, toggle: () => setOpen((shown) => !shown), panelId: useId() };
}
