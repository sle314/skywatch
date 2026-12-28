import { listContent } from "@/accounts/merge-lists";
import type { CityListDraft } from "@/cities/city-lists";
import type { ListsAnswer } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { sourceList } from "@/cities/save-cities.helpers";
import { showsHeld } from "@/cities/saved-lists.helpers";
import { listStamp, placesStamp } from "@/cities/working-trip";
import type { Translate } from "@/i18n";
import { parseTrip, tripQuery } from "@/trip/address/trip-url";
import { checkedRoute } from "@/trip/save-list/list-route";
import { sameTown } from "@/trip/save-list/route-list.helpers";
import type { RouteListTie } from "@/trip/save-list/route-list-tie";
import type { Highlight } from "@/weather/highlights";

export type RouteSaveChoiceText = Translate<
  | "savedLists.openedFrom"
  | "savedLists.updateNamed"
  | "savedLists.unchanged"
  | "savedLists.changedSince"
  | "savedLists.confirmReplace"
>;

/** The list the route came from, as its Save dialog offers to update it. */
export interface RouteSourceChoice {
  list: SavedCityList;
  /** What Update stores. */
  draft: CityListDraft;
  /** Null when the route was saved as the list here rather than opened from it. */
  openedFrom: string | null;
  updateLabel: string;
  /** Set when the route is what the list opens as, so there is nothing to update. */
  unchanged: string | null;
  /** Set when the list was changed since the route was taken from it. */
  changedSince: string | null;
  /** What Update asks before replacing a change made elsewhere. */
  confirm: string | null;
  canUpdate: boolean;
}

const sameTicks = (a: readonly Highlight[], b: readonly Highlight[]) =>
  a.length === b.length && a.every((kind) => b.includes(kind));

/**
 * What Update stores for the route's `draft` over `list`. While the list is unchanged, its first
 * day is beyond the forecast and the route still leaves on the date the forecast moved it to
 * (`tie.openedStart`), the list keeps its own first day and its settings that date; a first day
 * that has gone takes the route's. The list's ticks stay unless they were changed since. The
 * settings are stamped last, with the first day kept, so the list then opens with them.
 */
export function routeUpdateDraft(
  list: SavedCityList,
  tie: RouteListTie,
  draft: CityListDraft,
): CityListDraft {
  const keepsDate =
    listStamp(list) === tie.stamp &&
    draft.start !== undefined &&
    draft.start === tie.openedStart &&
    list.start !== undefined &&
    list.start > draft.start;
  const start = keepsDate ? list.start : draft.start;
  const places = start ? { cities: draft.cities, start } : { cities: draft.cities };
  const base = { name: list.name, ...places };
  if (!draft.route) return draft.route === null ? { ...base, route: null } : base;
  const ticked = draft.route.highlights ?? [];
  const highlights = sameTicks(ticked, tie.openedTicks) ? list.route?.highlights : ticked;
  const trip = parseTrip(new URLSearchParams(draft.route.address));
  const time = trip.depart?.slice("YYYY-MM-DD".length);
  const depart = keepsDate && start && time ? `${start}${time}` : trip.depart;
  const route = checkedRoute({
    address: tripQuery({ ...trip, depart }),
    stamp: placesStamp(places),
    highlights,
  });
  return { ...base, route };
}

/** What the route's Save dialog offers given the lists read (`shown`) and the list the route came
 * from (`tie`): to update that list when it is among them, runs between the route's own ends and
 * keeps route settings, and why not; null when there is none to offer. A list without settings
 * (from Compare, say) holds the towns chosen by hand, which an update would replace with every
 * town on the route. */
export function routeSaveChoice(
  shown: ListsAnswer | null,
  tie: RouteListTie | null,
  draft: CityListDraft | null,
  t: RouteSaveChoiceText,
): RouteSourceChoice | null {
  const lists = shown?.ok ? shown.lists : [];
  const list = tie ? sourceList(lists, tie) : undefined;
  const [from, to] = [draft?.cities[0], draft?.cities.at(-1)];
  const [first, last] = [list?.cities[0], list?.cities.at(-1)];
  if (!tie || !draft || !list?.route || !from || !to || !first || !last) return null;
  if (!sameTown(from, first) || !sameTown(to, last)) return null;
  const update = routeUpdateDraft(list, tie, draft);
  const same = listContent(update) === listContent(list);
  const changed = listStamp(list) !== tie.stamp;
  const name = { name: list.name };
  return {
    list,
    draft: update,
    openedFrom: tie.opened ? t("savedLists.openedFrom", name) : null,
    updateLabel: t("savedLists.updateNamed", name),
    unchanged: same ? t("savedLists.unchanged", name) : null,
    changedSince: changed ? t("savedLists.changedSince", name) : null,
    confirm: changed ? t("savedLists.confirmReplace", name) : null,
    canUpdate: !same && !showsHeld(shown),
  };
}

/** Why the route's Update is off, each said by a note the button is described by. */
export type UpdateOff = "lost" | "unchanged" | "held" | "busy";

/** Why Update is off for `source`, given whether the lists can be changed now (not while read or
 * saved), whether those shown are only the ones held in this browser, and whether the list is no
 * longer there to update (`lost`). */
export function updateOffReasons(
  source: RouteSourceChoice | null,
  canChange: boolean,
  holding: boolean,
  lost: boolean,
): UpdateOff[] {
  if (!source) return [];
  const reasons: UpdateOff[] = [];
  if (lost) reasons.push("lost");
  if (source.unchanged) reasons.push("unchanged");
  if (holding) reasons.push("held");
  if (!canChange) reasons.push("busy");
  return reasons;
}

/** Why Update has nothing to update once the lists read again (`read`) give `now` in place of the
 * list it offered, `id`: the account out of reach, the list deleted, or no longer one the route
 * can update; null when Update still applies or says why itself. */
export function updateLostNote(
  read: ListsAnswer,
  id: string,
  now: RouteSourceChoice | null,
): "savedLists.cantReach" | "lists.gone" | "savedLists.noLongerFits" | null {
  if (!read.ok) return null;
  if (read.heldHere) return "savedLists.cantReach";
  if (now) return null;
  return read.lists.some((list) => list.id === id) ? "savedLists.noLongerFits" : "lists.gone";
}
