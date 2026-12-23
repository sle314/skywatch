import { type RefCallback, useEffect, useId, useRef } from "react";
import type { Translate } from "@/i18n";
import { useAnnouncement } from "@/shared/use-announcement";
import { type DraftVia, viasFull, viaWarning } from "@/trip/trip-places.helpers";
import { MAX_VIAS } from "@/trip/trip-url";
import { placeText } from "@/trip/trip-workspace.helpers";
import type { City } from "@/weather/types";

type Button = "up" | "down" | "remove";

/** Where focus goes once the list shows an edit: a chip's button, or the search. */
type FocusTarget = { key: string; button: Button } | "search";

/** The button a moved chip's focus stays on at its new place, or the other move button when that
 * one is left out there (moved to the top or the bottom). */
function afterMove(button: "up" | "down", to: number, count: number): "up" | "down" {
  if (button === "up" && to === 0) return "down";
  if (button === "down" && to === count - 1) return "up";
  return button;
}

type NoteText = Translate<"trip.viasFull" | "trip.viasComplicated">;

/** The note under the list: that the trip can pass no more places, or that so many get
 * complicated; none for a few. */
function noteOf(count: number, t: NoteText): string | null {
  if (viasFull(count)) return t("trip.viasFull", { max: MAX_VIAS });
  return viaWarning(count) ? t("trip.viasComplicated") : null;
}

/** The places to pass as the form lists them, each with Move up and Move down (left out where
 * they can't move it) and Remove; focus follows a moved chip and goes to a neighbour's Remove
 * after a removal, and a polite status says what happened. Adding one from the search keeps
 * focus there so the next can be typed, the status saying where it went; a note says when the
 * trip passes many places or as many as it can. */
export function useViaList(
  {
    vias,
    add,
    remove,
    move,
  }: {
    vias: DraftVia[];
    add: (city: City) => void;
    remove: (key: string) => void;
    move: (key: string, step: -1 | 1) => void;
  },
  t: Translate<
    | "trip.viaRemove"
    | "trip.viaMoveUp"
    | "trip.viaMoveDown"
    | "trip.viaMoved"
    | "trip.viaRemoved"
    | "trip.viaAdded"
    | "trip.viasFull"
    | "trip.viasComplicated"
  >,
) {
  const searchRef = useRef<HTMLInputElement>(null);
  const captionId = useId();
  const warningId = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const pending = useRef<FocusTarget | null>(null);
  const status = useAnnouncement();

  // After every render, so the edit that set a target is on the page before focus moves.
  useEffect(() => {
    const target = pending.current;
    if (!target) return;
    pending.current = null;
    if (target === "search") searchRef.current?.focus();
    else buttons.current.get(`${target.button}:${target.key}`)?.focus();
  });

  const buttonRef =
    (key: string, button: Button): RefCallback<HTMLButtonElement> =>
    (element) => {
      if (element) buttons.current.set(`${button}:${key}`, element);
      else buttons.current.delete(`${button}:${key}`);
    };

  const moved = (key: string, city: City, index: number, button: "up" | "down") => () => {
    const to = index + (button === "up" ? -1 : 1);
    pending.current = { key, button: afterMove(button, to, vias.length) };
    status.announce(t("trip.viaMoved", { name: city.name, position: to + 1, count: vias.length }));
    move(key, button === "up" ? -1 : 1);
  };

  const removed = (key: string, city: City, index: number) => () => {
    const neighbour = vias[index + 1] ?? vias[index - 1];
    pending.current = neighbour ? { key: neighbour.key, button: "remove" } : "search";
    status.announce(t("trip.viaRemoved", { name: city.name }));
    remove(key);
  };

  return {
    captionId,
    warningId,
    status: status.text,
    note: noteOf(vias.length, t),
    hasRows: vias.length > 0,
    rows: vias.map(({ key, city }, index) => ({
      key,
      number: String(index + 1),
      text: placeText(city),
      moveUp:
        index > 0
          ? {
              label: t("trip.viaMoveUp", { name: city.name }),
              move: moved(key, city, index, "up"),
              ref: buttonRef(key, "up"),
            }
          : null,
      moveDown:
        index < vias.length - 1
          ? {
              label: t("trip.viaMoveDown", { name: city.name }),
              move: moved(key, city, index, "down"),
              ref: buttonRef(key, "down"),
            }
          : null,
      removeLabel: t("trip.viaRemove", { name: city.name }),
      remove: removed(key, city, index),
      removeRef: buttonRef(key, "remove"),
    })),
    searchRef,
    add: (city: City) => {
      const count = vias.length + 1;
      if (!viasFull(vias.length)) {
        status.announce(t("trip.viaAdded", { name: city.name, position: count, count }));
      }
      add(city);
      searchRef.current?.focus();
    },
  };
}
