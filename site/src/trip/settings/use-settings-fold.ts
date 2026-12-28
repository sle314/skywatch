import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "@/shared/use-store";
import { routeOpenings } from "@/trip/address/route-opening";

/** Whether the trip's settings show their form or fold into the summary line: open until its
 * routes are found, then folded unless Edit opened it, the form was entered before they were
 * (but not before Find for other places, which ends editing), or places not yet searched (`changed`, such as a draft kept from before a reload) differ from
 * theirs. `places` names the address's places; editing ends when they change or a trip is opened
 * from another view, once that address has landed, so the new trip folds when its routes are
 * found. */
export function useSettingsFold({
  found,
  places,
  changed,
}: {
  found: boolean;
  places: string;
  changed: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const openings = useStore(routeOpenings);
  const followKey = `${openings}|${places}`;
  const [followed, setFollowed] = useState(followKey);
  if (followed !== followKey) {
    setFollowed(followKey);
    setEditing(false);
  }
  // Only as the routes come, so Hide still folds the form over the places not searched.
  const [wasFound, setWasFound] = useState(false);
  if (wasFound !== found) {
    setWasFound(found);
    if (found && changed) setEditing(true);
  }
  const open = !found || editing;

  const toggleRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const startClearRef = useRef<HTMLButtonElement>(null);
  // Before the browser drops focus from the control the fold hid (Find, whose search landed),
  // focus goes to Edit, where the form was.
  useLayoutEffect(() => {
    if (!open && formRef.current?.contains(document.activeElement)) toggleRef.current?.focus();
  }, [open]);
  // New trip goes away with what it cleared; focus goes to the Start search, once it is shown.
  const [focusStart, setFocusStart] = useState(false);
  useEffect(() => {
    if (!focusStart) return;
    startRef.current?.focus();
    setFocusStart(false);
  }, [focusStart]);

  return {
    open,
    toggle: () => setEditing(!open),
    /** Finding the same places again folds the form at once; other places wait for their
     * address, followed above. */
    onFind: (changed: boolean) => {
      if (!changed) setEditing(false);
    },
    onStartOver: () => setFocusStart(true),
    /** Entering the form before the routes are found keeps it open once they are, so a search
     * landing doesn't hide what is being typed; Find, keeping focus from its own press, folds. */
    onFormFocus: () => {
      if (!found) setEditing(true);
    },
    toggleRef,
    formRef,
    startRef,
    startClearRef,
    /** The Start field's control: its search, or Clear once a place is chosen. */
    start: () => startRef.current ?? startClearRef.current,
  };
}
