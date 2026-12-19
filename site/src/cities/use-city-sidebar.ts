import { useState } from "react";

export function useMobileCitySidebar() {
  const [open, setOpen] = useState(false);
  return { open, openChange: setOpen, close: () => setOpen(false) };
}
