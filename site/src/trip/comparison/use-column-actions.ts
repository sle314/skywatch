import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { routesHeld } from "@/routing/route-api";
import { tabStorage } from "@/shared/page-storage";
import { savePicked } from "@/trip/address/trip-storage";
import { tripSettings } from "@/trip/address/trip-url";
import {
  addTrips,
  type Comparison,
  columns,
  type Entry,
  isComparing,
  NO_COMPARISON,
  newId,
  newTripOrigin,
  pinned,
  removeEntry,
  removeShown,
  restoreStopped,
  type SelectAfter,
  sameTrip,
  selectShownCopy,
  type Undo,
  undoRemove,
  withoutTrip,
} from "@/trip/comparison/comparison.helpers";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { comparisonStore } from "@/trip/comparison/comparison-store";
import { saveTie } from "@/trip/save-list/route-list-tie";
import type { TripCore } from "@/trip/use-trip-core";
import { pushRouteView } from "@/trip/views/route-view-address";

export const headerId = (key: string) => `trip-column-${key}`;

/** A column header to focus; after Edit places & dates or removing the trip shown, once the column is the
 * selected one, as it remounts then, unless the trip shown moves elsewhere first. */
interface FocusRequest {
  id: string;
  selecting: { from: string | null; to: string } | null;
}

/** What the columns and the row above them do: show a column's trip, add, select, use or remove
 * one, stop comparing and undo the last step, moving focus to the column that follows. */
export function useColumnActions(core: TripCore, comparison: Comparison, searchAllowed: boolean) {
  const pathname = usePathname();
  const { keptTrip, now, go } = core;
  const comparing = isComparing(comparison);

  const focusNext = useRef<FocusRequest | null>(null);
  useLayoutEffect(() => {
    const request = focusNext.current;
    if (request === null) return;
    const { selecting } = request;
    if (selecting && comparison.selectedId !== request.id) {
      // Still on the trip before, or on the trip chosen while the store catches up.
      const shows = (trip: string | null) =>
        trip === keptTrip || (trip !== null && keptTrip !== null && sameTrip(trip, keptTrip, now));
      if (shows(selecting.from) || shows(selecting.to)) return;
    } else document.getElementById(headerId(request.id))?.focus();
    focusNext.current = null;
  });

  /** Shows a column's trip through the address; the sync then moves the columns, and removes the
   * trip it replaces or ends comparing as `after` says. */
  function showTrip(
    { id, trip }: Entry,
    view: "trips" | "days",
    { after, how = "push" }: { after?: SelectAfter; how?: "push" | "replace" } = {},
  ) {
    savePicked(tabStorage(), null);
    comparisonMarks.mark({ kind: "select", expected: trip, id, after });
    go(tripSettings(trip), how, view);
  }

  /** Adds the quick add's trips after the last column, then opens the Trips tab in one address
   * write: a first comparison pins the trip shown. */
  function addQuick(trips: string[], copy: boolean) {
    if (keptTrip === null || trips.length === 0) return;
    const pin = pinned(keptTrip, now);
    comparisonStore.set(addTrips(comparison, pin, trips, { now, makeId: newId, copy }));
    // The trip shown is pinned on every add, so its departure can't drift from the trips added.
    if (comparing && pin === keptTrip) pushRouteView(pathname, "trips");
    else go(tripSettings(pin), comparing ? "push" : "replace", "trips");
  }

  /** Shows the column's trip above, pushed so Back brings the trip before back. */
  function select(id: string, trip: string) {
    focusNext.current = { id, selecting: { from: keptTrip, to: trip } };
    if (keptTrip !== null && sameTrip(trip, keptTrip, now)) {
      comparisonStore.set(selectShownCopy(comparison, id, keptTrip, now));
      return;
    }
    // The route view's Save would otherwise update the list its trip was opened from.
    saveTie(tabStorage(), null);
    showTrip({ id, trip }, "trips");
  }

  /** Leaves the route view with the column's trip alone, the columns kept for Undo. */
  function chooseTrip(entry: Entry) {
    // A copy of the trip shown changes no address, so no sync step would end comparing.
    if (keptTrip !== null && sameTrip(entry.trip, keptTrip, now)) {
      const all = selectShownCopy(comparison, entry.id, keptTrip, now);
      comparisonStore.set(NO_COMPARISON, { kind: "stopped", comparison: all, shown: keptTrip });
      pushRouteView(pathname, "days");
      return;
    }
    saveTie(tabStorage(), null);
    showTrip(entry, "days", { after: "use" });
  }

  /** The trip shown goes like any column, its nearest neighbour shown in its place. Replaced, not
   * pushed: Back to a trip no column holds any more would take the neighbour's column. */
  function removeSelected(neighbour: Entry) {
    if (keptTrip === null) return;
    focusNext.current = { id: neighbour.id, selecting: { from: keptTrip, to: neighbour.trip } };
    if (sameTrip(neighbour.trip, keptTrip, now)) {
      const { comparison: next, removed } = removeShown(comparison, neighbour.id, keptTrip, now);
      if (removed) comparisonStore.set(next, { kind: "removed", removed });
      return;
    }
    saveTie(tabStorage(), null);
    showTrip(neighbour, "trips", { after: "remove", how: "replace" });
  }

  function remove(id: string) {
    const { comparison: next, removed } = removeEntry(comparison, id);
    if (!removed) return;
    const after = columns(next, keptTrip);
    const neighbour = (after[removed.column] ?? after.at(-1))?.id;
    focusNext.current = neighbour ? { id: neighbour, selecting: null } : null;
    comparisonStore.set(next, { kind: "removed", removed });
  }

  /** Whether showing `entry` would search its routes before Find routes for every trip. */
  const waitsForFind = (entry: Entry) => !searchAllowed && !routesHeld(tripSettings(entry.trip));

  function stop() {
    const found = keptTrip === null ? newTripOrigin(comparison) : null;
    // A trip whose routes wait stays a column for Undo rather than being searched now.
    const origin = found && !waitsForFind(found) ? found : null;
    // Undo brings back the columns but the trip shown again, so it isn't shown twice.
    const closed = origin ? removeEntry(comparison, origin.id).comparison : comparison;
    comparisonStore.set(NO_COMPARISON, {
      kind: "stopped",
      comparison: closed,
      shown: origin?.trip ?? keptTrip,
    });
    if (origin) go(tripSettings(origin.trip), "push", "days");
    else pushRouteView(pathname, "days");
  }

  function undoLast(step: Undo) {
    if (step.kind === "removed") {
      const back = undoRemove(comparison, keptTrip, step.removed, now);
      if (back) comparisonStore.set(back);
      else comparisonStore.forgetUndo();
    } else if (step.kind === "stopped") {
      // The trip shown may have changed since (Back).
      const back = restoreStopped(step.comparison, step.shown, keptTrip, { now, makeId: newId });
      comparisonStore.set(back.comparison, back.undo);
      pushRouteView(pathname, "trips");
    } else if (step.kind === "account") {
      comparisonStore.set(withoutTrip(step.comparison, keptTrip, now));
    } else {
      comparisonStore.forgetUndo();
      go(tripSettings(step.trip), "push");
    }
  }

  return {
    showTrip,
    addQuick,
    select,
    chooseTrip,
    removeSelected,
    remove,
    waitsForFind,
    stop,
    undoLast,
  };
}
