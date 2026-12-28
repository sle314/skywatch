import { useEffect, useRef, useState } from "react";
import type { Translate } from "@/i18n";
import { useAnnouncement } from "@/shared/use-announcement";
import { MAX_VIAS } from "@/trip/address/trip-url";
import type { SleepElsewhereKind } from "@/trip/nights/sleep-elsewhere.helpers";
import type { City } from "@/weather/types";

/** What the stop list's Sleep elsewhere dialogs act through: the route as found, so a town can be
 * told on it or off it, and the two ways a night there is chosen. */
export interface SleepElsewhereActions {
  kind: (place: City) => SleepElsewhereKind;
  /** Whether the form holds place changes not searched yet, which a new search drops. */
  dropsDraft: boolean;
  /** Passes the town and spends the night there, searching the route again. */
  confirm: (index: number, place: City) => void;
  /** Spends the night at a town on the route, searching nothing. */
  chooseOnRoute: (index: number, place: City) => void;
}

type QuestionText = Translate<
  | "trip.sleepElsewhereConfirm"
  | "trip.sleepElsewhereConfirmDraft"
  | "trip.sleepElsewhereOnRoute"
  | "trip.sleepElsewhereAtEnd"
  | "trip.sleepElsewhereCannot"
  | "trip.sleepElsewhereFull"
>;

function questionOf(kind: SleepElsewhereKind, place: City, dropsDraft: boolean, t: QuestionText) {
  const values = { place: place.name };
  if (kind === "onRoute") return t("trip.sleepElsewhereOnRoute", values);
  if (kind === "atEnd") return t("trip.sleepElsewhereAtEnd", values);
  if (kind === "unplaceable") return t("trip.sleepElsewhereCannot", values);
  if (kind === "full") return t("trip.sleepElsewhereFull", { ...values, max: MAX_VIAS });
  return t(dropsDraft ? "trip.sleepElsewhereConfirmDraft" : "trip.sleepElsewhereConfirm", values);
}

/** A stop's Sleep elsewhere dialog: a town searched, then a question whether to pass it (a new
 * search, only on its button) or, for a town on the route, to choose the night there; a town at
 * the trip's ends, one past the most places a trip passes, or one the route can't place, only
 * gets Back. Closing or going back never
 * searches, and empties the announced question. Focus starts in the search, goes to the question's
 * main button, back to the search on Back, and is left to the stop list once a night is chosen, as
 * the button that opened the dialog may go with it. */
export function useSleepElsewhere(index: number, actions: SleepElsewhereActions, t: QuestionText) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ place: City; kind: SleepElsewhereKind } | null>(null);
  const status = useAnnouncement();
  const searchRef = useRef<HTMLInputElement>(null);
  const answerRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<"answer" | "search" | null>(null);
  const acted = useRef(false);
  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    if (next === "search") searchRef.current?.focus();
    else (answerRef.current ?? backRef.current)?.focus();
  });
  const close = () => {
    setOpen(false);
    setPicked(null);
    status.clear();
  };
  const act = (action: (index: number, place: City) => void) => () => {
    if (picked) {
      acted.current = true;
      action(index, picked.place);
    }
    close();
  };
  const question = picked ? questionOf(picked.kind, picked.place, actions.dropsDraft, t) : null;
  return {
    open,
    openChange: (next: boolean) => {
      if (!next) return close();
      acted.current = false;
      setOpen(true);
    },
    /** Base UI's focus on closing: back to the opening button, unless a night was chosen. */
    finalFocus: () => !acted.current,
    status: status.text,
    searchRef,
    answerRef,
    backRef,
    pick: (place: City) => {
      const kind = actions.kind(place);
      focusNext.current = "answer";
      setPicked({ place, kind });
      status.announce(questionOf(kind, place, actions.dropsDraft, t));
    },
    back: () => {
      focusNext.current = "search";
      setPicked(null);
      status.clear();
    },
    question,
    canChoose: picked?.kind === "onRoute",
    canFind: picked?.kind === "offRoute",
    find: act(actions.confirm),
    choose: act(actions.chooseOnRoute),
  };
}
