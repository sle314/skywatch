import {
  type FocusEvent,
  type KeyboardEvent,
  type RefCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { Translate } from "@/i18n";
import { useAnnouncement } from "@/shared/use-announcement";
import { MAX_VIAS } from "@/trip/address/trip-url";
import { type DraftVia, placeText, viasFull, viaWarning } from "@/trip/places/trip-places.helpers";
import type { City } from "@/weather/types";

type Button = "change" | "up" | "down" | "remove";

/** Where focus goes once the list shows an edit: a chip's button, the search, or the search
 * changing a chip. */
type FocusTarget = { key: string; button: Button } | "search" | "changing";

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
 * trip passes many places or as many as it can. A click on a chip's name swaps it for a search in
 * its place, as the start and destination do; Escape or leaving it keeps the place. */
export function useViaList(
  {
    vias,
    add,
    replace,
    remove,
    move,
  }: {
    vias: DraftVia[];
    add: (city: City) => void;
    replace: (key: string, city: City) => void;
    remove: (key: string) => void;
    move: (key: string, step: -1 | 1) => void;
  },
  t: Translate<
    | "trip.viaRemove"
    | "trip.viaChange"
    | "trip.viaChangeSearch"
    | "trip.viaChanged"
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
  const changeSearchRef = useRef<HTMLInputElement>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const changingRow = useRef<HTMLLIElement>(null);

  // A click anywhere else keeps the place, as the search's own results close.
  useEffect(() => {
    if (changing === null) return;
    const leave = (event: PointerEvent) => {
      if (event.target instanceof Node && !changingRow.current?.contains(event.target)) {
        setChanging(null);
      }
    };
    document.addEventListener("pointerdown", leave);
    return () => document.removeEventListener("pointerdown", leave);
  }, [changing]);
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
    else if (target === "changing") changeSearchRef.current?.focus();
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

  const stopChanging = (key: string) => {
    pending.current = { key, button: "change" };
    setChanging(null);
  };

  const changed = (key: string, index: number) => (city: City) => {
    status.announce(
      t("trip.viaChanged", { name: city.name, position: index + 1, count: vias.length }),
    );
    replace(key, city);
    stopChanging(key);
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
      // Holds the visible text, so speaking that text reaches the button.
      changeLabel: t("trip.viaChange", { name: placeText(city) }),
      change: () => {
        pending.current = "changing";
        setChanging(key);
      },
      changeRef: buttonRef(key, "change"),
      changing:
        changing === key
          ? {
              label: t("trip.viaChangeSearch", { name: city.name }),
              rowRef: changingRow,
              inputRef: changeSearchRef,
              pick: changed(key, index),
              keyDown: (event: KeyboardEvent<HTMLInputElement>) => {
                if (event.key === "Escape") stopChanging(key);
              },
              // Tabbing away keeps the place; a click has no target here in Safari, so clicks
              // are left to the listener above.
              leave: (event: FocusEvent<HTMLElement>) => {
                const to = event.relatedTarget;
                if (to instanceof Node && !event.currentTarget.contains(to)) setChanging(null);
              },
            }
          : null,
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
