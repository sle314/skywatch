import { useEffect, useRef, useState } from "react";

/** A polite live region's text and how to change it. Each announcement empties the region first
 * and fills it a frame later, so a screen reader says it again even when the words repeat. */
export function useAnnouncement() {
  const [text, setText] = useState("");
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const announce = (next: string) => {
    cancelAnimationFrame(frame.current);
    setText("");
    frame.current = requestAnimationFrame(() => setText(next));
  };
  const clear = () => {
    cancelAnimationFrame(frame.current);
    setText("");
  };
  return { text, announce, clear };
}
