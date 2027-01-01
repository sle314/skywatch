import { usePathname } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Translate } from "@/i18n";
import { routesHeld } from "@/routing/route-api";
import { tabStorage } from "@/shared/page-storage";
import { useStore } from "@/shared/use-store";
import { savePicked } from "@/trip/address/trip-storage";
import { tripSettings } from "@/trip/address/trip-url";
import type { ColumnEdits } from "@/trip/comparison/column-edits.helpers";
import {
  type BestLine,
  bestTrips,
  type ColumnReport,
  winnersLine,
} from "@/trip/comparison/column-summary.helpers";
import {
  addTrips,
  columns,
  type Entry,
  isComparing,
  isFull,
  isStale,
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
  shownNeighbour,
  undoRemove,
  waitingSearches,
  withoutTrip,
  withTrip,
} from "@/trip/comparison/comparison.helpers";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { comparisonStore, type Undo } from "@/trip/comparison/comparison-store";
import {
  type QuickAdd,
  type QuickAddRefusal,
  quickAdds,
} from "@/trip/comparison/quick-adds.helpers";
import {
  type ColumnText,
  columnView,
  markBest,
  selectRefusal,
  typedOverWaiting,
} from "@/trip/comparison/trip-column.helpers";
import { columnLabels, type LabelText } from "@/trip/comparison/variant-label.helpers";
import {
  overallVerdict,
  type VerdictText,
  verdictSentences,
} from "@/trip/comparison/verdict.helpers";
import { saveTie } from "@/trip/save-list/route-list-tie";
import type { TripDays } from "@/trip/stops/use-trip-days";
import type { TripCore } from "@/trip/use-trip-core";
import { pushRouteView } from "@/trip/views/route-view-address";

export type ColumnsText = ColumnText &
  LabelText &
  VerdictText &
  Translate<
    | "trip.newTrip"
    | "trip.compare.columns"
    | "trip.compare.winners"
    | "trip.compare.winner"
    | `trip.compare.best.${BestLine}`
    | "trip.compare.chooseAbove"
    | "trip.compare.cancel"
    | "trip.compare.stop"
    | "trip.compare.findAll"
    | "trip.compare.menu"
    | `trip.compare.quick.${QuickAdd | Exclude<QuickAddRefusal, "full">}`
    | "trip.compare.quick.newTripWaiting"
    | "trip.compare.full"
    | "trip.compare.removed"
    | "trip.compare.stopped"
    | "trip.compare.replaced"
    | "trip.compare.accountReplaced"
    | "trip.compare.cancelWaits"
    | "trip.compare.undo"
  >;

const UNDO_TEXT = {
  removed: "trip.compare.removed",
  stopped: "trip.compare.stopped",
  replaced: "trip.compare.replaced",
  account: "trip.compare.accountReplaced",
} as const satisfies Record<Undo["kind"], string>;

const headerId = (key: string) => `trip-column-${key}`;
const FIND_ALL_REFUSED_ID = "trip-columns-find-refused";
const CANCEL_REFUSED_ID = "trip-columns-cancel-refused";

/** A column header to focus; after Edit above or removing the trip shown, once the column is the
 * selected one, as it remounts then, unless the trip shown moves elsewhere first. */
interface FocusRequest {
  id: string;
  selecting: { from: string | null; to: string } | null;
}

/** The compared trips as columns, what the row above them offers (Find routes for every trip,
 * Stop comparing, the winners line), the Compare menu and the note that can undo the last
 * change. */
export function useTripColumns(
  core: TripCore,
  {
    days,
    edits,
    find,
    startOver,
  }: {
    days: TripDays["days"];
    /** The route view's own controls, which the selected column's days use. */
    edits: ColumnEdits;
    find: () => void;
    startOver: (keep: boolean) => void;
  },
  t: ColumnsText,
) {
  const pathname = usePathname();
  const { comparison, searchAllowed, undo } = useStore(comparisonStore);
  const { keptTrip, now, go } = core;
  const comparing = isComparing(comparison);
  const full = isFull(comparison, keptTrip);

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

  const selectRefused = selectRefusal(core, t);
  const findRefused = typedOverWaiting(core);
  const emptySelected = comparing && keptTrip === null && comparison.newTripFrom !== undefined;
  const adds = keptTrip
    ? quickAdds(comparison, keptTrip, { now, routesFound: core.found.length })
    : [];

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
      comparisonStore.set(
        restoreStopped(step.comparison, step.shown, keptTrip, { now, makeId: newId }),
      );
      pushRouteView(pathname, "trips");
    } else if (step.kind === "account") {
      comparisonStore.set(withoutTrip(step.comparison, keptTrip, now));
    } else {
      comparisonStore.forgetUndo();
      go(tripSettings(step.trip), "push");
    }
  }

  const shownWaiting = core.waiting && { ...core.settings, ...core.waiting };
  const waiting = waitingSearches(comparison, shownWaiting, { searchAllowed, held: routesHeld });

  // What each other column can be compared on, by key, reported once its plan is worked out and
  // dropped (null) when it unmounts.
  const [reports, setReports] = useState<Record<string, ColumnReport>>({});
  const report = useCallback((key: string, next: ColumnReport | null) => {
    setReports(({ [key]: _, ...rest }) => (next ? { ...rest, [key]: next } : rest));
  }, []);
  const shown = columns(comparison, keptTrip);
  const labels = columnLabels(
    shown.map((slot) => slot.trip),
    now,
    t,
  );
  /** The trips every column but `id` holds, which its Move never repeats. */
  const heldBesides = (id: string) =>
    shown.flatMap((each) => (each.id === id || each.trip === null ? [] : [each.trip]));
  const selectedSlot = shown.find((slot) => slot.selected && slot.trip !== null);
  // Removing the trip shown shows its neighbour, which is refused as Edit would refuse it.
  const neighbour = shownNeighbour(comparison);
  const removeSelectedRefused =
    selectRefused ??
    (neighbour && !routesHeld(tripSettings(neighbour.trip))
      ? t(searchAllowed ? "trip.compare.removeShownNoRoutes" : "trip.compare.removeShownWaits")
      : neighbour && isStale(neighbour.trip, now)
        ? t("trip.compare.removeShownStale")
        : null);
  const selectedView =
    selectedSlot &&
    selectedSlot.trip !== null &&
    columnView(
      {
        number: shown.indexOf(selectedSlot) + 1,
        trip: selectedSlot.trip,
        selected: true,
        plan: core,
        now,
        move: (next) => go(tripSettings(next)),
        held: heldBesides(selectedSlot.id),
        remove: {
          run: () => {
            if (neighbour) removeSelected(neighbour);
          },
          refused: removeSelectedRefused,
        },
        select: null,
        use: stop,
        days,
        variant: labels[shown.indexOf(selectedSlot)] ?? null,
        edits: core.placed ? edits : null,
      },
      t,
    );
  // A column not yet reported counts as loading, so it holds the marks back.
  const current = Object.fromEntries(
    shown.flatMap((slot): [string, ColumnReport][] => {
      if (slot.trip === null) return [];
      if (slot.selected) return selectedView ? [[slot.id, selectedView.report]] : [];
      return [[slot.id, reports[slot.id] ?? { label: "", loading: true, figures: null }]];
    }),
  );
  // Trips waiting for Find routes can't be measured yet, so no trip is Best of only some.
  const measuredNow = waiting.trips > 0 ? {} : current;
  const verdict = overallVerdict(measuredNow);
  const lineMarks = bestTrips(measuredNow);
  const marks = { ...lineMarks, overall: verdict?.best?.key ?? null };
  const winners = verdict
    ? verdictSentences(verdict, current, t)
    : winnersLine(lineMarks, current, t);

  const slots = shown.map((slot, index) => {
    const number = index + 1;
    const base = {
      key: slot.id,
      headerId: headerId(slot.id),
      selected: null,
      empty: null,
      other: null,
    };
    if (!slot.selected && slot.trip !== null) {
      const { trip } = slot;
      return {
        ...base,
        other: {
          trip,
          number,
          now,
          searchAllowed,
          remove: () => remove(slot.id),
          select: { run: () => select(slot.id, trip), refused: selectRefused },
          use: () => chooseTrip({ id: slot.id, trip }),
          move: (next: string) => comparisonStore.set(withTrip(comparison, slot.id, next)),
          change: (next: string) => comparisonStore.edit(withTrip(comparison, slot.id, next)),
          held: heldBesides(slot.id),
          columnKey: slot.id,
          marks,
          report,
          variant: labels[index] ?? null,
        },
      };
    }
    if (slot.trip === null) {
      const origin = newTripOrigin(comparison);
      const cancelRefused =
        origin && waitsForFind(origin)
          ? { id: CANCEL_REFUSED_ID, text: t("trip.compare.cancelWaits") }
          : null;
      return {
        ...base,
        empty: {
          label: t("trip.newTrip"),
          text: t("trip.compare.chooseAbove"),
          cancel: {
            text: t("trip.compare.cancel"),
            run: () => {
              if (origin) showTrip(origin, "trips");
            },
            refused: cancelRefused,
            refusedId: cancelRefused?.id ?? null,
          },
        },
      };
    }
    return {
      ...base,
      selected: selectedView ? markBest(selectedView, marks, slot.id, t) : null,
    };
  });

  return {
    /** The Trips tab's columns; null when not comparing. */
    row: comparing
      ? {
          label: t("trip.compare.columns"),
          stop: { text: t("trip.compare.stop"), run: stop },
          findAll:
            waiting.trips > 0
              ? {
                  text: t("trip.compare.findAll", {
                    count: waiting.trips,
                    searches: waiting.searches,
                  }),
                  run: () => {
                    comparisonStore.allowSearch();
                    if (core.waiting) find();
                  },
                  // Find would search the places typed, not the trip waiting that was counted.
                  refused: findRefused
                    ? { id: FIND_ALL_REFUSED_ID, text: t("trip.compare.selectTyped") }
                    : null,
                  refusedId: findRefused ? FIND_ALL_REFUSED_ID : null,
                }
              : null,
          columns: slots,
          // Kept while a column loads, empty, so the live region announces the verdict it gets.
          winners: {
            label: t("trip.compare.winners"),
            text: winners ?? "",
            starred: marks.overall !== null,
          },
        }
      : null,
    undoNote: undo && {
      text: t(UNDO_TEXT[undo.kind], { number: undo.kind === "replaced" ? undo.column + 1 : 0 }),
      undoText: t("trip.compare.undo"),
      undo: () => undoLast(undo),
    },
    /** The Compare menu: each quick add, and New trip, or why it is off. */
    menu: {
      label: t("trip.compare.menu"),
      /** Why nothing can be added, said once for every item. */
      full: full ? t("trip.compare.full") : null,
      items: [
        ...adds.map(({ add, trips, refused, copy }) => ({
          key: add,
          text: t(`trip.compare.quick.${add}`),
          run: () => addQuick(trips, copy),
          showsTrips: true,
          refused:
            refused === null || refused === "full" ? null : t(`trip.compare.quick.${refused}`),
        })),
        {
          key: "newTrip",
          text: t("trip.newTrip"),
          run: () => startOver(true),
          // New trip moves focus to the form itself.
          showsTrips: false,
          refused: emptySelected ? t("trip.compare.quick.newTripWaiting") : null,
        },
      ],
    },
    comparing,
    // Only after New trip: a trip also passes through nothing for a moment while a restore
    // brings it back.
    emptySelected,
  };
}

/** Whether trips are compared, and why no more can be added. */
export function useComparedTrips(keptTrip: string | null, t: ColumnsText) {
  const { comparison } = useStore(comparisonStore);
  return {
    comparing: isComparing(comparison),
    full: isFull(comparison, keptTrip) ? t("trip.compare.full") : null,
  };
}

export type TripColumns = ReturnType<typeof useTripColumns>;
