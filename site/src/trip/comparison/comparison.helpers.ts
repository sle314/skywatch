import { laterDate } from "@/i18n/format";
import { placesQuery } from "@/trip/address/trip-storage";
import {
  departureInstant,
  departureWindow,
  nextFullHour,
  type TripSettings,
  tripQuery,
  tripSettings,
} from "@/trip/address/trip-url";

/** The most trips compared side by side, the route view's own included. */
export const MAX_TRIPS = 5;

/** A compared trip other than the one the route view shows: a stable id and its address query. */
export interface Entry {
  id: string;
  trip: string;
}

/** The trips compared beside the route view's own: `others` in order, and where the route view's
 * trip sits among them (`selectedAt`, 0 to `others.length`) under its own column id. */
export interface Comparison {
  others: Entry[];
  selectedAt: number;
  selectedId: string;
  /** The column New trip kept the trip shown in, which Cancel goes back to. */
  newTripFrom?: string;
}

export const NO_COMPARISON: Comparison = { others: [], selectedAt: 0, selectedId: "selected" };

export const isComparing = (comparison: Comparison) => comparison.others.length > 0;

export const newId = () => crypto.randomUUID();

/** `trip` with a departure fixed to the next full hour when it leaves "now", so a kept copy
 * doesn't move on with the clock. An untimed trip stays untimed. */
export function pinned(trip: string, now: Date): string {
  const settings = tripSettings(trip);
  if (!settings.timed || settings.depart !== null) return tripQuery(settings);
  return tripQuery({ ...settings, depart: nextFullHour(now) });
}

export const sameTrip = (a: string, b: string, now: Date) => pinned(a, now) === pinned(b, now);

/** A column: a compared trip, or the route view's own (`selected`), null while New trip waits for
 * its places. */
export interface Column {
  id: string;
  trip: string | null;
  selected: boolean;
}

export function columns(comparison: Comparison, selected: string | null): Column[] {
  const { others, selectedAt, selectedId } = comparison;
  const list: Column[] = others.map(({ id, trip }) => ({ id, trip, selected: false }));
  list.splice(Math.min(selectedAt, list.length), 0, {
    id: selectedId,
    trip: selected,
    selected: true,
  });
  return list;
}

/** Whether no trip can be added: an empty selected column doesn't count toward `MAX_TRIPS`. */
export const isFull = (comparison: Comparison, selected: string | null) =>
  comparison.others.length + (selected === null ? 0 : 1) >= MAX_TRIPS;

const shownTrips = (comparison: Comparison, selected: string | null) => [
  ...comparison.others.map((entry) => entry.trip),
  ...(selected === null ? [] : [selected]),
];

/** `trips` added after the last column, pinned, as many as fit; one equal to a column is left out
 * unless `copy`. */
export function addTrips(
  comparison: Comparison,
  selected: string | null,
  trips: readonly string[],
  { now, makeId, copy = false }: { now: Date; makeId: () => string; copy?: boolean },
): Comparison {
  let next = comparison;
  for (const trip of trips) {
    if (isFull(next, selected)) break;
    const kept = pinned(trip, now);
    if (!copy && shownTrips(next, selected).some((each) => sameTrip(each, kept, now))) continue;
    next = { ...next, others: [...next.others, { id: makeId(), trip: kept }] };
  }
  return next;
}

function withOthers(comparison: Comparison, others: Entry[], selectedAt: number): Comparison {
  return { ...comparison, others, selectedAt: Math.min(Math.max(0, selectedAt), others.length) };
}

/** What Undo brings back after a Remove: the trip and where it stood among the columns. */
export interface Removed {
  entry: Entry;
  column: number;
}

/** One step back: a removed trip, the whole comparison after Stop comparing or Use this trip, the
 * trip an opening let go of for want of room, or this tab's comparison after the account's
 * replaced it. */
export type Undo =
  | { kind: "removed"; removed: Removed }
  | { kind: "stopped"; comparison: Comparison; shown: string | null }
  | { kind: "replaced"; trip: string; column: number }
  | { kind: "account"; comparison: Comparison };

/** The columns after a step, and the note that can undo it. */
export interface Step {
  comparison: Comparison;
  undo: Undo | null;
}

export function removeEntry(
  comparison: Comparison,
  id: string,
): { comparison: Comparison; removed: Removed | null } {
  const index = comparison.others.findIndex((entry) => entry.id === id);
  const entry = comparison.others[index];
  if (!entry) return { comparison, removed: null };
  const others = comparison.others.filter((each) => each.id !== id);
  const column = index < comparison.selectedAt ? index : index + 1;
  const selectedAt =
    index < comparison.selectedAt ? comparison.selectedAt - 1 : comparison.selectedAt;
  return { comparison: withOthers(comparison, others, selectedAt), removed: { entry, column } };
}

/** The removed trip back where it stood, or null when there is no room or it is a column again. */
export function undoRemove(
  comparison: Comparison,
  selected: string | null,
  { entry, column }: Removed,
  now: Date,
): Comparison | null {
  if (isFull(comparison, selected)) return null;
  if (shownTrips(comparison, selected).some((trip) => sameTrip(trip, entry.trip, now))) return null;
  const list = columns(comparison, selected);
  list.splice(Math.min(column, list.length), 0, { ...entry, selected: false });
  return fromColumns(comparison, list);
}

/** `comparison` without any column holding `trip` (null: nothing to drop), the selected column
 * kept in place. */
export function withoutTrip(comparison: Comparison, trip: string | null, now: Date): Comparison {
  if (trip === null) return comparison;
  const list = columns(comparison, null).filter(
    (column) => column.selected || column.trip === null || !sameTrip(column.trip, trip, now),
  );
  return fromColumns(comparison, list);
}

/** The comparison whose columns are `list`, one of them selected. */
function fromColumns(comparison: Comparison, list: Column[]): Comparison {
  const selectedAt = list.findIndex((column) => column.selected);
  const others = list.flatMap((column) =>
    column.selected || column.trip === null ? [] : [{ id: column.id, trip: column.trip }],
  );
  const chosen = list[selectedAt];
  return {
    others,
    selectedAt: Math.max(0, selectedAt),
    selectedId: chosen ? chosen.id : comparison.selectedId,
  };
}

/** The column `id` shown in the route view: it leaves the others, and the trip shown before
 * (`previous`, pinned; dropped when empty) keeps its column. The columns stay where they are;
 * only which one is selected moves. */
function selectColumn(
  comparison: Comparison,
  id: string,
  previous: string | null,
  now: Date,
): Comparison {
  const list = columns(comparison, previous === null ? null : pinned(previous, now))
    .filter((column) => !(column.selected && column.trip === null))
    .map((column) => ({ ...column, selected: column.id === id }));
  if (!list.some((column) => column.selected)) return comparison;
  return fromColumns(comparison, list);
}

/** Edit places & dates on a column holding a copy of the trip shown: no trip changes, so only the outline
 * moves, in the store alone. */
export const selectShownCopy = (comparison: Comparison, id: string, shown: string, now: Date) =>
  selectColumn(comparison, id, shown, now);

/** The column shown in place of the trip shown when that is removed: the next one, else the one
 * before. */
export const shownNeighbour = (comparison: Comparison): Entry | null =>
  comparison.others[comparison.selectedAt] ?? comparison.others[comparison.selectedAt - 1] ?? null;

/** The trip shown (`previous`) taken out once column `id` is shown in its place, `removed` as a
 * column would be, so Undo puts it back beside. */
export function removeShown(comparison: Comparison, id: string, previous: string, now: Date) {
  const swapped = selectColumn(comparison, id, previous, now);
  return removeEntry(swapped, comparison.selectedId);
}

/** The columns after Stop comparing or Use this trip put back by Undo, the route view showing
 * `kept`: a column holding it is selected and the trip shown then (`shown`) keeps a column; else
 * `kept` shows in the selected column and `shown` keeps one beside, or, with no room, is let go
 * as an opening would let it go. */
export function restoreStopped(
  comparison: Comparison,
  shown: string | null,
  kept: string | null,
  options: { now: Date; makeId: () => string },
): Step {
  const { now } = options;
  if (kept === null || shown === null || sameTrip(shown, kept, now))
    return { comparison, undo: null };
  const match = columnOf(comparison, kept, now);
  if (match) return { comparison: selectColumn(comparison, match.id, shown, now), undo: null };
  return keepPrevious(comparison, shown, options);
}

/** The column holding a trip equal to `trip`, other than the selected one. */
const columnOf = (comparison: Comparison, trip: string, now: Date) =>
  comparison.others.find((entry) => sameTrip(entry.trip, trip, now)) ?? null;

/** The trip shown before (`previous`) kept as a column beside the selected one, or, with no room,
 * let go with an Undo that brings it back. */
function keepPrevious(
  comparison: Comparison,
  previous: string,
  options: { now: Date; makeId: () => string },
): Step {
  if (isFull(comparison, previous)) {
    return {
      comparison,
      undo: { kind: "replaced", trip: previous, column: comparison.selectedAt },
    };
  }
  const after = comparison.selectedAt + 1;
  return { comparison: keepShownAsColumn(comparison, previous, () => after, options), undo: null };
}

/** The trip shown kept as a column where it stood, its column now `selectedAt` under a new id. */
function keepShownAsColumn(
  comparison: Comparison,
  trip: string,
  selectedAt: (others: number) => number,
  { now, makeId }: { now: Date; makeId: () => string },
): Comparison {
  const others = [...comparison.others];
  others.splice(comparison.selectedAt, 0, { id: comparison.selectedId, trip: pinned(trip, now) });
  return { others, selectedAt: selectedAt(others.length), selectedId: makeId() };
}

/** Why the route view's trip changed, as marked where the change started. */
type SyncCause =
  | { kind: "edit" }
  | { kind: "newTrip"; carried: string; keep: boolean }
  | { kind: "select"; id: string; after?: SelectAfter }
  | { kind: "opened" }
  | { kind: "account" }
  | { kind: "unmarked" };

/** What follows a column being shown: the trip it replaces removed, or comparing ended. */
export type SelectAfter = "remove" | "use";

/** What the route view's trip changing from `previous` to `next` does to the columns, and the
 * note that can undo it. `removed` is the trip a pending Remove's Undo would bring back. */
export function syncStep(
  cause: SyncCause,
  comparison: Comparison,
  previous: string | null,
  next: string | null,
  options: { now: Date; makeId: () => string; removed?: string | null },
): Step {
  const { now } = options;
  const unchanged = { comparison, undo: null };
  const moved = (to: Comparison) => ({ comparison: to, undo: null });
  switch (cause.kind) {
    // The account's trip lands while its comparison is read: changing the columns then would be
    // sent as this tab's own change over the account's.
    case "edit":
    case "account":
      return unchanged;
    case "newTrip": {
      // Kept as a column only while there is room for it: at five New trip is off anyway.
      if (!cause.keep || next !== null || isFull(comparison, previous)) return unchanged;
      const kept = keepShownAsColumn(comparison, cause.carried, (count) => count, options);
      return moved({ ...kept, newTripFrom: comparison.selectedId });
    }
    case "select": {
      if (cause.after === "remove" && previous !== null) {
        const { comparison: next, removed } = removeShown(comparison, cause.id, previous, now);
        return { comparison: next, undo: removed && { kind: "removed", removed } };
      }
      const selected = selectColumn(comparison, cause.id, previous, now);
      if (cause.after === "use") {
        return {
          comparison: NO_COMPARISON,
          undo: { kind: "stopped", comparison: selected, shown: next },
        };
      }
      return moved(selected);
    }
    case "opened": {
      if (next === null) return unchanged;
      const match = columnOf(comparison, next, now);
      if (match) return moved(selectColumn(comparison, match.id, previous, now));
      if (previous === null || sameTrip(previous, next, now) || !isComparing(comparison)) {
        return unchanged;
      }
      return keepPrevious(comparison, previous, options);
    }
    case "unmarked": {
      // Back or Forward: landing on a trip a column holds selects it, so no trip shows twice and
      // the one left keeps a column. Elsewhere, as after an edit, the trip shown just changes.
      if (previous === null || next === null) return unchanged;
      const match = columnOf(comparison, next, now);
      if (match) return moved(selectColumn(comparison, match.id, previous, now));
      // Back to a column just removed: the trip it was compared with keeps its own column.
      if (options.removed && sameTrip(options.removed, next, now)) {
        return keepPrevious(comparison, previous, options);
      }
      return unchanged;
    }
  }
}

/** Where a trip's departure stands at `now`: untimed; ahead; under way since the forecast's first
 * hour; before it (`left`); or past its last (`beyond`). */
type DepartureState = "untimed" | "ahead" | "started" | "left" | "beyond";

/** Whether a trip's departure can no longer be driven: before the forecast or past it. */
export const isStale = (trip: string, now: Date) => {
  const state = departureState(trip, now);
  return state === "left" || state === "beyond";
};

export function departureState(trip: string, now: Date): DepartureState {
  const { timed, depart } = tripSettings(trip);
  if (!timed || depart === null) return timed ? "ahead" : "untimed";
  const window = departureWindow(now);
  if (depart < window.min) return "left";
  if (depart > window.max) return "beyond";
  return (departureInstant(depart) ?? now.getTime()) < now.getTime() ? "started" : "ahead";
}

/** `trip` leaving at the same time of day on the first date it is still ahead and within the
 * forecast; null when there is none. */
export function movedToNextDay(trip: string, now: Date, held: string[] = []): string | null {
  const settings = tripSettings(trip);
  if (!settings.timed || settings.depart === null) return null;
  const time = settings.depart.slice(11);
  const earliest = nextFullHour(now);
  const { max } = departureWindow(now);
  for (let day = earliest.slice(0, 10); day <= max.slice(0, 10); day = laterDate(day, 1)) {
    const depart = `${day}T${time}`;
    if (depart < earliest || depart > max) continue;
    const moved = tripQuery({ ...settings, depart });
    if (!held.some((other) => sameTrip(other, moved, now))) return moved;
  }
  return null;
}

/** The trip New trip kept as a column, which Cancel and Stop comparing go back to; the last
 * column when it has gone. */
export function newTripOrigin(comparison: Comparison): Entry | null {
  const { others, newTripFrom } = comparison;
  return others.find((entry) => entry.id === newTripFrom) ?? others.at(-1) ?? null;
}

export const withTrip = (comparison: Comparison, id: string, trip: string): Comparison => ({
  ...comparison,
  others: comparison.others.map((entry) => (entry.id === id ? { ...entry, trip } : entry)),
});

/** The compared trips (and the trip shown, when its places wait for Find routes) that wait for a
 * search, and how many searches finding them all costs: one per set of places. */
export function waitingSearches(
  comparison: Comparison,
  shownWaiting: TripSettings | null,
  { searchAllowed, held }: { searchAllowed: boolean; held: (settings: TripSettings) => boolean },
) {
  const others = searchAllowed
    ? []
    : comparison.others.map((entry) => tripSettings(entry.trip)).filter((each) => !held(each));
  const waiting = shownWaiting ? [...others, shownWaiting] : others;
  return { trips: waiting.length, searches: new Set(waiting.map(placesQuery)).size };
}

/** A pending mark as the cause of a change to `next`: one naming another trip didn't land (the
 * address moved elsewhere first), so the change counts as unmarked. */
export function causeOf(mark: Mark | null, next: string, now: Date): SyncCause {
  const unmarked = { kind: "unmarked" as const };
  if (mark === null || mark.kind === "newTrip") return unmarked;
  if (mark.kind === "edit") return sameTrip(mark.trip, next, now) ? { kind: "edit" } : unmarked;
  if (mark.kind === "select") {
    return sameTrip(mark.expected, next, now)
      ? { kind: "select", id: mark.id, after: mark.after }
      : unmarked;
  }
  if (mark.kind === "opened") return sameTrip(mark.trip, next, now) ? { kind: "opened" } : unmarked;
  return mark;
}

/** Why the route view's trip is about to change, marked where the change starts. */
export type Mark =
  | { kind: "edit"; trip: string }
  | { kind: "newTrip"; carried: string; keep: boolean }
  | { kind: "select"; expected: string; id: string; after?: SelectAfter }
  | { kind: "opened"; trip: string }
  | { kind: "account" };
