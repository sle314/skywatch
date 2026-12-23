import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  dialogEntry,
  type HeldOpening,
  isDialogEntry,
  type TownDialogText,
  type TownOpening,
  townDays,
  townDialogView,
} from "@/forecast/town-dialog.helpers";
import { useForecast } from "@/weather/use-forecast";

/** The opening side of a town dialog: which town it shows and whether it is open. */
export function useTownOpener() {
  // The last opening stays while the dialog animates out, and for its focus to go back.
  const [town, setTown] = useState<HeldOpening | null>(null);
  const [open, setOpen] = useState(false);
  const openings = useRef(0);
  // A hidden page plays no closing animation, so it would never report the dialog closed and
  // the opening could come back when the page is shown again.
  useLayoutEffect(
    () => () => {
      setOpen(false);
      setTown(null);
    },
    [],
  );
  // The dialog adds a history entry, so Back (a phone's above all) closes it rather than
  // leaving the page; the entry keeps the address, so the router sees no change.
  useEffect(() => {
    if (!open) return;
    const closeOnBack = () => setOpen(false);
    window.addEventListener("popstate", closeOnBack);
    return () => window.removeEventListener("popstate", closeOnBack);
  }, [open]);
  return {
    town,
    open,
    show: (opening: TownOpening) => {
      openings.current += 1;
      setTown({ ...opening, key: openings.current });
      if (!open) window.history.pushState(dialogEntry(), "");
      setOpen(true);
    },
    close: () => {
      setOpen(false);
      // Closed in the page, so its entry goes too, unless the page has since replaced it.
      if (isDialogEntry(window.history.state)) window.history.back();
    },
    closed: () => setTown(null),
  };
}

/** The dialog around every opening; what one opening shows is `useTownDialogBody`'s. */
export function useTownDialog(town: HeldOpening | null, onClose: () => void, onClosed: () => void) {
  return {
    // Safari does not focus a clicked button, so the element focused before may be the page. The
    // opener may have gone meanwhile (a stop of a route no longer shown).
    finalFocus: () => (town?.opener?.isConnected ? town.opener : true),
    changeOpen: (open: boolean) => {
      if (!open) onClose();
    },
    changeComplete: (open: boolean) => {
      if (!open) onClosed();
    },
  };
}

/** One opening's forecast, open day and lines; mounted afresh for each opening. */
export function useTownDialogBody(town: HeldOpening, t: TownDialogText) {
  const forecast = useForecast(town.place);
  const [date, setDate] = useState(town.date);
  const value = forecast.status === "done" ? forecast.value : null;
  const view = townDialogView(
    town,
    value,
    {
      offsetSeconds: -new Date().getTimezoneOffset() * 60,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    t,
  );
  return {
    ...view,
    forecast,
    days: townDays(value?.days ?? [], view.marks, [town.date, town.reach, date]),
    date,
    selectDate: setDate,
  };
}
