import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { DRIVE_COMMIT_MS } from "@/trip/drive-days.helpers";

/** Writes `pending` (null: nothing to write) once typing in `typed` pauses. Answers whether the
 * page is shown, as a write must not happen while it is hidden. */
export function usePauseCommit(
  pending: number[] | null,
  typed: string,
  write: (drive: number[]) => void,
) {
  // Hiding the page (Activity, on going to another view) may blur the input under it; a write
  // then would bring the visitor back to the route. Layout cleanups run before that blur.
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  // Timed from an effect, not the change handler, so hiding the page or a new address cancels it.
  const writePaused = useEffectEvent(() => {
    if (shown.current && pending) write(pending);
  });
  // The text too, as a keystroke may leave the hours as they were ("8" to "8,").
  const key = pending ? `${pending.join(",")}|${typed}` : null;
  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(writePaused, DRIVE_COMMIT_MS);
    return () => clearTimeout(timer);
  }, [key]);

  return shown;
}
