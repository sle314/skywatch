import { useCallback, useEffect, useEffectEvent, useState } from "react";

/** A ref for a part of the page that can leave it while holding the focus: when it does, focus
 * goes to what `target` answers once the page has rendered without it (null: none). */
export function useFocusHandoff(target: () => HTMLElement | null) {
  const [left, setLeft] = useState<HTMLElement | null>(null);
  const handOff = useEffectEvent(() => target()?.focus());
  useEffect(() => {
    if (!left) return;
    setLeft(null);
    // Still in the page, it was only hidden with the view (Activity), and shows again with it.
    if (!left.isConnected) handOff();
  }, [left]);
  // A ref's cleanup runs before its element leaves the page, while the focus is still in it.
  return useCallback((element: HTMLElement | null) => {
    if (!element) return;
    return () => {
      if (element.contains(document.activeElement)) setLeft(element);
    };
  }, []);
}
