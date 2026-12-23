import type { FocusEvent, MouseEvent } from "react";

/** The parts of a date or time field this needs; older browsers lack `showPicker`. */
export interface PickerField {
  matches(selectors: string): boolean;
  showPicker?: () => void;
  ownerDocument: Pick<
    Document,
    "activeElement" | "addEventListener" | "removeEventListener" | "hasFocus" | "timeline"
  >;
}

/** How long before a press the picker may last have been seen open for the press to be taken as
 * one to shut it. Chromium shuts it a few milliseconds before the press reaches the page, a frame
 * at most; much longer would swallow a quick click to open it again. */
export const SHUT_GRACE_MS = 100;

/** When each watched field's picker was last seen open, on the clock of events' `timeStamp`. */
const lastSeenOpen = new WeakMap<PickerField, number>();
/** When the last press anywhere on the page began while the field was focused, and not yet
 * answered by a click on the field. A press on the field's label counts as a press on it. */
const pressedAt = new WeakMap<PickerField, number>();
const watched = new WeakSet<PickerField>();

/** Opens a date or time field's own picker on a click, as a click on its calendar icon would,
 * unless the click opened it already, as Safari's and a phone's tap do, or its press began on it
 * open, to shut it. */
export function openPicker(input: PickerField, clickedAt: number): void {
  if (typeof input.showPicker !== "function") return;
  // A click with no press of its own while the field was focused (the press that focused it, or
  // one from the keyboard) is measured from the click.
  const pressed = pressedAt.get(input) ?? clickedAt;
  pressedAt.delete(input);
  const seenOpen = lastSeenOpen.get(input);
  if (seenOpen !== undefined && seenOpen >= pressed - SHUT_GRACE_MS) return;
  // A browser opens its picker on a click only after the click's handlers have run.
  setTimeout(() => {
    if (!pickerShown(input)) {
      try {
        input.showPicker?.();
      } catch {
        // Refused (activation ran out, a read-only or removed field, a frame): typing still works,
        // and a frame would refuse every click, so there is nothing worth saying.
        return;
      }
    }
    watchPicker(input);
  });
}

/** Notes, each frame while the field is focused, whether its picker is open, however it opened
 * (a click, Alt+Down), and when each press began, until the field or the window loses focus (the
 * field's focus coming back starts it again). A browser that can't tell is never watched. */
export function watchPicker(input: PickerField): void {
  if (watched.has(input) || !canTellOpen()) return;
  watched.add(input);
  const page = input.ownerDocument;
  const notePress = (event: Event) => pressedAt.set(input, event.timeStamp);
  page.addEventListener("pointerdown", notePress, { capture: true });
  const look = () => {
    if (page.activeElement !== input || !page.hasFocus()) {
      page.removeEventListener("pointerdown", notePress, { capture: true });
      watched.delete(input);
      pressedAt.delete(input);
      return;
    }
    // The frame's time, on the clock of events' `timeStamp`, which a test's fake clock leaves
    // alone while it may fake the time handed to the frame's callback.
    const now = page.timeline.currentTime;
    if (typeof now === "number" && input.matches(":open")) lastSeenOpen.set(input, now);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** The handlers that open a date or time field's picker on a click anywhere in it. */
export const pickerOpener = {
  onFocus: (event: FocusEvent<HTMLInputElement>) => watchPicker(event.currentTarget),
  onClick: (event: MouseEvent<HTMLInputElement>) =>
    openPicker(event.currentTarget, event.timeStamp),
};

export type PickerOpener = typeof pickerOpener;

/** Whether the browser can say if a picker is open, through the `:open` selector. */
function canTellOpen(): boolean {
  return typeof CSS !== "undefined" && CSS.supports("selector(:open)");
}

/** Whether the field's picker is open; false where the browser can't tell, so the picker is
 * asked for anyway. */
function pickerShown(input: PickerField): boolean {
  return canTellOpen() && input.matches(":open");
}
